import type { ECGSignal, LeadData, AnalysisResult, BatchFileResult, RhythmSegment, RhythmType } from '@/types/ecg';
import { getRhythmLabel } from '@/utils/signal/rhythmClassifier';

export function parseCSV(text: string, fileName: string, sampleRate: number = 250): ECGSignal {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) throw new Error('CSV文件内容不足');

  let startIdx = 0;
  let headers = lines[0].split(/[,\t;]/).map(h => h.trim());
  const isHeader = headers.some(h => isNaN(parseFloat(h)));
  if (!isHeader) {
    startIdx = 0;
    headers = headers.map((_, i) => `Lead_${i + 1}`);
  } else {
    startIdx = 1;
  }

  const numCols = headers.length;
  const numRows = lines.length - startIdx;
  const dataArrays: number[][] = Array.from({ length: numCols }, () => []);

  for (let r = startIdx; r < lines.length; r++) {
    const values = lines[r].split(/[,\t;]/).map(v => parseFloat(v.trim()));
    for (let c = 0; c < Math.min(numCols, values.length); c++) {
      if (!isNaN(values[c])) {
        dataArrays[c].push(values[c]);
      }
    }
  }

  const validCols = dataArrays.filter(arr => arr.length > 100);
  if (validCols.length === 0) throw new Error('未找到有效信号列');

  const isTimeFirst = validCols.length > 1 && 
    validCols[0].every((v, i, arr) => i === 0 || v > arr[i - 1]);

  const signalCols = isTimeFirst ? validCols.slice(1) : validCols;
  if (signalCols.length === 0) throw new Error('未找到信号数据');

  const leads: LeadData[] = signalCols.map((col, idx) => ({
    name: isTimeFirst ? headers[idx + 1] || `Lead_${idx + 1}` : headers[idx] || `Lead_${idx + 1}`,
    samples: Float32Array.from(col),
  }));

  const duration = leads[0].samples.length / sampleRate;

  return {
    id: 'csv-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
    fileName,
    sampleRate,
    duration,
    leads,
    createdAt: Date.now(),
  };
}

export function parseTXT(text: string, fileName: string, sampleRate: number = 250): ECGSignal {
  return parseCSV(text, fileName, sampleRate);
}

export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

export async function importECGFile(file: File, sampleRate: number = 250): Promise<ECGSignal> {
  const ext = file.name.split('.').pop()?.toLowerCase();
  const text = await readFileAsText(file);
  
  if (ext === 'csv') return parseCSV(text, file.name, sampleRate);
  if (ext === 'txt' || ext === 'dat') return parseTXT(text, file.name, sampleRate);
  
  return parseCSV(text, file.name, sampleRate);
}

export function exportAnalysisJSON(signal: ECGSignal, result: any): string {
  const plainLeads = signal.leads.map(l => ({
    name: l.name,
    samples: Array.from(l.samples).slice(0, 10000),
  }));
  
  return JSON.stringify({
    signal: { ...signal, leads: plainLeads },
    analysis: {
      ...result,
      waveformMeasurements: {
        ...result.waveformMeasurements,
        avgQrsTemplate: Array.from(result.waveformMeasurements.avgQrsTemplate),
      },
      hrvFrequencyDomain: {
        ...result.hrvFrequencyDomain,
        frequencies: Array.from(result.hrvFrequencyDomain.frequencies),
        psd: Array.from(result.hrvFrequencyDomain.psd),
      },
    },
    exportedAt: new Date().toISOString(),
  }, null, 2);
}

function csvEscape(value: any): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function formatTime(sampleIdx: number, sampleRate: number): string {
  const sec = sampleIdx / sampleRate;
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(2);
  return `${m}:${s.padStart(5, '0')}`;
}

function summarizeSegments(segments: RhythmSegment[], sampleRate: number): string {
  const counts: Record<string, number> = {};
  for (const seg of segments) {
    const key = getRhythmLabel(seg.type);
    counts[key] = (counts[key] || 0) + (seg.endIndex - seg.startIndex + 1);
  }
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
  return Object.entries(counts)
    .map(([k, v]) => `${k}:${((v / total) * 100).toFixed(1)}%`)
    .join('; ');
}

function detectAnomalies(result: AnalysisResult): string {
  const issues: string[] = [];
  if (result.rPeaks.length < 5) issues.push('R波数量过少(<5)');
  if (result.heartRate < 40) issues.push('心率过缓(<40bpm)');
  if (result.heartRate > 160) issues.push('心率过速(>160bpm)');
  if (result.hrvTimeDomain.sdnn > 300) issues.push('SDNN异常偏高(>300ms)');
  if (result.hrvTimeDomain.rmssd > 200) issues.push('RMSSD异常偏高(>200ms)');
  if (result.waveformMeasurements.qrsDuration > 180) issues.push('QRS过宽(>180ms)');
  if (result.waveformMeasurements.qtc > 500) issues.push('QTc延长(>500ms)');
  const hasIrregular = result.rhythmClassification.segments.some(s => s.type === 'irregular');
  if (hasIrregular) issues.push('含心律不齐段');
  return issues.join('; ') || '无明显异常';
}

interface SegmentTimeRange {
  startSample: number;
  endSample: number;
  startSec: number;
  endSec: number;
  startRRIdx: number;
  endRRIdx: number;
  beatCount: number;
}

function getSegmentTimeRange(
  seg: RhythmSegment,
  rPeaks: number[],
  sampleRate: number
): SegmentTimeRange {
  const rrLen = Math.max(0, rPeaks.length - 1);
  const si = Math.max(0, Math.min(seg.startIndex, rrLen));
  const ei = Math.max(si, Math.min(seg.endIndex, rrLen));
  const peakStart = rPeaks[si] ?? 0;
  const peakEndIdx = Math.min(ei + 1, rPeaks.length - 1);
  const peakEnd = rPeaks[peakEndIdx] ?? rPeaks[rPeaks.length - 1] ?? peakStart;
  return {
    startSample: peakStart,
    endSample: peakEnd,
    startSec: peakStart / sampleRate,
    endSec: peakEnd / sampleRate,
    startRRIdx: si,
    endRRIdx: ei,
    beatCount: ei - si + 1,
  };
}

function formatSec(sec: number): string {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(2);
  return `${m}:${s.padStart(5, '0')}`;
}

export function exportAnalysisCSV(signal: ECGSignal, result: AnalysisResult, leadName: string = 'I'): string {
  const sr = signal.sampleRate;
  const rPeaks = result.rPeaks;
  const lines: string[] = [];

  lines.push('=== 总体指标 ===');
  lines.push([
    '导联', '文件名', '采样率', '时长(s)', '心率(bpm)', 'R波数',
    'MeanRR(ms)', 'SDNN(ms)', 'RMSSD(ms)', 'pNN50(%)',
    'TotalPower(ms²)', 'LF(ms²)', 'HF(ms²)', 'LF/HF',
    'PR(ms)', 'QRS(ms)', 'QT(ms)', 'QTc(ms)',
    '总体心律', '置信度',
  ].join(','));
  lines.push([
    csvEscape(leadName),
    csvEscape(signal.fileName),
    sr,
    signal.duration.toFixed(1),
    result.heartRate.toFixed(1),
    result.rPeaks.length,
    result.hrvTimeDomain.meanRR.toFixed(1),
    result.hrvTimeDomain.sdnn.toFixed(1),
    result.hrvTimeDomain.rmssd.toFixed(1),
    result.hrvTimeDomain.pnn50.toFixed(1),
    result.hrvFrequencyDomain.totalPower.toFixed(1),
    result.hrvFrequencyDomain.lf.toFixed(1),
    result.hrvFrequencyDomain.hf.toFixed(1),
    result.hrvFrequencyDomain.lfHfRatio.toFixed(2),
    result.waveformMeasurements.prInterval.toFixed(1),
    result.waveformMeasurements.qrsDuration.toFixed(1),
    result.waveformMeasurements.qtInterval.toFixed(1),
    result.waveformMeasurements.qtc.toFixed(1),
    csvEscape(getRhythmLabel(result.rhythmClassification.type)),
    result.rhythmClassification.confidence.toFixed(2),
  ].join(','));
  lines.push('');

  lines.push('=== 节律分段明细 ===');
  lines.push([
    '分段序号', '起始样本点', '结束样本点', '起始时间', '结束时间',
    '起始RR索引', '结束RR索引', '持续心搏数',
    '分段类型', '分段类型编码',
  ].join(','));
  result.rhythmClassification.segments.forEach((seg, idx) => {
    const t = getSegmentTimeRange(seg, rPeaks, sr);
    lines.push([
      idx + 1,
      t.startSample,
      t.endSample,
      formatSec(t.startSec),
      formatSec(t.endSec),
      t.startRRIdx,
      t.endRRIdx,
      t.beatCount,
      csvEscape(getRhythmLabel(seg.type)),
      seg.type,
    ].join(','));
  });
  lines.push('');

  lines.push('=== RR间期序列(前200个) ===');
  lines.push('序号,RR间期(ms),心率(bpm)');
  result.rrIntervals.slice(0, 200).forEach((rr, idx) => {
    const hr = rr > 0 ? 60000 / rr : 0;
    lines.push([idx + 1, rr.toFixed(1), hr.toFixed(1)].join(','));
  });

  return lines.join('\n');
}

export function exportSummaryCSV(results: Array<{ fileName: string; result: AnalysisResult }>): string {
  const headers = [
    '文件名', '心率(bpm)', 'R波数', '平均RR(ms)', 'SDNN(ms)', 'RMSSD(ms)', 'pNN50(%)',
    '总功率(ms²)', 'LF(ms²)', 'HF(ms²)', 'LF/HF',
    'PR间期(ms)', 'QRS时限(ms)', 'QT间期(ms)', 'QTc(ms)',
    '心律类型', '置信度', '分段摘要', '异常标记',
  ];

  const rows = results.map(({ fileName, result }) => [
    csvEscape(fileName),
    result.heartRate.toFixed(1),
    result.rPeaks.length,
    result.hrvTimeDomain.meanRR.toFixed(1),
    result.hrvTimeDomain.sdnn.toFixed(1),
    result.hrvTimeDomain.rmssd.toFixed(1),
    result.hrvTimeDomain.pnn50.toFixed(1),
    result.hrvFrequencyDomain.totalPower.toFixed(1),
    result.hrvFrequencyDomain.lf.toFixed(1),
    result.hrvFrequencyDomain.hf.toFixed(1),
    result.hrvFrequencyDomain.lfHfRatio.toFixed(2),
    result.waveformMeasurements.prInterval.toFixed(1),
    result.waveformMeasurements.qrsDuration.toFixed(1),
    result.waveformMeasurements.qtInterval.toFixed(1),
    result.waveformMeasurements.qtc.toFixed(1),
    csvEscape(getRhythmLabel(result.rhythmClassification.type)),
    result.rhythmClassification.confidence.toFixed(2),
    csvEscape(summarizeSegments(result.rhythmClassification.segments, 250)),
    csvEscape(detectAnomalies(result)),
  ]);

  return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
}

export function exportBatchDetailCSV(results: Array<{ fileName: string; result?: AnalysisResult | null; error?: string; status?: string }>): string {
  const lines: string[] = [];

  lines.push('=== 数据集汇总 ===');
  lines.push([
    '文件名', '状态', '心率(bpm)', '总体心律', '置信度',
    'SDNN(ms)', 'QRS(ms)', 'QTc(ms)', '分段数', '异常标记', '错误信息',
  ].join(','));
  results.forEach(({ fileName, result, error, status }) => {
    const s = status || (error ? 'error' : (result ? 'completed' : 'pending'));
    if (s === 'error' || error) {
      lines.push([csvEscape(fileName), s, '', '', '', '', '', '', '', '', csvEscape(error || '未知错误')].join(','));
    } else if (result) {
      lines.push([
        csvEscape(fileName),
        s,
        result.heartRate.toFixed(1),
        csvEscape(getRhythmLabel(result.rhythmClassification.type)),
        result.rhythmClassification.confidence.toFixed(2),
        result.hrvTimeDomain.sdnn.toFixed(1),
        result.waveformMeasurements.qrsDuration.toFixed(1),
        result.waveformMeasurements.qtc.toFixed(1),
        result.rhythmClassification.segments.length,
        csvEscape(detectAnomalies(result)),
        '',
      ].join(','));
    } else {
      lines.push([csvEscape(fileName), s, '', '', '', '', '', '', '', '', ''].join(','));
    }
  });
  lines.push('');
  lines.push('');

  lines.push('=== 各文件节律分段明细 ===');
  lines.push([
    '文件名', '分段序号', '起始样本点', '结束样本点',
    '起始时间', '结束时间', '起始RR索引', '结束RR索引',
    '分段类型', '类型编码', '心搏数',
  ].join(','));
  results.forEach(({ fileName, result }) => {
    if (!result) return;
    const sr = 250;
    result.rhythmClassification.segments.forEach((seg, idx) => {
      const t = getSegmentTimeRange(seg, result.rPeaks, sr);
      lines.push([
        csvEscape(fileName),
        idx + 1,
        t.startSample,
        t.endSample,
        formatSec(t.startSec),
        formatSec(t.endSec),
        t.startRRIdx,
        t.endRRIdx,
        csvEscape(getRhythmLabel(seg.type)),
        seg.type,
        t.beatCount,
      ].join(','));
    });
  });

  return lines.join('\n');
}

export function exportFailureLogCSV(results: Array<{ fileName: string; status: string; error?: string }>): string {
  const headers = ['序号', '文件名', '处理状态', '失败原因', '处理时间'];
  const rows: string[][] = [];
  let idx = 0;
  results.forEach((r) => {
    if (r.status === 'error' || r.error) {
      idx++;
      rows.push([
        String(idx),
        csvEscape(r.fileName),
        r.status,
        csvEscape(r.error || '未知错误'),
        new Date().toLocaleString('zh-CN'),
      ]);
    }
  });
  if (rows.length === 0) {
    rows.push(['0', '(无失败文件)', '', '', new Date().toLocaleString('zh-CN')]);
  }
  return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
}

export function exportLeadComparisonCSV(signal: ECGSignal, leadResults: Array<{ leadIndex: number; leadName: string; result: AnalysisResult }>): string {
  const headers = [
    '导联', '心率(bpm)', 'R波数', 'SDNN(ms)', 'RMSSD(ms)', 'LF/HF',
    'QRS(ms)', 'QTc(ms)', '总体心律', '置信度', '分段摘要',
  ];
  const rows = leadResults.map(({ leadName, result }) => [
    csvEscape(leadName),
    result.heartRate.toFixed(1),
    result.rPeaks.length,
    result.hrvTimeDomain.sdnn.toFixed(1),
    result.hrvTimeDomain.rmssd.toFixed(1),
    result.hrvFrequencyDomain.lfHfRatio.toFixed(2),
    result.waveformMeasurements.qrsDuration.toFixed(1),
    result.waveformMeasurements.qtc.toFixed(1),
    csvEscape(getRhythmLabel(result.rhythmClassification.type)),
    result.rhythmClassification.confidence.toFixed(2),
    csvEscape(summarizeSegments(result.rhythmClassification.segments, signal.sampleRate)),
  ]);
  return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
}
