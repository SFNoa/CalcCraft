# CalcCraft（高数直觉实验室 & 期末实战演练）技术架构设计

> 本文档完整同步当前 **CalcCraft** 工程架构，涵盖两大同级顶层空间（**直觉实验室** ⇄ **期末实战演练**）、核心 TypeScript 数据模型、KaTeX 零漏码安全渲染管线、加权抽题与冷却算法、BYOK AI 助教多轮上下文协议、HTML5 Canvas 视觉沙盒及 Windows/手机局域网一键启动方案。

---

## 1. 技术栈与核心依赖

| 维度 | 选型 | 说明 |
| :--- | :--- | :--- |
| 构建与框架 | **Vite 8 + React 19 + TypeScript** | 极速冷启动、严格类型约束（`strict: true`） |
| 样式系统 | **Tailwind CSS v4** (`@tailwindcss/vite`) | `@custom-variant dark` 手动主题切换 + 语义 CSS 变量，零运行时样式开销 |
| 公式排版 | **KaTeX** (`katex` + `@types/katex`) | 同步、轻量的 TeX 排版引擎，经由 `<MathFormula />` / `<RichMathText />` / `<AiMathText />` 统一渲染 |
| 图标库 | **lucide-react** | 线条克制的现代效率工具矢量图标 |
| 可视化引擎 | **原生 HTML5 Canvas 2D API** | 零重型图表库依赖，HiDPI 渲染、60fps 交互滑块与指针探针 |
| 数据持久化 | **Browser `localStorage`（四键隔离）+ Cloudflare D1 云同步** | `calccraft_state_v1`（学习与考试进度）、`calccraft_ai_config_v1`（BYOK 接口，绝不上传）、`calccraft_custom_cards_v1`（自定义卡片）、`calccraft_sync_config_v1`（同步码、版本号与删除墓碑） |
| 云端托管与同步 | **Cloudflare Workers + Static Assets + D1 + `cf` CLI** | 前后端合一部署（`@cloudflare/vite-plugin@2` + `cloudflare.config.ts`），D1 SQLite 强一致同步 `/api/sync`（SHA-256 哈希分库 + 409 乐观锁冲突合并），配合 PWA 离线缓存与 `qrcode` 扫码配对 |
| AI 助教接入 | **OpenAI Chat Completions 兼容协议** | 浏览器直连 BYOK（支持阿里云百炼、DeepSeek、硅基流动、Gemini 兼容端点、OpenAI、OpenRouter、Ollama 等） |
| 局域网启动器 | **Node ESM + `qrcode-terminal` + `.bat`** | 过滤代理虚拟网卡，精准输出手机可扫二维码，支持桌面/开始菜单图标快捷方式 |

---

## 2. 顶层信息架构与目录结构

### 2.1 两大同级顶层空间（`AppWorkspace = 'lab' | 'exam'`）

- **直觉实验室（`lab` · 打基础、建直觉）**
  1. **公式条件反射道场（`drill`）**：50 条纯基础公式（4 大分类）+ 用户自定义公式卡片，支持四选一、闪卡、熟练度矩阵。
  2. **解题触发器（`trigger`）**：顶部双标签切换——
     - **母题多步拆解（8 题）**：多步交互决策 + 实时推导日志 + 单题共享上下文 AI 判题与追问。
     - **秒杀技巧库（15 招 + 自定义技巧）**：4 大专题图鉴速览（支持遮盖答案自测）+ 互动速练（四选一 / 闪卡 / AI 自由口述）。
  3. **视觉直觉沙盒（`sandbox`）**：HTML5 Canvas 定积分黎曼和 + 泰勒多项式逼近。
- **期末实战演练（`exam` · 刷真题、冲高分）**
  1. **期末真题大厅（`bank`）**：10 道真实高校《高等数学（上）》期末大题（满卷 100 分，按计算大题 / 应用大题 / 证明大题分类），支持逐步拆解、按步计分与 AI 自由作答。
  2. **全真模拟小卷（`mock`）**：4 套抽题预设（5 题标准全真卷 / 4 题计算速通卷 / 4 题压轴冲刺卷 / 10 题 100 分全卷），含可暂停计时器、考场成绩单与薄弱考点诊断。

### 2.2 工程目录树

```text
math_learn/
├── AGENTS.md                          # 项目级 AI/开发协作规范（含文档同步、KaTeX 零漏码与存储兼容铁律）
├── architecture.md                    # 系统架构与工程规范（本文档）
├── todo.md                            # 分阶段迭代与验收清单
├── README.md                          # 项目简介与本地/手机启动指南
├── Start-CalcCraft.bat                # Windows 双击一键启动器（PC + 手机扫码）
├── Install-Shortcut.bat               # 一键生成桌面与开始菜单快捷方式
├── index.html                         # 入口 HTML（防主题闪烁脚本 + 多端图标 + PWA manifest）
├── package.json
├── tsconfig.json                      # 前端 React SPA 严格类型配置
├── tsconfig.worker.json               # Cloudflare Worker 严格类型配置
├── vite.config.ts                     # Vite 8 + React + Tailwind v4 + @cloudflare/vite-plugin@2
├── cloudflare.config.ts               # Cloudflare Workers + Static Assets + D1 (`calccraft-sync-db`) + Observability 配置
├── migrations/
│   └── 0001_init_sync.sql             # Cloudflare D1 `sync_vaults` 建表与索引迁移脚本
├── worker/
│   └── index.ts                       # Cloudflare Worker `/api/health` 与 `/api/sync`（GET/PUT/DELETE、SHA-256 哈希隔离、409 乐观并发控制、512KB 上限保护）
├── assets/
│   └── calccraft.ico                  # Nano Banana 定制 5 档分辨率 Windows 图标
├── public/
│   ├── manifest.webmanifest           # PWA 应用清单（独立全屏启动 + 图标集）
│   ├── sw.js                          # 生产环境 Service Worker（HTML Network-First、静态资源/字体 Cache-First、严格绕过 /api/*）
│   ├── favicon.png                    # 64x64 透明圆角浏览器图标
│   ├── icon-512.png                   # 512x512 高清透明圆角图标
│   └── apple-touch-icon.png           # 180x180 手机「添加到主屏幕」图标
├── scripts/
│   ├── launch.mjs                     # 智能局域网启动器（屏蔽 Mihomo/WSL 虚拟网卡 + 二维码 + Vite 8 --bypass-lock）
│   └── install-shortcut.ps1           # 创建桌面与开始菜单快捷方式并刷新图标缓存
└── src/
    ├── main.tsx                       # React 挂载入口 & 引入 katex.min.css
    ├── index.css                      # Tailwind v4 + 亮/暗色语义 Tokens + .math-scroll-x + 触屏滑块样式
    ├── vite-env.d.ts                  # Vite 客户端类型声明
    ├── App.tsx                        # 顶层状态单一事实源（Lab/Exam 双空间切换 + 持久化汇总）
    │
    ├── types/
    │   ├── math.ts                    # CoreFormulaCategory, FormulaCategory, TrickTopicTag, RichTextSegment, FormulaItem
    │   ├── trigger.ts                 # TriggerProblem, ExamSection, FinalExamProblem, computeExamProblemScore
    │   ├── sandbox.ts                 # RiemannRule, RiemannFunctionPreset, TaylorPreset
    │   ├── storage.ts                 # AppWorkspace, AppTab, ExamSubTab, CalcCraftStorage, ExamProblemRecord, MockExamSummary
    │   ├── sync.ts                    # SyncConfig, SyncMeta, SyncPayload, SyncStatus, BackupEnvelope
    │   └── ai.ts                      # AiProviderPresetId, AiConfig, AiJudgeVerdict, AiJudgeResult, AiChatTurn
    │
    ├── data/                          # 静态结构化教学内容（全部 LaTeX 使用 String.raw，零 ** / $ 泄漏）
    │   ├── formulas.ts                # 50 条纯基础公式（常用求导14 + 等价无穷小12 + 麦克劳林9 + 基础积分15）
    │   ├── examTricks.ts              # 15 条做题秒杀技巧（极限与连续4 + 导数与微分3 + 中值定理2 + 积分技巧6）
    │   ├── triggerProblems.ts         # 8 道高频母题（24 步拆解）
    │   ├── finalExamProblems.ts       # 10 道真实高校期末大题（满卷 100 分，30 步拆解）+ 4 套模拟小卷抽题引擎
    │   └── sandboxFunctions.ts        # 黎曼和 3 组函数 + 泰勒逼近 sin x / e^x 配置
    │
    ├── hooks/
    │   ├── useTheme.ts                # 亮/暗色初始化与 DOM 类同步
    │   ├── useDeviceProfile.ts        # UA + 触控/视口终端分级（data-device="mobile" | "desktop"）
    │   ├── useAppStorage.ts           # calccraft_state_v1 统一持久化、边界清洗、tk-* 无损迁移与云端替换接口
    │   ├── useAiConfig.ts             # calccraft_ai_config_v1 BYOK 配置持久化（纯本地，绝不上传）
    │   ├── useCustomFormulas.ts       # calccraft_custom_cards_v1 自定义卡片持久化与公式/技巧自动分流
    │   ├── useCloudSync.ts            # 多端自动同步（防抖上传、切回前台拉取、409 自动合并重试、#sync 扫码配对与 JSON 导入导出）
    │   └── useCanvasSize.ts           # ResizeObserver + devicePixelRatio 高清适配 Hook
    │
    ├── utils/
    │   ├── deviceProfile.ts           # User-Agent Client Hints / UA / 触控视口综合判定逻辑
    │   ├── weightedPicker.ts          # 平衡权重抽题（上限 3.0、3 题滚动冷却、未练优先、独立薄弱判定）
    │   ├── syncMerge.ts               # 确定性无损深合并引擎（支持重置时间戳、卡片删除墓碑、无主题指纹与 JSON 备份解析）
    │   ├── parseAiMath.ts             # AI 与用户自定义输入混排解析器（逐段 KaTeX 校验与防漏码降级）
    │   ├── aiJudge.ts                 # OpenAI 兼容请求、JSON 单反斜杠 LaTeX 修复、母题/技巧判题与追问、自定义卡 AI 补全
    │   ├── validateTex.ts             # 全站 KaTeX 批量严格校验器（1,924 条公式零失败保障）
    │   ├── mathEval.ts                # 黎曼和与泰勒多项式数值求值、动态展开式生成
    │   └── canvasCoords.ts            # 世界坐标 <-> 像素坐标映射、π 刻度网格与主题调色板
    │
    └── components/
        ├── common/
        │   ├── AppShell.tsx           # 顶层「直觉实验室 ⇄ 期末实战演练」双工作台导航外壳（PC 侧栏 + 移动端顶/底栏 + 云同步状态入口）
        │   ├── SyncModal.tsx          # 多端云同步（配对二维码 / 同步码 / 隐私边界）+ 分享纯净链接 + 离线 JSON 导出/导入弹窗
        │   ├── MathFormula.tsx        # 唯一底层 KaTeX 渲染出口
        │   ├── RichMathText.tsx       # 静态结构化中英公式混排组件
        │   ├── AiMathText.tsx         # AI 动态回复安全数学渲染组件
        │   └── ThemeToggle.tsx        # 护眼亮/暗色切换按钮
        │
        ├── drill/                     # 直觉实验室 · 公式道场
        │   ├── DrillView.tsx          # 4 分类筛选、四选一/闪卡切换、Combo 与覆盖度仪表盘
        │   ├── QuizCard.tsx           # 四选一快答（每轮独立 key 重置、同分类干扰项自动补位、键盘 1-4）
        │   ├── FlashcardDeck.tsx      # 闪卡速判（空格/回车翻面、1/2/3 三档自评、防误触 blur）
        │   ├── MasteryDrawer.tsx      # 熟练度矩阵、自定义卡片删除与道场重置
        │   └── CustomCardModal.tsx    # 双模式自定义卡片弹窗（scope="formula" | "trick" + 实时预览 + AI 一键补全）
        │
        ├── trigger/                   # 直觉实验室 · 解题触发器
        │   ├── TriggerView.tsx        # 顶部双标签（母题多步拆解 / 秒杀技巧库）与单题共享 AI 上下文管理
        │   ├── BattleStage.tsx        # 多步决策舞台（选项模式 / AI 自由口述 + 单步追问）
        │   ├── DerivationLog.tsx      # 右侧实时推导步骤时间线
        │   ├── TricksHub.tsx          # 秒杀技巧工作台（图鉴速览含遮盖自测 + 四选一/闪卡/AI 口述速练）
        │   ├── TrickAiCard.tsx        # 秒杀技巧 AI 自由口述考题与追问卡片
        │   └── AiSettingsModal.tsx    # BYOK API Key / Base URL / Model 配置与连通性测试弹窗
        │
        ├── exam/                      # 期末实战演练（顶层独立空间）
        │   ├── ExamView.tsx           # 真题大厅（按计算/应用/证明筛选）+ 模拟小卷预设入口 + 单题复盘
        │   └── MockExamRunner.tsx     # 限时模拟卷考场（暂停/继续计时、逐题按步计分、考场成绩单与薄弱诊断）
        │
        └── sandbox/                   # 直觉实验室 · 视觉沙盒
            ├── SandboxView.tsx
            ├── RiemannCanvas.tsx
            └── TaylorCanvas.tsx
```

---

## 3. 核心数据结构与持久化隔离

### 3.1 公式与秒杀技巧 (`src/types/math.ts`)

```ts
export type CoreFormulaCategory =
  | 'trig_deriv'   // 常用求导与高阶导 (14)
  | 'equiv_inf'    // 常用等价无穷小 (12)
  | 'maclaurin'    // 核心麦克劳林展开 (9)
  | 'basic_integ'; // 基础积分公式 (15)

export type FormulaCategory = CoreFormulaCategory | 'exam_tricks';
export type TrickTopicTag = '极限与连续' | '导数与微分' | '中值定理' | '积分技巧';
export type RichTextSegment = string | { tex: string };

export interface FormulaItem {
  id: string;
  category: FormulaCategory;
  title: string;
  promptLead?: readonly RichTextSegment[];
  promptTex: string;
  answerTex: string;
  answerSegments?: readonly RichTextSegment[];
  distractorsTex: [string, string, string];
  distractorsSegments?: readonly [
    readonly RichTextSegment[],
    readonly RichTextSegment[],
    readonly RichTextSegment[],
  ];
  conditionTex?: string;
  mnemonicFormulaTex?: string;
  mnemonic: readonly RichTextSegment[];
  trickTopic?: TrickTopicTag; // 仅 exam_tricks 使用
  isCustom?: boolean;
}
```

### 3.2 母题与期末真题 (`src/types/trigger.ts`)

- `TriggerProblem` 使用结构化 `RichTextSegment[]` 描述题干、步骤提示、避坑解析与总结，彻底杜绝纯文本中的 ASCII 公式。
- `FinalExamProblem extends TriggerProblem` 复用全部 `<BattleStage />`、`<DerivationLog />` 与 AI 助教能力，并扩展真实考场属性：
  - `examSection: '计算大题' | '应用大题' | '证明大题'`
  - `points: number`（8 / 10 / 12 分，10 题合计 100 分）
  - `examTag: string`（如 `同济/高校期末真题 · 渐近线`）
- `computeExamProblemScore(maxPoints, mistakes)`：每踩坑 1 次扣 2 分步骤分，通关保底 20% 卷面分。

### 3.3 四键隔离持久化策略

| `localStorage` Key | 职责 | 隔离优势 |
| :--- | :--- | :--- |
| `calccraft_state_v1` | 主题、`drill`（纯公式进度与连击）、`trigger.records`（母题通关）、`trigger.trickItems`（技巧熟练度）、`exam`（真题最高分与最近 20 次模拟卷历史） | 重置公式道场不影响技巧进度、期末成绩、自定义卡片或 API Key；支持历史 `tk-*` 进度自动无损迁移 |
| `calccraft_ai_config_v1` | `presetId`、`baseUrl`、`apiKey`、`model` | **纯本地存储，绝不上传至云同步或导出至 JSON 备份**，分享给他人零额度风险 |
| `calccraft_custom_cards_v1` | 用户创建的自定义公式与自定义秒杀技巧 | `useCustomFormulas` 按 `category` 自动分流至公式道场与秒杀技巧库 |
| `calccraft_sync_config_v1` | `syncKey`、`lastSyncedAt`、`lastRevision`、`meta`（`drillResetAt`、`trickResetAt`、`deletedCustomIds`） | 独立管理多端云同步凭证与删除/重置墓碑，解绑时完整保留本地所有学习记录 |

---

## 4. KaTeX 零漏码安全渲染管线

1. **静态内容层**：全部数据文件强制使用 `String.raw` + `RichTextSegment[]`，严禁外层 `$` / `$$` 和 Markdown `**`；`<MathFormula />` 唯一出口渲染，内置基于 `ResizeObserver` + `document.fonts.ready` 的等比字号自适应（Auto-Fit，最小下限 `0.72`），在手机窄屏下无需左右拖动即可完整显示绝大多数块级与选项公式；仅在极端超长公式触及下限时切换左对齐防左端裁切并启用柔和渐隐横滑。
2. **动态内容层（AI 回复 & 用户自定义卡片）**：
   - `parseAiMath.ts` 解析 `$...$`、`$$...$$`、`\(...\)`、`\[...\]` 及纯裸 LaTeX 表达式。
   - 每个数学片段渲染前均经过 `katex.renderToString(..., { throwOnError: true })` 严格试解析；若大模型输出损坏语法，自动安全清洗反斜杠与 `$` 符号，绝不向界面泄漏原始源码。
3. **JSON 单反斜杠修复（`repairLatexInJsonStrings`）**：自动把 LLM 在 JSON 字符串中漏双写的 `\frac`、`\sin`、`\tan`、`\neq` 等单反斜杠修复为合法转义，确保 JSON 解析稳健。
4. **双端终端分级与学院派移动端排版（`data-device="mobile" | "desktop"`）**：`index.html` 首屏同步检测 `navigator.userAgentData.mobile` + UA + 触控视口特征写入 `data-device`（零闪烁），配合 `useDeviceProfile.ts` 响应尺寸变化。PC 端保持原有布局不变；手机端应用学院派排版策略（原生系统字体栈、高分屏 KaTeX 视觉字号均衡、精简框套框嵌套、口诀图标并入标题行释放横向宽度、自动隐藏 `.desktop-only-hint` 桌面键盘快捷键提示、闪卡三档自评单行排布）。

---

## 5. 平衡加权抽题与状态防闪烁设计

- **平衡权重模型（`weightedPicker.ts`）**：
  - `DEFAULT_WEIGHT = 1.0`，`MIN_WEIGHT = 0.35`，`MAX_WEIGHT = 3.0`（防止单道错题权重失控刷不完题库）。
  - `isWeakFormula` 严格判定为 `weight >= 1.5 || wrongStreak > 0`（首次答对不会误进薄弱池）；答错权重升至 `[1.8, 3.0]`，答对 1 次即可衰减出薄弱池。
  - **未练优先曝光（`2.2`）+ 3 题滚动冷却（`recentIdsRef`）**：保证新题快速全覆盖、错题间隔 3 题后再强化回访。
  - **熟练度曲线**：答对 `+25%`（`>= 75%` 计为已掌握），答错 `-15%`（不直接清零）。
- **组件状态隔离**：父组件每轮为 `<QuizCard />`、`<FlashcardDeck />`、`<TrickAiCard />` 传入递增 `key`，选项洗牌在 `useState` 惰性初始化，配合 `answeredRef` 同步防连击锁，彻底杜绝切题瞬间的红色闪烁与 React StrictMode 双洗牌。

---

## 6. BYOK AI 助教与多轮上下文架构

- **同题共享上下文**：`TriggerView` / `ExamView` / `MockExamRunner` 按当前题目维护 `problemChatHistory: AiChatTurn[]`（发送时保留最近 16 条 / 8 轮，并动态注入已解锁推导链 `unlockedSteps`），跨步骤、跨重试、跨完题追问连续记忆；`TrickAiCard` 同样为单条秒杀技巧维护独立多轮对话记忆。
- **第二人称 1 对 1 助教与四档判定优先级**：
  1. `correct`（最高优先级）：只要说中数学核心方向，即使句中顺带提问（如“为什么？”），仍判通过通关并在 `answerToQuestion` 透彻讲解原理；
  2. `partial`：大方向沾边但漏掉关键条件/符号；
  3. `wrong`：踩中常见考场陷阱；
  4. `pure_question`（解析归一化为 `question`）：仅当完全未作答、纯提问求助时触发，不计踩坑。
- **自定义卡片 AI 辅助**：`generateCustomCardHelpers` 根据标题、题干与标准答案一键生成 3 个高混淆考场干扰项 + 1 条记忆口诀。

---

## 7. HTML5 Canvas 视觉渲染方案

- `useCanvasSize` 结合 `ResizeObserver` 与 `devicePixelRatio` 实现高清无锯齿渲染，明暗主题调色板实时联动。
- **黎曼和沙盒**：支持 3 组函数（含正负带符号面积）、$n \in [1, 100]$ 滑块、左/右/中点端点切换与单矩形悬停/触控探针。
- **泰勒逼近沙盒**：支持 $\sin x$（最高 13 阶，含 $\pi$ 刻度轴）与 $e^x$（最高 9 阶），实时渲染误差阴影、动态 `<MathFormula block />` 展开式与交互探针。

---

## 8. 便捷启动与手机局域网访问方案

- **双击启动（`Start-CalcCraft.bat` → `scripts/launch.mjs`）**：
  - 自动枚举本机网卡，过滤代理虚拟网卡（`Mihomo` / `Clash` / `198.18.x.x`）与虚拟化网卡（`WSL` / `vEthernet` / `VMware`），优先锁定真实 `WLAN` / `以太网` IPv4 地址。
  - 同时探测 `127.0.0.1` 与 `::1` 双栈端口占用，若 `5173` 仅监听本机则自动顺延空闲端口并携带 Vite 8 `--bypass-lock` 启动完整 `0.0.0.0` 局域网服务。
  - 子进程设置 `windowsHide: true` 且通过 Windows 原生 `explorer.exe` 拉起默认浏览器，杜绝多弹黑窗；终端常驻打印可扫码的 ASCII 二维码。
- **桌面/开始菜单快捷方式（`Install-Shortcut.bat` → `scripts/install-shortcut.ps1`）**：生成指向 `Start-CalcCraft.bat` 的 `.lnk` 快捷方式并绑定 `assets/calccraft.ico`，刷新 Explorer 图标缓存。

---

## 9. 公网托管、多端云同步与 PWA 离线化架构

- **Cloudflare Workers + Static Assets + D1 一体化部署**：
  - `cloudflare.config.ts` 使用 Cloudflare 官方 `cf` CLI 配置体系，挂载 `@cloudflare/vite-plugin@2` 将 React 前端构建产物与 `worker/index.ts` 合一部署至单个 Worker，静态路由设置 `notFoundHandling: 'single-page-application'`，`/api/*` 设置 `runWorkerFirst`。
  - 开启 `observability.enabled` 与 `observability.traces.enabled`（结构化 JSON 日志仅记录哈希前缀，严禁打印原始同步码）。
- **零注册多端同步协议（`/api/sync` + D1 `sync_vaults`）**：
  - 客户端通过 Web Crypto `crypto.getRandomValues` 生成 ~117 位熵的专属同步码（`cc-xxxx-...`），请求头携带 `X-Sync-Key`；服务端对其加盐域前缀做 SHA-256 哈希作为主键 `key_hash`，数据库不存明文凭证，每个用户数据完全隔离。
  - **并发防覆盖**：`PUT /api/sync` 采用 `expectedRevision` 乐观并发控制与单库 512 KB 流式读取上限；若另一设备先行更新，返回 `409 Conflict` 与最新远端数据，客户端自动通过 `syncMerge.ts` 确定性合并后重试。
  - **无损深合并（`syncMerge.ts`）**：保留各设备本地深浅色主题；公式/技巧熟练度按更高尝试次数与更新时间合并；母题取最小踩坑数、真题取最高分、模拟卷按 `id` 去重排序；借助 `drillResetAt` / `trickResetAt` 与 `deletedCustomIds` 墓碑避免已重置或已删除项复活。
  - **扫码配对与纯净分享**：`SyncModal` 生成 `#sync=<key>` 配对二维码，手机扫码进入页面后立即通过 `history.replaceState` 清除 URL 凭证并自动拉取合并；另提供一键复制纯净分享链接与离线 JSON 导出/导入兜底。
- **PWA 离线体验**：`public/manifest.webmanifest` + 生产环境 `public/sw.js`（HTML 采用 Network-First 保证发版即更新，`/assets/*` 与 KaTeX 字体采用 Cache-First 保障无网秒开，严格绕过 `/api/*`）。
