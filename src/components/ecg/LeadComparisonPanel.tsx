import { useECGStore, LeadCompareResult } from '@/store/useECGStore';
import { getRhythmLabel, getRhythmColor } from '@/utils/signal/rhythmClassifier';
import { exportLeadComparisonCSV, evaluateSignalQuality, scoreColor, scoreBadge } from '@/utils/fileIO/parsers';
import type { ECGSignal, AnalysisResult } from '@/types/ecg';
import { X, Download, Layers, BarChart3, Gauge, Star, AlertTriangle, CheckCircle2 } from 'lucide-react';

export default function LeadComparisonPanel() {
  const { 
    currentSignal, leadCompareResults, isComparingLeads, 
    currentLeadIndex, setLead, showLeadComparison, toggleLeadComparison 
  } = useECGStore();

  if (!currentSignal || currentSignal.leads.length < 2 || !showLeadComparison) return null;

  const handleExportCSV = () => {
    if (!currentSignal || leadCompareResults.length === 0) return;
    const csv = exportLeadComparisonCSV(currentSignal, leadCompareResults);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = currentSignal.fileName.replace(/\.[^.]+$/, '') + '_lead_comparison.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const results = leadCompareResults;
  const maxRPeaks = Math.max(...results.map(r => r.result.rPeaks.length), 1);
  const duration = currentSignal.duration;

  const scores = results.map(r => ({
    ...r,
    quality: evaluateSignalQuality(currentSignal, r.leadIndex, r.result, duration),
  }));

  const bestQuality = scores.length > 0
    ? scores.reduce((a, b) => (a.quality.total >= b.quality.total ? a : b))
    : null;

  return (
    <div className="ecg-card p-4 overflow-hidden flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers size={16} className="text-ecg-cyan" />
          <h3 className="text-sm font-semibold text-slate-200">导联对比 · 信号质量评估</h3>
          {results.length > 0 && (
            <span className="text-[10px] text-slate-500">{results.length} 个导联</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleExportCSV}
            disabled={results.length === 0}
            className="flex items-center gap-1 px-2 py-1 rounded text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 transition disabled:opacity-50"
          >
            <Download size={12} />
            导出CSV
          </button>
          <button
            onClick={toggleLeadComparison}
            className="p-1 rounded text-slate-500 hover:bg-ecg-border hover:text-slate-200 transition"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {isComparingLeads ? (
        <div className="flex items-center justify-center py-8 text-xs text-slate-500">
          <div className="w-3 h-3 rounded-full border-2 border-ecg-cyan border-t-transparent animate-spin mr-2" />
          正在分析所有导联并评估信号质量...
        </div>
      ) : results.length === 0 ? (
        <div className="text-xs text-slate-500 py-4 text-center">请等待分析完成</div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-ecg-border/30">
            <table className="w-full text-[11px]">
              <thead className="bg-ecg-bg/80 text-slate-400">
                <tr>
                  <th className="py-2 px-2 text-left font-medium">导联</th>
                  <th className="py-2 px-2 text-center font-medium">
                    <Gauge size={11} className="inline mr-0.5" /> 质量评分
                  </th>
                  <th className="py-2 px-2 text-right font-medium">心率</th>
                  <th className="py-2 px-2 text-right font-medium">R波</th>
                  <th className="py-2 px-2 text-right font-medium">SDNN</th>
                  <th className="py-2 px-2 text-right font-medium">QRS</th>
                  <th className="py-2 px-2 text-right font-medium">QTc</th>
                  <th className="py-2 px-2 text-left font-medium">心律结论</th>
                  <th className="py-2 px-2 text-left font-medium">评估说明</th>
                </tr>
              </thead>
              <tbody>
                {scores.map((r) => (
                  <tr
                    key={r.leadIndex}
                    onClick={() => setLead(r.leadIndex)}
                    className={`border-t border-ecg-border/20 cursor-pointer transition ${
                      r.leadIndex === currentLeadIndex
                        ? 'bg-ecg-cyan/10 hover:bg-ecg-cyan/15'
                        : 'hover:bg-ecg-bg/50'
                    }`}
                  >
                    <td className="py-2.5 px-2">
                      <div className="flex items-center gap-1.5">
                        <span className={`font-mono font-bold text-xs ${
                          r.leadIndex === currentLeadIndex ? 'text-ecg-cyan' : 'text-slate-300'
                        }`}>
                          {r.leadName}
                        </span>
                        {bestQuality && r.leadIndex === bestQuality.leadIndex && (
                          <Star size={12} className="text-amber-400 fill-amber-400/30" />
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <div className="flex flex-col items-center gap-0.5">
                        <div
                          className="font-mono font-bold text-sm"
                          style={{ color: scoreColor(r.quality.total) }}
                        >
                          {r.quality.total}
                        </div>
                        <div
                          className="text-[9px] px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor: scoreColor(r.quality.total) + '18',
                            color: scoreColor(r.quality.total),
                          }}
                        >
                          {scoreBadge(r.quality.total)}
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-rose-400">
                      {r.result.heartRate.toFixed(0)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-slate-300">
                      {r.result.rPeaks.length}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-violet-400">
                      {r.result.hrvTimeDomain.sdnn.toFixed(0)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-emerald-400">
                      {r.result.waveformMeasurements.qrsDuration.toFixed(0)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-sky-400">
                      {r.result.waveformMeasurements.qtc.toFixed(0)}
                    </td>
                    <td className="py-2.5 px-2">
                      <span
                        className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium"
                        style={{
                          backgroundColor: getRhythmColor(r.result.rhythmClassification.type) + '22',
                          color: getRhythmColor(r.result.rhythmClassification.type),
                        }}
                      >
                        {getRhythmLabel(r.result.rhythmClassification.type)}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 max-w-[220px]">
                      <div className="flex flex-col gap-0.5">
                        {r.quality.reasons.slice(0, 1).map((rs, i) => (
                          <div key={i} className="flex items-start gap-1 text-[10px] text-emerald-400/90">
                            <CheckCircle2 size={10} className="mt-0.5 shrink-0" />
                            <span className="truncate">{rs}</span>
                          </div>
                        ))}
                        {r.quality.warnings.slice(0, 2).map((w, i) => (
                          <div key={i} className="flex items-start gap-1 text-[10px] text-amber-400/90">
                            <AlertTriangle size={10} className="mt-0.5 shrink-0" />
                            <span className="truncate">{w}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-2">
                <BarChart3 size={13} />
                <span className="font-medium">R波检出数量</span>
              </div>
              <div className="flex items-end gap-1.5 h-14 px-1">
                {scores.map((r) => {
                  const pct = (r.result.rPeaks.length / maxRPeaks) * 100;
                  const isActive = r.leadIndex === currentLeadIndex;
                  return (
                    <div
                      key={r.leadIndex}
                      className="flex-1 flex flex-col items-center gap-0.5 min-w-0"
                      onClick={() => setLead(r.leadIndex)}
                    >
                      <div
                        className={`w-full rounded-t transition-all ${
                          isActive ? 'bg-gradient-to-t from-cyan-500 to-violet-400' : 'bg-ecg-cyan/40 hover:bg-ecg-cyan/60'
                        }`}
                        style={{ height: `${Math.max(pct, 6)}%` }}
                      />
                      <span className={`text-[9px] font-mono truncate w-full text-center ${
                        isActive ? 'text-ecg-cyan' : 'text-slate-500'
                      }`}>
                        {r.leadName}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-2">
                <Gauge size={13} />
                <span className="font-medium">综合信号质量评分</span>
              </div>
              <div className="flex items-end gap-1.5 h-14 px-1">
                {scores.map((r) => {
                  const pct = r.quality.total;
                  const isActive = r.leadIndex === currentLeadIndex;
                  const color = scoreColor(r.quality.total);
                  return (
                    <div
                      key={r.leadIndex}
                      className="flex-1 flex flex-col items-center gap-0.5 min-w-0"
                      onClick={() => setLead(r.leadIndex)}
                    >
                      <div
                        className={`w-full rounded-t transition-all ${isActive ? 'opacity-100' : 'opacity-80 hover:opacity-100'}`}
                        style={{
                          height: `${Math.max(pct * 0.8, 6)}%`,
                          backgroundColor: isActive ? color : color + '88',
                        }}
                      />
                      <span className={`text-[9px] font-mono truncate w-full text-center ${
                        isActive ? 'text-ecg-cyan' : 'text-slate-500'
                      }`}>
                        {r.leadName}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] text-slate-500 pt-2 border-t border-ecg-border/30">
            <div className="flex items-center gap-1">
              <span className="text-slate-300 font-medium">提示：</span>
              点击行可切换导联
            </div>
            {bestQuality && (
              <div className="flex items-center gap-1">
                <Star size={11} className="text-amber-400 fill-amber-400/30" />
                <span className="text-amber-300 font-medium">推荐 {bestQuality.leadName}</span>
                <span className="text-slate-600">
                  (得分{bestQuality.quality.total}
                  {bestQuality.quality.reasons[0] && ` · ${bestQuality.quality.reasons[0]}`})
                </span>
              </div>
            )}
            <div className="flex items-center gap-3 ml-auto">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded" style={{ background: '#10B981' }} />优秀≥80</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded" style={{ background: '#F59E0B' }} />良好≥60</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded" style={{ background: '#EF4444' }} />差&lt;40</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
