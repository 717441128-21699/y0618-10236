import { bandpassFilter, derivative, square, movingWindowIntegrate } from './filters';

export function panTompkinsDetect(signal: Float32Array, sampleRate: number): number[] {
  const filtered = bandpassFilter(signal, sampleRate, 5, 15, 2);
  const differentiated = derivative(filtered);
  const squared = square(differentiated);
  const windowSize = Math.floor(0.15 * sampleRate);
  const integrated = movingWindowIntegrate(squared, windowSize);
  
  const rPeaks: number[] = [];
  const refractoryPeriod = Math.floor(0.2 * sampleRate);
  let spki = 0;
  let npki = 0;
  let threshold1 = 0;
  let threshold2 = 0;
  
  for (let i = 0; i < Math.floor(2 * sampleRate) && i < integrated.length; i++) {
    if (integrated[i] > spki) spki = integrated[i];
  }
  npki = spki * 0.1;
  threshold1 = npki + 0.25 * (spki - npki);
  threshold2 = 0.5 * threshold1;
  
  let lastPeak = -refractoryPeriod;
  let searchBackStart = 0;
  
  for (let i = 1; i < integrated.length - 1; i++) {
    if (integrated[i] > integrated[i - 1] && integrated[i] > integrated[i + 1]) {
      if (i - lastPeak > refractoryPeriod) {
        if (integrated[i] > threshold1) {
          let finePeak = i;
          const searchStart = Math.max(0, i - Math.floor(0.075 * sampleRate));
          const searchEnd = Math.min(signal.length - 1, i + Math.floor(0.075 * sampleRate));
          let maxVal = signal[finePeak];
          for (let j = searchStart; j <= searchEnd; j++) {
            if (Math.abs(signal[j]) > Math.abs(maxVal)) {
              maxVal = signal[j];
              finePeak = j;
            }
          }
          rPeaks.push(finePeak);
          spki = 0.125 * integrated[i] + 0.875 * spki;
          lastPeak = finePeak;
          searchBackStart = i;
        } else {
          if (integrated[i] > threshold2) {
            const rrRecent = rPeaks.length >= 8 
              ? (rPeaks[rPeaks.length - 1] - rPeaks[rPeaks.length - 8]) / 7 
              : 0;
            if (rrRecent > 0 && (i - lastPeak) > 1.66 * rrRecent) {
              let searchMax = 0;
              let searchMaxIdx = searchBackStart;
              for (let j = searchBackStart; j < i; j++) {
                if (integrated[j] > searchMax) {
                  searchMax = integrated[j];
                  searchMaxIdx = j;
                }
              }
              if (searchMax > threshold2) {
                let finePeak = searchMaxIdx;
                const searchStart = Math.max(0, searchMaxIdx - Math.floor(0.075 * sampleRate));
                const searchEnd = Math.min(signal.length - 1, searchMaxIdx + Math.floor(0.075 * sampleRate));
                let maxVal = signal[finePeak];
                for (let j = searchStart; j <= searchEnd; j++) {
                  if (Math.abs(signal[j]) > Math.abs(maxVal)) {
                    maxVal = signal[j];
                    finePeak = j;
                  }
                }
                rPeaks.push(finePeak);
                spki = 0.25 * integrated[searchMaxIdx] + 0.75 * spki;
                lastPeak = finePeak;
              }
            }
          }
          npki = 0.125 * integrated[i] + 0.875 * npki;
        }
      }
      threshold1 = npki + 0.25 * (spki - npki);
      threshold2 = 0.5 * threshold1;
    }
  }
  
  return rPeaks.sort((a, b) => a - b);
}
