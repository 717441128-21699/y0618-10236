import { useECGStore } from '@/store/useECGStore';
import { getRhythmLabel, getRhythmColor } from '@/utils/signal/rhythmClassifier';
import { exportLeadComparisonCSV } from '@/utils/fileIO/parsers';
import { X, Download, Layers, BarChart3 } from 'lucide-react';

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

  return (
    <div className="ecg-card p-4 overflow-hidden flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers size={16} className="text-ecg-cyan" />
          <h3 className="text-sm font-semibold text-slate-200">导联对比视图</h3>
          {results.length > 0 && (
            <span className="text-[10px] text-slate-500">{results.length} 个导联已分析</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleExportCSV}
            disabled={results.length === 0}
            className="flex items-center gap-1 px-2 py-1 rounded text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 transition disabled:opacity-50"
          >
            <Download size={12} />
            导出对比CSV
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
          正在分析所有导联...
        </div>
      ) : results.length === 0 ? (
        <div className="text-xs text-slate-500 py-4 text-center">点击重新分析所有导联</div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-ecg-border/30">
            <table className="w-full text-[11px]">
              <thead className="bg-ecg-bg/80 text-slate-400">
                <tr>
                  <th className="py-2 px-3 text-left font-medium">导联</th>
                  <th className="py-2 px-3 text-right font-medium">心率</th>
                  <th className="py-2 px-3 text-right font-medium">R波数</th>
                  <th className="py-2 px-3 text-right font-medium">SDNN</th>
                  <th className="py-2 px-3 text-right font-medium">RMSSD</th>
                  <th className="py-2 px-3 text-right font-medium">LF/HF</th>
                  <th className="py-2 px-3 text-right font-medium">QRS</th>
                  <th className="py-2 px-3 text-right font-medium">QTc</th>
                  <th className="py-2 px-3 text-left font-medium">心律结论</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr
                    key={r.leadIndex}
                    onClick={() => setLead(r.leadIndex)}
                    className={`border-t border-ecg-border/20 cursor-pointer transition ${
                      r.leadIndex === currentLeadIndex
                        ? 'bg-ecg-cyan/10 hover:bg-ecg-cyan/15'
                        : 'hover:bg-ecg-bg/50'
                    }`}
                  >
                    <td className="py-2.5 px-3">
                      <span className={`font-mono font-bold text-xs ${
                        r.leadIndex === currentLeadIndex ? 'text-ecg-cyan' : 'text-slate-300'
                      }`}>
                        {r.leadName}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-rose-400">
                      {r.result.heartRate.toFixed(0)}
                      <span className="text-slate-600 text-[9px] ml-0.5">bpm</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-300">
                      {r.result.rPeaks.length}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-violet-400">
                      {r.result.hrvTimeDomain.sdnn.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-amber-400">
                      {r.result.hrvTimeDomain.rmssd.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-cyan-400">
                      {r.result.hrvFrequencyDomain.lfHfRatio.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-400">
                      {r.result.waveformMeasurements.qrsDuration.toFixed(0)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-sky-400">
                      {r.result.waveformMeasurements.qtc.toFixed(0)}
                    </td>
                    <td className="py-2.5 px-3">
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-2">
              <BarChart3 size={13} />
              <span className="font-medium">信号质量参考（R波检出数量柱状图）</span>
            </div>
            <div className="flex items-end gap-1.5 h-16 px-1">
              {results.map((r) => {
                const pct = (r.result.rPeaks.length / maxRPeaks) * 100;
                const isActive = r.leadIndex === currentLeadIndex;
                return (
                  <div
                    key={r.leadIndex}
                    className="flex-1 flex flex-col items-center gap-1 min-w-0"
                    onClick={() => setLead(r.leadIndex)}
                  >
                    <div
                      className={`w-full rounded-t transition-all ${
                        isActive ? 'bg-gradient-to-t from-cyan-500 to-violet-400' : 'bg-ecg-cyan/40 hover:bg-ecg-cyan/60'
                      }`}
                      style={{ height: `${Math.max(pct, 6)}%` }}
                      title={`${r.leadName}: ${r.result.rPeaks.length} R波`}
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

          <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-500 pt-1 border-t border-ecg-border/30">
            <div className="flex items-center gap-1">
              <span className="text-slate-300 font-medium">提示：</span>
              点击行可切换至对应导联
            </div>
            {results.length >= 2 && (() => {
              const best = results.reduce((a, b) => 
                a.result.rPeaks.length >= b.result.rPeaks.length ? a : b
              );
              return (
                <div className="flex items-center gap-1">
                  <span className="text-emerald-400 font-medium">推荐导联：</span>
                  <span className="font-mono text-emerald-300">{best.leadName}</span>
                  <span className="text-slate-600">(检出 {best.result.rPeaks.length} 个R波)</span>
                </div>
              );
            })()}
          </div>
        </>
      )}
    </div>
  );
}
