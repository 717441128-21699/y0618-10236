import { Activity, TrendingUp, BarChart3, Timer, HeartPulse, Gauge } from 'lucide-react';
import { useECGStore } from '@/store/useECGStore';

interface MetricCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  unit: string;
  color: string;
  trend?: 'up' | 'down' | 'normal';
}

function MetricCard({ icon, label, value, unit, color, trend }: MetricCardProps) {
  return (
    <div className="ecg-card p-4 relative overflow-hidden group">
      <div className={`absolute top-0 right-0 w-20 h-20 opacity-5 rounded-full blur-2xl ${color.includes('cyan') ? 'bg-cyan-500' : color.includes('green') ? 'bg-emerald-500' : color.includes('yellow') ? 'bg-amber-500' : color.includes('purple') ? 'bg-violet-500' : 'bg-rose-500'}`} />
      <div className="flex items-start justify-between mb-2">
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${color}`}>
          {icon}
        </div>
        {trend && (
          <span className={`text-xs ${trend === 'up' ? 'text-amber-400' : trend === 'down' ? 'text-violet-400' : 'text-emerald-400'}`}>
            {trend === 'up' ? '↑偏高' : trend === 'down' ? '↓偏低' : '✓正常'}
          </span>
        )}
      </div>
      <div className="text-2xl font-bold font-mono text-slate-100">{value}</div>
      <div className="flex items-baseline gap-1 mt-1">
        <span className="text-xs text-slate-400">{label}</span>
        <span className="text-[10px] text-slate-500 font-mono">{unit}</span>
      </div>
    </div>
  );
}

export default function HRVTimeCards() {
  const { currentResult, isAnalyzing } = useECGStore();
  const hrv = currentResult?.hrvTimeDomain;

  if (isAnalyzing || !hrv) {
    return (
      <div className="grid grid-cols-2 xl:grid-cols-3 gap-3">
        {[1, 2, 3, 4, 5, 6].map(i => (
          <div key={i} className="ecg-card p-4 h-24 animate-pulse">
            <div className="w-8 h-8 bg-ecg-border rounded-lg mb-2" />
            <div className="h-6 w-20 bg-ecg-border rounded mb-2" />
            <div className="h-3 w-24 bg-ecg-border/50 rounded" />
          </div>
        ))}
      </div>
    );
  }

  const hr = currentResult?.heartRate || 0;
  const hrTrend = hr > 100 ? 'up' : hr < 60 ? 'down' : 'normal';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
          <Activity size={16} className="text-ecg-cyan" />
          心率与HRV时域指标
        </h3>
      </div>
      <div className="grid grid-cols-2 xl:grid-cols-3 gap-3">
        <MetricCard
          icon={<HeartPulse size={16} className="text-rose-400" />}
          label="平均心率"
          value={hr.toFixed(1)}
          unit="bpm"
          color="bg-rose-500/20 text-rose-400"
          trend={hrTrend}
        />
        <MetricCard
          icon={<Timer size={16} className="text-cyan-400" />}
          label="平均RR间期"
          value={hrv.meanRR.toFixed(1)}
          unit="ms"
          color="bg-cyan-500/20 text-cyan-400"
        />
        <MetricCard
          icon={<Gauge size={16} className="text-emerald-400" />}
          label="SDNN"
          value={hrv.sdnn.toFixed(1)}
          unit="ms"
          color="bg-emerald-500/20 text-emerald-400"
        />
        <MetricCard
          icon={<TrendingUp size={16} className="text-violet-400" />}
          label="RMSSD"
          value={hrv.rmssd.toFixed(1)}
          unit="ms"
          color="bg-violet-500/20 text-violet-400"
        />
        <MetricCard
          icon={<BarChart3 size={16} className="text-amber-400" />}
          label="pNN50"
          value={hrv.pnn50.toFixed(1)}
          unit="%"
          color="bg-amber-500/20 text-amber-400"
        />
        <MetricCard
          icon={<Activity size={16} className="text-sky-400" />}
          label="SDSD"
          value={hrv.sdsd.toFixed(1)}
          unit="ms"
          color="bg-sky-500/20 text-sky-400"
        />
      </div>
    </div>
  );
}
