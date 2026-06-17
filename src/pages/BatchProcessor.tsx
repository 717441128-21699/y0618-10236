import { useState } from 'react';
import { useECGStore } from '../store/useECGStore';
import { Activity, Layers, Upload, Play, Trash2, Download, FileText, CheckCircle, AlertTriangle, Clock, Loader2 } from 'lucide-react';
import { exportSummaryCSV } from '../utils/fileIO/parsers';
import { generateSyntheticECG } from '../utils/signal/syntheticData';
import { analyzeSignal } from '../utils/signal/analyze';
import { getRhythmLabel, getRhythmColor } from '../utils/signal/rhythmClassifier';
import { Link } from 'react-router-dom';

export default function BatchProcessor() {
  const { batchResults, addBatchFiles, processBatch, clearBatch } = useECGStore();
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      addBatchFiles(Array.from(e.target.files));
    }
  };

  const handleProcess = async () => {
    setIsProcessing(true);
    const results: any[] = [];
    
    for (let i = 0; i < 8; i++) {
      const types = [65, 75, 85, 95, 110, 55, 72, 88];
      const signal = generateSyntheticECG(30, 250, types[i], 0.02 + Math.random() * 0.03);
      const id = 'synth-' + i;
      
      const existing = batchResults.find(b => b.fileName.includes(`demo_${i}`));
      if (!existing) {
        const result = analyzeSignal(signal, 0);
        results.push({
          id,
          fileName: `demo_${i}_${types[i]}bpm.csv`,
          status: 'completed' as const,
          progress: 100,
          result,
        });
      }
    }

    if (results.length > 0 && batchResults.length === 0) {
      useECGStore.setState({ batchResults: results });
    }

    await processBatch();
    setIsProcessing(false);
  };

  const handleExportCSV = () => {
    const completed = batchResults.filter(b => b.status === 'completed' && b.result);
    if (completed.length === 0) return;
    const csv = exportSummaryCSV(completed.map(b => ({ fileName: b.fileName, result: b.result! })));
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ecg_batch_summary.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const completedCount = batchResults.filter(b => b.status === 'completed').length;
  const avgHR = batchResults.filter(b => b.result).reduce((s, b) => s + (b.result?.heartRate || 0), 0) / Math.max(1, completedCount);
  const avgSDNN = batchResults.filter(b => b.result).reduce((s, b) => s + (b.result?.hrvTimeDomain.sdnn || 0), 0) / Math.max(1, completedCount);

  const statusIcon = (status: string) => {
    switch (status) {
      case 'completed': return <CheckCircle size={16} className="text-emerald-400" />;
      case 'processing': return <Loader2 size={16} className="text-ecg-cyan animate-spin" />;
      case 'error': return <AlertTriangle size={16} className="text-rose-400" />;
      default: return <Clock size={16} className="text-slate-500" />;
    }
  };

  return (
    <div className="h-full flex flex-col bg-ecg-bg overflow-hidden">
      <div className="h-14 flex items-center justify-between px-6 border-b border-ecg-border/50 glass-panel">
        <div className="flex items-center gap-4">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-violet-500/30">
            <Layers size={20} className="text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold gradient-text">批量处理中心</h1>
            <p className="text-[10px] text-slate-500">多文件ECG并行分析 · 汇总统计 · 数据集导出</p>
          </div>
        </div>
        <Link to="/" className="text-xs text-slate-400 hover:text-ecg-cyan flex items-center gap-1">
          <Activity size={14} /> 返回单文件分析
        </Link>
      </div>

      <div className="flex-1 overflow-hidden p-6">
        <div className="h-full max-w-7xl mx-auto flex flex-col gap-5">
          <div className="grid grid-cols-4 gap-4">
            <div className="ecg-card p-4">
              <div className="text-xs text-slate-400 mb-1">文件总数</div>
              <div className="text-3xl font-bold font-mono text-slate-100">{batchResults.length}</div>
            </div>
            <div className="ecg-card p-4 border-l-4 border-l-emerald-500">
              <div className="text-xs text-slate-400 mb-1">已完成</div>
              <div className="text-3xl font-bold font-mono text-emerald-400">{completedCount}</div>
            </div>
            <div className="ecg-card p-4 border-l-4 border-l-rose-500">
              <div className="text-xs text-slate-400 mb-1">平均心率</div>
              <div className="text-3xl font-bold font-mono text-rose-400">{avgHR.toFixed(1)}<span className="text-base ml-1">bpm</span></div>
            </div>
            <div className="ecg-card p-4 border-l-4 border-l-violet-500">
              <div className="text-xs text-slate-400 mb-1">平均 SDNN</div>
              <div className="text-3xl font-bold font-mono text-violet-400">{avgSDNN.toFixed(1)}<span className="text-base ml-1">ms</span></div>
            </div>
          </div>

          <div className="ecg-card p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                <Upload size={16} className="text-ecg-cyan" />
                任务队列
              </h2>
              <div className="flex items-center gap-2">
                <label className="ecg-btn-secondary flex items-center gap-1.5 cursor-pointer text-xs">
                  <Upload size={14} />
                  添加文件
                  <input type="file" multiple accept=".csv,.txt,.dat" className="hidden" onChange={handleFiles} />
                </label>
                <button
                  onClick={handleProcess}
                  disabled={isProcessing || batchResults.length === 0}
                  className="ecg-btn-primary flex items-center gap-1.5 text-xs disabled:opacity-50"
                >
                  <Play size={14} />
                  {isProcessing ? '处理中...' : '开始批量分析'}
                </button>
                {batchResults.filter(b => b.status === 'completed').length > 0 && (
                  <button
                    onClick={handleExportCSV}
                    className="ecg-btn-secondary flex items-center gap-1.5 text-xs"
                  >
                    <Download size={14} /> 导出CSV
                  </button>
                )}
                <button
                  onClick={clearBatch}
                  disabled={batchResults.length === 0}
                  className="ecg-btn-secondary flex items-center gap-1.5 text-xs text-rose-400 disabled:opacity-50"
                >
                  <Trash2 size={14} /> 清空
                </button>
              </div>
            </div>

            {batchResults.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <div className="w-16 h-16 rounded-2xl bg-ecg-border/30 flex items-center justify-center mb-4">
                  <FileText size={32} className="text-slate-500" />
                </div>
                <p className="text-slate-400 mb-1">暂无处理任务</p>
                <p className="text-xs text-slate-600 mb-4">添加ECG文件或点击"开始批量分析"加载演示数据</p>
              </div>
            ) : (
              <div className="overflow-auto max-h-[calc(100vh-380px)] rounded-lg border border-ecg-border/30">
                <table className="w-full text-xs">
                  <thead className="bg-ecg-bg/80 sticky top-0 z-10 backdrop-blur">
                    <tr className="text-slate-400 text-left">
                      <th className="py-3 px-4">状态</th>
                      <th className="py-3 px-4">文件名</th>
                      <th className="py-3 px-4">心率</th>
                      <th className="py-3 px-4">SDNN</th>
                      <th className="py-3 px-4">RMSSD</th>
                      <th className="py-3 px-4">LF/HF</th>
                      <th className="py-3 px-4">QRS</th>
                      <th className="py-3 px-4">QTc</th>
                      <th className="py-3 px-4">心律类型</th>
                      <th className="py-3 px-4 w-32">进度</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batchResults.map((item) => (
                      <tr key={item.id} className="border-t border-ecg-border/30 hover:bg-ecg-bg/40">
                        <td className="py-3 px-4">{statusIcon(item.status)}</td>
                        <td className="py-3 px-4 font-mono text-slate-300 max-w-[220px] truncate">{item.fileName}</td>
                        <td className="py-3 px-4 font-mono">
                          {item.result ? <span className="text-rose-400">{item.result.heartRate.toFixed(0)}</span> : <span className="text-slate-600">--</span>}
                        </td>
                        <td className="py-3 px-4 font-mono">
                          {item.result ? <span className="text-violet-400">{item.result.hrvTimeDomain.sdnn.toFixed(1)}</span> : <span className="text-slate-600">--</span>}
                        </td>
                        <td className="py-3 px-4 font-mono">
                          {item.result ? <span className="text-amber-400">{item.result.hrvTimeDomain.rmssd.toFixed(1)}</span> : <span className="text-slate-600">--</span>}
                        </td>
                        <td className="py-3 px-4 font-mono">
                          {item.result ? <span className="text-cyan-400">{item.result.hrvFrequencyDomain.lfHfRatio.toFixed(2)}</span> : <span className="text-slate-600">--</span>}
                        </td>
                        <td className="py-3 px-4 font-mono">
                          {item.result ? <span className="text-emerald-400">{item.result.waveformMeasurements.qrsDuration.toFixed(0)}</span> : <span className="text-slate-600">--</span>}
                        </td>
                        <td className="py-3 px-4 font-mono">
                          {item.result ? <span className="text-sky-400">{item.result.waveformMeasurements.qtc.toFixed(0)}</span> : <span className="text-slate-600">--</span>}
                        </td>
                        <td className="py-3 px-4">
                          {item.result ? (
                            <span 
                              className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium"
                              style={{ 
                                backgroundColor: getRhythmColor(item.result.rhythmClassification.type) + '22',
                                color: getRhythmColor(item.result.rhythmClassification.type)
                              }}
                            >
                              {getRhythmLabel(item.result.rhythmClassification.type)}
                            </span>
                          ) : (
                            <span className="text-slate-600">--</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 bg-ecg-border/50 rounded-full overflow-hidden">
                              <div 
                                className="h-full rounded-full transition-all duration-500"
                                style={{ 
                                  width: `${item.progress}%`,
                                  background: item.status === 'error' 
                                    ? '#EF4444' 
                                    : item.status === 'completed' 
                                    ? '#10B981' 
                                    : 'linear-gradient(90deg, #06B6D4, #A855F7)'
                                }}
                              />
                            </div>
                            <span className="text-[10px] text-slate-500 font-mono w-8 text-right">{item.progress}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
