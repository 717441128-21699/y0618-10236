import type { ECGSignal } from '@/types/ecg';

export function generateSyntheticECG(
  durationSec: number = 30,
  sampleRate: number = 250,
  heartRate: number = 75,
  noiseLevel: number = 0.02,
  numLeads: number = 1
): ECGSignal {
  const totalSamples = durationSec * sampleRate;
  const rrSamples = (60 / heartRate) * sampleRate;
  const leads: ECGSignal['leads'] = [];

  const leadNames = ['II', 'I', 'V1', 'V2', 'V5', 'III', 'aVR', 'aVL', 'aVF', 'V3', 'V4', 'V6'];

  for (let l = 0; l < numLeads; l++) {
    const samples = new Float32Array(totalSamples);
    const amplitude = 1 + l * 0.1;

    for (let t = 0; t < totalSamples; t++) {
      let phase = ((t % rrSamples) / rrSamples) * 2 * Math.PI;
      let value = 0;

      value += -0.1 * amplitude * Math.exp(-Math.pow((phase - 0.8) / 0.15, 2));
      value += 0.15 * amplitude * Math.exp(-Math.pow((phase - 1.3) / 0.08, 2));
      value += -0.3 * amplitude * Math.exp(-Math.pow((phase - 1.55) / 0.04, 2));
      value += 1.2 * amplitude * Math.exp(-Math.pow((phase - 1.65) / 0.05, 2));
      value += -0.25 * amplitude * Math.exp(-Math.pow((phase - 1.8) / 0.06, 2));
      value += 0.3 * amplitude * Math.exp(-Math.pow((phase - 2.6) / 0.25, 2));
      value += -0.05 * amplitude * Math.exp(-Math.pow((phase - 3.8) / 0.15, 2));

      const hrVariation = 0.03 * Math.sin(2 * Math.PI * 0.1 * t / sampleRate);
      value += hrVariation * amplitude;

      samples[t] = value;
    }

    for (let t = 0; t < totalSamples; t++) {
      samples[t] += (Math.random() - 0.5) * noiseLevel;
    }

    for (let t = 0; t < totalSamples; t++) {
      samples[t] += 0.015 * Math.sin(2 * Math.PI * 50 * t / sampleRate);
    }

    leads.push({ name: leadNames[l % leadNames.length], samples });
  }

  return {
    id: 'synth-' + Date.now(),
    fileName: `合成ECG_${heartRate}bpm_${durationSec}s_${sampleRate}Hz.csv`,
    sampleRate,
    duration: durationSec,
    leads,
    createdAt: Date.now(),
  };
}

export function generateIrregularECG(
  durationSec: number = 30,
  sampleRate: number = 250,
  numLeads: number = 1
): ECGSignal {
  const totalSamples = durationSec * sampleRate;
  const leads: ECGSignal['leads'] = [];
  const leadNames = ['II', 'I', 'V1', 'V2', 'V5'];

  const rPeakTimes: number[] = [];
  let t = 1;
  while (t < durationSec) {
    const beatInterval = 0.5 + Math.random() * 0.6;
    rPeakTimes.push(t);
    t += beatInterval;
  }

  for (let l = 0; l < numLeads; l++) {
    const samples = new Float32Array(totalSamples);
    const amplitude = 1 + l * 0.1;

    for (let i = 0; i < totalSamples; i++) {
      let value = 0;
      const time = i / sampleRate;

      for (const rTime of rPeakTimes) {
        const relTime = time - rTime;

        if (relTime > -0.5 && relTime < 0.8) {
          const phase = (relTime + 0.2) * 2 * Math.PI;
          value += -0.1 * amplitude * Math.exp(-Math.pow((relTime + 0.12) / 0.03, 2));
          value += -0.3 * amplitude * Math.exp(-Math.pow((relTime - 0.01) / 0.015, 2));
          value += 1.2 * amplitude * Math.exp(-Math.pow((relTime - 0.03) / 0.018, 2));
          value += -0.25 * amplitude * Math.exp(-Math.pow((relTime - 0.07) / 0.02, 2));
          value += 0.3 * amplitude * Math.exp(-Math.pow((relTime - 0.25) / 0.08, 2));
        }
      }

      value += (Math.random() - 0.5) * 0.03;
      samples[i] = value;
    }

    leads.push({ name: leadNames[l % leadNames.length], samples });
  }

  return {
    id: 'synth-irr-' + Date.now(),
    fileName: `合成心律不齐_${durationSec}s.csv`,
    sampleRate,
    duration: durationSec,
    leads,
    createdAt: Date.now(),
  };
}
