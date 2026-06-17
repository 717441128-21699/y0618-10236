export type RhythmType = 'normal' | 'tachycardia' | 'bradycardia' | 'irregular';

export interface LeadData {
  name: string;
  samples: Float32Array;
}

export interface ECGSignal {
  id: string;
  fileName: string;
  sampleRate: number;
  duration: number;
  leads: LeadData[];
  createdAt: number;
}

export interface HRVTimeDomain {
  meanRR: number;
  sdnn: number;
  rmssd: number;
  pnn50: number;
  sdsd: number;
  medianRR: number;
}

export interface HRVFrequencyDomain {
  totalPower: number;
  vlf: number;
  lf: number;
  hf: number;
  lfHfRatio: number;
  lfNorm: number;
  hfNorm: number;
  frequencies: Float32Array;
  psd: Float32Array;
}

export interface RhythmSegment {
  startIndex: number;
  endIndex: number;
  type: RhythmType;
  label?: string;
}

export interface RhythmResult {
  type: RhythmType;
  confidence: number;
  segments: RhythmSegment[];
}

export interface WaveformMeasurements {
  prInterval: number;
  qrsDuration: number;
  qtInterval: number;
  qtc: number;
  avgQrsTemplate: Float32Array;
  pWavePeak: number;
  tWaveEnd: number;
  qrsOnset: number;
  qrsOffset: number;
}

export interface AnalysisResult {
  signalId: string;
  rPeaks: number[];
  rrIntervals: number[];
  heartRate: number;
  hrvTimeDomain: HRVTimeDomain;
  hrvFrequencyDomain: HRVFrequencyDomain;
  rhythmClassification: RhythmResult;
  waveformMeasurements: WaveformMeasurements;
}

export interface BatchFileResult {
  id: string;
  fileName: string;
  status: 'pending' | 'processing' | 'completed' | 'error';
  progress: number;
  error?: string;
  result?: AnalysisResult;
}

export type ViewRange = {
  startSample: number;
  endSample: number;
};
