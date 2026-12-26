# CalcCraft（高数直觉实验室）技术架构设计

> 本文档定义 **CalcCraft** MVP 阶段的工程目录、核心 TypeScript 数据模型、KaTeX 安全封装规范、加权错题重现算法、HTML5 Canvas 渲染架构与多端响应式视觉方案。

---

## 1. 技术栈与核心依赖

| 维度 | 选型 | 说明 |
| :--- | :--- | :--- |
| 构建与框架 | **Vite + React 19 + TypeScript** | 极速冷启动、严格类型约束（`strict: true`） |
| 样式系统 | **Tailwind CSS v4** (`@tailwindcss/vite`) | 语义化 CSS 变量驱动亮/暗色切换，零运行时样式开销 |
| 公式排版 | **KaTeX** (`katex` + `@types/katex`) | 同步、轻量的 TeX 排版引擎，统一经由 `<MathFormula />` 渲染 |
| 图标库 | **lucide-react** | 线条克制、具现代效率工具质感的矢量图标 |
| 可视化引擎 | **原生 HTML5 Canvas 2D API** | 零重型图表库依赖，完全掌控 HiDPI 渲染、滑块 60fps 重绘与坐标映射 |
| 数据持久化 | **Browser `localStorage`** | 版本化 JSON Schema，本地持久化熟练度、错题权重、连击与闯关进度 |

---

## 2. 项目目录结构

```text
math_learn/
├── architecture.md               # 系统架构与工程规范（本文档）
├── todo.md                       # 4 阶段迭代与验收清单
├── index.html                    # 入口 HTML（含防闪烁主题初始化脚本）
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── main.tsx                  # React 挂载入口 & 引入 katex.min.css
    ├── index.css                 # Tailwind 入口 + 亮/暗色语义 Design Tokens + KaTeX 样式微调
    ├── App.tsx                   # 根路由/视图切换容器（三模块导航 + 主题状态）
    │
    ├── types/                    # 全局 TypeScript 类型定义
    │   ├── math.ts               # 公式卡片、分类枚举、训练模式类型
    │   ├── trigger.ts            # 解题触发器母题、步骤与选项类型
    │   ├── sandbox.ts            # 沙盒函数、黎曼和/泰勒参数类型
    │   └── storage.ts            # localStorage 持久化数据结构与统计摘要
    │
    ├── data/                     # 静态结构化教学内容（全部公式使用 String.raw）
    │   ├── formulas.ts           # 33 道高频公式题库（求导10 + 无穷小8 + 麦克劳林5 + 积分10）
    │   ├── triggerProblems.ts    # 8 道期中/期末高频解题触发器母题
    │   └── sandboxFunctions.ts   # 沙盒预设函数、解析原函数（精确积分）与泰勒系数生成器
    │
    ├── hooks/                    # 自定义 React Hooks
    │   ├── useTheme.ts           # 亮/暗色主题切换 + system preference + localStorage 同步
    │   ├── useAppStorage.ts      # 持久化状态读写、版本迁移与重置能力
    │   └── useCanvasSize.ts      # ResizeObserver + devicePixelRatio 自适应 Hook
    │
    ├── utils/                    # 纯函数业务逻辑（易于单元测试）
    │   ├── weightedPicker.ts     # 加权错题重现抽题算法与权重更新公式
    │   ├── mathEval.ts           # 黎曼和计算、泰勒多项式求值与动态 LaTeX 生成器
    │   ├── canvasCoords.ts       # 世界坐标 (x, y) <-> Canvas CSS 像素坐标双向映射
    │   └── validateTex.ts        # KaTeX 语法批量校验工具（开发期/构建期零公式漏解析保障）
    │
    └── components/
        ├── common/
        │   ├── MathFormula.tsx   # 核心 KaTeX 封装组件（唯一公式渲染出口）
        │   ├── AppShell.tsx      # 响应式主框架（PC 侧边栏 + 移动端底部导航 + 顶部状态栏）
        │   └── ThemeToggle.tsx   # 护眼亮/暗色一键切换按钮
        │
        ├── drill/                # 模块 1：公式条件反射道场
        │   ├── DrillView.tsx     # 分类筛选、模式切换（闪卡 / 四选一）、连击与正确率仪表盘
        │   ├── FlashcardDeck.tsx # 闪卡速判交互（翻转/揭示答案 + 秒杀/模糊/忘了自评）
        │   ├── QuizCard.tsx      # 四选一快答交互（快捷键 1-4、即时正误反馈与口诀弹出）
        │   └── MasteryDrawer.tsx # 公式熟练度矩阵与薄弱项一览
        │
        ├── trigger/              # 模块 2：解题触发器
        │   ├── TriggerView.tsx   # 题库列表（含考点标签与通关徽章）与闯关主舞台
        │   ├── BattleStage.tsx   # 当前步骤决策卡片 + 避坑解析弹窗
        │   └── DerivationLog.tsx # 已解锁推导步骤的时间线回放 + 通关套路总结卡
        │
        └── sandbox/              # 模块 3：视觉直觉沙盒
            ├── SandboxView.tsx   # 沙盒切换页（黎曼和 / 泰勒逼近）
            ├── RiemannCanvas.tsx # 定积分黎曼和 Canvas + 滑块控制 + 实时误差面板
            └── TaylorCanvas.tsx  # 泰勒多项式逼近 Canvas + 阶数滑块 + 动态展开式展示
```

---

## 3. 核心数据结构定义

### 3.1 公式条件反射道场 (`src/types/math.ts`)

```ts
export type FormulaCategory =
  | 'trig_deriv'   // 三角/反三角求导 (10)
  | 'equiv_inf'    // 常用等价无穷小 (8)
  | 'maclaurin'    // 核心麦克劳林展开 (5)
  | 'basic_integ'; // 基础积分公式 (10)

export type DrillMode = 'flashcard' | 'quiz';

export interface FormulaItem {
  id: string;                 // 唯一稳定 ID，如 'td-arcsin'（作为 localStorage 索引键）
  category: FormulaCategory;
  title: string;              // 简短中文标签，如 "反正弦求导"
  promptTex: string;          // 题干 LaTeX（String.raw），如 String.raw`\frac{d}{dx}(\arcsin x) = \;?`
  answerTex: string;          // 正确结果 LaTeX（String.raw）
  distractorsTex: [string, string, string]; // 3 个高混淆度干扰项（符号/系数/根号易错变体）
  conditionTex?: string;      // 可选前提条件，如 String.raw`x \to 0` 或 String.raw`|x| < 1`
  mnemonic: string;           // 答错时展示的简短记忆口诀（1~2 句话）
}
```

### 3.2 解题触发器 (`src/types/trigger.ts`)

```ts
export interface TriggerOption {
  id: string;
  label: string;              // 操作描述（简短行动指令），如 "直接拆成极限乘积" 或 "使用有界性 × 无穷小"
  formulaHintTex?: string;    // 可选的辅助公式片段（MathFormula 渲染）
  isCorrect: boolean;
  pitfallFeedback?: string;   // 选错时的避坑解析（指出为什么踩坑 + 正确信号词是什么）
  stepResultTex?: string;     // 选对后展示的该步推导结果 LaTeX
  stepExplanation?: string;   // 选对后的简短步骤点评
}

export interface TriggerStep {
  id: string;
  stepTitle: string;          // 如 "第 1 步：识别极限类型与陷阱"
  prompt: string;             // 当前引导提问
  currentStateTex: string;    // 当前待处理的数学表达式 LaTeX
  signalKeywords: string[];   // 题面关键信号词标签，如 ["sin(1/x)", "x → 0"]
  options: TriggerOption[];   // 3~4 个操作选项（仅 1 个 isCorrect）
}

export interface TriggerProblem {
  id: string;
  title: string;              // 题目标题，如 "含 sin(1/x) 的陷阱极限"
  categoryTag: string;        // 考点标签，如 "极限与连续" / "中值定理" / "变限积分"
  difficulty: 1 | 2 | 3;      // 1=期中基础, 2=期末高频, 3=压轴易错
  problemStatement: string;   // 中文题干说明
  problemTex: string;         // 主题目 LaTeX 表达式
  steps: TriggerStep[];       // 3~4 步完整决策链
  summaryTakeaway: string;    // 通关后的核心“条件反射”总结卡片
  summaryFormulaTex?: string; // 通关总结核心模板公式
}
```

### 3.3 视觉直觉沙盒 (`src/types/sandbox.ts`)

```ts
export type RiemannRule = 'left' | 'right' | 'midpoint';

export interface RiemannFunctionPreset {
  id: string;
  name: string;
  formulaTex: string;
  domain: [number, number];       // 积分区间 [a, b]
  yRange: [number, number];       // 画布纵轴视口范围
  evaluate: (x: number) => number;
  exactIntegral: (a: number, b: number) => number; // 解析精确积分值
}

export type TaylorTargetId = 'sin' | 'exp';

export interface TaylorPreset {
  id: TaylorTargetId;
  name: string;
  formulaTex: string;
  xRange: [number, number];       // 如 [-2π, 2π] 或 [-3, 3]
  yRange: [number, number];
  maxOrder: number;               // 滑块最大阶数（如 11 或 9）
  evaluateExact: (x: number) => number;
  evaluatePoly: (x: number, order: number) => number;
  buildPolyTex: (order: number) => string; // 动态生成当前阶数 P_n(x) 的规范 LaTeX
}
```

### 3.4 持久化数据 Schema (`src/types/storage.ts`)

`localStorage` 统一存储于单一 Key：`calccraft_state_v1`，具备版本号校验与容错回退：

```ts
export interface FormulaProgress {
  attempts: number;           // 总作答次数
  correct: number;            // 答对次数
  wrongStreak: number;        // 连续答错次数
  mastery: number;            // 熟练度 0 ~ 100
  weight: number;             // 抽题权重（初始 1.0，范围 [0.25, 8.0]）
  lastReviewedAt: number;     // 毫秒时间戳
}

export interface TriggerRecord {
  completed: boolean;
  bestMistakes: number;       // 历史最少踩坑次数
  completedAt?: number;
}

export interface CalcCraftStorage {
  schemaVersion: 1;
  theme: 'light' | 'dark';
  drill: {
    currentCombo: number;
    bestCombo: number;
    totalAnswered: number;
    totalCorrect: number;
    items: Record<string, FormulaProgress>; // key = FormulaItem.id
  };
  trigger: {
    records: Record<string, TriggerRecord>; // key = TriggerProblem.id
  };
}
```

---

## 4. KaTeX 封装规范（零原始源码泄漏保障）

为彻底杜绝页面渲染出未解析的 `$`、`$$` 或 `\frac` 等原始文本，全项目强制执行以下规范：

### 4.1 唯一出口组件 `<MathFormula />`

```tsx
interface MathFormulaProps {
  tex: string;
  block?: boolean;      // true -> displayMode (独立居中公式块); false -> 行内公式
  className?: string;
}
```

核心实现原则：
1. **全局样式引入**：在 `src/main.tsx` 显式引入 `katex/dist/katex.min.css`，确保字体与排版样式完整打包。
2. **严禁手写定界符**：传入 `tex` 的字符串**不得**包含外层 `$`、`$$`、`\[`、`\]`，`displayMode` 完全由 `block` prop 控制；组件内部在渲染前执行防御性清理/断言检查（开发模式下若检测到意外的未转义 `$` 直接抛出警告）。
3. **强制 `String.raw` 写法**：所有 TypeScript 数据文件中的 LaTeX 字符串统一采用模板字面量 `String.raw`：
   ```ts
   // ✅ 正确：反斜杠所见即所得，避免 \t (tab)、\f (formfeed)、\b (backspace) 吞字符
   promptTex: String.raw`\frac{d}{dx}(\tan x) = \;?`
   // ❌ 禁止：普通字符串容易把 \frac 误写成换页符 + rac
   promptTex: "\frac{d}{dx}(\tan x)"
   ```
   > 注意：`String.raw` 结尾不能直接紧跟单个反斜杠，且避免使用 `` ` `` 字符。
4. **`useMemo` + `katex.renderToString` 同步渲染**：
   - 使用 `useMemo(() => katex.renderToString(tex, { displayMode: block, throwOnError: false, strict: 'warn', trust: false }), [tex, block])` 避免不必要重复解析。
   - 配合自定义 `errorColor` 并在开发期运行 `validateTex.ts` 遍历所有 `formulas.ts`、`triggerProblems.ts` 和 `TaylorPreset.buildPolyTex()`，确保 **100% 公式在 `throwOnError: true` 下零报错**。
5. **溢出与暗色模式适配**：
   - `block={true}` 容器设置 `overflow-x-auto max-w-full py-1`，防止长泰勒展开式在手机竖屏撑破布局。
   - 继承父级 `color: currentColor`，自动适配暗色/亮色前景色。

---

## 5. 加权错题重现算法（Drill Mode）

在 `src/utils/weightedPicker.ts` 中实现确定性可测的加权抽样：

1. **初始权重**：每道未练习公式默认 `weight = 1.2`（略高于已掌握项，优先曝光新题）。
2. **权重更新规则**：
   - **答对 / 闪卡“秒杀”**：`weight = Math.max(0.25, weight * 0.65)`，`mastery = Math.min(100, mastery + 20)`，`wrongStreak = 0`。
   - **闪卡“模糊”**：`weight = Math.min(8.0, weight * 1.25)`，`mastery = Math.max(0, mastery - 5)`。
   - **答错 / 闪卡“忘了”**：`weight = Math.min(8.0, weight * 2.2 + 0.8)`，`mastery = Math.max(0, mastery - 25)`，`wrongStreak += 1`。
3. **防连抽与薄弱优先**：
   - 轮盘赌加权随机抽取下一题；当题池数量 $\ge 2$ 时，排除紧邻上一题 ID（避免答错后立刻原样弹出造成机械点选，而是隔 1~2 题后高频回访巩固条件反射）。
   - 支持两种模式筛选：**全部题池**（按分类过滤）与 **错题强化模式**（仅抽取 `weight >= 1.5` 或 `mastery < 60` 的卡片）。

---

## 6. HTML5 Canvas 视觉渲染方案

### 6.1 HiDPI 与响应式容器

1. 通过 `useCanvasSize(containerRef)` 监听容器 `ResizeObserver` 获取 CSS 尺寸 `(width, height)`。
2. 每次尺寸或 `window.devicePixelRatio` 变化时设置：
   ```ts
   canvas.width = Math.round(cssWidth * dpr);
   canvas.height = Math.round(cssHeight * dpr);
   ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
   ```
   确保 Retina/2K/手机高分屏下坐标轴、曲线与文本完全锐利无锯齿。

### 6.2 坐标系与主题色联动

1. `canvasCoords.ts` 提供统一仿射变换：
   - `worldToScreen(wx, wy, viewport, padding)` -> `{ sx, sy }`
   - `screenToWorld(sx, sy, viewport, padding)` -> `{ wx, wy }`
   - 支持等距网格线、主坐标轴、刻度标签自动计算。
2. **主题色同步**：Canvas 绘图前读取 `theme` 对应的语义调色板对象（亮/暗两套高对比护眼色板：背景、次网格、坐标轴、原函数曲线、逼近曲线/矩形填充色、高亮采样点），切换主题立即重绘。

### 6.3 两大沙盒绘制管线

- **(A) 定积分黎曼和 (`RiemannCanvas.tsx`)**
  1. 绘制坐标系网格与 $x, y$ 轴刻度。
  2. 根据分割数 $n \in [1, 100]$ 与规则（Left / Right / Midpoint）逐区间 $[x_i, x_{i+1}]$ 计算采样点 $x_i^*$ 与高度 $f(x_i^*)$：
     - 绘制半透明填充矩形（正值用青蓝色，负值用暖琥珀/珊瑚色，直观体现定积分的“带符号面积”）。
     - 当 $n \le 30$ 时绘制矩形细边框与顶部样本点圆点；$n > 30$ 自动弱化边框避免画面糊成一团。
  3. 顶层叠加绘制高采样率（每 1px 采样）的光滑连续函数曲线 $y = f(x)$。
  4. 同步在旁侧/下方指标卡实时展示：$\Delta x$、近似和 $S_n$、精确积分 $I$、绝对误差 $|S_n - I|$ 及误差占比。

- **(B) 泰勒多项式逼近 (`TaylorCanvas.tsx`)**
  1. 绘制坐标系网格（对 $\sin x$ 使用 $\pi/2, \pi, 2\pi$ 风格可读刻度）。
  2. 底层绘制误差阴影区域（可选开关，显示 $P_N(x)$ 与 $f(x)$ 之间的垂直差距）。
  3. 绘制原函数曲线 $f(x)$（高辨识度虚线或柔光参考线）。
  4. 绘制当前 $N$ 阶泰勒多项式 $P_N(x)$（亮色实线，越界裁剪避免极值飞线拉坏画布）。
  5. 交互指针探针（Pointer Hover / Touch Drag）：鼠标悬停或手指拖动画布时，绘制竖直参考线并高亮 $(x, f(x))$ 与 $(x, P_N(x))$ 两点，浮动显示当前点精确值、近似值与瞬时误差。
  6. 底部用 `<MathFormula block />` 实时渲染当前阶数的完整多项式 $P_N(x)$。

---

## 7. 视觉风格与响应式布局规范

- **视觉定位**：清爽、低疲劳、偏现代科学工具（如 Linear / Desmos / Obsidian 结合感）。
  - **亮色模式**：暖灰纸感底色 (`#F8FAFC` / `#FFFFFF` 卡片)、深石板文字 (`#0F172A`)、主色靛蓝 (`#4F46E5`)、正确翠绿 (`#059669`)、警示琥珀 (`#D97706`)、错误玫红 (`#E11D48`)。
  - **暗色模式**：护眼深炭灰 (`#0B1120` 背景 / `#111827` 卡片，避免纯黑高眩光)、柔白文字 (`#E2E8F0`)、柔和荧光靛蓝 (`#818CF8`) 与高对比公式前景色。
- **双端自适应布局**：
  - **PC 宽屏 (`lg` >= 1024px)**：左侧固定窄侧边栏（Logo + 3 大模块切换 + 总体掌握度摘要 + 主题切换），右侧宽敞居中内容区（沙盒页采用“左侧 Canvas + 右侧控制与数据面板”双栏布局）。
  - **手机竖屏 (`< 1024px`)**：顶部精简 Header（标题 + 主题切换），底部固定 3 Tab 导航栏（单手拇指可达），公式卡片与 Canvas 控件垂直堆叠并支持触控滑块操作。
