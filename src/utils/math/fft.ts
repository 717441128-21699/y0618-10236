export function fft(real: Float32Array, imag: Float32Array): void {
  const n = real.length;
  if (n === 0) return;
  const logN = Math.log2(n);
  if (!Number.isInteger(logN)) {
    return;
  }

  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) {
      j ^= bit;
    }
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
  }

  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const angle = -2 * Math.PI / size;
    const wRealStep = Math.cos(angle);
    const wImagStep = Math.sin(angle);

    for (let i = 0; i < n; i += size) {
      let wReal = 1;
      let wImag = 0;
      for (let k = 0; k < half; k++) {
        const tReal = wReal * real[i + k + half] - wImag * imag[i + k + half];
        const tImag = wReal * imag[i + k + half] + wImag * real[i + k + half];
        real[i + k + half] = real[i + k] - tReal;
        imag[i + k + half] = imag[i + k] - tImag;
        real[i + k] += tReal;
        imag[i + k] += tImag;
        const wRealNew = wReal * wRealStep - wImag * wImagStep;
        wImag = wReal * wImagStep + wImag * wRealStep;
        wReal = wRealNew;
      }
    }
  }
}

export function nextPowerOf2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

export function computePSD(signal: Float32Array, sampleRate: number): {
  frequencies: Float32Array;
  psd: Float32Array;
} {
  const n = nextPowerOf2(signal.length);
  const real = new Float32Array(n);
  const imag = new Float32Array(n);

  for (let i = 0; i < signal.length; i++) {
    const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (signal.length - 1));
    real[i] = signal[i] * w;
  }

  fft(real, imag);

  const halfN = Math.floor(n / 2);
  const frequencies = new Float32Array(halfN);
  const psd = new Float32Array(halfN);
  const freqStep = sampleRate / n;

  for (let i = 0; i < halfN; i++) {
    frequencies[i] = i * freqStep;
    const mag = Math.sqrt(real[i] * real[i] + imag[i] * imag[i]);
    psd[i] = (mag * mag) / (sampleRate * n);
  }

  return { frequencies, psd };
}
