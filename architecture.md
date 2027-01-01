# CalcCraft（高数直觉实验室 · 刷题练兵场 · 期末实战演练）技术架构设计

> 本文档完整同步当前 **CalcCraft** 工程架构，涵盖三大同级顶层空间（**直觉实验室** ⇄ **刷题练兵场** ⇄ **期末实战演练**）、核心 TypeScript 数据模型、KaTeX 零漏码安全渲染管线、自研 IDE 数学编辑器与本地数学等价判分引擎、BYOK AI 助教多轮上下文与多模态手写识图批改协议、HTML5 Canvas 视觉沙盒及 Cloudflare Workers + D1 多端云同步方案。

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

### 2.1 三大同级顶层空间（`AppWorkspace = 'lab' | 'practice' | 'exam'`）

- **直觉实验室（`lab` · 打基础、建直觉）**
  1. **核心概念与定义（`concepts`）**：面向零基础打底的独立子模块，覆盖高数上册全 4 章 **32 张基础定义与核心法则卡**（`cd-*`：第 1 章极限与连续 8 / 第 2 章微分法与性态 10 含凹凸性二阶导判定 / 第 3 章积分法则 8 含分部积分「反对幂指三」/ 第 4 章无穷级数 6），提供 **「全表速览（按章平铺结论 + 直觉口诀 + 红牌易错禁区）/ 闪卡速判 / 四选一快答」** 三模式并完整接入 **SM-2 间隔重复**（独立进度区 `storage.concepts.items`）。
  2. **公式条件反射道场（`drill`）**：67 张核心卡片（53 条纯基础公式含全部 4 个反三角麦克劳林展开 + 14 张「条件反射与考场排雷」专卡，共 5 大分类，附 41 张易错禁区红牌警示）+ 用户自定义公式卡片，接入轻量 **SM-2 间隔重复调度**、四选一、闪卡与熟练度矩阵。
  3. **解题触发器（`trigger`）**：顶部双标签切换——
     - **母题多步拆解（8 题）**：多步交互决策 + 实时推导日志 + 单题共享上下文 AI 判题与追问。
     - **秒杀技巧库（15 招 + 自定义技巧）**：4 大专题图鉴速览（支持遮盖答案自测）+ 互动速练（四选一 / 闪卡 / AI 自由口述）。
  4. **视觉直觉沙盒（`sandbox`）**：HTML5 Canvas 定积分黎曼和 + 泰勒多项式逼近（含 $\arctan x$ 收敛半径 $R=1$ 演示）。
- **刷题练兵场（`practice` · 同步教材练公式、攻错题）**
  1. **两级专题刷题（`bank`）**：严格对齐教材全 4 章 **19 个小节专题**（第 1 章 函数、极限及连续性 40 题 / 第 2 章 一元函数微分学 36 题 / 第 3 章 一元函数积分学 37 题 / 第 4 章 无穷级数含 Fourier 级数 37 题，合计 **150 题**：55 选择 + 56 填空 + 39 解答），题量与题型按真实大学高数考情配比（含 2.2 中值定理/Taylor/洛必达 13 题、3.1 不定积分与分部积分 14 题、3.2 定积分 13 题等）；外层大厅为极简专题卡（含真考定位、题型构成与进度条，无半截题干小字），点进专题后按「一、选择题 / 二、填空题 / 三、解答题」分组展示极简题单，支持整组连刷、直觉实验室薄弱推题与 **AI 自主命题工坊**（含「本节 AI 加题」预设直达与跨区错题靶向命题；默认即练即走不占存储，答错或手动收藏自动持久入库并云同步）。
  2. **专属错题本（`mistakes`）**：采用 **三阶段间隔掌握流转**（`pending 未解决` → `first_pass 初次做对·冷却中` → `mastered 间隔后复测通过`，默认 24h 冷却且支持切换 12h/24h/72h 与提前复测），错题列表去掉半截题干小字并按「一、选择题 / 二、填空题 / 三、解答题」极简分组（支持「连刷本组」），记录错因标签、复盘笔记与从 AI 对话中**智能分句蒸馏**出的「AI 顿悟金句」，支持**AI 一键生成同类变式题**验证真掌握（全量同步至 D1）。
  3. **IDE 数学编辑器、三段式提示阶梯 & 拍照识图批改**：填空题/解答题均支持中/英/拼音触发 IDE 候选补全（如 `genhao`/`sqrt`/`squa`/`根号`/`n次根`/`fenshu`/`jifen`）+ `Tab` 槽位跳转 + 实时 KaTeX 预览与根号/分式范围提示；做题前求助、追问 AI 助教与批改未满分引导均以**三段式提示阶梯**呈现（一阶破题思路 → 二阶关键 1～2 步 → 三阶完整展开与归因，单次请求零延迟逐层解锁）；填空题本地数学等价引擎离线秒判（并提醒漏写 `+C`）+ 可选 AI 复核；解答题支持浏览器端照片压缩上传 + 多模态视觉模型「一键拍照直接批改」与「OCR 转公式填入编辑器」，未配 AI 时可降级为分步采分点解析与自评。
- **期末实战演练（`exam` · 刷真题、冲高分）**
  1. **期末真题大厅（`bank`）**：收录 **近 3 年完整 100 分历年期末原卷**（`2024–2025` / `2023–2024` / `2022–2023`，每套 100 分含选填小题与全部大题，共 26 个题块 / 300 分）+ **13 道经典精选全 4 章大题**（130 分），合计 **39 个真题题块 / 430 分**；支持按学年套卷（`24–25` / `23–24` / `22–23` / `经典精选`）与题型（`选填小题 / 计算大题 / 应用大题 / 证明大题`）双重筛选、逐步拆解与 AI 自由作答。
  2. **全真模拟小卷（`mock`）**：8 套组卷预设（**3 套完整 100 分 / 100 分钟历年原卷** + 全 4 章 5 题标准全真卷 / 4 题计算速通卷 / 3 题无穷级数专练卷 / 4 题压轴冲刺卷 / 13 题经典全卷），含可暂停计时器、考场成绩单与薄弱考点诊断。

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
│   ├── sw.js                          # 生产环境 Service Worker（离线优先 Cache-First 秒开 + 原子后台更新 + 超时回退、严格绕过 /api/*）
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
    │   ├── practice.ts                # PracticeChapterId, PracticeQuestion(choice/fill/written), PracticeQuestionRecord, PRACTICE_CHAPTERS
    │   ├── trigger.ts                 # TriggerProblem, ExamSection, FinalExamProblem, computeExamProblemScore
    │   ├── sandbox.ts                 # RiemannRule, RiemannFunctionPreset, TaylorPreset
    │   ├── storage.ts                 # AppWorkspace('lab'|'practice'|'exam'), AppTab, PracticeSubTab, ExamSubTab, CalcCraftStorage
    │   ├── sync.ts                    # SyncConfig, SyncMeta, SyncPayload, SyncStatus, BackupEnvelope
    │   └── ai.ts                      # AiProviderPresetId, AiConfig(含独立识图视觉模型配置), EffectiveVisionConfig, AiJudgeResult
    │
    ├── data/                          # 静态结构化教学内容（全部 LaTeX 使用 String.raw，零 ** / $ 泄漏）
    │   ├── conceptDefinitions.ts      # 32 张零基础「核心概念与定义」卡片（cd-*，全 4 章基础定义、判定法则与易错红牌）
    │   ├── formulas.ts                # 67 张核心公式与条件排雷卡（求导14 + 等价无穷小12 + 麦克劳林12含4个反三角 + 基础积分15 + 条件排雷14）
    │   ├── reflexPitfallCards.ts      # 14 张「条件反射与考场找茬」专卡（rp-*）及 27 条高频公式易错禁区红牌表
    │   ├── examTricks.ts              # 15 条做题秒杀技巧（极限与连续4 + 导数与微分3 + 中值定理2 + 积分技巧6）
    │   ├── triggerProblems.ts         # 8 道高频母题（24 步拆解）
    │   ├── finalExamProblems.ts       # 39 个期末真题题块汇总（近 3 年 100 分原卷 26 块 + 经典精选大题 13 道）+ 8 套模拟小卷抽题引擎
    │   ├── exams/                     # 近 3 年完整 100 分高校期末真题原卷（中性命名，零漏码 KaTeX）
    │   │   ├── paper2425.ts           # 2024–2025 学年期末真题全卷（9 题块 / 100 分）
    │   │   ├── paper2324.ts           # 2023–2024 学年期末真题全卷（9 题块 / 100 分）
    │   │   └── paper2223.ts           # 2022–2023 学年期末真题全卷（8 题块 / 100 分）
    │   ├── sandboxFunctions.ts        # 黎曼和 3 组函数 + 泰勒逼近 sin x / e^x / arctan x（含 R=1 边界）配置
    │   └── practice/                  # 刷题练兵场 150 题教材同步题库（全 4 章 19 专题，按真考频率配比）
    │       ├── index.ts               # PRACTICE_QUESTIONS 聚合与直觉实验室薄弱公式/技巧定向推题引擎
    │       ├── ch1Limits.ts           # 第 1 章 函数、极限及连续性（40 题：18 选 + 17 填 + 5 解）
    │       ├── ch2Diff.ts             # 第 2 章 一元函数微分学（36 题：11 选 + 13 填 + 12 解）
    │       ├── ch3Integ.ts            # 第 3 章 一元函数积分学（37 题：10 选 + 15 填 + 12 解）
    │       └── ch4Series.ts           # 第 4 章 无穷级数（37 题：16 选 + 11 填 + 10 解，含 Fourier 级数）
    │
    ├── hooks/
    │   ├── useTheme.ts                # 亮/暗色初始化与 DOM 类同步
    │   ├── useDeviceProfile.ts        # UA + 触控/视口终端分级（data-device="mobile" | "desktop"）
    │   ├── useAppStorage.ts           # calccraft_state_v1 统一持久化（含 practice 错题与笔记）、边界清洗与云端替换
    │   ├── useAiConfig.ts             # calccraft_ai_config_v1 BYOK 配置持久化（含视觉模型，纯本地绝不上传）
    │   ├── useCustomFormulas.ts       # calccraft_custom_cards_v1 自定义卡片持久化与公式/技巧自动分流
    │   ├── useCloudSync.ts            # 多端自动同步（8s 超时降级离线、持久化待同步指纹、退避自动重连合并、切回前台/聚焦拉取、409 重试、扫码配对与 JSON 导入导出）
    │   └── useCanvasSize.ts           # ResizeObserver + devicePixelRatio 高清适配 Hook
    │
    ├── utils/
    │   ├── deviceProfile.ts           # User-Agent Client Hints / UA / 触控视口综合判定逻辑
    │   ├── weightedPicker.ts          # 轻量 SM-2 间隔重复引擎（到期优先/未学次之/自由全池、5m/6h/12h/1.5d/4d+ 动态排期、3 题滚动冷却）
    │   ├── mathSnippets.ts            # IDE 数学补全词典（50+ 中/英/拼音片段）、Tab 槽位展开与大括号范围提示
    │   ├── mathEquivalence.ts         # 本地离线数学等价判分引擎（安全递归下降 AST、多点采样、+C 检测与区间规范化）
    │   ├── sentenceDistill.ts         # LaTeX 公式保护分句器（将 AI 回复与三阶提示拆为可勾选金句，不截断公式）
    │   ├── imageCompress.ts           # 浏览器端 Canvas 手写照片压缩（1280px JPEG，绝不入库 localStorage/D1）
    │   ├── syncMerge.ts               # 确定性无损深合并引擎（含 practice 三阶段错题、顿悟金句、AI 收藏题与删除墓碑）
    │   ├── parseAiMath.ts             # AI 与用户自定义输入混排解析器（逐段 KaTeX 校验与防漏码降级）
    │   ├── aiJudge.ts                 # OpenAI 兼容请求（文本 + image_url 多模态）、手写 OCR、解答题采分点批改与三阶引导
    │   ├── aiPractice.ts              # 刷题练兵场 AI 引擎（专题/跨区错题靶向命题、同类变式题生成与三段式提示阶梯）
    │   ├── validateTex.ts             # 全站 KaTeX 批量严格校验器（2,973 条公式零失败保障）
    │   ├── mathEval.ts                # 黎曼和与泰勒多项式数值求值、动态展开式生成
    │   └── canvasCoords.ts            # 世界坐标 <-> 像素坐标映射、π 刻度网格与主题调色板
    │
    └── components/
        ├── common/
        │   ├── AppShell.tsx           # 顶层「直觉实验室 ⇄ 刷题练兵场 ⇄ 期末实战演练」三工作台导航外壳
        │   ├── SyncModal.tsx          # 多端云同步（配对二维码 / 同步码 / 隐私边界）+ 分享纯净链接 + 离线 JSON 导出/导入弹窗
        │   ├── MathFormula.tsx        # 唯一底层 KaTeX 渲染出口（支持 Auto-Fit 等比字号自适应）
        │   ├── RichMathText.tsx       # 静态结构化中英公式混排组件
        │   ├── AiMathText.tsx         # AI 动态回复安全数学渲染组件
        │   └── ThemeToggle.tsx        # 护眼亮/暗色切换按钮
        │
        ├── practice/                  # 刷题练兵场（顶层独立空间）
        │   ├── PracticeView.tsx       # 两级专题大厅（19 小节专题卡）→ 专题内按选/填/答分组极简题单、错题本、本节 AI 加题与会话管理
        │   ├── PracticeQuestionCard.tsx # 选择/填空/解答一体化交互卡、三段式提示、对话蒸馏、采分点批改与错题复盘卡
        │   ├── ThreeTierHintCard.tsx  # 三段式提示阶梯组件（一阶思路 → 二阶关键步 → 三阶完整展开与归因 + 蒸馏入口）
        │   ├── DistillModal.tsx       # 智能分句勾选弹窗（支持公式保护预览与文字微调，一键存入错题本顿悟金句）
        │   ├── AiGeneratorModal.tsx   # AI 自主命题工坊弹窗（指定教材专题 / 跨区错题靶向命题，默认注入已有题库防重复清单，1~3 题）
        │   ├── MathIdeEditor.tsx      # 自研 IDE 数学编辑器（中/英/拼音补全弹窗、Tab 槽位跳转、范围提示与实时 KaTeX 预览）
        │   ├── HandwritingUploader.tsx # 手机拍照/选图/Ctrl+V 截图上传、Canvas 压缩、一键 AI 批改与 OCR 转入编辑器
        │   └── MistakeNotebook.tsx    # 专属错题本（死因分布与薄弱章节诊断面板、三阶段流转、12/24/72h 冷却、金句展示与一键同类变式）
        │
        ├── concepts/                  # 直觉实验室 · 核心概念与定义
        │   └── ConceptView.tsx        # 全表速览（按章平铺结论/口诀/红牌）+ 闪卡速判 / 四选一快答 + SM-2 间隔重复与单卡速练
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
  | 'trig_deriv'     // 常用求导与高阶导 (14)
  | 'equiv_inf'      // 常用等价无穷小 (12)
  | 'maclaurin'      // 核心麦克劳林展开 (12)
  | 'basic_integ'    // 基础积分公式 (15)
  | 'reflex_pitfall'; // 条件反射与考场排雷 (14)

export type ConceptCategory = 'concept_ch1' | 'concept_ch2' | 'concept_ch3' | 'concept_ch4';
export type FormulaCategory = CoreFormulaCategory | 'exam_tricks' | ConceptCategory;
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
  - `points: number`（8 / 10 / 12 分，13 题合计 130 分）
  - `examTag: string`（如 `高校期末真题 · 渐近线`）
- `computeExamProblemScore(maxPoints, mistakes)`：每踩坑 1 次扣 2 分步骤分，通关保底 20% 卷面分。

### 3.3 四键隔离持久化策略

| `localStorage` Key | 职责 | 隔离优势 |
| :--- | :--- | :--- |
| `calccraft_state_v1` | 主题、`concepts`（32 张基础概念 SM-2 进度）、`drill`（公式与排雷卡 SM-2 进度与连击）、`trigger.records`（母题通关）、`trigger.trickItems`（技巧 SM-2 熟练度）、`practice.records`（刷题练兵场 150 题及收藏 AI 题作答状态、错题本归档、错因标签、个人笔记与蒸馏金句，绝不存图片）、`exam`（真题最高分与最近 20 次模拟卷历史） | 重置任一分区进度互不影响，也不触及自定义卡片或 API Key；支持缺失 `concepts` / `practice` 分区及历史 `tk-*` 进度的自动无损迁移 |
| `calccraft_ai_config_v1` | `presetId`、`baseUrl`、`apiKey`、`model` 及独立视觉配置（`visionModel` / `visionBaseUrl` / `visionApiKey`） | **纯本地存储，绝不上传至云同步或导出至 JSON 备份**，分享给他人零额度风险 |
| `calccraft_custom_cards_v1` | 用户创建的自定义公式与自定义秒杀技巧 | `useCustomFormulas` 按 `category` 自动分流至公式道场与秒杀技巧库 |
| `calccraft_sync_config_v1` | `syncKey`、`lastSyncedAt`、`lastRevision`、`meta`（`drillResetAt`、`trickResetAt`、`conceptsResetAt`、`deletedCustomIds`、`deletedAiQuestionIds`） | 独立管理多端云同步凭证与删除/重置墓碑，解绑时完整保留本地所有学习记录 |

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

- **轻量 SM-2 间隔重复与平衡权重模型（`weightedPicker.ts`）**：
  - `FormulaProgress` 向后兼容扩展 `nextReviewAt`、`intervalHours`、`easeFactor`、`reps`（同步进入 D1 云端与 JSON 备份）。
  - 闪卡三档反馈按遗忘曲线动态排期并在按钮上实时预览下次回访间隔：`忘光`（~5 分钟，重置连击）、`犹豫`（~6 小时）、`秒杀`（`12h → 1.5d → 4d → 10d → ...`，上限 30 天）。
  - 队列默认按「**已到期复习卡（按超期时长与难度加权）→ 未学新卡 → 今日清空庆祝态**」调度，并支持一键切回「自由全池加练」；保持 `DEFAULT_WEIGHT = 1.0`、`MAX_WEIGHT = 3.0` 与 3 题滚动冷却防止错题死循环。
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
- **PWA 真离线秒开与弱网韧性**：`public/manifest.webmanifest` + 生产环境 `public/sw.js`（`calccraft-pwa-v7`）：安装阶段直接拉取 `/`（避免 Cloudflare `/index.html` 307 重定向导致 `redirected: true` 被 Chrome 拦截为 `ERR_FAILED`）并原子预缓存其引用的核心 JS/CSS，且用干净无重定向 `Response` 落盘；页面导航采用 **2.2s 快速 Network-First（联网一次刷新即拿新版）+ 超时/断网自动回落本地缓存秒开 + 后台 10s 原子更新**，`App.tsx` 挂载及切回前台主动核对当前脚本哈希防错过更新通知，`/assets/*` 与 KaTeX 字体严格 Cache-First，`/api/*` 严格透传；云同步端配备 8s 超时降级离线、持久化 `lastSyncedFingerprint` 待传检测、窗口聚焦/重连/退避后台自动合并补同步，确保无网或连不上同步服务器时全站题库与国内直连 AI 助教照常秒开使用。

## 10. 训练界面与验收
- AppShell 使用按钮组和 aria-pressed 表达工作区选择，侧栏与移动底栏使用 aria-current。index.css 集中维护训练间距、字号、圆角、阴影、焦点和动效变量。
- ConceptView 与 DrillView 复用 QuizCard 和 FlashcardDeck。分类覆盖率通过原生 progress 展示，统计仍由现有学习记录和 SM-2 队列派生。仅数字节点按值重新挂载，判题图标复用编号位，读屏通过 status 获取结果。减弱动画时禁用训练过渡。
- [ui-qa/training/](./ui-qa/training/README.md) 保存独立测试环境截图与验收清单。无新增运行时包、存储字段或同步协议变更。

## 11. 工作区状态与关联速练
- App.tsx 使用 React Activity 保存公式、概念和专题练习的组件状态，隐藏期间断开副作用。PracticeView 使用同一机制在切换错题本与题库时保留当前题目。仅保留当前会话，不新增草稿存储或考试恢复逻辑。
- PracticeQuestionCard 和 MistakeNotebook 传递内置公式 ID。PracticeView 从 FORMULAS 解析目标，以原生 dialog 内嵌 FlashcardDeck，评价复用 recordDrillOutcome。关闭对话框不切换工作区，独立的公式道场仍保留原题。
- 手机 DrillView 的展开状态仅在组件内维护，桌面始终显示统计和筛选。练习工具和错因分析使用原生 details。ExamView 补充空筛选恢复与键盘题卡入口。
- [ui-qa/round2/](./ui-qa/round2/README.md) 保存第二轮审查、同尺寸对照及隔离环境任务链。

## 12. 错题操作、公式键盘与切题保护
- MistakeNotebook 在调用原有 AI 删除回调之前通过 window.confirm 确认。取消时不调用删除或更新。普通题继续使用原有移出回调。
- MathFormula 沿用 KaTeX HTML 与 MathML 输出、72% 默认缩放下限和 ResizeObserver。只有实际溢出的容器加入 Tab 顺序。index.css 用下方虚线取代渐隐遮罩。
- QuizCard 以每题挂载周期内的 ref 保护下一题回调，按钮、键盘和 650 毫秒自动继续共用同一入口。未改变判题或排期。
- [ui-qa/round3](./ui-qa/round3/README.md) 包含离线组件回调、合成记录与公式检查脚本，复用现有 Rolldown。

## 13. 选择控件与数学内容分离
QuizCard、PracticeQuestionCard、BattleStage 的 cc-choice 容器内，原生按钮 cc-choice-action 与选项内容同级，通过 useId 和 aria-describedby 关联。溢出公式在按钮命中范围上方独立滚动，禁用按钮不影响内容。ExamView 题卡也改用独立原生按钮。MathIdeEditor 与 TaylorCanvas 的预览仍由原按钮接收键盘事件，scrollFormula 负责转发横滚，预览公式不设置 tabindex。详见 [第四轮离线记录](./ui-qa/round3/README.md)。

## 14. 快答题干排版
QuizCard 仅对 promptLead 启用 RichMathText 的 bindPunctuation。cc-math-phrase 组合相邻标点与行内公式，保留 MathFormula 的局部滚动。公式道场的选择态仅由 cc-drill 内的 aria-pressed 样式控制。
