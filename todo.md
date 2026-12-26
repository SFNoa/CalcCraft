# CalcCraft（高数直觉实验室）分阶段开发与验收计划

> 开发严格拆分为 **4 个独立可运行、可构建、可预览验收的阶段**。每完成一个阶段均需通过 TypeScript 类型检查与 Vite 生产构建验证（`npm run build`），再由你预览测试并确认后进入下一阶段。

---

## 阶段 1：工程脚手架、主题布局与 KaTeX 公式组件

**目标**：搭建可运行的 Vite + React + TypeScript + Tailwind CSS 项目骨架，实现护眼亮/暗色响应式应用外壳，并封装经过严格校验的 `<MathFormula />` 组件。

- [x] 初始化 Vite + React + TypeScript 项目，安装 `tailwindcss`、`@tailwindcss/vite`、`katex`、`@types/katex`、`lucide-react`
- [x] 配置 Tailwind CSS 与亮/暗色护眼语义变量（`src/index.css`），在 `index.html` 加入防主题闪烁初始化逻辑
- [x] 定义核心 TypeScript 类型文件（`src/types/math.ts`、`trigger.ts`、`sandbox.ts`、`storage.ts`）
- [x] 封装 `<MathFormula tex="..." block={boolean} />`（支持行内/块级、横向溢出滚动、开发期防原始 `$` 泄露校验）
- [x] 实现 `useTheme` 与 `AppShell` 响应式主框架（PC 左侧栏 / 手机底部 Tab 栏 + 三大模块占位导航页）
- [x] 在占位首页内置「公式排版自检示例卡片」，展示分数、根号、积分、极限、泰勒级数渲染效果
- [x] **阶段验证**：运行 `npx tsc --noEmit` 与 `npm run build` 无报错

**阶段 1 验收标准**：
1. 浏览器打开应用，PC 宽屏与手机竖屏布局自然切换，无横向滚动条错位。
2. 亮色/暗色一键切换流畅，刷新后保持所选主题。
3. 示例公式均由 KaTeX 精确渲染，页面中完全不出现原始 `$` 或 `\` 源码字符。

---

## 阶段 2：公式条件反射道场（Drill Mode）与数据持久化

**目标**：落地 33 道高频核心公式题库、闪卡速判 & 四选一快答双模式、Combo 连击与加权错题重现系统，并接入 `localStorage` 持久化。

- [x] 编写 `src/data/formulas.ts`（全部使用 `String.raw`）：
  - 三角/反三角求导（10 个）
  - 常用等价无穷小（8 个）
  - 核心麦克劳林展开（5 个）
  - 基础积分公式（10 个）
  - 为每题编写 3 个高混淆度干扰项与简短记忆口诀
- [x] 编写 `src/utils/validateTex.ts` 对全部 33 题（题干/答案/干扰项/条件）执行 KaTeX 严格解析校验
- [x] 实现 `src/hooks/useAppStorage.ts`（`localStorage` 读写、版本校验与进度重置）与 `src/utils/weightedPicker.ts`（加权错题抽样算法）
- [x] 实现 `DrillView.tsx`：分类筛选标签、“全部/错题强化”切换、当前 Combo、最高 Combo、实时正确率与分类熟练度条
- [x] 实现 `FlashcardDeck.tsx`（闪卡速判：点击/空格揭示答案 + 秒杀/模糊/忘了三档自评 + 错题口诀提示）
- [x] 实现 `QuizCard.tsx`（四选一快答：随机洗牌选项、键盘 `1-4` 快捷作答、答错即时展示记忆口诀与正解对比）
- [x] 实现 `MasteryDrawer.tsx`（查看各公式掌握度与错题权重，支持一键重置数据）
- [x] **阶段验证**：运行公式校验 + `npx tsc --noEmit` + `npm run build` 无报错

**阶段 2 验收标准**：
1. 四个分类共 33 道公式完整可用，所有公式及干扰项 KaTeX 渲染无误。
2. 闪卡速判与四选一模式流畅切换，答对累积 Combo，答错重置 Combo、弹出记忆口诀并提高后续复现概率。
3. 刷新浏览器后，各公式熟练度、错题权重、最高连击与累计正确率均完整保留。

---

## 阶段 3：解题触发器（Trigger Battle）

**目标**：落地 8 道期中/期末高频母题的多步交互式“选下一步操作”闯关玩法，强化考场“看到特征词 -> 触发正确解法”的决策反射。

- [x] 编写 `src/data/triggerProblems.ts`（内置 8 道经典母题，全部公式使用 `String.raw`）：
  1. 含 $\sin(1/x)$ 的无穷小乘有界函数极限
  2. $0/0$ 型加减相消泰勒展开求极限
  3. 隐函数求导（链式法则防漏 $y'$）
  4. 参数方程二阶导（防漏除以 $dx/dt$）
  5. 变限积分求导与洛必达结合
  6. 中值定理区间拆分与辅助函数构造
  7. $1^\infty$ 型幂指未定式极限
  8. 分部积分（“反对幂指三”选 $u, dv$ 决策）
- [x] 扩展 `validateTex.ts` 校验全部母题题干、步骤公式、选项提示与总结公式
- [x] 实现 `TriggerView.tsx`：母题卡片列表（难度星级、考点标签、已通关/最少踩坑徽章）
- [x] 实现 `BattleStage.tsx`：展示当前表达式与信号词提示，点击错误操作弹出避坑解析，点击正确操作推进下一步
- [x] 实现 `DerivationLog.tsx`：右侧/上方实时记录已解锁的推导步骤链，通关后展示「条件反射总结卡」并写入 `localStorage`
- [x] **阶段验证**：运行公式校验 + `npx tsc --noEmit` + `npm run build` 无报错

**阶段 3 验收标准**：
1. 8 道母题均可从头到尾顺利通关，每一步选错均有针对性的避坑说明。
2. 选对后逐步展开清晰美观的 LaTeX 推导记录，不产生页面错位或公式截断。
3. 通关状态与最少踩坑记录刷新后持久化保留。

---

## 阶段 4：视觉直觉沙盒（Visual Sandbox）与全站打磨

**目标**：基于原生 HTML5 Canvas 实现两个 60fps 顺滑交互的高数直觉演示，并完成移动端适配细节与最终整站联调。

- [x] 实现 `src/hooks/useCanvasSize.ts`（`ResizeObserver` + `devicePixelRatio` 高清适配）与 `src/utils/canvasCoords.ts`（世界/像素坐标映射）
- [x] 实现 `src/data/sandboxFunctions.ts` 与 `src/utils/mathEval.ts`（黎曼和精确积分与数值求值、$\sin x$ / $e^x$ 泰勒展开求值与动态 LaTeX 生成）
- [x] 实现 `(A) 定积分黎曼和`（`RiemannCanvas.tsx`）：
  - 支持切换函数、拖动分割数 $n$（$1 \sim 100$）、切换左/右/中点采样
  - 实时绘制矩形面积与函数曲线，同步更新近似面积、精确面积、绝对/相对误差与 $\Delta x$
- [x] 实现 `(B) 泰勒多项式逼近`（`TaylorCanvas.tsx`）：
  - 支持切换 $\sin x$ 与 $e^x$，拖动展开阶数观察多项式逐步贴合原函数
  - 支持鼠标悬停/手指拖动查看任意 $x$ 处精确值、近似值与瞬时误差
  - 动态使用 `<MathFormula block />` 渲染当前阶数的 $P_N(x)$ 展开式
- [x] 完成暗色/亮色下 Canvas 配色与手机竖屏触控体验打磨（防止页面误滚动、滑块易于点按）
- [x] **阶段验证**：全量公式解析检查 + `npx tsc --noEmit` + `npm run build` 无报错

**阶段 4 验收标准**：
1. 两个 Canvas 沙盒在高清屏与手机端清晰锐利，拖动滑块时画面与数值卡片实时响应无卡顿。
2. 切换亮/暗色主题时 Canvas 坐标轴、网格、曲线与填充色同步切换且清晰护眼。
3. 三个核心模块（道场、触发器、沙盒）无缝切换，整站零控制台报错、零未解析 LaTeX 文本。

---

## 阶段 5（扩展增强）：解题触发器接入 AI 自然语言判题

**目标**：为「解题触发器」新增 OpenAI 兼容协议（BYOK）的自由思路输入模式，支持用户用自然语言作答并由大模型语义判题与点评。

- [x] 新增模型配置弹窗（`localStorage` 本地存储 `Base URL / API Key / Model`，内置 DeepSeek、硅基流动、阿里百炼、Gemini 兼容端点、OpenAI 等快捷预设与连通性测试）
- [x] 在 `BattleStage.tsx` 增加「选项模式 / 自由输入（AI 判题）」切换与自然语言作答区
- [x] 编写严格结构化 JSON 判题 Prompt（`verdict: correct | partial | wrong` + 针对性避坑点评）与安全公式解析器，判对后自动解锁标准 KaTeX 推导链
- [x] **阶段验证**：`npx tsc --noEmit` + `npm run build` 无报错，验证未填 Key 时优雅降级为选项模式
