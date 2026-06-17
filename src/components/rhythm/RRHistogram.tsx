import { useEffect, useRef } from 'react';
import { useECGStore } from '@/store/useECGStore';
import { histogram } from '@/utils/math/statistics';
import { BarChart2 } from 'lucide-react';

export default function RRHistogram() {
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

    const padding = { top: 20, right: 15, bottom: 35, left: 45 };
    const pw = w - padding.left - padding.right;
    const ph = h - padding.top - padding.bottom;

    const rr = currentResult?.rrIntervals || [];

    if (rr.length > 2) {
      const { edges, counts } = histogram(rr, Math.min(30, Math.floor(rr.length / 3)));
      const maxCount = Math.max(...counts, 1);
      const minE = edges[0];
      const maxE = edges[edges.length - 1];
      const range = maxE - minE || 1;

      ctx.strokeStyle = 'rgba(6, 182, 212, 0.08)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const y = padding.top + (i / 4) * ph;
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(padding.left + pw, y);
        ctx.stroke();
      }

      const barWidth = pw / counts.length - 2;
      for (let i = 0; i < counts.length; i++) {
        const x = padding.left + i * (pw / counts.length) + 1;
        const barH = (counts[i] / maxCount) * ph;
        const y = padding.top + ph - barH;

        const rrVal = minE + (i / counts.length) * range;
        const hr = 60000 / rrVal;
        let color = '#06B6D4';
        if (hr > 100) color = '#F59E0B';
        else if (hr < 60) color = '#A855F7';

        const grad = ctx.createLinearGradient(x, y, x, padding.top + ph);
        grad.addColorStop(0, color);
        grad.addColorStop(1, color + '33');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, barWidth, barH);
      }

      ctx.fillStyle = '#94A3B8';
      ctx.font = '10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      const tickCount = 5;
      for (let i = 0; i <= tickCount; i++) {
        const val = minE + (i / tickCount) * range;
        const x = padding.left + (i / tickCount) * pw;
        ctx.fillText(val.toFixed(0), x, h - 10);
      }

      ctx.textAlign = 'right';
      for (let i = 0; i <= 4; i++) {
        const val = Math.round((i / 4) * maxCount);
        const y = padding.top + (1 - i / 4) * ph;
        ctx.fillText(val.toString(), padding.left - 4, y + 3);
      }

      ctx.fillStyle = '#64748B';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('RR间期 (ms)', w / 2, h - 2);
    } else if (!isAnalyzing) {
      ctx.fillStyle = '#64748B';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('需要至少3个心搏', padding.left + pw / 2, padding.top + ph / 2);
    }
  }, [currentResult, isAnalyzing]);

  return (
    <div className="ecg-card p-4">
      <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2 mb-3">
        <BarChart2 size={16} className="text-ecg-cyan" />
        RR间期分布
      </h3>
      <div className="relative" style={{ height: 160 }}>
        <canvas ref={canvasRef} className="w-full h-full rounded-lg" />
      </div>
    </div>
  );
}
