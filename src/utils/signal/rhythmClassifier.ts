import type { RhythmResult, RhythmType, RhythmSegment, HRVTimeDomain } from '@/types/ecg';

export function classifyRhythm(
  heartRate: number,
  rrIntervals: number[],
  hrv: HRVTimeDomain
): RhythmResult {
  if (rrIntervals.length < 5) {
    return {
      type: 'normal',
      confidence: 0.5,
      segments: [{ startIndex: 0, endIndex: Math.max(0, rrIntervals.length - 1), type: 'normal' }],
    };
  }

  let overallType: RhythmType = 'normal';
  let confidence = 0.8;

  const { sdnn, pnn50 } = hrv;

  if (heartRate > 100) {
    overallType = 'tachycardia';
    confidence = 0.9;
  } else if (heartRate < 60) {
    overallType = 'bradycardia';
    confidence = 0.9;
  } else if (sdnn > 200 || pnn50 > 30) {
    overallType = 'irregular';
    confidence = 0.75;
  }

  const segments: RhythmSegment[] = [];
  const windowSize = Math.min(30, Math.floor(rrIntervals.length / 3));
  const step = Math.max(1, Math.floor(windowSize / 2));

  for (let start = 0; start < rrIntervals.length; start += step) {
    const end = Math.min(rrIntervals.length, start + windowSize);
    const subset = rrIntervals.slice(start, end);
    if (subset.length < 3) continue;

    const avgRR = subset.reduce((a, b) => a + b, 0) / subset.length;
    const hr = 60000 / avgRR;
    let diffsSum = 0;
    for (let i = 1; i < subset.length; i++) {
      diffsSum += Math.abs(subset[i] - subset[i - 1]);
    }
    const avgDiff = diffsSum / (subset.length - 1);

    let segType: RhythmType = 'normal';
    if (hr > 100) segType = 'tachycardia';
    else if (hr < 60) segType = 'bradycardia';
    else if (avgDiff > 150) segType = 'irregular';

    const lastSeg = segments[segments.length - 1];
    if (lastSeg && lastSeg.type === segType) {
      lastSeg.endIndex = end - 1;
    } else {
      segments.push({ startIndex: start, endIndex: end - 1, type: segType });
    }
  }

  if (segments.length === 0) {
    segments.push({ startIndex: 0, endIndex: rrIntervals.length - 1, type: overallType });
  }

  return { type: overallType, confidence, segments };
}

export function getRhythmLabel(type: RhythmType): string {
  const labels: Record<RhythmType, string> = {
    normal: '窦性心律',
    tachycardia: '窦性心动过速',
    bradycardia: '窦性心动过缓',
    irregular: '心律不齐',
  };
  return labels[type];
}

export function getRhythmColor(type: RhythmType): string {
  const colors: Record<RhythmType, string> = {
    normal: '#10B981',
    tachycardia: '#F59E0B',
    bradycardia: '#A855F7',
    irregular: '#EF4444',
  };
  return colors[type];
}
