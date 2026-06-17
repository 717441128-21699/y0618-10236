import { create } from 'zustand';
import type { ECGSignal, AnalysisResult, BatchFileResult, ViewRange, RhythmSegment } from '@/types/ecg';
import { analyzeSignal } from '@/utils/signal/analyze';
import { generateSyntheticECG, generateIrregularECG } from '@/utils/signal/syntheticData';

export interface LeadCompareResult {
  leadIndex: number;
  leadName: string;
  result: AnalysisResult;
}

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
  batchFiles: Map<string, File>;
  batchSignals: Map<string, ECGSignal>;
  cursorPosition: number | null;
  leadCompareResults: LeadCompareResult[];
  isComparingLeads: boolean;
  showLeadComparison: boolean;
  lastAnalysisLeadIndex: number;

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
  runLeadComparison: () => Promise<void>;
  toggleLeadComparison: () => void;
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
  batchFiles: new Map(),
  batchSignals: new Map(),
  cursorPosition: null,
  leadCompareResults: [],
  isComparingLeads: false,
  showLeadComparison: false,
  lastAnalysisLeadIndex: -1,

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
      leadCompareResults: [],
      showLeadComparison: false,
      lastAnalysisLeadIndex: -1,
    });
    setTimeout(() => get().runAnalysis(), 50);
  },

  setLead: (index) => {
    set({ currentLeadIndex: index, leadCompareResults: [], showLeadComparison: false });
    setTimeout(() => get().runAnalysis(), 0);
  },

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
      
      const leadChanged = state.lastAnalysisLeadIndex !== state.currentLeadIndex;
      const annotationsEmpty = state.annotations.length === 0;
      const isFirstAnalysis = state.lastAnalysisLeadIndex === -1;
      
      let finalAnnotations = state.annotations;
      let finalResult = result;
      
      if (leadChanged || annotationsEmpty || isFirstAnalysis) {
        finalAnnotations = result.rhythmClassification.segments;
        finalResult = result;
      } else {
        const typeCounts: Record<string, number> = {};
        let maxCount = 0;
        let maxType = state.annotations[0]?.type || 'normal';
        state.annotations.forEach(seg => {
          typeCounts[seg.type] = (typeCounts[seg.type] || 0) + 1;
          if (typeCounts[seg.type] > maxCount) {
            maxCount = typeCounts[seg.type];
            maxType = seg.type;
          }
        });
        const total = state.annotations.reduce((s, a) => s + (a.endIndex - a.startIndex + 1), 0) || 1;
        const confidence = maxCount / total;
        finalResult = {
          ...result,
          rhythmClassification: {
            type: maxType,
            confidence,
            segments: [...state.annotations],
          }
        };
        finalAnnotations = state.annotations;
      }
      
      set({ 
        currentResult: finalResult, 
        annotations: finalAnnotations,
        lastAnalysisLeadIndex: state.currentLeadIndex,
      });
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

  updateAnnotations: (annotations) => {
    const state = get();
    if (!state.currentResult) {
      set({ annotations });
      return;
    }
    const typeCounts: Record<string, number> = {};
    let maxType = 'normal';
    let maxCount = 0;
    for (const seg of annotations) {
      typeCounts[seg.type] = (typeCounts[seg.type] || 0) + 1;
      if (typeCounts[seg.type] > maxCount) {
        maxCount = typeCounts[seg.type];
        maxType = seg.type;
      }
    }
    const total = annotations.length;
    const confidence = total > 0 ? maxCount / total : 0.5;
    set({
      annotations,
      currentResult: {
        ...state.currentResult,
        rhythmClassification: {
          ...state.currentResult.rhythmClassification,
          type: maxType as any,
          confidence,
          segments: annotations,
        },
      },
    });
  },

  addBatchFiles: (files) => {
    const batchFilesMap = new Map(get().batchFiles);
    const newBatchResults: BatchFileResult[] = [];
    
    for (const file of files) {
      const id = 'batch-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
      batchFilesMap.set(id, file);
      newBatchResults.push({
        id,
        fileName: file.name,
        status: 'pending',
        progress: 0,
      });
    }
    
    set({
      batchResults: [...get().batchResults, ...newBatchResults],
      batchFiles: batchFilesMap,
    });
  },

  processBatch: async () => {
    const state = get();
    const { importECGFile } = await import('@/utils/fileIO/parsers');
    
    for (let i = 0; i < state.batchResults.length; i++) {
      const item = state.batchResults[i];
      if (item.status !== 'pending') continue;
      
      const currentState = get();
      set({
        batchResults: currentState.batchResults.map((b, idx) =>
          idx === i ? { ...b, status: 'processing' as const, progress: 10 } : b
        ),
      });

      try {
        const file = currentState.batchFiles.get(item.id);
        if (!file) {
          throw new Error('文件不存在或已失效');
        }
        
        const signal = await importECGFile(file, 250);
        
        const newSignals = new Map(get().batchSignals);
        newSignals.set(item.id, signal);
        newSignals.set(item.fileName, signal);
        set({
          batchSignals: newSignals,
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
            idx === i ? { ...b, status: 'error' as const, error: err.message || '处理失败' } : b
          ),
        });
      }
    }
  },

  clearBatch: () => set({ batchResults: [], batchFiles: new Map(), batchSignals: new Map() }),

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
    leadCompareResults: [],
    showLeadComparison: false,
  }),

  runLeadComparison: async () => {
    const state = get();
    if (!state.currentSignal) return;
    set({ isComparingLeads: true });
    try {
      const results: LeadCompareResult[] = [];
      for (let i = 0; i < state.currentSignal.leads.length; i++) {
        const result = analyzeSignal(state.currentSignal, i);
        results.push({
          leadIndex: i,
          leadName: state.currentSignal.leads[i].name,
          result,
        });
      }
      set({ leadCompareResults: results });
    } finally {
      set({ isComparingLeads: false });
    }
  },

  toggleLeadComparison: () => {
    const state = get();
    if (!state.showLeadComparison && state.leadCompareResults.length === 0 && state.currentSignal) {
      state.runLeadComparison();
    }
    set({ showLeadComparison: !state.showLeadComparison });
  },
}));
