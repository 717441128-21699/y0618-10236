export function mean(arr: number[] | Float32Array): number {
  if (arr.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < arr.length; i++) {
    sum += arr[i];
  }
  return sum / arr.length;
}

export function std(arr: number[] | Float32Array, m?: number): number {
  if (arr.length === 0) return 0;
  const mu = m ?? mean(arr);
  let sum = 0;
  for (let i = 0; i < arr.length; i++) {
    const d = arr[i] - mu;
    sum += d * d;
  }
  return Math.sqrt(sum / arr.length);
}

export function median(arr: number[] | Float32Array): number {
  if (arr.length === 0) return 0;
  const sorted = Array.from(arr).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function min(arr: number[] | Float32Array): number {
  let m = Infinity;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] < m) m = arr[i];
  }
  return m;
}

export function max(arr: number[] | Float32Array): number {
  let m = -Infinity;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] > m) m = arr[i];
  }
  return m;
}

export function percentile(arr: number[] | Float32Array, p: number): number {
  if (arr.length === 0) return 0;
  const sorted = Array.from(arr).sort((a, b) => a - b);
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function histogram(data: number[] | Float32Array, bins: number): { edges: number[]; counts: number[] } {
  if (data.length === 0) return { edges: [], counts: [] };
  const dmin = min(data);
  const dmax = max(data);
  const width = (dmax - dmin) / bins;
  const edges: number[] = [];
  const counts: number[] = new Array(bins).fill(0);
  for (let i = 0; i <= bins; i++) {
    edges.push(dmin + i * width);
  }
  for (let i = 0; i < data.length; i++) {
    let bin = Math.floor((data[i] - dmin) / width);
    if (bin >= bins) bin = bins - 1;
    if (bin < 0) bin = 0;
    counts[bin]++;
  }
  return { edges, counts };
}
