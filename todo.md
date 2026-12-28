# CalcCraft 分阶段开发与迭代清单

> 完整记录从零搭建到「直觉实验室 + 期末实战演练」双顶层空间及一键局域网启动的全阶段交付与验收状态。

---

## 阶段 1：工程脚手架、主题布局与 KaTeX 公式组件
- [x] 初始化 Vite 8 + React 19 + TypeScript + Tailwind CSS v4 + KaTeX + `lucide-react`
- [x] 实现亮/暗色语义变量与防闪烁脚本（`index.html` / `src/index.css` / `useTheme.ts`）
- [x] 封装唯一公式渲染出口 `<MathFormula />` 与响应式框架 `AppShell`

## 阶段 2：公式条件反射道场（Drill Mode）与数据持久化
- [x] 构建首批高频公式题库、四选一快答、闪卡速判、熟练度矩阵抽屉与 `localStorage` 持久化
- [x] 专项修复与算法调优：每轮组件 `key` 隔离消除切题红闪、平衡权重上限（`3.0`）+ 3 题滚动冷却 + 未练优先、口诀全面升级 `RichMathText` 与 `.math-scroll-x` 消除选项垂直滚动条

## 阶段 3：解题触发器（Trigger Battle）
- [x] 构建 8 道高频母题（24 步决策拆解）、避坑反馈、实时推导日志与通关心法卡

## 阶段 4：视觉直觉沙盒（Visual Sandbox）
- [x] 基于原生 HTML5 Canvas 2D + HiDPI 落地「定积分黎曼和」与「泰勒多项式逼近」双交互沙盒

## 阶段 5：BYOK AI 自然语言判题与同题共享上下文
- [x] 实现 OpenAI 兼容模型配置弹窗（阿里云百炼 / DeepSeek / 硅基流动 / Gemini / OpenAI / OpenRouter / Ollama）与连通性测试
- [x] 落地第二人称 1 对 1 AI 助教判题（含 JSON 单反斜杠 LaTeX 修复、答对顺带提问直接通关并解答、单题共享多轮上下文与完题追问）

## 阶段 6：高数上册公式库扩容、自定义卡片与秒杀技巧库归位
- [x] 纯基础公式库扩充至 **50 条**（常用求导 14 / 等价无穷小 12 / 麦克劳林 9 / 基础积分 15）
- [x] 编写 **15 条高数上册秒杀技巧**并按 4 大专题归位至「解题触发 → 秒杀技巧库」，支持「图鉴速览（含遮盖自测）」与「互动速练（四选一 / 闪卡 / AI 自由口述）」
- [x] 新增双模式自定义卡片创建弹窗（支持实时 KaTeX 预览、AI 一键生成干扰项与口诀，自定义公式与自定义技巧自动分流持久化）

## 阶段 7：顶层双空间重构与「期末实战演练」考场模块
- [x] 升级 `AppShell` 为同级双顶层空间：**「直觉实验室」⇄「期末实战演练」**
- [x] 编写 **10 道真实高校期末大题**（满卷 100 分，覆盖计算大题 6 / 应用大题 2 / 证明大题 2，共 30 步阅卷给分点）
- [x] 落地「全真模拟小卷」（4 套抽题预设、暂停/继续计时器、按步扣分制、考场成绩单与薄弱考点诊断、历史记录持久化）

## 阶段 8：GitHub 托管、手机端打磨与一键扫码启动器
- [x] 配置全局 Git 署名与 GitHub 专属代理，完成推送至 `SFNoa/CalcCraft`
- [x] 打磨手机竖屏窄屏布局、触屏滑块与主屏幕图标配置
- [x] 生成 Nano Banana 定制应用图标并打包多分辨率 `calccraft.ico` 与手机/网页 PNG 图标
- [x] 编写 `Start-CalcCraft.bat`、`Install-Shortcut.bat` 与 `scripts/launch.mjs`（屏蔽代理虚拟网卡、自动避让本机旧服务与 Vite 8 锁、常驻打印手机扫码二维码、隐藏子进程防多弹黑窗）

## 阶段 9：Cloudflare Workers + D1 公网托管、多端云同步与 PWA 离线化
- [x] 接入 `@cloudflare/vite-plugin@2` + `cf` CLI + `cloudflare.config.ts`，前后端合一构建 Workers Static Assets 与 `/api/sync` 接口
- [x] 设计 D1 SQLite `sync_vaults` 表结构与迁移脚本（`migrations/0001_init_sync.sql`），实现 SHA-256 哈希隔离、512 KB 流式限流与 `409 Conflict` 乐观并发控制
- [x] 实现确定性深合并引擎（`syncMerge.ts`）与自动双向同步 Hook（`useCloudSync.ts`），支持重置时间戳、自定义卡片删除墓碑、`#sync` 扫码自动配对并抹除地址栏凭证
- [x] 新增 `SyncModal` 弹窗（同步状态、配对二维码、纯净分享链接、离线 JSON 导出/导入）并接入 `AppShell` PC/移动端入口
- [x] 补全 PWA `manifest.webmanifest` 与生产环境 `sw.js` 离线缓存（绕过 `/api/*`，支持添加到手机主屏幕断网刷题）
- [x] 完成 `cf auth login` 授权、创建远端 Cloudflare D1 数据库并执行 `cf deploy` 公网发布（线上地址：`https://calccraft.noamond1123.workers.dev`）

## 阶段 10：手机/PC 双端 UA 分级适配与公式无横滑学院派排版
- [x] 新增 `index.html` 首屏零闪烁 `data-device="mobile" | "desktop"` 检测与 `useDeviceProfile` / `deviceProfile.ts`（综合 UA Client Hints、移动端 UA 与触控视口），确保 PC 端零影响
- [x] 升级 `<MathFormula />` 内置 `ResizeObserver` + `document.fonts.ready` 等比字号自适应缩放（Auto-Fit，最小 `0.72` 保底 + 极端超长左对齐防左端裁切与渐隐提示），覆盖所有块级公式与四选一/解题提示公式
- [x] 落地 `html[data-device="mobile"]` 学院派排版与间距体系：优化原生字体栈与 KaTeX 视觉比例、压缩嵌套边距与卡片纵向留白、口诀图标并入标题行释放横向空间、闪卡三档自评单行排布、自动隐藏桌面键盘快捷键提示（`.desktop-only-hint`）

## 阶段 11：顶层「刷题练兵场」、教材全 4 章 64 题库、IDE 数学编辑器与 AI 拍照识图批改
- [x] 升级顶层三空间导航架构：**「直觉实验室」⇄「刷题练兵场」⇄「期末实战演练」**（同步适配 PC 侧栏三栏切换与移动端顶/底栏）
- [x] 严格对齐教材 4 章目录（含第 4 章无穷级数与 Fourier 级数）编撰 **64 道核心习题**（第 1 章 14 题 / 第 2 章 18 题 / 第 3 章 18 题 / 第 4 章 14 题，合计 26 选择 + 24 填空 + 14 解答），全量关联实验室公式/技巧 ID 并通过全站 2,973 条 KaTeX 严格校验
- [x] 自研 **IDE 数学编辑器（`MathIdeEditor` + `mathSnippets.ts`）**：支持中/英/拼音实时触发候选补全（`genhao`/`sqrt`/`squa`/`根号`/`n次根`/`fenshu`/`jifen` 等 50+ 模板）、`Tab` 槽位跳转、当前根号/分式大括号范围徽章、手机快捷符号条与实时 KaTeX 预览
- [x] 构建离线**本地数学等价判分引擎（`mathEquivalence.ts`）**：安全递归下降 AST + 多点采样 + 不定积分漏写 `+C` 专项提醒 + 区间规范化，并支持一键「AI 复核等价性」
- [x] 升级 **AI 多模态识图配置与手写拍照批改**：`AiSettingsModal` 新增独立识图视觉模型（同厂商复用 Key，如阿里百炼自动预设 `qwen-vl-max`，并支持单独配置识图接口与连通测试）；`HandwritingUploader` 支持拍照/选图/粘贴截图、前端 Canvas 压缩与「拍照直接按采分点 AI 批改」「OCR 识别填入编辑器」双动作
- [x] 落地 **专属错题本（`MistakeNotebook`）与实验室薄弱联动**：自动收录错题/未满分题 + 手动收藏、错因标签与个人复盘笔记、错题专练与重做自动攻克归档、实验室薄弱公式/技巧定向推题，并全量接入 Cloudflare D1 确定性云同步（手写原图绝不入库）

## 阶段 12：AI 自主命题工坊、三段式提示阶梯、对话蒸馏与错题本三阶段间隔掌握
- [x] 新增 **AI 自主命题工坊（`AiGeneratorModal` + `aiPractice.ts`）**：支持「指定教材专题命题（第 1～4 章及小节 + 题型/难度/附加偏好）」与「跨区错题靶向命题（可选勾选刷题错题本、直觉实验室薄弱公式/技巧、期末实战踩坑大题作为上下文）」，默认自动注入同范围已有题库（含内置 64 题、已收藏 AI 题及当前会话已生成题）紧凑摘要防重复（同类变式题同样接入防重复清单），单次生成 1～3 题；默认即练即走不占存储，答错或手动收藏后持久化并云同步（支持删除墓碑 `deletedAiQuestionIds`）
- [x] 升级 **三段式提示阶梯（`ThreeTierHintCard`）**：覆盖刷题练兵场做题前 AI 求助、追问 AI 助教每轮回复及解答题批改扣分引导，单次 JSON 请求返回「一阶破题思路 / 二阶关键 1～2 步 / 三阶完整展开与归因」，前端 0 延迟逐层解锁
- [x] 新增 **追问对话智能分句蒸馏（`sentenceDistill.ts` + `DistillModal`）**：保持 LaTeX 公式完整不截断地将 AI 回复拆为可勾选句子卡片，支持微调后一键存入错题本「AI 顿悟金句」区并参与多端 D1 合并同步
- [x] 升级 **错题本三阶段间隔掌握流转与一键变式题**：完整支持 `未解决 → 初次做对（默认 24h 冷却，支持 12h/24h/72h 切换与提前复测，到期自动高亮置顶）→ 间隔复测通过（复测答错回退未解决）`，并在每张错题卡及复盘区提供 **AI 一键生成同类变式题** 即时验真
- [x] 升级 **PWA 真离线秒开与弱网自动补同步**：`public/sw.js`（`calccraft-pwa-v6`）改为直接请求 `/` 并重建无重定向 `Response` 原子预缓存核心 JS/CSS（根治 Cloudflare `/index.html` 307 重定向在 Chrome 下触发 `ERR_FAILED`）+ 导航 Cache-First 秒开 + 后台 4.5s 超时原子静默更新（有新版时顶部轻提示）；`useCloudSync.ts` 接入 8s 请求超时降级离线、持久化 `lastSyncedFingerprint` 待传状态标识、`online`/`visibilitychange`/`focus` 触发及 20s→40s→60s→120s 后台退避自动重连合并补同步

## 阶段 13：SM-2 轻量间隔重复、条件反射排雷卡与错题本死因诊断面板
- [x] 接入 **轻量 SM-2 间隔重复引擎（`weightedPicker.ts` + `storage.ts` + `syncMerge.ts`）**：为 `FormulaProgress` 向后兼容新增 `nextReviewAt` / `intervalHours` / `easeFactor` / `reps`，在公式道场与秒杀技巧闪卡按钮实时预览下次复测时间（`5 分钟后 / 6 小时后 / 12 小时后 / 1.5 天后 / 4 天后…`），支持「到期卡 → 未学新卡 → 今日清空」智能队列与「自由全池加练」切换，并在公式矩阵抽屉展示每张卡的复测倒计时
- [x] 升级 **双面卡片易错禁区红牌 + 14 张「条件反射与考场排雷」专卡（`reflexPitfallCards.ts`）**：为 23 张高频易错基础公式补齐翻面「易错禁区」红牌警示；新增第 5 分类 `reflex_pitfall`（7 张触发特征换元/审敛条件反射卡 + 7 张洛必达/等价代换/跨瑕点/漏端点故意挖坑找茬卡），全量接入 `validateFormulaBank` KaTeX 零泄露校验
- [x] 新增 **错题本死因分布与章节弱点诊断面板（`MistakeNotebook.tsx`）**：可视化统计四大死因标签占比并标出「头号失分元凶」、展示第 1～4 章待攻克热力条与最高频失分小节 Top 3，支持点击死因/章节一键筛选，并提供一键直达 **AI 靶向攻克弱项** 入口
- [x] 补齐 **反三角麦克劳林展开全家桶 + 视觉沙盒 $\arctan x$ 收敛半径演示**：新增 `mc-arcsin`、`mc-arccos`、`mc-arccot` 三张 5 阶展开卡（背面含通项/双阶乘规律与收敛域 $[-1,1]$），为全部 4 张反三角麦克劳林卡补齐红牌易错禁区（总计 67 张核心卡、41 张红牌警示）；视觉沙盒 `TaylorCanvas` 新增 $f(x)=\arctan x$ 预设及 $x=\pm 1$ 收敛域虚线边界可视化
