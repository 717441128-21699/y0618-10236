import { useState } from 'react';
import { useECGStore } from '@/store/useECGStore';
import { getRhythmLabel, getRhythmColor } from '@/utils/signal/rhythmClassifier';
import { Table, Edit2, Check, X, Plus, Trash2, Clock } from 'lucide-react';
import type { RhythmSegment, RhythmType } from '@/types/ecg';

const RHYTHM_OPTIONS: RhythmType[] = ['normal', 'tachycardia', 'bradycardia', 'irregular'];

function formatTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(2);
  return `${m}:${s.padStart(5, '0')}`;
}

export default function AnnotationTable() {
  const { annotations, updateAnnotations, currentResult, currentSignal } = useECGStore();
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editValue, setEditValue] = useState<RhythmType>('normal');

  const handleStartEdit = (idx: number, type: RhythmType) => {
    setEditingIdx(idx);
    setEditValue(type);
  };

  const handleSave = (idx: number) => {
    const newAnnotations = [...annotations];
    newAnnotations[idx] = { ...newAnnotations[idx], type: editValue };
    updateAnnotations(newAnnotations);
    setEditingIdx(null);
  };

  const handleDelete = (idx: number) => {
    const newAnnotations = annotations.filter((_, i) => i !== idx);
    updateAnnotations(newAnnotations);
  };

  const handleAdd = () => {
    const lastEnd = annotations.length > 0 ? annotations[annotations.length - 1].endIndex + 1 : 0;
    const rrLen = currentResult?.rrIntervals.length || 0;
    const newSeg: RhythmSegment = {
      startIndex: lastEnd,
      endIndex: Math.min(lastEnd + 10, Math.max(lastEnd, rrLen - 1)),
      type: 'normal',
    };
    updateAnnotations([...annotations, newSeg]);
  };

  const rrCount = currentResult?.rrIntervals.length || 0;
  const rPeaks = currentResult?.rPeaks || [];
  const sr = currentSignal?.sampleRate || 250;

  const getTimeRange = (seg: RhythmSegment): { startSec: number; endSec: number; startSample: number; endSample: number } => {
    const si = Math.max(0, Math.min(seg.startIndex, rPeaks.length - 1));
    const ei = Math.max(0, Math.min(seg.endIndex + 1, rPeaks.length - 1));
    const startSample = rPeaks[si] ?? 0;
    const endSample = rPeaks[ei] ?? rPeaks[rPeaks.length - 1] ?? 0;
    return {
      startSample,
      endSample,
      startSec: startSample / sr,
      endSec: endSample / sr,
    };
  };

  return (
    <div className="ecg-card p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
          <Table size={16} className="text-ecg-cyan" />
          节律标注
          <span className="text-xs text-slate-500 font-normal">({annotations.length}段 / {rrCount}个RR)</span>
        </h3>
        <button 
          onClick={handleAdd}
          className="flex items-center gap-1 text-xs px-2 py-1 rounded text-ecg-cyan hover:bg-ecg-cyan/10 transition"
        >
          <Plus size={14} /> 添加
        </button>
      </div>

      <div className="overflow-auto max-h-52 rounded-lg border border-ecg-border/30">
        <table className="w-full text-xs">
          <thead className="bg-ecg-bg/50 sticky top-0">
            <tr className="text-slate-400">
              <th className="text-left py-2 px-2">#</th>
              <th className="text-left py-2 px-2 flex items-center gap-1">
                <Clock size={11} /> 时间范围
              </th>
              <th className="text-left py-2 px-2">RR索引</th>
              <th className="text-left py-2 px-2">节律类型</th>
              <th className="text-right py-2 px-2">操作</th>
            </tr>
          </thead>
          <tbody>
            {annotations.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center py-6 text-slate-500">
                  暂无标注数据
                </td>
              </tr>
            )}
            {annotations.map((seg, idx) => {
              const time = getTimeRange(seg);
              return (
                <tr key={idx} className="border-t border-ecg-border/30 hover:bg-ecg-bg/30">
                  <td className="py-2 px-2 text-slate-400 font-mono">{idx + 1}</td>
                  <td className="py-2 px-2 font-mono">
                    <div className="text-slate-300 text-[11px]">
                      {formatTime(time.startSec)} → {formatTime(time.endSec)}
                    </div>
                    <div className="text-[9px] text-slate-600">样本 {time.startSample}-{time.endSample}</div>
                  </td>
                  <td className="py-2 px-2 font-mono text-[10px] text-slate-500">
                    [{seg.startIndex}-{seg.endIndex}]
                  </td>
                  <td className="py-2 px-2">
                    {editingIdx === idx ? (
                      <select
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value as RhythmType)}
                        className="bg-ecg-bg border border-ecg-cyan rounded px-2 py-1 text-xs"
                      >
                        {RHYTHM_OPTIONS.map(opt => (
                          <option key={opt} value={opt}>{getRhythmLabel(opt)}</option>
                        ))}
                      </select>
                    ) : (
                      <span 
                        className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium"
                        style={{ 
                          backgroundColor: getRhythmColor(seg.type) + '22', 
                          color: getRhythmColor(seg.type) 
                        }}
                      >
                        {getRhythmLabel(seg.type)}
                        {seg.label && ` · ${seg.label}`}
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-2 text-right">
                    {editingIdx === idx ? (
                      <div className="flex justify-end gap-1">
                        <button 
                          onClick={() => handleSave(idx)}
                          className="p-1 rounded hover:bg-emerald-500/20 text-emerald-400"
                        >
                          <Check size={14} />
                        </button>
                        <button 
                          onClick={() => setEditingIdx(null)}
                          className="p-1 rounded hover:bg-slate-600/30 text-slate-400"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      <div className="flex justify-end gap-1">
                        <button 
                          onClick={() => handleStartEdit(idx, seg.type)}
                          className="p-1 rounded hover:bg-ecg-cyan/20 text-ecg-cyan"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button 
                          onClick={() => handleDelete(idx)}
                          className="p-1 rounded hover:bg-rose-500/20 text-rose-400"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
