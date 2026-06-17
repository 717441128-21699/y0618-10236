import { useEffect, useRef } from 'react';
import { useECGStore } from '@/store/useECGStore';
import { Layers, Ruler } from 'lucide-react';
import { buildQrsTemplate } from '@/utils/signal/waveformMeasure';

export default function WaveformOverlay() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { currentSignal, currentResult, currentLeadIndex, isAnalyzing } = useECGStore();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !currentSignal || !currentResult) return;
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

    const padding = { top: 20, right: 20, bottom: 30, left: 50 };
    const pw = w - padding.left - padding.right;
    const ph = h - padding.top - padding.bottom;

    const lead = currentSignal.leads[currentLeadIndex];
    const { template, individualBeats } = buildQrsTemplate(
      lead.samples, currentResult.rPeaks, currentSignal.sampleRate
    );
    const measurements = currentResult.waveformMeasurements;
    const preSamples = Math.floor(0.2 * currentSignal.sampleRate);

    ctx.strokeStyle = 'rgba(6, 182, 212, 0.06)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i++) {
      ctx.beginPath();
      const x = padding.left + (i / 10) * pw;
      ctx.moveTo(x, padding.top);
      ctx.lineTo(x, padding.top + ph);
      ctx.stroke();
    }
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath();
      const y = padding.top + (i / 4) * ph;
      ctx.moveTo(padding.left, y);
      ctx.lineTo(padding.left + pw, y);
      ctx.stroke();
    }

    if (individualBeats.length > 0) {
      let minV = Infinity, maxV = -Infinity;
      for (const b of individualBeats) {
        for (let i = 0; i < b.length; i++) {
          if (b[i] < minV) minV = b[i];
          if (b[i] > maxV) maxV = b[i];
        }
      }
      const pad = (maxV - minV) * 0.15 || 0.5;
      minV -= pad; maxV += pad;
      const range = maxV - minV || 1;
      const n = template.length;

      for (const beat of individualBeats) {
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.15)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < beat.length && i < n; i++) {
          const x = padding.left + (i / n) * pw;
          const y = padding.top + (1 - (beat[i] - minV) / range) * ph;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      ctx.strokeStyle = '#06B6D4';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = 'rgba(6, 182, 212, 0.6)';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const x = padding.left + (i / n) * pw;
        const y = padding.top + (1 - (template[i] - minV) / range) * ph;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      if (measurements) {
        const rX = padding.left + (preSamples / n) * pw;
        const pX = padding.left + (measurements.pWavePeak / n) * pw;
        const qrsOnX = padding.left + (measurements.qrsOnset / n) * pw;
        const qrsOffX = padding.left + (measurements.qrsOffset / n) * pw;
        const tEndX = padding.left + (measurements.tWaveEnd / n) * pw;

        const drawMeasureLine = (x1: number, x2: number, color: string, label: string, yOffset: number) => {
          const y = padding.top + ph - 8 - yOffset;
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x1, y);
          ctx.lineTo(x1, y - 5);
          ctx.moveTo(x1, y);
          ctx.lineTo(x2, y);
          ctx.moveTo(x2, y);
          ctx.lineTo(x2, y - 5);
          ctx.stroke();
          ctx.fillStyle = color;
          ctx.font = 'bold 10px JetBrains Mono, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(label, (x1 + x2) / 2, y - 7);
        };

        drawMeasureLine(pX, qrsOnX, '#F59E0B', `PR ${measurements.prInterval.toFixed(0)}ms`, 0);
        drawMeasureLine(qrsOnX, qrsOffX, '#A855F7', `QRS ${measurements.qrsDuration.toFixed(0)}ms`, 18);
        drawMeasureLine(qrsOnX, tEndX, '#10B981', `QT ${measurements.qtInterval.toFixed(0)}ms`, 36);

        ctx.strokeStyle = '#EF4444';
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(rX, padding.top);
        ctx.lineTo(rX, padding.top + ph);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle = '#94A3B8';
      ctx.font = '10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      const totalMs = (n / currentSignal.sampleRate) * 1000;
      for (let i = 0; i <= 5; i++) {
        const ms = (i / 5) * totalMs - 200;
        const x = padding.left + (i / 5) * pw;
        ctx.fillText(ms.toFixed(0) + 'ms', x, h - 8);
      }
    } else if (!isAnalyzing) {
      ctx.fillStyle = '#64748B';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('需要检测到足够心搏', padding.left + pw / 2, padding.top + ph / 2);
    }
  }, [currentSignal, currentResult, currentLeadIndex, isAnalyzing]);

  const m = currentResult?.waveformMeasurements;

  return (
    <div className="ecg-card p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
          <Layers size={16} className="text-ecg-cyan" />
          QRS波形叠加平均
        </h3>
        <span className="text-xs text-slate-500 font-mono">
          {currentResult?.rPeaks.length ? `${currentResult.rPeaks.length} 个心搏叠加` : ''}
        </span>
      </div>
      <div className="relative" style={{ height: 200 }}>
        <canvas ref={canvasRef} className="w-full h-full rounded-lg" />
      </div>
      {m && (
        <div className="grid grid-cols-4 gap-2 mt-3">
          <div className="text-center p-2 rounded bg-amber-500/10">
            <div className="text-amber-400 font-mono font-bold text-sm">{m.prInterval.toFixed(0)}</div>
            <div className="text-[10px] text-slate-500 flex items-center justify-center gap-1">
              <Ruler size={10} /> PR间期 ms
            </div>
          </div>
          <div className="text-center p-2 rounded bg-violet-500/10">
            <div className="text-violet-400 font-mono font-bold text-sm">{m.qrsDuration.toFixed(0)}</div>
            <div className="text-[10px] text-slate-500 flex items-center justify-center gap-1">
              <Ruler size={10} /> QRS时限 ms
            </div>
          </div>
          <div className="text-center p-2 rounded bg-emerald-500/10">
            <div className="text-emerald-400 font-mono font-bold text-sm">{m.qtInterval.toFixed(0)}</div>
            <div className="text-[10px] text-slate-500 flex items-center justify-center gap-1">
              <Ruler size={10} /> QT间期 ms
            </div>
          </div>
          <div className="text-center p-2 rounded bg-cyan-500/10">
            <div className="text-cyan-400 font-mono font-bold text-sm">{m.qtc.toFixed(0)}</div>
            <div className="text-[10px] text-slate-500 flex items-center justify-center gap-1">
              <Ruler size={10} /> QTc ms
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
