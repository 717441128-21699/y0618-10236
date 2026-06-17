import type { ECGSignal, LeadData } from '@/types/ecg';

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

export function exportSummaryCSV(results: Array<{ fileName: string; result: any }>): string {
  const headers = [
    '文件名', '心率(bpm)', '平均RR(ms)', 'SDNN(ms)', 'RMSSD(ms)', 'pNN50(%)',
    '总功率(ms²)', 'LF(ms²)', 'HF(ms²)', 'LF/HF',
    'PR间期(ms)', 'QRS时限(ms)', 'QT间期(ms)', 'QTc(ms)',
    '心律类型', '置信度',
  ];
  
  const rows = results.map(({ fileName, result }) => [
    fileName,
    result.heartRate.toFixed(1),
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
    result.rhythmClassification.type,
    result.rhythmClassification.confidence.toFixed(2),
  ]);
  
  return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
}
