import { useState, useMemo } from 'react';
import { useECGStore } from '@/store/useECGStore';
import { Activity, Layers, Upload, Play, Trash2, Download, FileText, CheckCircle, AlertTriangle, Clock, Loader2, FileSpreadsheet, FileJson, ChevronDown, AlertOctagon, Gauge, ShieldCheck, ShieldAlert, ShieldX } from 'lucide-react';
import { 
  exportSummaryCSV, exportBatchDetailCSV, exportAnalysisCSV, exportFailureLogCSV,
  exportDatasetQCReport, evaluateFileQC, scoreColor, scoreBadge
} from '@/utils/fileIO/parsers';
import { getRhythmLabel, getRhythmColor } from '@/utils/signal/rhythmClassifier';
import { Link } from 'react-router-dom';

export default function BatchProcessor() {
  const { batchResults, addBatchFiles, processBatch, clearBatch, batchFiles, batchSignals } = useECGStore();
  const [isProcessing, setIsProcessing] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [showQCPanel, setShowQCPanel] = useState(true);

  const handleExportFailureLog = () => {
    if (batchResults.length === 0) return;
    const csv = exportFailureLogCSV(batchResults.map(b => ({
      fileName: b.fileName,
      status: b.status,
      error: b.error,
    })));
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ecg_batch_failure_log.csv';
    a.click();
    URL.revokeObjectURL(url);
    setShowExportMenu(false);
  };

  const handleExportQCReport = () => {
    if (batchResults.length === 0) return;
    const csv = exportDatasetQCReport(
      batchResults.map(b => ({
        fileName: b.fileName,
        status: b.status,
        result: b.result,
        error: b.error,
      })),
      batchSignals
    );
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ecg_dataset_qc_report.csv';
    a.click();
    URL.revokeObjectURL(url);
    setShowExportMenu(false);
  };

  const qcSummary = useMemo(() => {
    const qcList = batchResults.map(b => 
      evaluateFileQC(
        { fileName: b.fileName, status: b.status, result: b.result, error: b.error },
        batchSignals.get(b.fileName) || batchSignals.get(b.id)
      )
    );
    const total = qcList.length;
    const included = qcList.filter(q => q.includeInStudy).length;
    const failed = qcList.filter(q => q.status === 'error').length;
    const avgScore = total > 0
      ? Math.round(qcList
          .filter(q => q.qualityScore !== undefined)
          .reduce((s, q) => s + (q.qualityScore || 0), 0) / Math.max(1, total - failed))
      : 0;
    const lowQualityCount = qcList.filter(q => q.qualityScore !== undefined && q.qualityScore < 55).length;
    const passRate = total > 0 ? (included / total) * 100 : 0;
    return { qcList, total, included, failed, avgScore, lowQualityCount, passRate };
  }, [batchResults, batchSignals]);

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      addBatchFiles(Array.from(e.target.files));
    }
  };

  const handleProcess = async () => {
    setIsProcessing(true);
    await processBatch();
    setIsProcessing(false);
  };

  const handleExportSummaryCSV = () => {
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
    setShowExportMenu(false);
  };

  const handleExportDetailCSV = () => {
    if (batchResults.length === 0) return;
    const csv = exportBatchDetailCSV(batchResults.map(b => ({
      fileName: b.fileName,
      result: b.result!,
      error: b.error,
    })));
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ecg_batch_detail_report.csv';
    a.click();
    URL.revokeObjectURL(url);
    setShowExportMenu(false);
  };

  const handleExportPerFileCSV = () => {
    const completed = batchResults.filter(b => b.status === 'completed' && b.result);
    if (completed.length === 0) return;
    completed.forEach((b) => {
      const csv = exportAnalysisCSV({
        id: b.id,
        fileName: b.fileName,
        sampleRate: 250,
        duration: b.result ? (b.result.rPeaks.length > 0 ? (b.result.rPeaks[b.result.rPeaks.length - 1] / 250) : 0) : 0,
        leads: [{ name: 'I', samples: new Float32Array(0) }],
        createdAt: Date.now(),
      }, b.result!, 'I');
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = b.fileName.replace(/\.[^.]+$/, '') + '_analysis.csv';
      a.click();
      URL.revokeObjectURL(url);
    });
    setShowExportMenu(false);
  };

  const completedCount = batchResults.filter(b => b.status === 'completed').length;
  const avgHR = completedCount > 0
    ? batchResults.filter(b => b.result).reduce((s, b) => s + (b.result?.heartRate || 0), 0) / completedCount
    : 0;
  const avgSDNN = completedCount > 0
    ? batchResults.filter(b => b.result).reduce((s, b) => s + (b.result?.hrvTimeDomain.sdnn || 0), 0) / completedCount
    : 0;

  const statusIcon = (status: string) => {
    switch (status) {
      case 'completed': return <CheckCircle size={16} className="text-emerald-400" />;
      case 'processing': return <Loader2 size={16} className="text-ecg-cyan animate-spin" />;
      case 'error': return <AlertTriangle size={16} className="text-rose-400" />;
      default: return <Clock size={16} className="text-slate-500" />;
    }
  };

  const hasPending = batchResults.some(b => b.status === 'pending');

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
              <div className="text-3xl font-bold font-mono text-rose-400">
                {avgHR.toFixed(1)}<span className="text-base ml-1">bpm</span>
              </div>
            </div>
            <div className="ecg-card p-4 border-l-4 border-l-violet-500">
              <div className="text-xs text-slate-400 mb-1">平均 SDNN</div>
              <div className="text-3xl font-bold font-mono text-violet-400">
                {avgSDNN.toFixed(1)}<span className="text-base ml-1">ms</span>
              </div>
            </div>
          </div>

          {qcSummary.total > 0 && (
            <div className="ecg-card p-4 overflow-hidden">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Gauge size={16} className="text-ecg-cyan" />
                  <h3 className="text-sm font-semibold text-slate-200">数据集质控总览</h3>
                </div>
                <button
                  onClick={() => setShowQCPanel(!showQCPanel)}
                  className="text-[10px] text-slate-500 hover:text-slate-300 transition"
                >
                  {showQCPanel ? '收起' : '展开'}
                </button>
              </div>

              {showQCPanel && (
                <>
                  <div className="grid grid-cols-5 gap-3 mb-4">
                    <div className="bg-ecg-bg/60 rounded-lg p-3 text-center border border-ecg-border/20">
                      <div className="text-[10px] text-slate-500 mb-1">建议纳入研究</div>
                      <div className="text-2xl font-bold font-mono" style={{ color: qcSummary.passRate >= 70 ? '#10B981' : qcSummary.passRate >= 40 ? '#F59E0B' : '#EF4444' }}>
                        {qcSummary.included}/{qcSummary.total}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        通过率 {qcSummary.passRate.toFixed(0)}%
                      </div>
                    </div>
                    <div className="bg-ecg-bg/60 rounded-lg p-3 text-center border border-ecg-border/20">
                      <div className="text-[10px] text-slate-500 mb-1">平均质量评分</div>
                      <div className="text-2xl font-bold font-mono" style={{ color: scoreColor(qcSummary.avgScore) }}>
                        {qcSummary.avgScore}
                      </div>
                      <div className="text-[10px] mt-0.5" style={{ color: scoreColor(qcSummary.avgScore) }}>
                        {scoreBadge(qcSummary.avgScore)}
                      </div>
                    </div>
                    <div className="bg-ecg-bg/60 rounded-lg p-3 text-center border border-ecg-border/20">
                      <div className="text-[10px] text-slate-500 mb-1 flex items-center justify-center gap-0.5">
                        <ShieldCheck size={10} className="text-emerald-400" /> 可用
                      </div>
                      <div className="text-2xl font-bold font-mono text-emerald-400">
                        {qcSummary.included}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        建议纳入
                      </div>
                    </div>
                    <div className="bg-ecg-bg/60 rounded-lg p-3 text-center border border-ecg-border/20">
                      <div className="text-[10px] text-slate-500 mb-1 flex items-center justify-center gap-0.5">
                        <ShieldAlert size={10} className="text-amber-400" /> 低质量
                      </div>
                      <div className="text-2xl font-bold font-mono text-amber-400">
                        {qcSummary.lowQualityCount}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        评分 &lt; 55
                      </div>
                    </div>
                    <div className="bg-ecg-bg/60 rounded-lg p-3 text-center border border-ecg-border/20">
                      <div className="text-[10px] text-slate-500 mb-1 flex items-center justify-center gap-0.5">
                        <ShieldX size={10} className="text-rose-400" /> 失败
                      </div>
                      <div className="text-2xl font-bold font-mono text-rose-400">
                        {qcSummary.failed}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        解析/分析失败
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-ecg-border/30 max-h-44 overflow-y-auto">
                    <table className="w-full text-[10px]">
                      <thead className="bg-ecg-bg/80 text-slate-400 sticky top-0">
                        <tr>
                          <th className="py-1.5 px-2 text-left font-medium">文件名</th>
                          <th className="py-1.5 px-2 text-center font-medium">质量分</th>
                          <th className="py-1.5 px-2 text-center font-medium">等级</th>
                          <th className="py-1.5 px-2 text-center font-medium">低质量导联</th>
                          <th className="py-1.5 px-2 text-center font-medium">推荐导联</th>
                          <th className="py-1.5 px-2 text-center font-medium">纳入建议</th>
                          <th className="py-1.5 px-2 text-left font-medium">备注</th>
                        </tr>
                      </thead>
                      <tbody>
                        {qcSummary.qcList.map((q, idx) => (
                          <tr key={idx} className="border-t border-ecg-border/20 hover:bg-ecg-bg/40">
                            <td className="py-1.5 px-2 font-mono text-slate-300 truncate max-w-[200px]">{q.fileName}</td>
                            <td className="py-1.5 px-2 text-center font-mono" style={{ color: scoreColor(q.qualityScore ?? 0) }}>
                              {q.qualityScore ?? '--'}
                            </td>
                            <td className="py-1.5 px-2 text-center">
                              {q.qualityLevel ? (
                                <span className="px-1.5 py-0.5 rounded" style={{ background: scoreColor(q.qualityScore ?? 0) + '18', color: scoreColor(q.qualityScore ?? 0) }}>
                                  {q.qualityLevel}
                                </span>
                              ) : <span className="text-slate-500">--</span>}
                            </td>
                            <td className="py-1.5 px-2 text-center font-mono text-slate-400">
                              {q.lowQualityLeadCount > 0 ? <span className="text-amber-400">{q.lowQualityLeadCount}</span> : '0'}
                            </td>
                            <td className="py-1.5 px-2 text-center font-mono text-cyan-400">{q.recommendedLead || '--'}</td>
                            <td className="py-1.5 px-2 text-center">
                              {q.includeInStudy ? (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400">建议纳入</span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400">不建议</span>
                              )}
                            </td>
                            <td className="py-1.5 px-2 text-slate-500 max-w-[200px] truncate" title={q.includeReason}>
                              {q.includeReason}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          <div className="ecg-card p-5 flex-1 flex flex-col min-h-0">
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
                  disabled={isProcessing || !hasPending}
                  className="ecg-btn-primary flex items-center gap-1.5 text-xs disabled:opacity-50"
                >
                  <Play size={14} />
                  {isProcessing ? '处理中...' : '开始批量分析'}
                </button>
                {batchResults.length > 0 && (
                  <div className="relative">
                    <button
                      onClick={() => setShowExportMenu(!showExportMenu)}
                      className="ecg-btn-secondary flex items-center gap-1.5 text-xs"
                    >
                      <Download size={14} /> 导出报告 <ChevronDown size={12} />
                    </button>
                    {showExportMenu && (
                      <>
                        <div className="fixed inset-0 z-10" onClick={() => setShowExportMenu(false)} />
                        <div className="absolute right-0 mt-2 w-64 ecg-card z-20 py-1 overflow-hidden">
                          <button
                            onClick={handleExportSummaryCSV}
                            disabled={completedCount === 0}
                            className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition disabled:opacity-40 ${
                              completedCount > 0 ? 'text-slate-300 hover:bg-ecg-bg hover:text-ecg-cyan' : 'text-slate-600 cursor-not-allowed'
                            }`}
                          >
                            <FileSpreadsheet size={14} />
                            汇总CSV（关键指标+分段摘要+异常）
                          </button>
                          <button
                            onClick={handleExportDetailCSV}
                            disabled={batchResults.filter(b => b.result || b.error).length === 0}
                            className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition disabled:opacity-40 ${
                              (completedCount > 0 || batchResults.some(b => b.status === 'error')) 
                                ? 'text-slate-300 hover:bg-ecg-bg hover:text-violet-400' 
                                : 'text-slate-600 cursor-not-allowed'
                            }`}
                          >
                            <FileSpreadsheet size={14} />
                            研究报告CSV（汇总+全部分段明细）
                          </button>
                          <button
                            onClick={handleExportPerFileCSV}
                            disabled={completedCount === 0}
                            className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition disabled:opacity-40 ${
                              completedCount > 0 ? 'text-slate-300 hover:bg-ecg-bg hover:text-emerald-400' : 'text-slate-600 cursor-not-allowed'
                            }`}
                          >
                            <FileJson size={14} />
                            逐文件CSV（每个文件单独导出）
                          </button>
                          <div className="h-px bg-ecg-border/30 my-1" />
                          <button
                            onClick={handleExportFailureLog}
                            disabled={!batchResults.some(b => b.status === 'error')}
                            className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition disabled:opacity-40 ${
                              batchResults.some(b => b.status === 'error') 
                                ? 'text-slate-300 hover:bg-ecg-bg hover:text-rose-400' 
                                : 'text-slate-600 cursor-not-allowed'
                            }`}
                          >
                            <AlertOctagon size={14} />
                            失败清单CSV（错误原因汇总）
                          </button>
                          <div className="h-px bg-ecg-border/30 my-1" />
                          <button
                            onClick={handleExportQCReport}
                            disabled={batchResults.filter(b => b.status !== 'pending').length === 0}
                            className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition disabled:opacity-40 ${
                              batchResults.filter(b => b.status !== 'pending').length > 0 
                                ? 'text-slate-300 hover:bg-ecg-bg hover:text-cyan-300' 
                                : 'text-slate-600 cursor-not-allowed'
                            }`}
                          >
                            <ShieldCheck size={14} />
                            数据集质控报告（纳入建议+评分）
                          </button>
                        </div>
                      </>
                    )}
                  </div>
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
              <div className="flex-1 flex flex-col items-center justify-center text-center">
                <div className="w-16 h-16 rounded-2xl bg-ecg-border/30 flex items-center justify-center mb-4">
                  <FileText size={32} className="text-slate-500" />
                </div>
                <p className="text-slate-400 mb-1">暂无处理任务</p>
                <p className="text-xs text-slate-600 mb-4">点击"添加文件"上传ECG文件开始批量分析</p>
                <label className="ecg-btn-primary flex items-center gap-1.5 cursor-pointer text-sm px-5 py-2.5">
                  <Upload size={16} />
                  选择ECG文件
                  <input type="file" multiple accept=".csv,.txt,.dat" className="hidden" onChange={handleFiles} />
                </label>
              </div>
            ) : (
              <div className="flex-1 overflow-auto rounded-lg border border-ecg-border/30">
                <table className="w-full text-xs">
                  <thead className="bg-ecg-bg/80 sticky top-0 z-10 backdrop-blur">
                    <tr className="text-slate-400 text-left">
                      <th className="py-3 px-4 w-12">状态</th>
                      <th className="py-3 px-4">文件名</th>
                      <th className="py-3 px-4 w-20">心率</th>
                      <th className="py-3 px-4 w-24">SDNN</th>
                      <th className="py-3 px-4 w-24">RMSSD</th>
                      <th className="py-3 px-4 w-20">LF/HF</th>
                      <th className="py-3 px-4 w-20">QRS</th>
                      <th className="py-3 px-4 w-20">QTc</th>
                      <th className="py-3 px-4 w-28">心律类型</th>
                      <th className="py-3 px-4 w-36">进度</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batchResults.map((item) => (
                      <>
                        <tr key={item.id} className="border-t border-ecg-border/30 hover:bg-ecg-bg/40 cursor-pointer"
                            onClick={() => item.result && setExpandedRow(expandedRow === item.id ? null : item.id)}>
                          <td className="py-3 px-4">{statusIcon(item.status)}</td>
                          <td className="py-3 px-4 font-mono text-slate-300">
                            <div className="flex items-center gap-2">
                              {item.result && (
                                <ChevronDown size={12} className={`text-slate-500 transition-transform ${expandedRow === item.id ? 'rotate-180' : ''}`} />
                              )}
                              <div className="max-w-[300px] truncate">{item.fileName}</div>
                            </div>
                            {item.status === 'error' && item.error && (
                              <div className="text-[10px] text-rose-400 mt-0.5">错误: {item.error}</div>
                            )}
                          </td>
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
                        {expandedRow === item.id && item.result && (
                          <tr className="border-t border-ecg-border/20 bg-ecg-bg/30">
                            <td colSpan={10} className="py-3 px-10">
                              <div className="text-[11px] text-slate-400 mb-2 font-semibold">节律分段明细（{item.result.rhythmClassification.segments.length}段）</div>
                              <div className="flex flex-wrap gap-1.5">
                                {item.result.rhythmClassification.segments.map((seg, idx) => (
                                  <span 
                                    key={idx}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium"
                                    style={{ 
                                      backgroundColor: getRhythmColor(seg.type) + '18',
                                      color: getRhythmColor(seg.type),
                                      border: `1px solid ${getRhythmColor(seg.type)}40`
                                    }}
                                  >
                                    #{idx + 1}
                                    {getRhythmLabel(seg.type)}
                                    <span className="text-slate-500 ml-0.5 font-mono">
                                      [{seg.startIndex}-{seg.endIndex}]
                                    </span>
                                  </span>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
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
