import { useECGStore } from '@/store/useECGStore';
import { ZoomIn, ZoomOut, Maximize2, Layers, SkipBack, SkipForward, Download, RefreshCw } from 'lucide-react';
import { exportAnalysisJSON } from '@/utils/fileIO/parsers';

export default function WaveformControls() {
  const { 
    currentSignal, currentLeadIndex, setLead, 
    zoomLevel, setZoomLevel, viewRange, setViewRange,
    isAnalyzing, runAnalysis, clearAll
  } = useECGStore();

  if (!currentSignal) return null;

  const leads = currentSignal.leads;
  const totalSamples = leads[0]?.samples.length || 0;
  const windowSize = viewRange.endSample - viewRange.startSample;

  const pan = (ratio: number) => {
    const offset = Math.floor(windowSize * ratio);
    const newStart = Math.max(0, Math.min(totalSamples - windowSize, viewRange.startSample + offset));
    setViewRange({ startSample: newStart, endSample: newStart + windowSize });
  };

  const jumpAll = () => {
    setViewRange({ startSample: 0, endSample: totalSamples });
  };

  const handleExport = () => {
    if (!currentSignal || !currentSignal) return;
    const result = useECGStore.getState().currentResult;
    if (!result) return;
    const json = exportAnalysisJSON(currentSignal, result);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = currentSignal.fileName.replace(/\.[^.]+$/, '') + '_analysis.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 p-3 ecg-card">
      <div className="flex items-center gap-1 pr-3 border-r border-ecg-border">
        <Layers size={15} className="text-slate-400 mr-1" />
        <span className="text-xs text-slate-400">导联:</span>
        {leads.map((lead, idx) => (
          <button
            key={idx}
            onClick={() => setLead(idx)}
            className={`px-2.5 py-1 rounded text-xs font-mono transition ${
              idx === currentLeadIndex
                ? 'bg-ecg-cyan text-white shadow shadow-cyan-500/30'
                : 'bg-ecg-bg text-slate-400 hover:bg-ecg-border hover:text-slate-200'
            }`}
          >
            {lead.name}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1 pr-3 border-r border-ecg-border">
        <span className="text-xs text-slate-400 mr-1">缩放:</span>
        <button
          onClick={() => setZoomLevel(zoomLevel * 0.7)}
          className="p-1.5 rounded hover:bg-ecg-border text-slate-400 hover:text-slate-200 transition"
          title="缩小"
        >
          <ZoomOut size={16} />
        </button>
        <span className="text-xs font-mono text-ecg-cyan min-w-[50px] text-center">
          {(zoomLevel * 100).toFixed(0)}%
        </span>
        <button
          onClick={() => setZoomLevel(zoomLevel * 1.4)}
          className="p-1.5 rounded hover:bg-ecg-border text-slate-400 hover:text-slate-200 transition"
          title="放大"
        >
          <ZoomIn size={16} />
        </button>
        <button
          onClick={jumpAll}
          className="p-1.5 rounded hover:bg-ecg-border text-slate-400 hover:text-slate-200 transition ml-1"
          title="全览"
        >
          <Maximize2 size={16} />
        </button>
      </div>

      <div className="flex items-center gap-1 pr-3 border-r border-ecg-border">
        <span className="text-xs text-slate-400 mr-1">浏览:</span>
        <button
          onClick={() => pan(-0.5)}
          className="p-1.5 rounded hover:bg-ecg-border text-slate-400 hover:text-slate-200 transition"
          title="后退"
        >
          <SkipBack size={16} />
        </button>
        <button
          onClick={() => pan(0.5)}
          className="p-1.5 rounded hover:bg-ecg-border text-slate-400 hover:text-slate-200 transition"
          title="前进"
        >
          <SkipForward size={16} />
        </button>
      </div>

      <div className="flex-1" />

      <button
        onClick={() => runAnalysis()}
        disabled={isAnalyzing}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-ecg-bg border border-ecg-border hover:border-ecg-cyan hover:text-ecg-cyan transition disabled:opacity-50"
      >
        <RefreshCw size={14} className={isAnalyzing ? 'animate-spin' : ''} />
        重新分析
      </button>

      <button
        onClick={handleExport}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-ecg-cyan/20 text-ecg-cyan border border-ecg-cyan/30 hover:bg-ecg-cyan/30 transition"
      >
        <Download size={14} />
        导出报告
      </button>

      <button
        onClick={clearAll}
        className="px-3 py-1.5 rounded-lg text-xs bg-rose-500/10 text-rose-400 border border-rose-500/20 hover:bg-rose-500/20 transition"
      >
        清除
      </button>
    </div>
  );
}
