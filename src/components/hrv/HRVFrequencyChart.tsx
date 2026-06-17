import { useEffect, useRef } from 'react';
import { useECGStore } from '@/store/useECGStore';
import { LineChart, Waves } from 'lucide-react';

export default function HRVFrequencyChart() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { currentResult, isAnalyzing } = useECGStore();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, w, h);

    const padding = { top: 20, right: 20, bottom: 35, left: 50 };
    const pw = w - padding.left - padding.right;
    const ph = h - padding.top - padding.bottom;

    ctx.strokeStyle = 'rgba(6, 182, 212, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const y = padding.top + (i / 5) * ph;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(padding.left + pw, y);
      ctx.stroke();
    }
    for (let i = 0; i <= 8; i++) {
      const x = padding.left + (i / 8) * pw;
      ctx.beginPath();
      ctx.moveTo(x, padding.top);
      ctx.lineTo(x, padding.top + ph);
      ctx.stroke();
    }

    const bands = [
      { from: 0.003, to: 0.04, color: 'rgba(168, 85, 247, 0.15)', label: 'VLF' },
      { from: 0.04, to: 0.15, color: 'rgba(245, 158, 11, 0.15)', label: 'LF' },
      { from: 0.15, to: 0.4, color: 'rgba(16, 185, 129, 0.15)', label: 'HF' },
    ];
    const maxFreq = 0.5;

    ctx.fillStyle = '#94A3B8';
    ctx.font = '10px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    for (let i = 0; i <= 5; i++) {
      const f = (i / 5) * maxFreq;
      const x = padding.left + (f / maxFreq) * pw;
      ctx.fillText(f.toFixed(2) + 'Hz', x, h - 10);
    }
    for (const band of bands) {
      const x1 = padding.left + (band.from / maxFreq) * pw;
      const x2 = padding.left + (band.to / maxFreq) * pw;
      ctx.fillStyle = band.color;
      ctx.fillRect(x1, padding.top, x2 - x1, ph);
      ctx.fillStyle = '#E2E8F0';
      ctx.font = 'bold 9px JetBrains Mono, monospace';
      ctx.fillText(band.label, (x1 + x2) / 2, padding.top + 14);
    }

    if (currentResult && currentResult.hrvFrequencyDomain.psd.length > 0) {
      const { frequencies, psd } = currentResult.hrvFrequencyDomain;
      
      let maxP = 0;
      for (let i = 0; i < frequencies.length && frequencies[i] <= maxFreq; i++) {
        if (psd[i] * 1e6 > maxP) maxP = psd[i] * 1e6;
      }
      maxP = maxP * 1.2 || 1;

      ctx.fillStyle = '#94A3B8';
      ctx.font = '10px JetBrains Mono, monospace';
      ctx.textAlign = 'right';
      for (let i = 0; i <= 4; i++) {
        const val = (i / 4) * maxP;
        const y = padding.top + (1 - i / 4) * ph;
        ctx.fillText(val.toFixed(0), padding.left - 6, y + 3);
      }

      ctx.fillStyle = 'rgba(6, 182, 212, 0.15)';
      ctx.beginPath();
      ctx.moveTo(padding.left, padding.top + ph);
      for (let i = 0; i < frequencies.length && frequencies[i] <= maxFreq; i++) {
        const x = padding.left + (frequencies[i] / maxFreq) * pw;
        const y = padding.top + (1 - (psd[i] * 1e6) / maxP) * ph;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(padding.left + pw, padding.top + ph);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#06B6D4';
      ctx.lineWidth = 2;
      ctx.shadowColor = 'rgba(6, 182, 212, 0.5)';
      ctx.shadowBlur = 3;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < frequencies.length && frequencies[i] <= maxFreq; i++) {
        const x = padding.left + (frequencies[i] / maxFreq) * pw;
        const y = padding.top + (1 - (psd[i] * 1e6) / maxP) * ph;
        if (!started) { ctx.moveTo(x, y); started = true; }
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (!isAnalyzing) {
      ctx.fillStyle = '#64748B';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('数据不足或需要更长信号', padding.left + pw / 2, padding.top + ph / 2);
    }

    ctx.fillStyle = '#64748B';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('频率 (Hz)', w / 2, h - 2);
  }, [currentResult, isAnalyzing]);

  const hrv = currentResult?.hrvFrequencyDomain;

  return (
    <div className="ecg-card p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
          <Waves size={16} className="text-ecg-cyan" />
          HRV 频域功率谱
        </h3>
      </div>
      <div className="relative" style={{ height: 180 }}>
        <canvas ref={canvasRef} className="w-full h-full rounded-lg" />
      </div>
      {hrv && hrv.totalPower > 0 && (
        <div className="grid grid-cols-4 gap-2 mt-3 text-xs">
          <div className="text-center">
            <div className="text-violet-400 font-mono font-bold">{hrv.vlf.toFixed(0)}</div>
            <div className="text-slate-500">VLF ms²</div>
          </div>
          <div className="text-center">
            <div className="text-amber-400 font-mono font-bold">{hrv.lf.toFixed(0)}</div>
            <div className="text-slate-500">LF ms²</div>
          </div>
          <div className="text-center">
            <div className="text-emerald-400 font-mono font-bold">{hrv.hf.toFixed(0)}</div>
            <div className="text-slate-500">HF ms²</div>
          </div>
          <div className="text-center">
            <div className="text-cyan-400 font-mono font-bold">{hrv.lfHfRatio.toFixed(2)}</div>
            <div className="text-slate-500">LF/HF</div>
          </div>
        </div>
      )}
    </div>
  );
}
