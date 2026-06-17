import { useEffect, useRef, useCallback, useState } from 'react';
import { useECGStore } from '@/store/useECGStore';

export default function ECGWaveformCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState(0);
  const [hoverInfo, setHoverInfo] = useState<{ time: number; value: number; x: number; y: number } | null>(null);

  const { 
    currentSignal, currentResult, currentLeadIndex, viewRange, 
    setViewRange, cursorPosition, setCursorPosition 
  } = useECGStore();

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || !currentSignal) return;

    const dpr = window.devicePixelRatio || 1;
    const width = container.clientWidth;
    const height = container.clientHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#0A0F1C';
    ctx.fillRect(0, 0, width, height);

    const lead = currentSignal.leads[currentLeadIndex];
    if (!lead) return;

    const samples = lead.samples;
    const { startSample, endSample } = viewRange;
    const visibleSamples = endSample - startSample;
    const sampleRate = currentSignal.sampleRate;
    const duration = visibleSamples / sampleRate;

    const padding = { top: 30, right: 60, bottom: 40, left: 70 };
    const plotW = width - padding.left - padding.right;
    const plotH = height - padding.top - padding.bottom;

    ctx.strokeStyle = 'rgba(6, 182, 212, 0.06)';
    ctx.lineWidth = 1;
    const smallGridX = plotW / (duration * 5);
    for (let x = 0; x <= plotW; x += smallGridX) {
      ctx.beginPath();
      ctx.moveTo(padding.left + x, padding.top);
      ctx.lineTo(padding.left + x, padding.top + plotH);
      ctx.stroke();
    }
    const smallGridY = plotH / 10;
    for (let y = 0; y <= plotH; y += smallGridY) {
      ctx.beginPath();
      ctx.moveTo(padding.left, padding.top + y);
      ctx.lineTo(padding.left + plotW, padding.top + y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(6, 182, 212, 0.18)';
    ctx.lineWidth = 1;
    const majorGridX = plotW / duration;
    for (let x = 0; x <= plotW; x += majorGridX) {
      ctx.beginPath();
      ctx.moveTo(padding.left + x, padding.top);
      ctx.lineTo(padding.left + x, padding.top + plotH);
      ctx.stroke();
    }
    const majorGridY = plotH / 2;
    for (let y = 0; y <= plotH; y += majorGridY) {
      ctx.beginPath();
      ctx.moveTo(padding.left, padding.top + y);
      ctx.lineTo(padding.left + plotW, padding.top + y);
      ctx.stroke();
    }

    let minVal = Infinity, maxVal = -Infinity;
    for (let i = startSample; i < endSample && i < samples.length; i++) {
      if (samples[i] < minVal) minVal = samples[i];
      if (samples[i] > maxVal) maxVal = samples[i];
    }
    const pad = (maxVal - minVal) * 0.15 || 0.5;
    minVal -= pad;
    maxVal += pad;
    const valRange = maxVal - minVal || 1;

    ctx.strokeStyle = '#06B6D4';
    ctx.lineWidth = 1.5;
    ctx.shadowColor = 'rgba(6, 182, 212, 0.5)';
    ctx.shadowBlur = 4;
    ctx.beginPath();
    for (let i = startSample; i < endSample && i < samples.length; i++) {
      const x = padding.left + ((i - startSample) / visibleSamples) * plotW;
      const y = padding.top + (1 - (samples[i] - minVal) / valRange) * plotH;
      if (i === startSample) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    if (currentResult) {
      ctx.fillStyle = '#EF4444';
      for (const peak of currentResult.rPeaks) {
        if (peak >= startSample && peak <= endSample && peak < samples.length) {
          const x = padding.left + ((peak - startSample) / visibleSamples) * plotW;
          const y = padding.top + (1 - (samples[peak] - minVal) / valRange) * plotH;
          ctx.beginPath();
          ctx.arc(x, y, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.3)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, y, 8, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.7)';
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, padding.top);
          ctx.lineTo(x, padding.top + plotH);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    if (cursorPosition !== null && cursorPosition >= startSample && cursorPosition <= endSample) {
      const x = padding.left + ((cursorPosition - startSample) / visibleSamples) * plotW;
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 3]);
      ctx.beginPath();
      ctx.moveTo(x, padding.top);
      ctx.lineTo(x, padding.top + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = '#94A3B8';
    ctx.font = '11px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    const timeStep = Math.ceil(duration / 10);
    for (let t = 0; t <= duration; t += timeStep) {
      const x = padding.left + (t / duration) * plotW;
      const actualTime = (startSample / sampleRate) + t;
      ctx.fillText(actualTime.toFixed(1) + 's', x, height - 12);
    }

    ctx.textAlign = 'right';
    const mvStep = valRange / 4;
    for (let i = 0; i <= 4; i++) {
      const val = minVal + i * mvStep;
      const y = padding.top + (1 - i / 4) * plotH;
      ctx.fillText(val.toFixed(2) + 'mV', padding.left - 8, y + 4);
    }

    ctx.fillStyle = '#06B6D4';
    ctx.font = 'bold 13px Noto Sans SC, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`导联 ${lead.name}`, padding.left, 18);

    ctx.fillStyle = '#64748B';
    ctx.font = '12px JetBrains Mono, monospace';
    ctx.textAlign = 'right';
    const totalDur = currentSignal.duration.toFixed(1);
    const curStart = (startSample / sampleRate).toFixed(1);
    const curEnd = (endSample / sampleRate).toFixed(1);
    ctx.fillText(`${curStart}s - ${curEnd}s / ${totalDur}s | ${sampleRate}Hz`, width - 12, 18);
  }, [currentSignal, currentResult, currentLeadIndex, viewRange, cursorPosition]);

  useEffect(() => {
    draw();
    const handleResize = () => draw();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [draw]);

  const handleMouseMove = (e: React.MouseEvent) => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || !currentSignal) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const padding = { top: 30, right: 60, bottom: 40, left: 70 };
    const plotW = rect.width - padding.left - padding.right;
    const plotH = rect.height - padding.top - padding.bottom;

    if (x >= padding.left && x <= padding.left + plotW && y >= padding.top && y <= padding.top + plotH) {
      const ratio = (x - padding.left) / plotW;
      const sampleIdx = Math.floor(viewRange.startSample + ratio * (viewRange.endSample - viewRange.startSample));
      setCursorPosition(sampleIdx);

      const lead = currentSignal.leads[currentLeadIndex];
      const time = sampleIdx / currentSignal.sampleRate;
      const value = lead?.samples[sampleIdx] || 0;
      setHoverInfo({ time, value, x, y });
    } else {
      setHoverInfo(null);
    }

    if (isDragging && currentSignal) {
      const dx = e.clientX - dragStart;
      const sampleOffset = -(dx / rect.width) * (viewRange.endSample - viewRange.startSample);
      const newStart = Math.max(0, Math.min(
        currentSignal.leads[0].samples.length - (viewRange.endSample - viewRange.startSample),
        viewRange.startSample + sampleOffset
      ));
      setViewRange({
        startSample: Math.floor(newStart),
        endSample: Math.floor(newStart + (viewRange.endSample - viewRange.startSample)),
      });
      setDragStart(e.clientX);
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart(e.clientX);
  };

  const handleMouseUp = () => setIsDragging(false);
  const handleMouseLeave = () => { setIsDragging(false); setHoverInfo(null); };

  const handleWheel = (e: React.WheelEvent) => {
    if (!currentSignal) return;
    const delta = e.deltaY > 0 ? 1.2 : 0.8;
    const state = useECGStore.getState();
    const totalSamples = currentSignal.leads[0].samples.length;
    const center = (viewRange.startSample + viewRange.endSample) / 2;
    const newWindow = Math.max(sampleRateMin * 2, Math.min(totalSamples, (viewRange.endSample - viewRange.startSample) * delta));
    const start = Math.max(0, Math.min(totalSamples - newWindow, Math.floor(center - newWindow / 2)));
    setViewRange({ startSample: start, endSample: start + Math.floor(newWindow) });
  };
  const sampleRateMin = (currentSignal?.sampleRate || 250);

  return (
    <div ref={containerRef} className="relative w-full h-full ecg-grid-bg rounded-xl overflow-hidden border border-ecg-border">
      <canvas
        ref={canvasRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        onMouseMove={handleMouseMove}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
        onWheel={handleWheel}
      />
      {hoverInfo && (
        <div 
          className="absolute pointer-events-none bg-ecg-panel/95 border border-ecg-cyan/30 rounded-lg px-3 py-2 text-xs font-mono"
          style={{ 
            left: Math.min(hoverInfo.x + 12, (containerRef.current?.clientWidth || 400) - 160),
            top: Math.max(hoverInfo.y - 50, 10)
          }}
        >
          <div className="text-ecg-cyan">{hoverInfo.time.toFixed(3)} s</div>
          <div className="text-slate-300">{hoverInfo.value.toFixed(4)} mV</div>
        </div>
      )}
    </div>
  );
}
