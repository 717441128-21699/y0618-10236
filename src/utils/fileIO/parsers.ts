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

export interface SignalQualityScore {
  total: number;
  rPeakCount: number;
  rPeakStability: number;
  noiseLevel: number;
  missedBeatRisk: number;
  reasons: string[];
  warnings: string[];
}

export function evaluateSignalQuality(
  signal: ECGSignal,
  leadIndex: number,
  result: AnalysisResult,
  expectedDurationSec: number
): SignalQualityScore {
  const reasons: string[] = [];
  const warnings: string[] = [];
  const sr = signal.sampleRate;
  const samples = signal.leads[leadIndex]?.samples || new Float32Array();

  const expectedRPeaks = Math.max(10, Math.floor((expectedDurationSec / 60) * 70));
  const actualRPeaks = result.rPeaks.length;

  let rPeakCountScore = 100;
  const ratio = actualRPeaks / expectedRPeaks;
  if (ratio < 0.5) {
    rPeakCountScore = ratio * 100;
    warnings.push(`R波检出率偏低(${Math.round(ratio * 100)}%)，可能漏检`);
  } else if (ratio < 0.7) {
    rPeakCountScore = 60 + (ratio - 0.5) * 150;
    warnings.push(`R波数量偏少，信号质量可能受限`);
  } else if (ratio > 1.3) {
    rPeakCountScore = Math.max(40, 100 - (ratio - 1) * 150);
    warnings.push(`疑似误检(超出预期${Math.round((ratio - 1) * 100)}%)，噪声较大`);
  } else {
    reasons.push(`R波检出正常(${actualRPeaks}个)`);
  }
  rPeakCountScore = Math.max(0, Math.min(100, rPeakCountScore));

  let rPeakStabilityScore = 100;
  const rr = result.rrIntervals;
  if (rr.length >= 5) {
    const cv = result.hrvTimeDomain.meanRR > 0 ? (result.hrvTimeDomain.sdnn / result.hrvTimeDomain.meanRR) : 1;
    if (cv > 0.35) {
      rPeakStabilityScore = Math.max(30, 100 - (cv - 0.35) * 200);
      warnings.push(`RR间期变异大(CV=${(cv * 100).toFixed(1)}%)，信号可能不稳`);
    } else if (cv < 0.02 && rr.length > 20) {
      rPeakStabilityScore = 75;
      warnings.push('RR间期过于规律，可能伪差');
    } else {
      reasons.push(`节律稳定性良好(CV=${(cv * 100).toFixed(1)}%)`);
    }
    const longPauseCount = rr.filter(r => r > 2000).length;
    if (longPauseCount > 0) {
      rPeakStabilityScore -= longPauseCount * 15;
      warnings.push(`含${longPauseCount}处长RR间期(>2s)`);
    }
  } else {
    rPeakStabilityScore = 40;
    warnings.push('可分析心搏数过少(<5)');
  }
  rPeakStabilityScore = Math.max(0, Math.min(100, rPeakStabilityScore));

  let noiseScore = 100;
  if (samples.length > 500) {
    let baselineSum = 0;
    const block = Math.floor(samples.length / 200);
    for (let i = 0; i < 200; i++) {
      const start = i * block;
      let s = 0;
      const n = Math.min(block, samples.length - start);
      for (let j = 0; j < n; j++) s += samples[start + j];
      baselineSum += Math.abs(s / Math.max(n, 1));
    }
    const baselineDrift = baselineSum / 200;
    const noiseRatio = baselineDrift > 0.001 ? baselineDrift : 0;
    if (noiseRatio > 0.5) {
      noiseScore = Math.max(30, 80 - (noiseRatio - 0.5) * 80);
      warnings.push('基线漂移较大，存在噪声');
    } else {
      reasons.push('基线平稳噪声低');
    }

    let highFreq = 0;
    for (let i = 1; i < samples.length; i++) {
      highFreq += Math.abs(samples[i] - samples[i - 1]);
    }
    const hf = highFreq / samples.length;
    if (hf > 0.15) {
      noiseScore -= 20;
      warnings.push('高频噪声明显');
    }
  }
  noiseScore = Math.max(0, Math.min(100, noiseScore));

  let missedRiskScore = 100;
  if (rr.length >= 10) {
    const meanRR = result.hrvTimeDomain.meanRR;
    const bigGapCount = rr.filter(r => r > meanRR * 1.8).length;
    if (bigGapCount > rr.length * 0.08) {
      missedRiskScore = 50;
      warnings.push(`存在${bigGapCount}处潜在漏检段`);
    } else {
      reasons.push('未发现明显漏检');
    }
  }
  missedRiskScore = Math.max(0, Math.min(100, missedRiskScore));

  const total = Math.round(
    rPeakCountScore * 0.35 +
    rPeakStabilityScore * 0.25 +
    noiseScore * 0.25 +
    missedRiskScore * 0.15
  );

  return {
    total,
    rPeakCount: Math.round(rPeakCountScore),
    rPeakStability: Math.round(rPeakStabilityScore),
    noiseLevel: Math.round(noiseScore),
    missedBeatRisk: Math.round(missedRiskScore),
    reasons,
    warnings,
  };
}

export function scoreColor(score: number): string {
  if (score >= 80) return '#10B981';
  if (score >= 60) return '#F59E0B';
  if (score >= 40) return '#F97316';
  return '#EF4444';
}

export function scoreBadge(score: number): string {
  if (score >= 85) return '优秀';
  if (score >= 70) return '良好';
  if (score >= 55) return '一般';
  if (score >= 40) return '较差';
  return '不推荐';
}

export function exportLeadComparisonCSV(
  signal: ECGSignal,
  leadResults: Array<{ leadIndex: number; leadName: string; result: AnalysisResult }>
): string {
  const duration = signal.duration;
  const scores = leadResults.map(r => ({
    ...r,
    quality: evaluateSignalQuality(signal, r.leadIndex, r.result, duration),
  }));
  const bestScore = Math.max(...scores.map(s => s.quality.total), 0);

  const headers = [
    '导联', '心率(bpm)', 'R波数', 'SDNN(ms)', 'RMSSD(ms)', 'LF/HF',
    'QRS(ms)', 'QTc(ms)', '总体心律', '置信度',
    '质量总分', '质量等级',
    'R波检出分', '稳定性分', '噪声评分', '漏检风险分',
    '是否推荐', '推荐理由(分号分隔)', '风险提示(分号分隔)',
  ];
  const rows = scores.map(({ leadIndex, leadName, result, quality }) => [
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
    quality.total,
    scoreBadge(quality.total),
    quality.rPeakCount,
    quality.rPeakStability,
    quality.noiseLevel,
    quality.missedBeatRisk,
    quality.total === bestScore && quality.total >= 60 ? '是' : '否',
    csvEscape(quality.reasons.join('; ')),
    csvEscape(quality.warnings.join('; ')),
  ]);
  return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
}

export interface FileQCResult {
  fileName: string;
  status: 'completed' | 'error' | 'pending';
  error?: string;
  qualityScore?: number;
  qualityLevel?: string;
  lowQualityLeadCount: number;
  recommendedLead: string;
  recommendedLeadIndex: number;
  includeInStudy: boolean;
  includeReason: string;
  warnings: string[];
}

export function evaluateFileQC(
  batchItem: { fileName: string; status: string; result?: AnalysisResult | null; error?: string },
  signal?: ECGSignal | null
): FileQCResult {
  if (batchItem.status === 'error' || batchItem.error) {
    return {
      fileName: batchItem.fileName,
      status: 'error',
      error: batchItem.error,
      lowQualityLeadCount: 0,
      recommendedLead: '',
      recommendedLeadIndex: -1,
      includeInStudy: false,
      includeReason: '分析失败: ' + (batchItem.error || '未知错误'),
      warnings: [batchItem.error || '未知错误'],
    };
  }

  const result = batchItem.result;
  if (!result) {
    return {
      fileName: batchItem.fileName,
      status: 'pending',
      lowQualityLeadCount: 0,
      recommendedLead: '',
      recommendedLeadIndex: -1,
      includeInStudy: false,
      includeReason: '未完成分析',
      warnings: ['待分析'],
    };
  }

  let quality: SignalQualityScore | null = null;
  let lowQualityCount = 0;
  let bestLeadIdx = 0;
  let bestLeadName = 'I';
  let bestScore = -1;

  if (signal && signal.leads.length > 0) {
    for (let i = 0; i < signal.leads.length; i++) {
      const sig: SignalQualityScore = evaluateSignalQuality(signal, i, result, signal.duration);
      if (sig.total < 60) lowQualityCount++;
      if (sig.total > bestScore) {
        bestScore = sig.total;
        bestLeadIdx = i;
        bestLeadName = signal.leads[i].name;
      }
    }
    quality = evaluateSignalQuality(signal, 0, result, signal.duration);
  } else {
    quality = {
      total: detectAnomalies(result).includes('无明显异常') ? 80 : 50,
      rPeakCount: 80,
      rPeakStability: 80,
      noiseLevel: 80,
      missedBeatRisk: 80,
      reasons: [],
      warnings: [],
    };
    bestLeadName = 'I';
  }

  let includeInStudy = quality.total >= 55;
  let includeReason = '';
  const reasons: string[] = [];
  const warnings: string[] = [...quality.warnings];

  if (includeInStudy) {
    reasons.push(`主导联质量${scoreBadge(quality.total)}(${quality.total}分)`);
    if (bestLeadIdx >= 0) reasons.push(`推荐导联: ${bestLeadName}`);
  } else {
    warnings.push('整体信号质量差');
  }

  if (quality.total < 40) {
    includeReason = '不建议纳入(信号质量过差';
    includeInStudy = false;
  } else if (quality.total < 55) {
    includeReason = '谨慎纳入，建议人工复核';
  } else if (quality.total >= 70) {
    includeReason = '建议纳入';
  } else {
    includeReason = '建议纳入';
  }

  return {
    fileName: batchItem.fileName,
    status: 'completed',
    qualityScore: quality.total,
    qualityLevel: scoreBadge(quality.total),
    lowQualityLeadCount: lowQualityCount,
    recommendedLead: bestLeadName,
    recommendedLeadIndex: bestLeadIdx,
    includeInStudy,
    includeReason,
    warnings,
  };
}

export function exportDatasetQCReport(
  items: Array<{
    fileName: string; status: string; result?: AnalysisResult | null; error?: string; signal?: ECGSignal | null }>,
  signals: Map<string, ECGSignal>
): string {
  const lines: string[] = [];
  const qcResults = items.map(item => {
    const sig = signals.get(item.fileName);
    return evaluateFileQC(item, sig || item.signal || null);
  });

  const passed = qcResults.filter(q => q.includeInStudy).length;
  const failed = qcResults.filter(q => q.status === 'error').length;
  const total = qcResults.length;
  const passRate = total > 0 ? ((passed / total) * 100) : 0;

  lines.push('=== 数据集质控总览 ===');
  lines.push('');
  lines.push('总文件数,' + total);
  lines.push('分析成功,' + (total - failed));
  lines.push('分析失败,' + failed);
  lines.push('建议纳入研究,' + passed);
  lines.push('纳入通过率,' + passRate.toFixed(1) + '%');
  lines.push('');

  lines.push('=== 各文件质控明细 ===');
  lines.push([
    '文件名', '处理状态', '质量评分', '质量等级', '低质量导联数', '推荐导联', '是否建议纳入', '纳入建议', '风险提示',
  ].join(','));

  qcResults.forEach(q => {
    lines.push([
      csvEscape(q.fileName),
      q.status,
      q.qualityScore ?? '',
      csvEscape(q.qualityLevel ?? ''),
      q.lowQualityLeadCount,
      csvEscape(q.recommendedLead),
      q.includeInStudy ? '是' : '否',
      csvEscape(q.includeReason),
      csvEscape(q.warnings.join('; ')),
    ].join(','));
  });

  return lines.join('\n');
}

export interface AnnotationFile {
  formatVersion: '1.0';
  originalFileName: string;
  originalFileChecksum?: string;
  exportedAt: string;
  exportedBy: 'ecg-analyzer-pro';
  sampleRate: number;
  leadName: string;
  leadIndex: number;
  rPeakCount: number;
  segments: Array<{
    startIndex: number;
    endIndex: number;
    type: RhythmType;
    label?: string;
    startSample: number;
    endSample: number;
    startTimeSec: number;
    endTimeSec: number;
  }>;
}

export function exportAnnotations(
  signal: ECGSignal,
  segments: RhythmSegment[],
  result: AnalysisResult,
  leadIndex: number = 0
): string {
  const rPeaks = result.rPeaks;
  const sr = signal.sampleRate;
  const leadName = signal.leads[leadIndex]?.name || 'Unknown';

  const annotationFile: AnnotationFile = {
    formatVersion: '1.0',
    originalFileName: signal.fileName,
    exportedAt: new Date().toISOString(),
    exportedBy: 'ecg-analyzer-pro',
    sampleRate: sr,
    leadName,
    leadIndex,
    rPeakCount: rPeaks.length,
    segments: segments.map(seg => {
      const t = getSegmentTimeRange(seg, rPeaks, sr);
      return {
        startIndex: seg.startIndex,
        endIndex: seg.endIndex,
        type: seg.type,
        label: seg.label,
        startSample: t.startSample,
        endSample: t.endSample,
        startTimeSec: t.startSec,
        endTimeSec: t.endSec,
      };
    }),
  };

  return JSON.stringify(annotationFile, null, 2);
}

export function importAnnotations(jsonText: string): {
  segments: RhythmSegment[];
  metadata: Omit<AnnotationFile, 'segments'>;
} {
  let data: AnnotationFile;
  try {
    data = JSON.parse(jsonText);
  } catch (e) {
    throw new Error('标注文件格式错误，无法解析JSON');
  }

  if (data.exportedBy !== 'ecg-analyzer-pro' || !data.formatVersion) {
    throw new Error('不是有效的ECG分析器标注文件');
  }

  if (data.formatVersion !== '1.0') {
    throw new Error(`不支持的标注文件版本: ${data.formatVersion}`);
  }

  if (!Array.isArray(data.segments)) {
    throw new Error('标注文件缺少segments字段');
  }

  const segments: RhythmSegment[] = data.segments.map(s => ({
    startIndex: s.startIndex,
    endIndex: s.endIndex,
    type: s.type,
    label: s.label,
  }));

  const { segments: _, ...metadata } = data;
  return { segments, metadata };
}
