import { useEffect, useRef } from 'react';
import { useECGStore } from '@/store/useECGStore';
import { CircleDot } from 'lucide-react';

export default function PoincarePlot() {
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

    const rr = currentResult?.rrIntervals || [];
    const rr1 = rr.slice(0, -1);
    const rr2 = rr.slice(1);

    if (rr1.length > 0 && rr2.length > 0) {
      let minR = Math.min(...rr1, ...rr2);
      let maxR = Math.max(...rr1, ...rr2);
      const pad = (maxR - minR) * 0.15 || 100;
      minR -= pad;
      maxR += pad;
      const range = maxR - minR || 1;

      ctx.strokeStyle = 'rgba(6, 182, 212, 0.08)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 5; i++) {
        ctx.beginPath();
        const y = padding.top + (i / 5) * ph;
        ctx.moveTo(padding.left, y);
        ctx.lineTo(padding.left + pw, y);
        ctx.stroke();
        ctx.beginPath();
        const x = padding.left + (i / 5) * pw;
        ctx.moveTo(x, padding.top);
        ctx.lineTo(x, padding.top + ph);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(padding.left, padding.top + ph);
      ctx.lineTo(padding.left + pw, padding.top);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i <= 5; i++) {
        const val = minR + (i / 5) * range;
        const x = padding.left + (i / 5) * pw;
        const y = padding.top + (1 - i / 5) * ph;
        ctx.fillText(val.toFixed(0), x, h - 10);
        ctx.textAlign = 'right';
        ctx.fillText(val.toFixed(0), padding.left - 6, y + 3);
        ctx.textAlign = 'center';
      }

      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 6);
      grad.addColorStop(0, 'rgba(6, 182, 212, 0.9)');
      grad.addColorStop(1, 'rgba(6, 182, 212, 0.3)');

      for (let i = 0; i < rr1.length; i++) {
        const x = padding.left + ((rr1[i] - minR) / range) * pw;
        const y = padding.top + (1 - (rr2[i] - minR) / range) * ph;
        ctx.fillStyle = 'rgba(6, 182, 212, 0.6)';
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#64748B';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('RR(n) (ms)', w / 2, h - 2);
      ctx.save();
      ctx.translate(12, h / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText('RR(n+1) (ms)', 0, 0);
      ctx.restore();
    } else if (!isAnalyzing) {
      ctx.fillStyle = '#64748B';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('需要至少2个有效心搏', padding.left + pw / 2, padding.top + ph / 2);
    }
  }, [currentResult, isAnalyzing]);

  return (
    <div className="ecg-card p-4">
      <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2 mb-3">
        <CircleDot size={16} className="text-ecg-cyan" />
        Poincaré 散点图
      </h3>
      <div className="relative" style={{ height: 180 }}>
        <canvas ref={canvasRef} className="w-full h-full rounded-lg" />
      </div>
    </div>
  );
}
