import { useECGStore } from '@/store/useECGStore';
import SignalImport from '@/components/ecg/SignalImport';
import ECGWaveformCanvas from '@/components/ecg/ECGWaveformCanvas';
import WaveformControls from '@/components/ecg/WaveformControls';
import WaveformOverlay from '@/components/ecg/WaveformOverlay';
import LeadComparisonPanel from '@/components/ecg/LeadComparisonPanel';
import HRVTimeCards from '@/components/hrv/HRVTimeCards';
import HRVFrequencyChart from '@/components/hrv/HRVFrequencyChart';
import PoincarePlot from '@/components/hrv/PoincarePlot';
import RhythmBadge from '@/components/rhythm/RhythmBadge';
import RRHistogram from '@/components/rhythm/RRHistogram';
import AnnotationTable from '@/components/rhythm/AnnotationTable';
import { Activity, Layers, Gauge } from 'lucide-react';

export default function Analyzer() {
  const { currentSignal, isAnalyzing, showLeadComparison } = useECGStore();

  return (
    <div className="h-full flex flex-col bg-ecg-bg">
      <div className="h-14 flex items-center justify-between px-6 border-b border-ecg-border/50 glass-panel">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-violet-500 flex items-center justify-center shadow-lg shadow-cyan-500/30">
            <Activity size={20} className="text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold gradient-text">ECG Signal Analyzer Pro</h1>
            <p className="text-[10px] text-slate-500">心电图信号分析 · HRV · 心律分类</p>
          </div>
        </div>
        {isAnalyzing && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-ecg-cyan/10 text-ecg-cyan text-xs">
            <div className="w-2 h-2 rounded-full bg-ecg-cyan animate-pulse" />
            正在分析信号...
          </div>
        )}
      </div>

      <div className="flex-1 overflow-hidden">
        {!currentSignal ? (
          <div className="h-full flex items-center justify-center p-8">
            <div className="w-full max-w-md">
              <SignalImport />
            </div>
          </div>
        ) : (
          <div className="h-full grid grid-cols-12 gap-3 p-3">
            <div className="col-span-12 xl:col-span-2 flex flex-col gap-3 overflow-y-auto pr-1">
              <SignalImport />
            </div>

            <div className="col-span-12 xl:col-span-7 flex flex-col gap-3 overflow-hidden">
              <WaveformControls />
              {showLeadComparison && <LeadComparisonPanel />}
              <div className={`flex-1 min-h-0 relative ${showLeadComparison ? '' : ''}`}>
                <ECGWaveformCanvas />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <RhythmBadge />
                <RRHistogram />
              </div>
              <WaveformOverlay />
            </div>

            <div className="col-span-12 xl:col-span-3 flex flex-col gap-3 overflow-y-auto pr-1">
              <HRVTimeCards />
              <HRVFrequencyChart />
              <PoincarePlot />
              <AnnotationTable />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
