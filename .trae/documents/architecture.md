## 1. 架构设计

```mermaid
graph TD
    subgraph "前端层 (React 18)"
        A["UI 组件层"] --> B["状态管理层 (Zustand)"]
        B --> C["信号处理算法层 (Web Worker)"]
        C --> D["Canvas/WebGL 渲染层"]
    end
    
    subgraph "数据层"
        E["信号数据缓存 (Float32Array)"]
        F["标注数据 (IndexedDB)"]
        G["分析结果缓存"]
    end
    
    subgraph "核心算法模块"
        H["Pan-Tompkins R波检测"]
        I["HRV时域/频域分析"]
        J["心律分类引擎"]
        K["QRS波形叠加与测量"]
    end
    
    B --> E
    B --> F
    B --> G
    C --> H
    C --> I
    C --> J
    C --> K
    D --> E
```

## 2. 技术描述

- **前端框架**: React 18 + TypeScript
- **构建工具**: Vite 5
- **样式方案**: TailwindCSS 3 + 自定义CSS变量主题
- **状态管理**: Zustand（轻量级，适合高性能信号数据）
- **路由**: React Router DOM
- **图表渲染**: 原生 HTML5 Canvas 2D（高性能ECG波形绘制）+ Chart.js（统计图表）
- **后台计算**: Web Workers（避免信号处理阻塞UI主线程）
- **数据存储**: IndexedDB（本地存储大型标注数据）
- **图标库**: Lucide React
- **后端**: 无（纯前端应用，所有计算在浏览器端完成，便于离线使用和数据隐私保护）

## 3. 路由定义

| 路由 | 用途 |
|------|------|
| / | 主分析工作台 - 单文件ECG深度分析 |
| /batch | 批量处理中心 - 多文件队列处理与汇总 |

## 4. 核心数据模型

### 4.1 ECG信号数据结构

```typescript
interface ECGSignal {
  id: string;
  fileName: string;
  sampleRate: number;      // 采样率 (Hz)
  duration: number;        // 总时长 (秒)
  leads: LeadData[];       // 各导联数据
  createdAt: number;
}

interface LeadData {
  name: string;            // 导联名称 (I, II, V1, ...)
  samples: Float32Array;   // 信号采样值 (mV)
}
```

### 4.2 分析结果数据结构

```typescript
interface AnalysisResult {
  signalId: string;
  rPeaks: number[];              // R波位置索引
  rrIntervals: number[];         // RR间期 (ms)
  heartRate: number;             // 平均心率 (bpm)
  hrvTimeDomain: HRVTimeDomain;  // HRV时域指标
  hrvFrequencyDomain: HRVFrequencyDomain; // HRV频域指标
  rhythmClassification: RhythmResult;     // 心律分类
  waveformMeasurements: WaveformMeasurements; // 波形测量
}

interface HRVTimeDomain {
  meanRR: number;     // 平均RR间期 (ms)
  sdnn: number;       // SDNN (ms)
  rmssd: number;      // RMSSD (ms)
  pnn50: number;      // pNN50 (%)
  sdsd: number;       // SDSD (ms)
  medianRR: number;   // RR中位数 (ms)
}

interface HRVFrequencyDomain {
  totalPower: number;    // 总功率 (ms²)
  vlf: number;           // VLF (<0.04Hz)
  lf: number;            // LF (0.04-0.15Hz)
  hf: number;            // HF (0.15-0.4Hz)
  lfHfRatio: number;     // LF/HF比值
  lfNorm: number;        // LF标化值
  hfNorm: number;        // HF标化值
}

interface RhythmResult {
  type: 'normal' | 'tachycardia' | 'bradycardia' | 'irregular';
  confidence: number;
  segments: RhythmSegment[];
}

interface RhythmSegment {
  startIndex: number;
  endIndex: number;
  type: RhythmType;
  label?: string;       // 人工标注标签
}

interface WaveformMeasurements {
  prInterval: number;   // PR间期 (ms)
  qrsDuration: number;  // QRS时限 (ms)
  qtInterval: number;   // QT间期 (ms)
  qtc: number;          // 校正QT (ms)
  avgQrsTemplate: Float32Array;
}
```

## 5. 核心算法说明

### 5.1 R波检测算法 (Pan-Tompkins)
- 带通滤波 (5-15Hz) 提取QRS复合波
- 微分运算突出斜率变化
- 平方运算放大高频成分
- 移动窗口积分
- 自适应阈值检测与精定位

### 5.2 HRV频域分析
- RR间期序列重采样至均匀时间轴
- 汉宁窗加窗减少频谱泄漏
- FFT计算功率谱密度
- 按频段积分计算各频带功率

### 5.3 心律分类规则
- 正常窦性: 60≤HR≤100 bpm, SDNN<150ms, 无明显RR不齐
- 窦性心动过速: HR>100 bpm
- 窦性心动过缓: HR<60 bpm
- 心律不齐: SDNN>200ms 或 pNN50>30%

## 6. 项目结构规划

```
src/
├── components/
│   ├── ecg/
│   │   ├── ECGWaveformCanvas.tsx    # 主波形Canvas
│   │   ├── SignalImport.tsx         # 信号导入组件
│   │   ├── WaveformOverlay.tsx      # 波形叠加显示
│   │   └── CursorRuler.tsx          # 测量光标
│   ├── hrv/
│   │   ├── HRVTimeCards.tsx         # HRV时域指标卡片
│   │   ├── HRVFrequencyChart.tsx    # 频域功率谱图
│   │   └── PoincarePlot.tsx         # Poincaré散点图
│   ├── rhythm/
│   │   ├── RhythmBadge.tsx          # 心律状态徽章
│   │   ├── RRHistogram.tsx          # RR间期直方图
│   │   └── AnnotationTable.tsx      # 标注编辑表格
│   └── common/
│       ├── DataCard.tsx
│       └── ProgressBar.tsx
├── hooks/
│   ├── useECGProcessor.ts           # ECG处理Hook
│   ├── useSignalAnalysis.ts         # 分析流程控制
│   └── useCanvasRenderer.ts         # Canvas渲染Hook
├── pages/
│   ├── Analyzer.tsx                 # 主分析工作台
│   └── BatchProcessor.tsx           # 批量处理中心
├── store/
│   └── useECGStore.ts               # Zustand全局状态
├── utils/
│   ├── signal/
│   │   ├── panTompkins.ts           # R波检测
│   │   ├── hrvAnalysis.ts           # HRV分析
│   │   ├── rhythmClassifier.ts      # 心律分类
│   │   ├── waveformMeasure.ts       # 波形测量
│   │   └── filters.ts               # 数字滤波器
│   ├── fileIO/
│   │   ├── csvParser.ts
│   │   └── edfParser.ts
│   └── math/
│       ├── fft.ts                   # 快速傅里叶变换
│       └── statistics.ts            # 统计计算
└── workers/
    └── ecgProcessor.worker.ts       # Web Worker后台处理
```
