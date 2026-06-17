import { mean, std } from '../math/statistics';
import { computePSD } from '../math/fft';
import type { HRVTimeDomain, HRVFrequencyDomain } from '@/types/ecg';

export function computeHRVTimeDomain(rrIntervals: number[]): HRVTimeDomain {
  if (rrIntervals.length < 2) {
    return {
      meanRR: 0,
      sdnn: 0,
      rmssd: 0,
      pnn50: 0,
      sdsd: 0,
      medianRR: 0,
    };
  }
  
  const meanRR = mean(rrIntervals);
  const sdnn = std(rrIntervals, meanRR);
  
  const diffs: number[] = [];
  for (let i = 1; i < rrIntervals.length; i++) {
    diffs.push(rrIntervals[i] - rrIntervals[i - 1]);
  }
  
  const squaredDiffs = diffs.map(d => d * d);
  const rmssd = Math.sqrt(mean(squaredDiffs));
  
  let nn50 = 0;
  for (let i = 0; i < diffs.length; i++) {
    if (Math.abs(diffs[i]) > 50) nn50++;
  }
  const pnn50 = diffs.length > 0 ? (nn50 / diffs.length) * 100 : 0;
  const sdsd = diffs.length > 0 ? std(diffs) : 0;
  
  const sorted = [...rrIntervals].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const medianRR = sorted.length % 2 !== 0 
    ? sorted[mid] 
    : (sorted[mid - 1] + sorted[mid]) / 2;
  
  return { meanRR, sdnn, rmssd, pnn50, sdsd, medianRR };
}

export function computeHRVFrequencyDomain(rrIntervals: number[]): HRVFrequencyDomain {
  if (rrIntervals.length < 4) {
    return {
      totalPower: 0,
      vlf: 0,
      lf: 0,
      hf: 0,
      lfHfRatio: 0,
      lfNorm: 0,
      hfNorm: 0,
      frequencies: new Float32Array(),
      psd: new Float32Array(),
    };
  }
  
  const times: number[] = [0];
  for (let i = 1; i < rrIntervals.length; i++) {
    times.push(times[i - 1] + rrIntervals[i - 1] / 1000);
  }
  
  const totalDuration = times[times.length - 1];
  if (totalDuration < 10) {
    return {
      totalPower: 0,
      vlf: 0,
      lf: 0,
      hf: 0,
      lfHfRatio: 0,
      lfNorm: 0,
      hfNorm: 0,
      frequencies: new Float32Array(),
      psd: new Float32Array(),
    };
  }
  
  const fs = 4;
  const dt = 1 / fs;
  const duration = times[times.length - 1];
  const nSamples = Math.floor(duration * fs);
  
  const interpolated = new Float32Array(nSamples);
  for (let i = 0; i < nSamples; i++) {
    const t = i * dt;
    let idx = 0;
    while (idx < times.length - 1 && times[idx + 1] < t) idx++;
    if (idx >= times.length - 1) {
      interpolated[i] = rrIntervals[rrIntervals.length - 1];
    } else {
      const t0 = times[idx];
      const t1 = times[idx + 1];
      const alpha = (t - t0) / (t1 - t0);
      interpolated[i] = rrIntervals[idx] + alpha * (rrIntervals[idx + 1] - rrIntervals[idx]);
    }
  }
  
  const meanVal = mean(interpolated);
  for (let i = 0; i < interpolated.length; i++) {
    interpolated[i] -= meanVal;
  }
  
  const { frequencies, psd } = computePSD(interpolated, fs);
  
  let vlf = 0, lf = 0, hf = 0;
  const freqStep = frequencies[1] - frequencies[0];
  
  for (let i = 0; i < frequencies.length; i++) {
    const f = frequencies[i];
    const power = psd[i] * 1000000;
    if (f >= 0.003 && f < 0.04) vlf += power * freqStep;
    else if (f >= 0.04 && f < 0.15) lf += power * freqStep;
    else if (f >= 0.15 && f < 0.4) hf += power * freqStep;
  }
  
  const totalPower = vlf + lf + hf;
  const lfHfRatio = hf > 0 ? lf / hf : 0;
  const denom = lf + hf;
  const lfNorm = denom > 0 ? (lf / denom) * 100 : 0;
  const hfNorm = denom > 0 ? (hf / denom) * 100 : 0;
  
  return { totalPower, vlf, lf, hf, lfHfRatio, lfNorm, hfNorm, frequencies, psd };
}
