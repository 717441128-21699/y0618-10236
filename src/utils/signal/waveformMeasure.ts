import { mean, min, max } from '../math/statistics';
import type { WaveformMeasurements } from '@/types/ecg';

export function buildQrsTemplate(
  signal: Float32Array,
  rPeaks: number[],
  sampleRate: number,
  preSamples: number = Math.floor(0.2 * sampleRate),
  postSamples: number = Math.floor(0.4 * sampleRate)
): { template: Float32Array; individualBeats: Float32Array[] } {
  const beats: Float32Array[] = [];
  const template = new Float32Array(preSamples + postSamples);

  for (const peak of rPeaks) {
    if (peak - preSamples < 0 || peak + postSamples >= signal.length) continue;
    const beat = new Float32Array(preSamples + postSamples);
    for (let i = 0; i < beat.length; i++) {
      beat[i] = signal[peak - preSamples + i];
    }
    beats.push(beat);
  }

  if (beats.length === 0) {
    return { template, individualBeats: [] };
  }

  const baseline = mean(beats[0].slice(0, Math.floor(0.05 * sampleRate)));
  for (let i = 0; i < template.length; i++) {
    let sum = 0;
    for (const beat of beats) {
      sum += beat[i] - baseline;
    }
    template[i] = sum / beats.length;
  }

  return { template, individualBeats: beats };
}

export function measureWaveforms(
  template: Float32Array,
  sampleRate: number,
  rPeakIdx: number = Math.floor(0.2 * sampleRate)
): WaveformMeasurements {
  let pWavePeak = rPeakIdx;
  let pMax = -Infinity;
  const pStart = Math.max(0, rPeakIdx - Math.floor(0.2 * sampleRate));
  const pEnd = rPeakIdx - Math.floor(0.04 * sampleRate);
  for (let i = pStart; i < pEnd; i++) {
    if (template[i] > pMax) {
      pMax = template[i];
      pWavePeak = i;
    }
  }

  let qrsOnset = rPeakIdx;
  const onsetSearchStart = rPeakIdx - Math.floor(0.08 * sampleRate);
  let minSlope = Infinity;
  for (let i = onsetSearchStart; i < rPeakIdx; i++) {
    const slope = template[i + 1] - template[i];
    if (slope < minSlope) {
      minSlope = slope;
      qrsOnset = i;
    }
  }

  let qrsOffset = rPeakIdx;
  const offsetSearchEnd = Math.min(template.length - 2, rPeakIdx + Math.floor(0.1 * sampleRate));
  let maxSlope = -Infinity;
  for (let i = rPeakIdx; i < offsetSearchEnd; i++) {
    const slope = template[i + 1] - template[i];
    if (slope > maxSlope) {
      maxSlope = slope;
      qrsOffset = i + 1;
    }
  }

  const tSearchStart = qrsOffset + Math.floor(0.04 * sampleRate);
  const tSearchEnd = Math.min(template.length - 1, rPeakIdx + Math.floor(0.35 * sampleRate));
  let tWavePeak = tSearchStart;
  let tMax = -Infinity;
  for (let i = tSearchStart; i < tSearchEnd; i++) {
    if (template[i] > tMax) {
      tMax = template[i];
      tWavePeak = i;
    }
  }

  let tWaveEnd = tWavePeak;
  const baseline = mean(template.slice(0, Math.floor(0.05 * sampleRate)));
  for (let i = tWavePeak; i < template.length; i++) {
    if (template[i] <= baseline + 0.05 * (tMax - baseline)) {
      tWaveEnd = i;
      break;
    }
    tWaveEnd = i;
  }

  const msPerSample = 1000 / sampleRate;
  const prInterval = (qrsOnset - pWavePeak + Math.floor(0.05 * sampleRate)) * msPerSample;
  const qrsDuration = (qrsOffset - qrsOnset) * msPerSample;
  const qtInterval = (tWaveEnd - qrsOnset) * msPerSample;
  const rrEstimate = 800;
  const qtc = qtInterval / Math.sqrt(rrEstimate / 1000);

  return {
    prInterval: Math.max(0, prInterval),
    qrsDuration: Math.max(0, qrsDuration),
    qtInterval: Math.max(0, qtInterval),
    qtc: Math.max(0, qtc),
    avgQrsTemplate: template,
    pWavePeak,
    tWaveEnd,
    qrsOnset,
    qrsOffset,
  };
}
