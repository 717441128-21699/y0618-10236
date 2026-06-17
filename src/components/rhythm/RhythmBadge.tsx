import { useECGStore } from '@/store/useECGStore';
import { getRhythmLabel, getRhythmColor } from '@/utils/signal/rhythmClassifier';
import { Heart, AlertTriangle, Activity } from 'lucide-react';
import type { RhythmType } from '@/types/ecg';

export default function RhythmBadge() {
  const { currentResult, isAnalyzing } = useECGStore();
  const rhythm = currentResult?.rhythmClassification;

  if (isAnalyzing || !rhythm) {
    return (
      <div className="ecg-card p-4">
        <div className="animate-pulse">
          <div className="h-5 w-32 bg-ecg-border rounded mb-2" />
          <div className="h-3 w-48 bg-ecg-border/50 rounded" />
        </div>
      </div>
    );
  }

  const iconMap: Record<RhythmType, React.ReactNode> = {
    normal: <Heart size={18} />,
    tachycardia: <AlertTriangle size={18} />,
    bradycardia: <Activity size={18} />,
    irregular: <AlertTriangle size={18} />,
  };

  const color = getRhythmColor(rhythm.type);

  return (
    <div className="ecg-card p-4 border-l-4" style={{ borderLeftColor: color }}>
      <div className="flex items-start justify-between">
        <div>
          <div className="text-xs text-slate-400 mb-1">心律分类结果</div>
          <div className="flex items-center gap-2">
            <span 
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-semibold"
              style={{ backgroundColor: color + '22', color }}
            >
              {iconMap[rhythm.type]}
              {getRhythmLabel(rhythm.type)}
            </span>
            <span className="text-xs text-slate-400 font-mono">
              置信度 {(rhythm.confidence * 100).toFixed(0)}%
            </span>
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs text-slate-400">心搏数</div>
          <div className="text-xl font-bold font-mono text-slate-100">
            {currentResult?.rPeaks.length || 0}
          </div>
        </div>
      </div>

      {rhythm.segments.length > 1 && (
        <div className="mt-3 pt-3 border-t border-ecg-border/50">
          <div className="text-xs text-slate-400 mb-2">节律分段</div>
          <div className="flex flex-wrap gap-1">
            {rhythm.segments.slice(0, 8).map((seg, i) => (
              <span 
                key={i}
                className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium"
                style={{ backgroundColor: getRhythmColor(seg.type) + '22', color: getRhythmColor(seg.type) }}
              >
                {getRhythmLabel(seg.type)} [{seg.startIndex}-{seg.endIndex}]
              </span>
            ))}
            {rhythm.segments.length > 8 && (
              <span className="text-[10px] text-slate-500 py-0.5 px-1">
                +{rhythm.segments.length - 8} 更多
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
