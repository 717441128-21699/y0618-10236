import { useState, useRef } from 'react';
import { useECGStore } from '@/store/useECGStore';
import { Upload, FileText, Zap, Activity, AlertTriangle, Heart } from 'lucide-react';
import { importECGFile } from '@/utils/fileIO/parsers';

export default function SignalImport() {
  const [dragActive, setDragActive] = useState(false);
  const [sampleRate, setSampleRate] = useState(250);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { setSignal, loadDemo, currentSignal } = useECGStore();

  const handleFiles = async (files: FileList | File[]) => {
    setError(null);
    try {
      const file = files[0];
      if (!file) return;
      if (!/\.(csv|txt|dat|edf)$/i.test(file.name)) {
        throw new Error('仅支持 CSV、TXT、DAT 格式');
      }
      const signal = await importECGFile(file, sampleRate);
      setSignal(signal);
    } catch (err: any) {
      setError(err.message || '文件解析失败');
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
    else if (e.type === 'dragleave') setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files) handleFiles(e.dataTransfer.files);
  };

  return (
    <div className="ecg-card p-5 space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2 mb-1">
          <Upload size={16} className="text-ecg-cyan" />
          信号导入
        </h3>
        <p className="text-xs text-slate-500">支持 CSV、TXT、DAT 单/多导联原始信号</p>
      </div>

      <div>
        <label className="ecg-label">采样率 (Hz)</label>
        <input
          type="number"
          value={sampleRate}
          onChange={(e) => setSampleRate(Number(e.target.value) || 250)}
          min={50}
          max={2000}
          className="ecg-input font-mono"
        />
      </div>

      <div
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`relative cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-all duration-200 ${
          dragActive
            ? 'border-ecg-cyan bg-ecg-cyan/10'
            : 'border-ecg-border hover:border-ecg-cyan/50 hover:bg-ecg-bg/50'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.txt,.dat,.edf"
          className="hidden"
          onChange={(e) => e.target.files && handleFiles(e.target.files)}
        />
        <div className="flex flex-col items-center gap-2">
          <div className={`w-12 h-12 rounded-full flex items-center justify-center ${dragActive ? 'bg-ecg-cyan/20' : 'bg-ecg-border/50'}`}>
            <FileText size={22} className={dragActive ? 'text-ecg-cyan' : 'text-slate-400'} />
          </div>
          <div className="text-sm text-slate-300">
            {dragActive ? '释放以上传文件' : '点击或拖拽文件到此处'}
          </div>
          <div className="text-[10px] text-slate-500 font-mono">.csv / .txt / .dat</div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
          <AlertTriangle size={14} />
          {error}
        </div>
      )}

      {currentSignal && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-medium">
            <Activity size={14} />
            已加载信号
          </div>
          <div className="mt-1.5 text-xs text-slate-300 font-mono truncate">
            {currentSignal.fileName}
          </div>
          <div className="mt-1 text-[10px] text-slate-500 font-mono">
            {currentSignal.leads.length} 导联 · {currentSignal.duration.toFixed(1)}s · {currentSignal.sampleRate}Hz · {(currentSignal.leads[0]?.samples.length || 0).toLocaleString()} 采样点
          </div>
        </div>
      )}

      <div className="ecg-divider" />

      <div>
        <label className="ecg-label">快速加载示例数据</label>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => loadDemo('normal')}
            className="group flex flex-col items-center gap-1 p-3 rounded-lg border border-ecg-border hover:border-emerald-500/50 hover:bg-emerald-500/10 transition"
          >
            <Heart size={18} className="text-emerald-400" />
            <span className="text-xs text-slate-300">正常窦性</span>
            <span className="text-[10px] text-slate-500">75 bpm</span>
          </button>
          <button
            onClick={() => loadDemo('tachycardia')}
            className="group flex flex-col items-center gap-1 p-3 rounded-lg border border-ecg-border hover:border-amber-500/50 hover:bg-amber-500/10 transition"
          >
            <Zap size={18} className="text-amber-400" />
            <span className="text-xs text-slate-300">心动过速</span>
            <span className="text-[10px] text-slate-500">120 bpm</span>
          </button>
          <button
            onClick={() => loadDemo('bradycardia')}
            className="group flex flex-col items-center gap-1 p-3 rounded-lg border border-ecg-border hover:border-violet-500/50 hover:bg-violet-500/10 transition"
          >
            <Activity size={18} className="text-violet-400" />
            <span className="text-xs text-slate-300">心动过缓</span>
            <span className="text-[10px] text-slate-500">45 bpm</span>
          </button>
          <button
            onClick={() => loadDemo('irregular')}
            className="group flex flex-col items-center gap-1 p-3 rounded-lg border border-ecg-border hover:border-rose-500/50 hover:bg-rose-500/10 transition"
          >
            <AlertTriangle size={18} className="text-rose-400" />
            <span className="text-xs text-slate-300">心律不齐</span>
            <span className="text-[10px] text-slate-500">不规则</span>
          </button>
        </div>
      </div>
    </div>
  );
}
