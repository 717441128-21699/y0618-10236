import { panTompkinsDetect } from './panTompkins';
import { computeHRVTimeDomain, computeHRVFrequencyDomain } from './hrvAnalysis';
import { classifyRhythm } from './rhythmClassifier';
import { buildQrsTemplate, measureWaveforms } from './waveformMeasure';
import { mean } from '../math/statistics';
import type { ECGSignal, AnalysisResult } from '@/types/ecg';

export function analyzeSignal(signal: ECGSignal, leadIndex: number = 0): AnalysisResult {
  const lead = signal.leads[leadIndex];
  if (!lead) throw new Error('无效的导联索引');

  const rPeaks = panTompkinsDetect(lead.samples, signal.sampleRate);

  const rrIntervals: number[] = [];
  for (let i = 1; i < rPeaks.length; i++) {
    rrIntervals.push(((rPeaks[i] - rPeaks[i - 1]) / signal.sampleRate) * 1000);
  }

  const heartRate = rrIntervals.length > 0 ? 60000 / mean(rrIntervals) : 0;

  const hrvTimeDomain = computeHRVTimeDomain(rrIntervals);
  const hrvFrequencyDomain = computeHRVFrequencyDomain(rrIntervals);
  const rhythmClassification = classifyRhythm(heartRate, rrIntervals, hrvTimeDomain);

  const { template } = buildQrsTemplate(lead.samples, rPeaks, signal.sampleRate);
  const waveformMeasurements = measureWaveforms(template, signal.sampleRate);

  return {
    signalId: signal.id,
    rPeaks,
    rrIntervals,
    heartRate,
    hrvTimeDomain,
    hrvFrequencyDomain,
    rhythmClassification,
    waveformMeasurements,
  };
}
