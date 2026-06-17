import { create } from 'zustand';
import type { ECGSignal, AnalysisResult, BatchFileResult, ViewRange, RhythmSegment } from '@/types/ecg';
import { analyzeSignal } from '@/utils/signal/analyze';
import { generateSyntheticECG, generateIrregularECG } from '@/utils/signal/syntheticData';

interface ECGState {
  currentSignal: ECGSignal | null;
  currentResult: AnalysisResult | null;
  currentLeadIndex: number;
  viewRange: ViewRange;
  zoomLevel: number;
  isAnalyzing: boolean;
  error: string | null;
  annotations: RhythmSegment[];
  batchResults: BatchFileResult[];
  cursorPosition: number | null;

  setSignal: (signal: ECGSignal) => void;
  setLead: (index: number) => void;
  setViewRange: (range: ViewRange) => void;
  setZoomLevel: (level: number) => void;
  setCursorPosition: (pos: number | null) => void;
  runAnalysis: () => Promise<void>;
  addRPeak: (sampleIdx: number) => void;
  removeRPeak: (sampleIdx: number) => void;
  updateAnnotations: (annotations: RhythmSegment[]) => void;
  addBatchFiles: (files: File[]) => void;
  processBatch: () => Promise<void>;
  clearBatch: () => void;
  loadDemo: (type?: 'normal' | 'tachycardia' | 'bradycardia' | 'irregular') => void;
  clearAll: () => void;
}

export const useECGStore = create<ECGState>((set, get) => ({
  currentSignal: null,
  currentResult: null,
  currentLeadIndex: 0,
  viewRange: { startSample: 0, endSample: 2500 },
  zoomLevel: 1,
  isAnalyzing: false,
  error: null,
  annotations: [],
  batchResults: [],
  cursorPosition: null,

  setSignal: (signal) => {
    const totalSamples = signal.leads[0]?.samples.length || 0;
    const windowSize = Math.min(totalSamples, Math.floor(signal.sampleRate * 10));
    set({
      currentSignal: signal,
      currentLeadIndex: 0,
      currentResult: null,
      viewRange: { startSample: 0, endSample: windowSize },
      zoomLevel: 1,
      annotations: [],
      error: null,
    });
    setTimeout(() => get().runAnalysis(), 50);
  },

  setLead: (index) => set({ currentLeadIndex: index }),

  setViewRange: (range) => set({ viewRange: range }),

  setZoomLevel: (level) => {
    const clamped = Math.max(0.2, Math.min(10, level));
    const state = get();
    if (!state.currentSignal) return;
    const totalSamples = state.currentSignal.leads[0].samples.length;
    const center = (state.viewRange.startSample + state.viewRange.endSample) / 2;
    const windowSize = Math.floor((2500 / state.zoomLevel) * clamped);
    const start = Math.max(0, Math.floor(center - windowSize / 2));
    const end = Math.min(totalSamples, start + windowSize);
    set({ zoomLevel: clamped, viewRange: { startSample: start, endSample: end } });
  },

  setCursorPosition: (pos) => set({ cursorPosition: pos }),

  runAnalysis: async () => {
    const state = get();
    if (!state.currentSignal) return;
    set({ isAnalyzing: true, error: null });
    try {
      await new Promise(r => setTimeout(r, 100));
      const result = analyzeSignal(state.currentSignal, state.currentLeadIndex);
      set({ currentResult: result, annotations: result.rhythmClassification.segments });
    } catch (err: any) {
      set({ error: err.message || '分析失败' });
    } finally {
      set({ isAnalyzing: false });
    }
  },

  addRPeak: (sampleIdx) => {
    const state = get();
    if (!state.currentResult) return;
    const peaks = [...state.currentResult.rPeaks, sampleIdx].sort((a, b) => a - b);
    const rrIntervals: number[] = [];
    for (let i = 1; i < peaks.length; i++) {
      rrIntervals.push(((peaks[i] - peaks[i - 1]) / (state.currentSignal?.sampleRate || 250)) * 1000);
    }
    set({
      currentResult: { ...state.currentResult, rPeaks: peaks, rrIntervals },
    });
  },

  removeRPeak: (sampleIdx) => {
    const state = get();
    if (!state.currentResult) return;
    const peaks = state.currentResult.rPeaks.filter(p => Math.abs(p - sampleIdx) > 5);
    const rrIntervals: number[] = [];
    for (let i = 1; i < peaks.length; i++) {
      rrIntervals.push(((peaks[i] - peaks[i - 1]) / (state.currentSignal?.sampleRate || 250)) * 1000);
    }
    set({
      currentResult: { ...state.currentResult, rPeaks: peaks, rrIntervals },
    });
  },

  updateAnnotations: (annotations) => set({ annotations }),

  addBatchFiles: (files) => {
    const batchFiles: BatchFileResult[] = files.map(f => ({
      id: 'batch-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      fileName: f.name,
      status: 'pending',
      progress: 0,
    }));
    (batchFiles as any)._files = files;
    set({ batchResults: [...get().batchResults, ...batchFiles] });
  },

  processBatch: async () => {
    const state = get();
    const { importECGFile } = await import('../utils/fileIO/parsers');
    const files = (state.batchResults as any)._files || [];
    
    for (let i = 0; i < state.batchResults.length; i++) {
      const item = state.batchResults[i];
      if (item.status !== 'pending') continue;
      
      set({
        batchResults: state.batchResults.map((b, idx) =>
          idx === i ? { ...b, status: 'processing' as const, progress: 10 } : b
        ),
      });

      try {
        const file = files[i];
        let signal: ECGSignal;
        if (file) {
          signal = await importECGFile(file, 250);
        } else {
          signal = generateSyntheticECG(30, 250, 60 + Math.random() * 40);
        }
        set({
          batchResults: get().batchResults.map((b, idx) =>
            idx === i ? { ...b, progress: 50 } : b
          ),
        });
        const result = analyzeSignal(signal, 0);
        set({
          batchResults: get().batchResults.map((b, idx) =>
            idx === i ? { ...b, status: 'completed' as const, progress: 100, result } : b
          ),
        });
      } catch (err: any) {
        set({
          batchResults: get().batchResults.map((b, idx) =>
            idx === i ? { ...b, status: 'error' as const, error: err.message } : b
          ),
        });
      }
    }
  },

  clearBatch: () => set({ batchResults: [] }),

  loadDemo: (type = 'normal') => {
    let signal: ECGSignal;
    switch (type) {
      case 'tachycardia':
        signal = generateSyntheticECG(60, 250, 120, 0.02, 3);
        break;
      case 'bradycardia':
        signal = generateSyntheticECG(60, 250, 45, 0.02, 3);
        break;
      case 'irregular':
        signal = generateIrregularECG(60, 250, 3);
        break;
      default:
        signal = generateSyntheticECG(60, 250, 75, 0.02, 3);
    }
    get().setSignal(signal);
  },

  clearAll: () => set({
    currentSignal: null,
    currentResult: null,
    annotations: [],
    error: null,
  }),
}));
