export function bandpassFilter(signal: Float32Array, sampleRate: number, lowCut: number, highCut: number, order: number = 2): Float32Array {
  const output = new Float32Array(signal.length);
  
  const dt = 1 / sampleRate;
  const rcLow = 1 / (2 * Math.PI * lowCut);
  const rcHigh = 1 / (2 * Math.PI * highCut);
  
  const alphaLow = dt / (rcLow + dt);
  const alphaHigh = rcHigh / (rcHigh + dt);
  
  let hpPrev = 0;
  let hpPrevInput = 0;
  let lpPrev = 0;
  
  for (let pass = 0; pass < order; pass++) {
    const src = pass === 0 ? signal : output;
    for (let i = 0; i < src.length; i++) {
      const hp = alphaHigh * (hpPrev + src[i] - hpPrevInput);
      hpPrevInput = src[i];
      hpPrev = hp;
      
      const lp = lpPrev + alphaLow * (hp - lpPrev);
      lpPrev = lp;
      output[i] = lp;
    }
    hpPrev = 0;
    hpPrevInput = 0;
    lpPrev = 0;
  }
  
  return output;
}

export function lowpassFilter(signal: Float32Array, sampleRate: number, cutoff: number, order: number = 2): Float32Array {
  const output = new Float32Array(signal.length);
  const dt = 1 / sampleRate;
  const rc = 1 / (2 * Math.PI * cutoff);
  const alpha = dt / (rc + dt);
  
  for (let pass = 0; pass < order; pass++) {
    const src = pass === 0 ? signal : output;
    let prev = src[0];
    for (let i = 0; i < src.length; i++) {
      prev = prev + alpha * (src[i] - prev);
      output[i] = prev;
    }
  }
  
  return output;
}

export function highpassFilter(signal: Float32Array, sampleRate: number, cutoff: number, order: number = 2): Float32Array {
  const output = new Float32Array(signal.length);
  const dt = 1 / sampleRate;
  const rc = 1 / (2 * Math.PI * cutoff);
  const alpha = rc / (rc + dt);
  
  for (let pass = 0; pass < order; pass++) {
    const src = pass === 0 ? signal : output;
    let prev = 0;
    let prevInput = src[0];
    for (let i = 0; i < src.length; i++) {
      prev = alpha * (prev + src[i] - prevInput);
      prevInput = src[i];
      output[i] = prev;
    }
  }
  
  return output;
}

export function derivative(signal: Float32Array): Float32Array {
  const output = new Float32Array(signal.length);
  for (let i = 2; i < signal.length - 2; i++) {
    output[i] = (-signal[i - 2] - 2 * signal[i - 1] + 2 * signal[i + 1] + signal[i + 2]) / 8;
  }
  return output;
}

export function square(signal: Float32Array): Float32Array {
  const output = new Float32Array(signal.length);
  for (let i = 0; i < signal.length; i++) {
    output[i] = signal[i] * signal[i];
  }
  return output;
}

export function movingWindowIntegrate(signal: Float32Array, windowSize: number): Float32Array {
  const output = new Float32Array(signal.length);
  let sum = 0;
  for (let i = 0; i < windowSize; i++) {
    sum += signal[i];
  }
  for (let i = windowSize; i < signal.length; i++) {
    output[i] = sum / windowSize;
    sum += signal[i] - signal[i - windowSize];
  }
  return output;
}
