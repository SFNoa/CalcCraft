import type { ExamSection, FinalExamProblem } from '../types/trigger';
import { shuffleArray } from '../utils/weightedPicker';

const m = (tex: string) => ({ tex });

export const EXAM_SECTIONS: readonly ExamSection[] = [
  '计算大题',
  '应用大题',
  '证明大题',
] as const;

/**
 * 大学《高等数学（上）》真实高校期末考试高频大题精选（10 道完整真题，合计 100 分，30 步交互拆解）
 * 覆盖：分段函数可导求参、渐近线、函数性态与拐点、被积函数含 x 变限积分、
 * 循环分部积分、区间再现定积分、面积与旋转体体积、反常积分、积分中值+罗尔证明、积分因子辅助函数证明。
 *
 * 规范：全部 LaTeX 字符串均使用 String.raw，严禁包含外层 $ 或 $$ 定界符，纯文本严禁包含 ** 或 $。
 */
export const FINAL_EXAM_PROBLEMS: readonly FinalExamProblem[] = [
  // =========================================================================
  // 1. 含参分段函数连续性与可导性（高校期末高频计算大题 · 10 分）
  // =========================================================================
  {
    id: 'fe-piecewise-ab',
    title: '分段函数在分界点可导求参数 a, b',
    categoryTag: '极限与连续',
    examSection: '计算大题',
    points: 10,
    examTag: '高校期末真题 · 连续与可导',
    difficulty: 2,
    problemStatement: [
      '已知分段函数 ',
      m(String.raw`f(x)`),
      ' 在 ',
      m(String.raw`x = 0`),
      ' 处可导，求常数 ',
      m(String.raw`a, b`),
      ' 的值：',
    ],
    problemTex: String.raw`f(x) = \begin{cases} a + bx, & x \le 0 \\ \dfrac{\ln(1 + 2x)}{x}, & x > 0 \end{cases}`,
    steps: [
      {
        id: 'fe1-s1',
        stepTitle: '第 1 步：触发「可导必连续」，先锁定参数 a',
        prompt: [
          '题干说 ',
          m(String.raw`f(x)`),
          ' 在分界点 ',
          m(String.raw`x = 0`),
          ' 处可导，动笔求导之前第一步必须先做什么？',
        ],
        currentStateTex: String.raw`f(0^-) = f(0) = a, \qquad f(0^+) = \lim_{x \to 0^+} \frac{\ln(1 + 2x)}{x}`,
        signalKeywords: [
          ['分段点可导'],
          ['先查连续性'],
          [m(String.raw`\ln(1+2x) \sim 2x`)],
        ],
        options: [
          {
            id: 'fe1-s1-a',
            label: [
              '利用「可导必连续」令 ',
              m(String.raw`f(0^-) = f(0) = f(0^+)`),
              '，由 ',
              m(String.raw`\ln(1+2x) \sim 2x`),
              ' 算出 ',
              m(String.raw`a = 2`),
            ],
            formulaHintTex: String.raw`a = \lim_{x \to 0^+} \frac{\ln(1 + 2x)}{x} = \lim_{x \to 0^+} \frac{2x}{x} = 2`,
            isCorrect: true,
            stepResultTex: String.raw`f(0^-) = f(0) = a = f(0^+) = \lim_{x \to 0^+} \frac{\ln(1 + 2x)}{x} = 2 \;\Longrightarrow\; a = 2`,
            stepExplanation: [
              '第一步稳稳拿下！可导的必要条件是连续，先用连续性定出 ',
              m(String.raw`a = 2`),
              '，否则后面写右导数定义时连 ',
              m(String.raw`f(0)`),
              ' 都没法代入。',
            ],
          },
          {
            id: 'fe1-s1-b',
            label: [
              '直接分别对两段表达式求导，令 ',
              m(String.raw`x = 0`),
              ' 时两段导数相等',
            ],
            formulaHintTex: String.raw`b \stackrel{?}{=} \left.\left(\frac{\ln(1+2x)}{x}\right)'\right|_{x=0}`,
            isCorrect: false,
            pitfallFeedback: [
              '期末经典丢分坑！一是不先检查连续性根本求不出 ',
              m(String.raw`a`),
              '；二是在分段点不能直接把 ',
              m(String.raw`x = 0`),
              ' 塞进右段导函数（分母为 ',
              m(String.raw`0`),
              ' 且未验证导函数极限）。',
            ],
          },
          {
            id: 'fe1-s1-c',
            label: [
              '直接把 ',
              m(String.raw`x = 0`),
              ' 代入 ',
              m(String.raw`\ln(1 + 2x)`),
              ' 得 ',
              m(String.raw`0`),
              '，判定 ',
              m(String.raw`a = 0`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '忽略了分母里的 ',
              m(String.raw`x`),
              '！',
              m(String.raw`\frac{\ln(1+2x)}{x}`),
              ' 在 ',
              m(String.raw`x \to 0^+`),
              ' 时是 ',
              m(String.raw`\frac{0}{0}`),
              ' 型未定式，极限是 ',
              m(String.raw`2`),
              ' 而不是 ',
              m(String.raw`0`),
              '。',
            ],
          },
        ],
      },
      {
        id: 'fe1-s2',
        stepTitle: '第 2 步：用导数定义写出左、右导数',
        prompt: [
          '已知 ',
          m(String.raw`f(0) = a = 2`),
          '，求 ',
          m(String.raw`x = 0`),
          ' 处的左导数 ',
          m(String.raw`f'_-(0)`),
          ' 与右导数 ',
          m(String.raw`f'_+(0)`),
          '，最规范的列式是？',
        ],
        currentStateTex: String.raw`f'_-(0) = b, \qquad f'_+(0) = \lim_{x \to 0^+} \frac{f(x) - f(0)}{x - 0}`,
        signalKeywords: [
          ['分界点必用导数定义'],
          ['通分化为 ', m(String.raw`\frac{0}{0}`), ' 极限'],
        ],
        options: [
          {
            id: 'fe1-s2-a',
            label: [
              '写右导数定义时漏减 ',
              m(String.raw`f(0) = 2`),
              '，写成 ',
              m(String.raw`\lim_{x \to 0^+} \frac{\ln(1 + 2x)}{x^2}`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '漏减 ',
              m(String.raw`f(0) = 2`),
              ' 会导致分子是 ',
              m(String.raw`2x`),
              '、分母是 ',
              m(String.raw`x^2`),
              '，直接算出 ',
              m(String.raw`+\infty`),
              '！记住导数定义分子永远是 ',
              m(String.raw`f(x) - f(0)`),
              '。',
            ],
          },
          {
            id: 'fe1-s2-b',
            label: [
              '左导数 ',
              m(String.raw`f'_-(0) = b`),
              '；右导数用定义通分得 ',
              m(String.raw`f'_+(0) = \lim_{x \to 0^+} \frac{\ln(1 + 2x) - 2x}{x^2}`),
            ],
            formulaHintTex: String.raw`\frac{\frac{\ln(1+2x)}{x} - 2}{x} = \frac{\ln(1 + 2x) - 2x}{x^2}`,
            isCorrect: true,
            stepResultTex: String.raw`f'_-(0) = b, \qquad f'_+(0) = \lim_{x \to 0^+} \frac{\frac{\ln(1 + 2x)}{x} - 2}{x} = \lim_{x \to 0^+} \frac{\ln(1 + 2x) - 2x}{x^2}`,
            stepExplanation: [
              '完美！把 ',
              m(String.raw`f(0) = 2`),
              ' 代入导数定义并通分后，右导数变成一道标准的二阶加减相消极限。',
            ],
          },
          {
            id: 'fe1-s2-c',
            label: [
              '将分子的 ',
              m(String.raw`\ln(1 + 2x)`),
              ' 直接一阶等价替换为 ',
              m(String.raw`2x`),
              '，得 ',
              m(String.raw`f'_+(0) = 0`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '又踩了「加减相消禁止一阶等价」的坑！',
              m(String.raw`2x - 2x = 0`),
              ' 一阶主项抵消了，必须保留到 ',
              m(String.raw`x^2`),
              ' 阶（用泰勒展开或洛必达法则）。',
            ],
          },
        ],
      },
      {
        id: 'fe1-s3',
        stepTitle: '第 3 步：展开到二阶求右导数并定出 b',
        prompt: [
          '计算 ',
          m(String.raw`\lim_{x \to 0^+} \frac{\ln(1 + 2x) - 2x}{x^2}`),
          ' 并令 ',
          m(String.raw`f'_-(0) = f'_+(0)`),
          '，最终 ',
          m(String.raw`a, b`),
          ' 等于多少？',
        ],
        currentStateTex: String.raw`b = \lim_{x \to 0^+} \frac{\ln(1 + 2x) - 2x}{x^2}`,
        signalKeywords: [
          [m(String.raw`\ln(1+u) = u - \frac{u^2}{2} + o(u^2)`)],
          ['注意 ', m(String.raw`(2x)^2 = 4x^2`)],
        ],
        options: [
          {
            id: 'fe1-s3-a',
            label: [
              '记成 ',
              m(String.raw`\ln(1 + 2x) \approx 2x - \frac{1}{2}x^2`),
              '，解得 ',
              m(String.raw`a = 2,\; b = -\frac{1}{2}`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '漏了 ',
              m(String.raw`u = 2x`),
              ' 的平方系数！',
              m(String.raw`-\frac{u^2}{2} = -\frac{(2x)^2}{2} = -2x^2`),
              '，不是 ',
              m(String.raw`-\frac{1}{2}x^2`),
              '！',
            ],
          },
          {
            id: 'fe1-s3-b',
            label: [
              '把泰勒二阶项符号记成正号，解得 ',
              m(String.raw`a = 2,\; b = 2`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              m(String.raw`\ln(1 + u) = u - \frac{u^2}{2} + \frac{u^3}{3} - \cdots`),
              ' 正负交替，二阶项前面是负号！',
            ],
          },
          {
            id: 'fe1-s3-c',
            label: [
              '展开 ',
              m(String.raw`\ln(1 + 2x) = 2x - \frac{(2x)^2}{2} + o(x^2) = 2x - 2x^2 + o(x^2)`),
              '，得 ',
              m(String.raw`a = 2,\; b = -2`),
            ],
            formulaHintTex: String.raw`b = \lim_{x \to 0^+} \frac{-2x^2 + o(x^2)}{x^2} = -2`,
            isCorrect: true,
            stepResultTex: String.raw`f'_+(0) = \lim_{x \to 0^+} \frac{-2x^2 + o(x^2)}{x^2} = -2 \;\Longrightarrow\; a = 2,\;\; b = -2`,
            stepExplanation: [
              '漂亮！用洛必达也可互验：',
              m(String.raw`\lim_{x \to 0^+} \frac{\frac{2}{1+2x} - 2}{2x} = \lim_{x \to 0^+} \frac{-4x}{2x(1+2x)} = -2`),
              '，结果完全一致！',
            ],
          },
        ],
      },
    ],
    summaryFormulaTex: String.raw`\text{分段点可导} \;\Longleftrightarrow\; \begin{cases} f(x_0^-) = f(x_0) = f(x_0^+) & (\text{先连续}) \\ f'_-(x_0) = f'_+(x_0) & (\text{定义求左右导}) \end{cases}`,
    summaryTakeaway: [
      '分段函数在分界点可导求参是期末必考题：牢记两步铁律——① 先由「可导必连续」定出第一个参数；② 分界点求导务必用导数定义 ',
      m(String.raw`\lim \frac{f(x)-f(x_0)}{x-x_0}`),
      '，遇到加减相消再配合泰勒或洛必达。',
    ],
  },

  // =========================================================================
  // 2. 曲线的渐近线全套求解（同济/高校期末高频真题）
  // =========================================================================
  {
    id: 'fe-asymptote-xex',
    title: '曲线渐近线全套求解（铅直 + 斜渐近线）',
    categoryTag: '导数与微分',
    examSection: '计算大题',
    points: 8,
    examTag: '同济/高校期末真题 · 渐近线',
    difficulty: 2,
    problemStatement: ['求曲线的所有渐近线（铅直、水平、斜渐近线均需排查）：'],
    problemTex: String.raw`y = x\,e^{\frac{1}{x}}`,
    steps: [
      {
        id: 'fe2-s1',
        stepTitle: '第 1 步：排查无定义点，判定铅直渐近线',
        prompt: [
          '函数定义域为 ',
          m(String.raw`x \neq 0`),
          '，检查 ',
          m(String.raw`x \to 0`),
          ' 的左右极限时，',
          m(String.raw`x = 0`),
          ' 是不是铅直渐近线？',
        ],
        currentStateTex: String.raw`\lim_{x \to 0^+} x\,e^{\frac{1}{x}} \quad \text{与} \quad \lim_{x \to 0^-} x\,e^{\frac{1}{x}}`,
        signalKeywords: [
          [m(String.raw`e^{\frac{1}{x}}`), ' 在 ', m(String.raw`0^\pm`), ' 行为截然不同'],
          ['单侧趋于 ', m(String.raw`\infty`), ' 即为铅直渐近线'],
        ],
        options: [
          {
            id: 'fe2-s1-a',
            label: [
              '令 ',
              m(String.raw`t = \frac{1}{x}`),
              '，当 ',
              m(String.raw`x \to 0^+`),
              ' 时 ',
              m(String.raw`t \to +\infty`),
              '，',
              m(String.raw`\frac{e^t}{t} \to +\infty`),
              '，故 ',
              m(String.raw`x = 0`),
              ' 是铅直渐近线',
            ],
            formulaHintTex: String.raw`\lim_{x \to 0^+} x e^{\frac{1}{x}} = \lim_{t \to +\infty} \frac{e^t}{t} = +\infty`,
            isCorrect: true,
            stepResultTex: String.raw`\lim_{x \to 0^+} x e^{\frac{1}{x}} = +\infty \;\;(\text{另 }\lim_{x \to 0^-} x e^{\frac{1}{x}} = 0) \;\Longrightarrow\; \text{铅直渐近线：} x = 0`,
            stepExplanation: [
              '非常敏锐！虽然左侧极限为 ',
              m(String.raw`0`),
              '，但铅直渐近线定义只需「左极限或右极限至少有一侧为无穷大」即成立。',
            ],
          },
          {
            id: 'fe2-s1-b',
            label: [
              '因为 ',
              m(String.raw`\lim_{x \to 0^-} x e^{\frac{1}{x}} = 0`),
              ' 有限，所以 ',
              m(String.raw`x = 0`),
              ' 不是铅直渐近线',
            ],
            isCorrect: false,
            pitfallFeedback: [
              '考场高频概念坑！铅直渐近线只要单侧极限为 ',
              m(String.raw`\infty`),
              ' 就成立，不需要左右两侧同时为 ',
              m(String.raw`\infty`),
              '。',
            ],
          },
          {
            id: 'fe2-s1-c',
            label: [
              '前面乘了因子 ',
              m(String.raw`x \to 0`),
              '，所以左右极限都是 ',
              m(String.raw`0`),
              '，没有铅直渐近线',
            ],
            isCorrect: false,
            pitfallFeedback: [
              '当 ',
              m(String.raw`x \to 0^+`),
              ' 时 ',
              m(String.raw`e^{\frac{1}{x}} \to +\infty`),
              '，这是 ',
              m(String.raw`0 \cdot \infty`),
              ' 型未定式！指数爆炸比幂函数趋零快得多，结果是 ',
              m(String.raw`+\infty`),
              '。',
            ],
          },
        ],
      },
      {
        id: 'fe2-s2',
        stepTitle: '第 2 步：排查水平渐近线并求斜渐近线斜率 k',
        prompt: [
          '考察 ',
          m(String.raw`x \to \infty`),
          ' 的趋势：曲线是否有水平渐近线？斜渐近线的斜率 ',
          m(String.raw`k`),
          ' 怎么求？',
        ],
        currentStateTex: String.raw`\lim_{x \to \infty} x\,e^{\frac{1}{x}} = \infty, \qquad k = \lim_{x \to \infty} \frac{y}{x} = \;?`,
        signalKeywords: [
          ['无水平渐近线 → 立刻查斜渐近线'],
          [m(String.raw`k = \lim_{x \to \infty} \frac{f(x)}{x}`)],
        ],
        options: [
          {
            id: 'fe2-s2-a',
            label: [
              '当 ',
              m(String.raw`x \to \infty`),
              ' 时 ',
              m(String.raw`e^{\frac{1}{x}} \to 1`),
              '，所以水平渐近线是 ',
              m(String.raw`y = 1`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '忘了前面还乘着一个 ',
              m(String.raw`x`),
              '！',
              m(String.raw`x \cdot e^{\frac{1}{x}} \sim x \cdot 1 \to \infty`),
              '，根本不趋于常数 ',
              m(String.raw`1`),
              '，所以没有水平渐近线。',
            ],
          },
          {
            id: 'fe2-s2-b',
            label: [
              '无水平渐近线；计算 ',
              m(String.raw`k = \lim_{x \to \infty} \frac{x e^{1/x}}{x} = \lim_{x \to \infty} e^{\frac{1}{x}} = 1`),
            ],
            formulaHintTex: String.raw`k = \lim_{x \to \infty} \frac{y}{x} = \lim_{x \to \infty} e^{\frac{1}{x}} = e^0 = 1`,
            isCorrect: true,
            stepResultTex: String.raw`\lim_{x \to \infty} y = \infty\;(\text{无水平渐近线}), \qquad k = \lim_{x \to \infty} \frac{y}{x} = \lim_{x \to \infty} e^{\frac{1}{x}} = 1`,
            stepExplanation: [
              '正确！无论 ',
              m(String.raw`x \to +\infty`),
              ' 还是 ',
              m(String.raw`x \to -\infty`),
              '，都有 ',
              m(String.raw`\frac{1}{x} \to 0`),
              '，斜率统一为 ',
              m(String.raw`k = 1`),
              '。',
            ],
          },
          {
            id: 'fe2-s2-c',
            label: [
              '直接认为 ',
              m(String.raw`k = 1`),
              ' 后，斜渐近线就是 ',
              m(String.raw`y = x`),
              '，无需再算截距 ',
              m(String.raw`b`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '大漏勺！算出 ',
              m(String.raw`k = 1`),
              ' 后绝不能默认截距 ',
              m(String.raw`b = 0`),
              '，必须严格计算 ',
              m(String.raw`b = \lim_{x \to \infty}(y - kx)`),
              '！',
            ],
          },
        ],
      },
      {
        id: 'fe2-s3',
        stepTitle: '第 3 步：计算斜渐近线截距 b，写出全部渐近线',
        prompt: [
          '计算截距 ',
          m(String.raw`b = \lim_{x \to \infty}\left(x e^{\frac{1}{x}} - x\right)`),
          '，得出完整渐近线结论：',
        ],
        currentStateTex: String.raw`b = \lim_{x \to \infty} x\left(e^{\frac{1}{x}} - 1\right)`,
        signalKeywords: [
          [m(String.raw`\frac{1}{x} \to 0`)],
          [m(String.raw`e^u - 1 \sim u`)],
        ],
        options: [
          {
            id: 'fe2-s3-a',
            label: [
              '当 ',
              m(String.raw`x \to \infty`),
              ' 时 ',
              m(String.raw`e^{\frac{1}{x}} - 1 \to 0`),
              '，故 ',
              m(String.raw`b = 0`),
              '，斜渐近线 ',
              m(String.raw`y = x`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '这是 ',
              m(String.raw`\infty \cdot 0`),
              ' 型未定式，不能只看括号趋于 ',
              m(String.raw`0`),
              ' 就判成 ',
              m(String.raw`0`),
              '！把 ',
              m(String.raw`e^{\frac{1}{x}} - 1`),
              ' 等价替换成 ',
              m(String.raw`\frac{1}{x}`),
              ' 再和前面的 ',
              m(String.raw`x`),
              ' 相乘。',
            ],
          },
          {
            id: 'fe2-s3-b',
            label: [
              '令 ',
              m(String.raw`u = \frac{1}{x} \to 0`),
              '，',
              m(String.raw`e^u - 1 \sim u`),
              '，得 ',
              m(String.raw`b = 1`),
              '；全部渐近线为 ',
              m(String.raw`x = 0`),
              ' 与 ',
              m(String.raw`y = x + 1`),
            ],
            formulaHintTex: String.raw`b = \lim_{x \to \infty} x \cdot \frac{1}{x} = 1 \;\Longrightarrow\; y = x + 1`,
            isCorrect: true,
            stepResultTex: String.raw`b = \lim_{x \to \infty} x\left(e^{\frac{1}{x}} - 1\right) = \lim_{u \to 0} \frac{e^u - 1}{u} = 1 \;\Longrightarrow\; \text{铅直 } x = 0,\;\; \text{斜渐近线 } y = x + 1`,
            stepExplanation: [
              '满分通关！把 ',
              m(String.raw`e^{\frac{1}{x}} = 1 + \frac{1}{x} + O\!\left(\frac{1}{x^2}\right)`),
              ' 乘以 ',
              m(String.raw`x`),
              '，瞬间看透 ',
              m(String.raw`y = x + 1 + O\!\left(\frac{1}{x}\right)`),
              '！',
            ],
          },
          {
            id: 'fe2-s3-c',
            label: [
              '得 ',
              m(String.raw`b = -1`),
              '，全部渐近线为 ',
              m(String.raw`x = 0`),
              ' 与 ',
              m(String.raw`y = x - 1`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '符号算反了：',
              m(String.raw`b = \lim(y - kx) = \lim x(e^{1/x} - 1) = +1`),
              '，斜渐近线是 ',
              m(String.raw`y = x + 1`),
              '。',
            ],
          },
        ],
      },
    ],
    summaryFormulaTex: String.raw`y = x e^{\frac{1}{x}} = x\left(1 + \frac{1}{x} + \frac{1}{2x^2} + \cdots\right) = x + 1 + \frac{1}{2x} + \cdots`,
    summaryTakeaway: [
      '求渐近线标准三连查：① 间断点查铅直（单侧为 ',
      m(String.raw`\infty`),
      ' 即算）；② ',
      m(String.raw`x \to \pm\infty`),
      ' 查水平；③ 无水平则算 ',
      m(String.raw`k = \lim\frac{f(x)}{x}`),
      ' 和 ',
      m(String.raw`b = \lim[f(x)-kx]`),
      ' 查斜渐近线。',
    ],
  },

  // =========================================================================
  // 3. 函数单调区间、极值、凹凸区间与拐点（期末 10 分必考大题）
  // =========================================================================
  {
    id: 'fe-lnx-over-x',
    title: '函数单调性、极值与拐点综合大题',
    categoryTag: '导数与微分',
    examSection: '应用大题',
    points: 10,
    examTag: '期末 10 分大题 · 函数性态',
    difficulty: 2,
    problemStatement: [
      '求函数 ',
      m(String.raw`f(x)`),
      ' 的单调区间、极值、凹凸区间与拐点：',
    ],
    problemTex: String.raw`f(x) = \frac{\ln x}{x}`,
    steps: [
      {
        id: 'fe3-s1',
        stepTitle: '第 1 步：锁定定义域并求一阶导、单调区间与极值',
        prompt: [
          '求 ',
          m(String.raw`f'(x)`),
          ' 并划分单调区间，选出完全正确的分析（注意定义域边界！）：',
        ],
        currentStateTex: String.raw`f(x) = \frac{\ln x}{x}, \qquad \text{定义域：} x > 0`,
        signalKeywords: [
          ['定义域 ', m(String.raw`(0, +\infty)`)],
          ['商的求导法则'],
        ],
        options: [
          {
            id: 'fe3-s1-a',
            label: [
              '求导得 ',
              m(String.raw`f'(x) = \frac{1 - \ln x}{x^2}`),
              '，驻点 ',
              m(String.raw`x = e`),
              '；在 ',
              m(String.raw`(-\infty, e)`),
              ' 增，',
              m(String.raw`(e, +\infty)`),
              ' 减',
            ],
            isCorrect: false,
            pitfallFeedback: [
              '经典扣分点！',
              m(String.raw`\ln x`),
              ' 的定义域是 ',
              m(String.raw`(0, +\infty)`),
              '，绝不能把递增区间写成 ',
              m(String.raw`(-\infty, e)`),
              '！',
            ],
          },
          {
            id: 'fe3-s1-b',
            label: [
              '定义域 ',
              m(String.raw`(0, +\infty)`),
              '；',
              m(String.raw`f'(x) = \frac{1 - \ln x}{x^2}`),
              '，在 ',
              m(String.raw`(0, e)`),
              ' 增、',
              m(String.raw`(e, +\infty)`),
              ' 减，极大值 ',
              m(String.raw`f(e) = \frac{1}{e}`),
            ],
            formulaHintTex: String.raw`f'(x) = \frac{\frac{1}{x}\cdot x - \ln x \cdot 1}{x^2} = \frac{1 - \ln x}{x^2}`,
            isCorrect: true,
            stepResultTex: String.raw`f'(x) = \frac{1 - \ln x}{x^2} = 0 \;\Longrightarrow\; x = e,\quad \text{增：}(0, e),\;\; \text{减：}(e, +\infty),\;\; f_{\max}(e) = \frac{1}{e}`,
            stepExplanation: [
              '精准避坑！由 ',
              m(String.raw`(e, +\infty)`),
              ' 递减还能一眼看出著名不等式 ',
              m(String.raw`\frac{\ln e}{e} > \frac{\ln \pi}{\pi} \Rightarrow e^\pi > \pi^e`),
              '。',
            ],
          },
          {
            id: 'fe3-s1-c',
            label: [
              '求导得 ',
              m(String.raw`f'(x) = \frac{\ln x - 1}{x^2}`),
              '，在 ',
              m(String.raw`x = e`),
              ' 处取得极小值 ',
              m(String.raw`\frac{1}{e}`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '商的求导法则分子顺序写反了！记住「上导下不导 减去 上不导下导」：',
              m(String.raw`(\ln x)'\cdot x - \ln x\cdot (x)' = 1 - \ln x`),
              '。',
            ],
          },
        ],
      },
      {
        id: 'fe3-s2',
        stepTitle: '第 2 步：求二阶导 f\'\'(x) 并找拐点候选点',
        prompt: [
          '对 ',
          m(String.raw`f'(x) = \frac{1 - \ln x}{x^2}`),
          ' 再求导，正确的 ',
          m(String.raw`f''(x)`),
          ' 及零点是？',
        ],
        currentStateTex: String.raw`f''(x) = \left(\frac{1 - \ln x}{x^2}\right)' = \;?`,
        signalKeywords: [
          ['先约分 ', m(String.raw`x`), ' 再化简'],
          ['解 ', m(String.raw`\ln x = \frac{3}{2}`)],
        ],
        options: [
          {
            id: 'fe3-s2-a',
            label: [
              m(String.raw`f''(x) = \frac{2\ln x - 1}{x^3}`),
              '，令其为 ',
              m(String.raw`0`),
              ' 得 ',
              m(String.raw`x = e^{\frac{1}{2}}`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '常数项算漏了！',
              m(String.raw`-\frac{1}{x}\cdot x^2 - (1 - \ln x)\cdot 2x = -x - 2x + 2x\ln x = x(2\ln x - 3)`),
              '，是 ',
              m(String.raw`-3`),
              ' 不是 ',
              m(String.raw`-1`),
              '！',
            ],
          },
          {
            id: 'fe3-s2-b',
            label: [
              m(String.raw`f''(x) = \frac{3 - 2\ln x}{x^3}`),
              '，零点 ',
              m(String.raw`x = e^{\frac{3}{2}}`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '整体符号反了！检查负号：',
              m(String.raw`(1 - \ln x)' = -\frac{1}{x}`),
              '，后面还有 ',
              m(String.raw`-(1 - \ln x)\cdot 2x = +2x\ln x - 2x`),
              '，分子应为 ',
              m(String.raw`2\ln x - 3`),
              '。',
            ],
          },
          {
            id: 'fe3-s2-c',
            label: [
              m(String.raw`f''(x) = \frac{2\ln x - 3}{x^3}`),
              '，令其为 ',
              m(String.raw`0`),
              ' 得 ',
              m(String.raw`x = e^{\frac{3}{2}}`),
            ],
            formulaHintTex: String.raw`f''(x) = \frac{-\frac{1}{x}\cdot x^2 - (1 - \ln x)\cdot 2x}{x^4} = \frac{2\ln x - 3}{x^3}`,
            isCorrect: true,
            stepResultTex: String.raw`f''(x) = \frac{2\ln x - 3}{x^3} = 0 \;\Longrightarrow\; \ln x = \frac{3}{2} \;\Longrightarrow\; x = e^{\frac{3}{2}}`,
            stepExplanation: [
              '二阶导算得一分不差！接下来只剩凹凸区间与拐点坐标的规范书写。',
            ],
          },
        ],
      },
      {
        id: 'fe3-s3',
        stepTitle: '第 3 步：判定凹凸区间并规范写出拐点坐标',
        prompt: [
          '由 ',
          m(String.raw`f''(x) = \frac{2\ln x - 3}{x^3}`),
          '（',
          m(String.raw`x > 0`),
          '），选出期末阅卷标准满分结论：',
        ],
        currentStateTex: String.raw`f''(x) = \frac{2\ln x - 3}{x^3}, \qquad x_0 = e^{\frac{3}{2}}`,
        signalKeywords: [
          [m(String.raw`f'' < 0`), ' 凸 / ', m(String.raw`f'' > 0`), ' 凹'],
          ['拐点必须写坐标 ', m(String.raw`(x_0, f(x_0))`)],
        ],
        options: [
          {
            id: 'fe3-s3-a',
            label: [
              '在 ',
              m(String.raw`(0, e^{\frac{3}{2}})`),
              ' 内凸（上凸），在 ',
              m(String.raw`(e^{\frac{3}{2}}, +\infty)`),
              ' 内凹（下凹）；拐点为 ',
              m(String.raw`\left(e^{\frac{3}{2}},\, \frac{3}{2}e^{-\frac{3}{2}}\right)`),
            ],
            formulaHintTex: String.raw`f\!\left(e^{\frac{3}{2}}\right) = \frac{\ln e^{3/2}}{e^{3/2}} = \frac{3}{2}e^{-\frac{3}{2}}`,
            isCorrect: true,
            stepResultTex: String.raw`\text{凸区间：}\left(0, e^{\frac{3}{2}}\right),\quad \text{凹区间：}\left(e^{\frac{3}{2}}, +\infty\right),\quad \text{拐点：}\left(e^{\frac{3}{2}},\, \frac{3}{2}e^{-\frac{3}{2}}\right)`,
            stepExplanation: [
              '满分答卷！横纵坐标齐全、凹凸方向准确，阅卷老师挑不出任何毛病。',
            ],
          },
          {
            id: 'fe3-s3-b',
            label: [
              '拐点为 ',
              m(String.raw`x = e^{\frac{3}{2}}`),
              '，不需要写出纵坐标',
            ],
            isCorrect: false,
            pitfallFeedback: [
              '期末白白丢 2 分的经典遗憾！极值点是横坐标 ',
              m(String.raw`x_0`),
              '，但拐点是曲线上的点，必须写成二维坐标 ',
              m(String.raw`(x_0, f(x_0))`),
              '！',
            ],
          },
          {
            id: 'fe3-s3-c',
            label: [
              '在 ',
              m(String.raw`(0, e^{\frac{3}{2}})`),
              ' 内 ',
              m(String.raw`f'' < 0`),
              ' 为凹区间，在 ',
              m(String.raw`(e^{\frac{3}{2}}, +\infty)`),
              ' 内 ',
              m(String.raw`f'' > 0`),
              ' 为凸区间',
            ],
            isCorrect: false,
            pitfallFeedback: [
              '同济教材凹凸定义记反了！记忆口诀：「',
              m(String.raw`f'' > 0`),
              ' 像笑脸 ∪ 开口向上是凹（如 ',
              m(String.raw`y = x^2`),
              '）；',
              m(String.raw`f'' < 0`),
              ' 像哭脸 ∩ 开口向下是凸」。',
            ],
          },
        ],
      },
    ],
    summaryFormulaTex: String.raw`f'(x)=\frac{1-\ln x}{x^2},\quad f''(x)=\frac{2\ln x - 3}{x^3},\quad \text{拐点}\left(e^{\frac{3}{2}},\,\frac{3}{2}e^{-\frac{3}{2}}\right)`,
    summaryTakeaway: [
      '函数性态大题四件套：先写定义域 → ',
      m(String.raw`f'`),
      ' 判单调与极值 → ',
      m(String.raw`f''`),
      ' 判凹凸与拐点 → 拐点务必写坐标 ',
      m(String.raw`(x_0, f(x_0))`),
      '！',
    ],
  },

  // =========================================================================
  // 4. 被积函数含 x 的变限积分极限（985/同济期末真题）
  // =========================================================================
  {
    id: 'fe-var-integ-x-limit',
    title: '变限积分被积函数含 x 的极限大题',
    categoryTag: '积分与应用',
    examSection: '计算大题',
    points: 10,
    examTag: '985/同济期末真题 · 变限积分',
    difficulty: 3,
    problemStatement: [
      '求下列含变上限积分的极限（注意被积函数中夹带了 ',
      m(String.raw`x`),
      '）：',
    ],
    problemTex: String.raw`\lim_{x \to 0} \frac{\displaystyle\int_{0}^{x} (x - t)\sin t\,dt}{x^3}`,
    steps: [
      {
        id: 'fe4-s1',
        stepTitle: '第 1 步：先把外部变量 x 移出积分号',
        prompt: [
          '欲用洛必达法则对分子 ',
          m(String.raw`F(x) = \int_{0}^{x} (x - t)\sin t\,dt`),
          ' 求导，第一步必须怎么变形？',
        ],
        currentStateTex: String.raw`F(x) = \int_{0}^{x} (x - t)\sin t\,dt`,
        signalKeywords: [
          ['被积函数含 ', m(String.raw`x`)],
          ['对 ', m(String.raw`t`), ' 积分时 ', m(String.raw`x`), ' 可视为常数提出'],
        ],
        options: [
          {
            id: 'fe4-s1-a',
            label: [
              '直接套变限积分求导公式把 ',
              m(String.raw`t = x`),
              ' 代入被积函数，得 ',
              m(String.raw`F'(x) = (x - x)\sin x = 0`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '头号大坑！变限积分求导公式的前提是「被积函数只能含积分变量 ',
              m(String.raw`t`),
              '，绝对不能含 ',
              m(String.raw`x`),
              '」。直接代 ',
              m(String.raw`t = x`),
              ' 得 ',
              m(String.raw`0`),
              ' 是严重错误！',
            ],
          },
          {
            id: 'fe4-s1-b',
            label: [
              '拆开括号并把 ',
              m(String.raw`x`),
              ' 提到积分号外：',
              m(String.raw`F(x) = x\int_{0}^{x}\sin t\,dt - \int_{0}^{x} t\sin t\,dt`),
            ],
            formulaHintTex: String.raw`\int_{0}^{x} (x - t)\sin t\,dt = x\int_{0}^{x}\sin t\,dt - \int_{0}^{x} t\sin t\,dt`,
            isCorrect: true,
            stepResultTex: String.raw`F(x) = x\int_{0}^{x}\sin t\,dt - \int_{0}^{x} t\sin t\,dt`,
            stepExplanation: [
              '动作教科书级标准！拆开后两个积分内部都只剩 ',
              m(String.raw`t`),
              '，现在可以放心对 ',
              m(String.raw`x`),
              ' 求导了（也可先令 ',
              m(String.raw`u = x - t`),
              ' 换元，效果等价）。',
            ],
          },
          {
            id: 'fe4-s1-c',
            label: [
              '把整个 ',
              m(String.raw`(x - t)`),
              ' 一起提到积分号外面',
            ],
            isCorrect: false,
            pitfallFeedback: [
              m(String.raw`t`),
              ' 是积分变量，绝对不能提到积分号外面！只有与 ',
              m(String.raw`t`),
              ' 无关的 ',
              m(String.raw`x`),
              ' 才能提出来。',
            ],
          },
        ],
      },
      {
        id: 'fe4-s2',
        stepTitle: '第 2 步：第一次洛必达 + 乘积求导惊喜抵消',
        prompt: [
          '对 ',
          m(String.raw`F(x) = x\int_{0}^{x}\sin t\,dt - \int_{0}^{x} t\sin t\,dt`),
          ' 求导并与分母 ',
          m(String.raw`(x^3)' = 3x^2`),
          ' 搭配，化简结果是？',
        ],
        currentStateTex: String.raw`\lim_{x \to 0} \frac{\left(x\int_{0}^{x}\sin t\,dt - \int_{0}^{x} t\sin t\,dt\right)'}{(x^3)'}`,
        signalKeywords: [
          ['第一项用乘积求导 ', m(String.raw`(uv)' = u'v + uv'`)],
          ['前后 ', m(String.raw`x\sin x`), ' 正好抵消'],
        ],
        options: [
          {
            id: 'fe4-s2-a',
            label: [
              '第一项漏用乘积求导，只对积分求导得 ',
              m(String.raw`x\sin x - x\sin x = 0`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '漏了对前面因子 ',
              m(String.raw`x`),
              ' 求导！',
              m(String.raw`x\int_0^x \sin t\,dt`),
              ' 是两个含 ',
              m(String.raw`x`),
              ' 函数的乘积，必须按 ',
              m(String.raw`(uv)' = u'v + uv'`),
              ' 展开。',
            ],
          },
          {
            id: 'fe4-s2-b',
            label: [
              '展开得 ',
              m(String.raw`F'(x) = \int_{0}^{x}\sin t\,dt + x\sin x - x\sin x = \int_{0}^{x}\sin t\,dt`),
              '，极限化为 ',
              m(String.raw`\lim_{x \to 0}\frac{\int_{0}^{x}\sin t\,dt}{3x^2}`),
            ],
            formulaHintTex: String.raw`\frac{d}{dx}\int_{0}^{x} (x - t)f(t)\,dt = \int_{0}^{x} f(t)\,dt`,
            isCorrect: true,
            stepResultTex: String.raw`\lim_{x \to 0} \frac{\int_{0}^{x}\sin t\,dt + x\sin x - x\sin x}{3x^2} = \lim_{x \to 0} \frac{\int_{0}^{x}\sin t\,dt}{3x^2}`,
            stepExplanation: [
              '太舒服了！记住这个二级结论：',
              m(String.raw`\left(\int_0^x (x-t)f(t)\,dt\right)' = \int_0^x f(t)\,dt`),
              '，求一次导正好消掉 ',
              m(String.raw`(x - t)`),
              '！',
            ],
          },
          {
            id: 'fe4-s2-c',
            label: [
              '得 ',
              m(String.raw`F'(x) = \int_{0}^{x}\sin t\,dt + 2x\sin x`),
              '，极限化为 ',
              m(String.raw`\lim_{x \to 0}\frac{\int_{0}^{x}\sin t\,dt + 2x\sin x}{3x^2}`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '符号看岔了！第二项前面是减号 ',
              m(String.raw`-\int_0^x t\sin t\,dt`),
              '，求导得 ',
              m(String.raw`-x\sin x`),
              '，刚好与第一项的 ',
              m(String.raw`+x\sin x`),
              ' 抵消。',
            ],
          },
        ],
      },
      {
        id: 'fe4-s3',
        stepTitle: '第 3 步：再次洛必达（或直接积分）秒出答案',
        prompt: [
          '计算 ',
          m(String.raw`\lim_{x \to 0} \frac{\int_{0}^{x}\sin t\,dt}{3x^2}`),
          ' 的最终数值：',
        ],
        currentStateTex: String.raw`\lim_{x \to 0} \frac{\displaystyle\int_{0}^{x}\sin t\,dt}{3x^2}`,
        signalKeywords: [
          ['仍是 ', m(String.raw`\frac{0}{0}`), ' 型'],
          ['再洛必达一次得 ', m(String.raw`\frac{\sin x}{6x}`)],
        ],
        options: [
          {
            id: 'fe4-s3-a',
            label: ['最终答案：', m(String.raw`\frac{1}{3}`)],
            isCorrect: false,
            pitfallFeedback: [
              '分母 ',
              m(String.raw`(3x^2)' = 6x`),
              '，忘了乘 ',
              m(String.raw`2`),
              ' 导致少除了一半！',
            ],
          },
          {
            id: 'fe4-s3-b',
            label: ['最终答案：', m(String.raw`\frac{1}{2}`)],
            isCorrect: false,
            pitfallFeedback: [
              '漏掉了上一步分母求导留下的系数 ',
              m(String.raw`3`),
              '（',
              m(String.raw`1 - \cos x \sim \frac{1}{2}x^2`),
              ' 再除以 ',
              m(String.raw`3x^2`),
              ' 应为 ',
              m(String.raw`\frac{1}{6}`),
              '）。',
            ],
          },
          {
            id: 'fe4-s3-c',
            label: [
              '再用一次洛必达得 ',
              m(String.raw`\lim_{x \to 0}\frac{\sin x}{6x} = \frac{1}{6}`),
            ],
            formulaHintTex: String.raw`\lim_{x \to 0} \frac{\sin x}{6x} = \frac{1}{6}`,
            isCorrect: true,
            stepResultTex: String.raw`\lim_{x \to 0} \frac{\int_{0}^{x}\sin t\,dt}{3x^2} = \lim_{x \to 0} \frac{\sin x}{6x} = \frac{1}{6}`,
            stepExplanation: [
              '通关！也可直接算 ',
              m(String.raw`\int_0^x \sin t\,dt = 1 - \cos x \sim \frac{1}{2}x^2`),
              '，除以 ',
              m(String.raw`3x^2`),
              ' 同样秒得 ',
              m(String.raw`\frac{1}{6}`),
              '。',
            ],
          },
        ],
      },
    ],
    summaryFormulaTex: String.raw`\frac{d}{dx}\int_{0}^{x} (x - t)f(t)\,dt = \int_{0}^{x} f(t)\,dt \;\Longrightarrow\; \frac{d^2}{dx^2}\int_{0}^{x} (x - t)f(t)\,dt = f(x)`,
    summaryTakeaway: [
      '被积函数夹带 ',
      m(String.raw`x`),
      ' 时，永远先「拆项提 ',
      m(String.raw`x`),
      '」或「令 ',
      m(String.raw`u = x - t`),
      ' 换元」再求导；特别记住 ',
      m(String.raw`\int_0^x(x-t)f(t)\,dt`),
      ' 求一次导剩一层积分，求两次导直接还原 ',
      m(String.raw`f(x)`),
      '！',
    ],
  },

  // =========================================================================
  // 5. 不定积分「循环分部」消元（期末高频计算大题）
  // =========================================================================
  {
    id: 'fe-ibp-loop-exsinx',
    title: '不定积分「循环分部」消元（e^x sin x）',
    categoryTag: '积分与应用',
    examSection: '计算大题',
    points: 8,
    examTag: '期末高频计算 · 分部循环',
    difficulty: 2,
    problemStatement: ['计算下列经典指数乘三角不定积分：'],
    problemTex: String.raw`I = \int e^x \sin x\,dx`,
    steps: [
      {
        id: 'fe5-s1',
        stepTitle: '第 1 步：选定分部方向，完成第一次分部积分',
        prompt: [
          '被积函数是「指数 × 三角」，选 ',
          m(String.raw`dv = e^x\,dx = d(e^x)`),
          '、',
          m(String.raw`u = \sin x`),
          ' 做第一次分部积分，结果是？',
        ],
        currentStateTex: String.raw`I = \int \sin x \, d(e^x)`,
        signalKeywords: [
          ['指、三同级：任选其一进 ', m(String.raw`dv`)],
          ['两次分部必须保持同一方向'],
        ],
        options: [
          {
            id: 'fe5-s1-a',
            label: [
              m(String.raw`I = e^x\sin x - \int e^x\cos x\,dx`),
            ],
            formulaHintTex: String.raw`\int u\,dv = uv - \int v\,du,\quad (\sin x)' = \cos x`,
            isCorrect: true,
            stepResultTex: String.raw`I = e^x \sin x - \int e^x \cos x\,dx`,
            stepExplanation: [
              '第一步顺利完成！接下来对 ',
              m(String.raw`\int e^x \cos x\,dx`),
              ' 再做一次分部就能把 ',
              m(String.raw`I`),
              ' 变回来。',
            ],
          },
          {
            id: 'fe5-s1-b',
            label: [
              m(String.raw`I = e^x\sin x + \int e^x\cos x\,dx`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '分部积分公式中间是减号 ',
              m(String.raw`uv - \int v\,du`),
              '，而 ',
              m(String.raw`(\sin x)' = +\cos x`),
              '，所以中间仍为减号。',
            ],
          },
          {
            id: 'fe5-s1-c',
            label: [
              '令 ',
              m(String.raw`t = \sin x`),
              ' 直接凑微分消去 ',
              m(String.raw`e^x`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '凑微分 ',
              m(String.raw`dt = \cos x\,dx`),
              ' 根本配不上 ',
              m(String.raw`e^x\,dx`),
              '！「指数 × 三角」的唯一通法是连续两次同向分部积分。',
            ],
          },
        ],
      },
      {
        id: 'fe5-s2',
        stepTitle: '第 2 步：保持同方向第二次分部，避开 I = I 死循环',
        prompt: [
          '对残余积分 ',
          m(String.raw`\int e^x\cos x\,dx`),
          ' 做第二次分部积分时，怎么选 ',
          m(String.raw`u`),
          ' 和 ',
          m(String.raw`dv`),
          ' 才不会退回原点？',
        ],
        currentStateTex: String.raw`I = e^x\sin x - \int e^x\cos x\,dx`,
        signalKeywords: [
          ['继续让 ', m(String.raw`e^x\,dx = d(e^x)`), ' 进 ', m(String.raw`dv`)],
          ['注意 ', m(String.raw`(\cos x)' = -\sin x`)],
        ],
        options: [
          {
            id: 'fe5-s2-a',
            label: [
              '反过来选 ',
              m(String.raw`u = e^x,\; dv = \cos x\,dx = d(\sin x)`),
            ],
            formulaHintTex: String.raw`\int e^x\,d(\sin x) = e^x\sin x - \int e^x\sin x\,dx`,
            isCorrect: false,
            pitfallFeedback: [
              '踩进经典死循环！代入后变成 ',
              m(String.raw`I = e^x\sin x - (e^x\sin x - I) \Rightarrow I = I`),
              '，等于原路退回了！口诀：「循环分部，两次选 ',
              m(String.raw`dv`),
              ' 必须同类同向」！',
            ],
          },
          {
            id: 'fe5-s2-b',
            label: [
              '继续选 ',
              m(String.raw`dv = d(e^x)`),
              '、',
              m(String.raw`u = \cos x`),
              '，得 ',
              m(String.raw`\int e^x\cos x\,dx = e^x\cos x + \int e^x\sin x\,dx`),
            ],
            formulaHintTex: String.raw`\int \cos x\,d(e^x) = e^x\cos x - \int e^x(-\sin x)\,dx = e^x\cos x + I`,
            isCorrect: true,
            stepResultTex: String.raw`I = e^x\sin x - \bigl(e^x\cos x + I\bigr) = e^x\sin x - e^x\cos x - I`,
            stepExplanation: [
              '漂亮！原积分 ',
              m(String.raw`I`),
              ' 带着负号重新出现，移项即可解方程！',
            ],
          },
          {
            id: 'fe5-s2-c',
            label: [
              '继续选 ',
              m(String.raw`dv = d(e^x)`),
              '，但忘了 ',
              m(String.raw`(\cos x)'`),
              ' 的负号，得到 ',
              m(String.raw`e^x\cos x - I`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '注意正负号！',
              m(String.raw`(\cos x)' = -\sin x`),
              '，负负得正所以括号里面是 ',
              m(String.raw`e^x\cos x + I`),
              '，去掉外面负号才变成 ',
              m(String.raw`-I`),
              '（如果里面写错成 ',
              m(String.raw`-I`),
              '，去括号又变成 ',
              m(String.raw`+I`),
              ' 消掉了！）。',
            ],
          },
        ],
      },
      {
        id: 'fe5-s3',
        stepTitle: '第 3 步：把 -I 移到左边合并，求解并补 + C',
        prompt: [
          '由方程 ',
          m(String.raw`I = e^x\sin x - e^x\cos x - I`),
          ' 解出最终不定积分结果：',
        ],
        currentStateTex: String.raw`2I = e^x(\sin x - \cos x)`,
        signalKeywords: [['移项除以 ', m(String.raw`2`)], ['补任意常数 ', m(String.raw`+ C`)]],
        options: [
          {
            id: 'fe5-s3-a',
            label: [
              m(String.raw`I = \frac{1}{2}e^x(\sin x - \cos x) + C`),
            ],
            isCorrect: true,
            stepResultTex: String.raw`\int e^x \sin x\,dx = \frac{1}{2}e^x(\sin x - \cos x) + C`,
            stepExplanation: [
              '完美通关！顺手求导验证：',
              m(String.raw`\frac{1}{2}e^x(\sin x - \cos x) + \frac{1}{2}e^x(\cos x + \sin x) = e^x\sin x`),
              '，一丝不差！',
            ],
          },
          {
            id: 'fe5-s3-b',
            label: [
              m(String.raw`I = e^x(\sin x - \cos x) + C`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '忘了把右边 ',
              m(String.raw`-I`),
              ' 移到左边变成 ',
              m(String.raw`2I`),
              ' 再除以 ',
              m(String.raw`2`),
              '！',
            ],
          },
          {
            id: 'fe5-s3-c',
            label: [
              m(String.raw`I = \frac{1}{2}e^x(\sin x + \cos x) + C`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '正负号错了！求导验算一下：',
              m(String.raw`\left[\frac{1}{2}e^x(\sin x + \cos x)\right]' = e^x\cos x`),
              '，那是 ',
              m(String.raw`\int e^x\cos x\,dx`),
              ' 的答案！',
            ],
          },
        ],
      },
    ],
    summaryFormulaTex: String.raw`\int e^{ax}\sin bx\,dx = \frac{e^{ax}}{a^2 + b^2}(a\sin bx - b\cos bx) + C`,
    summaryTakeaway: [
      '「循环分部」两大铁律：① 两次分部必须选同一类函数进 ',
      m(String.raw`dv`),
      '（绝不中途调头，防止 ',
      m(String.raw`I = I`),
      '）；② 把右边的 ',
      m(String.raw`-kI`),
      ' 移项合并，最后不忘除以系数并补 ',
      m(String.raw`+ C`),
      '！',
    ],
  },

  // =========================================================================
  // 6. 定积分「区间再现」明星真题（同济/高校期末压轴计算 · 10 分）
  // =========================================================================
  {
    id: 'fe-interval-reappear-xsinx',
    title: '定积分「区间再现」消去因子 x',
    categoryTag: '积分与应用',
    examSection: '计算大题',
    points: 10,
    examTag: '期末压轴计算 · 区间再现',
    difficulty: 3,
    problemStatement: ['计算下列几乎每套高校期末卷都会出现的定积分压轴题：'],
    problemTex: String.raw`I = \int_{0}^{\pi} \frac{x\sin x}{1 + \cos^2 x}\,dx`,
    steps: [
      {
        id: 'fe6-s1',
        stepTitle: '第 1 步：触发「区间再现」换元，瞄准消去分子里的 x',
        prompt: [
          '被积函数多了一个恼人的因子 ',
          m(String.raw`x`),
          '，且积分区间是 ',
          m(String.raw`[0, \pi]`),
          '，第一步最犀利的换元操作是什么？',
        ],
        currentStateTex: String.raw`I = \int_{0}^{\pi} \frac{x\sin x}{1 + \cos^2 x}\,dx`,
        signalKeywords: [
          ['区间 ', m(String.raw`[0, \pi]`)],
          ['多出孤立因子 ', m(String.raw`x`)],
          [m(String.raw`\sin(\pi - t) = \sin t`)],
        ],
        options: [
          {
            id: 'fe6-s1-a',
            label: [
              '直接用分部积分把 ',
              m(String.raw`\frac{\sin x}{1+\cos^2 x}`),
              ' 放进 ',
              m(String.raw`dv`),
              ' 硬算 ',
              m(String.raw`\int \arctan(\cos x)\,dx`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '分部之后会出现 ',
              m(String.raw`\int \arctan(\cos x)\,dx`),
              '，这是一个无法用初等函数表达的死胡同！见到 ',
              m(String.raw`\int_0^\pi x\,f(\sin x)\,dx`),
              ' 第一秒就该条件反射触发「区间再现」！',
            ],
          },
          {
            id: 'fe6-s1-b',
            label: [
              '令 ',
              m(String.raw`t = \pi - x`),
              ' 换元，利用 ',
              m(String.raw`\sin(\pi - t) = \sin t`),
              ' 与 ',
              m(String.raw`\cos^2(\pi - t) = \cos^2 t`),
              ' 改写积分',
            ],
            formulaHintTex: String.raw`t = \pi - x \;\Longrightarrow\; I = \int_{0}^{\pi} \frac{(\pi - t)\sin t}{1 + \cos^2 t}\,dt`,
            isCorrect: true,
            stepResultTex: String.raw`I = \int_{0}^{\pi} \frac{(\pi - x)\sin x}{1 + \cos^2 x}\,dx`,
            stepExplanation: [
              '一招定乾坤！因为定积分与积分变量字母无关，把 ',
              m(String.raw`t`),
              ' 改回 ',
              m(String.raw`x`),
              ' 后，分子里的 ',
              m(String.raw`x`),
              ' 和 ',
              m(String.raw`\pi - x`),
              ' 马上就能相加消掉！',
            ],
          },
          {
            id: 'fe6-s1-c',
            label: [
              '令 ',
              m(String.raw`u = \tan\frac{x}{2}`),
              ' 做万能代换',
            ],
            isCorrect: false,
            pitfallFeedback: [
              '分子里有 ',
              m(String.raw`x = 2\arctan u`),
              '，万能代换不仅消不掉 ',
              m(String.raw`x`),
              '，还会把积分变复杂十倍！',
            ],
          },
        ],
      },
      {
        id: 'fe6-s2',
        stepTitle: '第 2 步：两式相加消去 x，化为纯三角定积分',
        prompt: [
          '将原式 ',
          m(String.raw`I = \int_{0}^{\pi}\frac{x\sin x}{1+\cos^2 x}\,dx`),
          ' 与换元式相加，得到关于 ',
          m(String.raw`I`),
          ' 的简化表达式：',
        ],
        currentStateTex: String.raw`I + I = \int_{0}^{\pi} \frac{x\sin x + (\pi - x)\sin x}{1 + \cos^2 x}\,dx`,
        signalKeywords: [
          [m(String.raw`x + (\pi - x) = \pi`)],
          ['别忘右边要除以 ', m(String.raw`2`)],
        ],
        options: [
          {
            id: 'fe6-s2-a',
            label: [
              m(String.raw`I = \pi\int_{0}^{\pi} \frac{\sin x}{1 + \cos^2 x}\,dx`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '经典漏系数！左边是 ',
              m(String.raw`I + I = 2I`),
              '，移过去前面必须是 ',
              m(String.raw`\frac{\pi}{2}`),
              ' 而不是 ',
              m(String.raw`\pi`),
              '！',
            ],
          },
          {
            id: 'fe6-s2-b',
            label: [
              '因为 ',
              m(String.raw`\cos(\pi - x) = -\cos x`),
              '，两项相减抵消得 ',
              m(String.raw`I = 0`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '分母是 ',
              m(String.raw`\cos^2 x`),
              '（平方后仍是正的！），且被积函数在 ',
              m(String.raw`(0, \pi)`),
              ' 上恒正，定积分绝不可能等于 ',
              m(String.raw`0`),
              '！',
            ],
          },
          {
            id: 'fe6-s2-c',
            label: [
              '两式相加得 ',
              m(String.raw`2I = \pi\int_{0}^{\pi} \frac{\sin x}{1 + \cos^2 x}\,dx`),
              '，即 ',
              m(String.raw`I = \frac{\pi}{2}\int_{0}^{\pi} \frac{\sin x}{1 + \cos^2 x}\,dx`),
            ],
            formulaHintTex: String.raw`\int_{0}^{\pi} x\,f(\sin x)\,dx = \frac{\pi}{2}\int_{0}^{\pi} f(\sin x)\,dx`,
            isCorrect: true,
            stepResultTex: String.raw`I = \frac{\pi}{2}\int_{0}^{\pi} \frac{\sin x}{1 + \cos^2 x}\,dx`,
            stepExplanation: [
              '障碍 ',
              m(String.raw`x`),
              ' 已被彻底清除！现在分子恰好是 ',
              m(String.raw`\sin x\,dx = -d(\cos x)`),
              '，一步凑微分直达终点。',
            ],
          },
        ],
      },
      {
        id: 'fe6-s3',
        stepTitle: '第 3 步：凑微分 u = cos x 换限并算出最终数值',
        prompt: [
          '对 ',
          m(String.raw`I = \frac{\pi}{2}\int_{0}^{\pi} \frac{\sin x}{1 + \cos^2 x}\,dx`),
          ' 令 ',
          m(String.raw`u = \cos x`),
          '（注意负号与上下限同步变换），最终结果是？',
        ],
        currentStateTex: String.raw`I = \frac{\pi}{2}\int_{0}^{\pi} \frac{-d(\cos x)}{1 + \cos^2 x}`,
        signalKeywords: [
          [m(String.raw`x: 0 \to \pi \;\Longrightarrow\; u: 1 \to -1`)],
          ['负号刚好翻转上下限为 ', m(String.raw`[-1, 1]`)],
        ],
        options: [
          {
            id: 'fe6-s3-a',
            label: [
              '换元得 ',
              m(String.raw`\frac{\pi}{2}\int_{-1}^{1}\frac{du}{1 + u^2} = \frac{\pi}{2}\bigl[\arctan u\bigr]_{-1}^{1} = \frac{\pi^2}{4}`),
            ],
            formulaHintTex: String.raw`\arctan 1 - \arctan(-1) = \frac{\pi}{4} - \left(-\frac{\pi}{4}\right) = \frac{\pi}{2}`,
            isCorrect: true,
            stepResultTex: String.raw`I = \frac{\pi}{2}\int_{-1}^{1}\frac{du}{1 + u^2} = \frac{\pi}{2}\cdot\left(\frac{\pi}{4} + \frac{\pi}{4}\right) = \frac{\pi^2}{4}`,
            stepExplanation: [
              '压轴积分满分通关！最后一眼验算符号：被积函数在 ',
              m(String.raw`(0, \pi)`),
              ' 上恒为正，结果 ',
              m(String.raw`\frac{\pi^2}{4} > 0`),
              ' 完全合理。',
            ],
          },
          {
            id: 'fe6-s3-b',
            label: [
              '算得 ',
              m(String.raw`-\frac{\pi^2}{4}`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '定积分保号性立刻报警！被积函数 ',
              m(String.raw`\frac{x\sin x}{1+\cos^2 x} \ge 0`),
              '，积分绝不可能是负数！原因是 ',
              m(String.raw`d(\cos x) = -\sin x\,dx`),
              ' 的负号和上下限 ',
              m(String.raw`1 \to -1`),
              ' 翻转抵消掉了。',
            ],
          },
          {
            id: 'fe6-s3-c',
            label: [
              '算得 ',
              m(String.raw`\frac{\pi^2}{2}`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '系数多乘了一个 ',
              m(String.raw`2`),
              '！检查两处：外面是 ',
              m(String.raw`\frac{\pi}{2}`),
              '，里面 ',
              m(String.raw`\arctan 1 - \arctan(-1) = \frac{\pi}{2}`),
              '，相乘是 ',
              m(String.raw`\frac{\pi^2}{4}`),
              '。',
            ],
          },
        ],
      },
    ],
    summaryFormulaTex: String.raw`\int_{0}^{\pi} \frac{x\sin x}{1+\cos^2 x}\,dx = \frac{\pi}{2}\int_{0}^{\pi}\frac{\sin x}{1+\cos^2 x}\,dx = \frac{\pi}{2}\int_{-1}^{1}\frac{du}{1+u^2} = \frac{\pi^2}{4}`,
    summaryTakeaway: [
      '看到 ',
      m(String.raw`\int_0^\pi x\,f(\sin x)\,dx`),
      ' 立刻触发「区间再现」：令 ',
      m(String.raw`t = \pi - x`),
      ' 把孤立 ',
      m(String.raw`x`),
      ' 消成常数 ',
      m(String.raw`\frac{\pi}{2}`),
      '，再用换元算完别忘用正负号常识复核！',
    ],
  },

  // =========================================================================
  // 7. 平面图形面积与绕 x 轴旋转体体积（期末必考 12 分几何应用大题）
  // =========================================================================
  {
    id: 'fe-area-volume-parabola',
    title: '平面图形面积与绕 x 轴旋转体体积',
    categoryTag: '积分与应用',
    examSection: '应用大题',
    points: 12,
    examTag: '期末必考 12 分大题 · 几何应用',
    difficulty: 2,
    problemStatement: [
      '设平面图形 ',
      m(String.raw`D`),
      ' 由抛物线 ',
      m(String.raw`y = x^2`),
      ' 与直线 ',
      m(String.raw`y = 2 - x`),
      ' 围成，求 ',
      m(String.raw`D`),
      ' 的面积 ',
      m(String.raw`S`),
      ' 及 ',
      m(String.raw`D`),
      ' 绕 ',
      m(String.raw`x`),
      ' 轴旋转一周所得旋转体的体积 ',
      m(String.raw`V_x`),
      '：',
    ],
    problemTex: String.raw`D:\;\; y = x^2 \quad\text{与}\quad y = 2 - x \;\text{所围平面区域}`,
    steps: [
      {
        id: 'fe7-s1',
        stepTitle: '第 1 步：联立求交点并判断上下边界',
        prompt: [
          '列面积与体积积分之前，先联立两条曲线确定积分区间与上下位置关系：',
        ],
        currentStateTex: String.raw`\begin{cases} y = x^2 \\ y = 2 - x \end{cases}`,
        signalKeywords: [
          ['联立解二次方程定上下限'],
          ['取区间内一点（如 ', m(String.raw`x=0`), '）定上下曲线'],
        ],
        options: [
          {
            id: 'fe7-s1-a',
            label: [
              '交点横坐标 ',
              m(String.raw`x_1 = -2,\; x_2 = 1`),
              '；在 ',
              m(String.raw`[-2, 1]`),
              ' 上直线 ',
              m(String.raw`y = 2 - x`),
              ' 在上方，抛物线 ',
              m(String.raw`y = x^2`),
              ' 在下方（均非负）',
            ],
            formulaHintTex: String.raw`x^2 + x - 2 = (x + 2)(x - 1) = 0 \;\Longrightarrow\; x \in [-2, 1]`,
            isCorrect: true,
            stepResultTex: String.raw`\text{交点：}(-2, 4)\text{ 与 }(1, 1),\qquad \text{在 }[-2, 1]\text{ 上 } 0 \le x^2 \le 2 - x`,
            stepExplanation: [
              '非常严谨！同时确认了整个区域都在 ',
              m(String.raw`x`),
              ' 轴上方（',
              m(String.raw`y \ge 0`),
              '），绕 ',
              m(String.raw`x`),
              ' 轴旋转时不会发生自身重叠。',
            ],
          },
          {
            id: 'fe7-s1-b',
            label: [
              '交点横坐标 ',
              m(String.raw`x_1 = -1,\; x_2 = 2`),
              '，积分区间为 ',
              m(String.raw`[-1, 2]`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '十字相乘符号看反了！',
              m(String.raw`x^2 + x - 2 = (x + 2)(x - 1) = 0`),
              '，根是 ',
              m(String.raw`-2`),
              ' 和 ',
              m(String.raw`1`),
              '（把 ',
              m(String.raw`x = 2`),
              ' 代回检验：',
              m(String.raw`2^2 = 4 \neq 2 - 2 = 0`),
              '）。',
            ],
          },
          {
            id: 'fe7-s1-c',
            label: [
              '在 ',
              m(String.raw`[-2, 1]`),
              ' 上抛物线 ',
              m(String.raw`y = x^2`),
              ' 在直线 ',
              m(String.raw`y = 2 - x`),
              ' 上方',
            ],
            isCorrect: false,
            pitfallFeedback: [
              '取 ',
              m(String.raw`x = 0`),
              ' 一秒检验：直线上 ',
              m(String.raw`y = 2`),
              '，抛物线上 ',
              m(String.raw`y = 0`),
              '，显然直线在上、抛物线在下！',
            ],
          },
        ],
      },
      {
        id: 'fe7-s2',
        stepTitle: '第 2 步：计算平面图形面积 S',
        prompt: [
          '套用「上减下」公式 ',
          m(String.raw`S = \int_{-2}^{1} \bigl[(2 - x) - x^2\bigr]\,dx`),
          '，精确计算面积 ',
          m(String.raw`S`),
          '：',
        ],
        currentStateTex: String.raw`S = \int_{-2}^{1} \bigl(2 - x - x^2\bigr)\,dx = \left[2x - \frac{1}{2}x^2 - \frac{1}{3}x^3\right]_{-2}^{1}`,
        signalKeywords: [
          ['下限 ', m(String.raw`x = -2`), ' 代入仔细查负号'],
          ['面积必为正'],
        ],
        options: [
          {
            id: 'fe7-s2-a',
            label: [
              '算得 ',
              m(String.raw`S = \frac{7}{6} - \left(-\frac{10}{3}\right) = \frac{9}{2}`),
            ],
            formulaHintTex: String.raw`\left(2 - \frac{1}{2} - \frac{1}{3}\right) - \left(-4 - 2 + \frac{8}{3}\right) = \frac{7}{6} + \frac{20}{6} = \frac{9}{2}`,
            isCorrect: true,
            stepResultTex: String.raw`S = \left[2x - \frac{1}{2}x^2 - \frac{1}{3}x^3\right]_{-2}^{1} = \frac{7}{6} - \left(-\frac{10}{3}\right) = \frac{9}{2}`,
            stepExplanation: [
              '计算零失误！顺带分享一个抛物线弦面积验算口诀：',
              m(String.raw`S = \frac{|a|}{6}(x_2 - x_1)^3 = \frac{1}{6}\cdot 3^3 = \frac{9}{2}`),
              '，瞬间双重确认！',
            ],
          },
          {
            id: 'fe7-s2-b',
            label: [
              '算得 ',
              m(String.raw`S = \frac{7}{6} - \frac{10}{3} = -\frac{13}{6}`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '下限 ',
              m(String.raw`x = -2`),
              ' 处值为 ',
              m(String.raw`-4 - 2 + \frac{8}{3} = -\frac{10}{3}`),
              '，减去负数等于加上正数！而且面积绝不能为负。',
            ],
          },
          {
            id: 'fe7-s2-c',
            label: [
              '算得 ',
              m(String.raw`S = \frac{27}{2}`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '通分错了！',
              m(String.raw`\frac{7}{6} + \frac{20}{6} = \frac{27}{6} = \frac{9}{2}`),
              '，分子分母同除以 ',
              m(String.raw`3`),
              ' 才是 ',
              m(String.raw`\frac{9}{2}`),
              '。',
            ],
          },
        ],
      },
      {
        id: 'fe7-s3',
        stepTitle: '第 3 步：圆环法求绕 x 轴旋转体体积（防平方差大坑）',
        prompt: [
          '求 ',
          m(String.raw`D`),
          ' 绕 ',
          m(String.raw`x`),
          ' 轴旋转一周的体积 ',
          m(String.raw`V_x`),
          '，正确的列式与结果是？',
        ],
        currentStateTex: String.raw`V_x = \pi\int_{-2}^{1} \bigl(y_{\text{上}}^2 - y_{\text{下}}^2\bigr)\,dx`,
        signalKeywords: [
          ['大圆盘减空心小圆盘：', m(String.raw`y_{\text{上}}^2 - y_{\text{下}}^2`)],
          ['严禁误写成 ', m(String.raw`(y_{\text{上}} - y_{\text{下}})^2`)],
        ],
        options: [
          {
            id: 'fe7-s3-a',
            label: [
              '列式 ',
              m(String.raw`V_x = \pi\int_{-2}^{1}\bigl[(2 - x) - x^2\bigr]^2\,dx`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '每年期末至少一半人中招的 5 分大坑！绕 ',
              m(String.raw`x`),
              ' 轴旋转的截面是一个空心圆环，面积是外圆面积减去内圆面积 ',
              m(String.raw`\pi(R^2 - r^2)`),
              '，绝对不是 ',
              m(String.raw`\pi(R - r)^2`),
              '！',
            ],
          },
          {
            id: 'fe7-s3-b',
            label: [
              '忘记乘 ',
              m(String.raw`\pi`),
              '，算得 ',
              m(String.raw`V_x = \frac{72}{5}`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '旋转体截面是圆，前面绝不能丢圆周率 ',
              m(String.raw`\pi`),
              '！答案应为 ',
              m(String.raw`\frac{72}{5}\pi`),
              '。',
            ],
          },
          {
            id: 'fe7-s3-c',
            label: [
              '圆环法 ',
              m(String.raw`V_x = \pi\int_{-2}^{1}\bigl[(2 - x)^2 - x^4\bigr]\,dx = \frac{72}{5}\pi`),
            ],
            formulaHintTex: String.raw`\pi\left[4x - 2x^2 + \frac{1}{3}x^3 - \frac{1}{5}x^5\right]_{-2}^{1} = \pi\left(\frac{32}{15} + \frac{184}{15}\right) = \frac{72}{5}\pi`,
            isCorrect: true,
            stepResultTex: String.raw`V_x = \pi\int_{-2}^{1}\bigl(4 - 4x + x^2 - x^4\bigr)\,dx = \pi\left(\frac{32}{15} - \left(-\frac{184}{15}\right)\right) = \frac{72}{5}\pi`,
            stepExplanation: [
              '12 分大题稳拿满分！记住 ',
              m(String.raw`(-2)^5 = -32`),
              '，前有减号负负得正变成 ',
              m(String.raw`+\frac{32}{5}`),
              '，细心是应用题拿满分的制胜法宝。',
            ],
          },
        ],
      },
    ],
    summaryFormulaTex: String.raw`S = \int_{a}^{b}(y_{\text{上}} - y_{\text{下}})\,dx = \frac{9}{2},\qquad V_x = \pi\int_{a}^{b}\bigl(y_{\text{上}}^2 - y_{\text{下}}^2\bigr)\,dx = \frac{72}{5}\pi`,
    summaryTakeaway: [
      '定积分几何应用三步模板：① 联立定交点与上下边界；② 面积用「上减下」；③ 绕 ',
      m(String.raw`x`),
      ' 轴旋转体体积用圆环法 ',
      m(String.raw`\pi\int(y_{\text{上}}^2 - y_{\text{下}}^2)\,dx`),
      '，永远别写成差的平方，也别丢 ',
      m(String.raw`\pi`),
      '！',
    ],
  },

  // =========================================================================
  // 8. 无穷区间反常积分配方求解（期末高频计算 · 8 分）
  // =========================================================================
  {
    id: 'fe-improper-quad',
    title: '无穷区间反常积分配方求解',
    categoryTag: '积分与应用',
    examSection: '计算大题',
    points: 8,
    examTag: '期末高频计算 · 反常积分',
    difficulty: 2,
    problemStatement: ['判断并计算下列无穷区间反常积分：'],
    problemTex: String.raw`\int_{0}^{+\infty} \frac{1}{x^2 + 2x + 2}\,dx`,
    steps: [
      {
        id: 'fe8-s1',
        stepTitle: '第 1 步：判别式 Δ < 0，对分母配方化为标准模板',
        prompt: [
          '分母二次式 ',
          m(String.raw`x^2 + 2x + 2`),
          ' 的判别式 ',
          m(String.raw`\Delta = 4 - 8 < 0`),
          ' 无法实数因式分解，第一步怎么变形？',
        ],
        currentStateTex: String.raw`\int_{0}^{+\infty} \frac{1}{x^2 + 2x + 2}\,dx`,
        signalKeywords: [
          ['二次分母 ', m(String.raw`\Delta < 0`)],
          ['配方成 ', m(String.raw`(x+p)^2 + q^2`), ' 对接 ', m(String.raw`\arctan`)],
        ],
        options: [
          {
            id: 'fe8-s1-a',
            label: [
              '配方得 ',
              m(String.raw`x^2 + 2x + 2 = (x + 1)^2 + 1`),
              '，并凑微分 ',
              m(String.raw`dx = d(x + 1)`),
            ],
            formulaHintTex: String.raw`\int \frac{1}{u^2 + 1}\,du = \arctan u + C`,
            isCorrect: true,
            stepResultTex: String.raw`\int_{0}^{+\infty} \frac{1}{(x + 1)^2 + 1}\,d(x + 1)`,
            stepExplanation: [
              '一秒打通！二次分母只要 ',
              m(String.raw`\Delta < 0`),
              '，配方后必然直连 ',
              m(String.raw`\arctan`),
              ' 公式。',
            ],
          },
          {
            id: 'fe8-s1-b',
            label: [
              '拆分成 ',
              m(String.raw`\frac{1}{x^2} + \frac{1}{2x} + \frac{1}{2}`),
              ' 逐项积分',
            ],
            isCorrect: false,
            pitfallFeedback: [
              '高数大忌！分母里的加减绝不能拆成几个分式相加：',
              m(String.raw`\frac{1}{A + B} \neq \frac{1}{A} + \frac{1}{B}`),
              '！',
            ],
          },
          {
            id: 'fe8-s1-c',
            label: [
              '原函数直接写成 ',
              m(String.raw`\ln(x^2 + 2x + 2)`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '求导验算一下：',
              m(String.raw`[\ln(x^2+2x+2)]' = \frac{2x + 2}{x^2+2x+2}`),
              '，分子缺少 ',
              m(String.raw`2x + 2`),
              '，绝不是对数型！',
            ],
          },
        ],
      },
      {
        id: 'fe8-s2',
        stepTitle: '第 2 步：按反常积分定义写出极限与原函数',
        prompt: [
          '期末解答题书写规范要求将无穷上限改写为极限，正确表达是？',
        ],
        currentStateTex: String.raw`\int_{0}^{+\infty} \frac{1}{(x + 1)^2 + 1}\,d(x + 1)`,
        signalKeywords: [
          ['无穷上限写成 ', m(String.raw`\lim_{b \to +\infty}`)],
          ['原函数 ', m(String.raw`\arctan(x + 1)`)],
        ],
        options: [
          {
            id: 'fe8-s2-a',
            label: [
              m(String.raw`\lim_{b \to +\infty} \bigl[\arctan x\bigr]_{0}^{b}`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '把配方里的平移 ',
              m(String.raw`+1`),
              ' 写丢了！原函数是 ',
              m(String.raw`\arctan(x + 1)`),
              '，下限代入 ',
              m(String.raw`x = 0`),
              ' 时结果完全不同！',
            ],
          },
          {
            id: 'fe8-s2-b',
            label: [
              m(String.raw`\lim_{b \to +\infty} \int_{0}^{b} \frac{1}{(x + 1)^2 + 1}\,d(x + 1) = \lim_{b \to +\infty} \bigl[\arctan(x + 1)\bigr]_{0}^{b}`),
            ],
            isCorrect: true,
            stepResultTex: String.raw`\lim_{b \to +\infty} \bigl[\arctan(x + 1)\bigr]_{0}^{b} = \lim_{b \to +\infty} \arctan(b + 1) - \arctan(0 + 1)`,
            stepExplanation: [
              '规范又清楚！写出 ',
              m(String.raw`\arctan(0 + 1)`),
              ' 能直接帮你防住下限错当成 ',
              m(String.raw`0`),
              ' 的高频丢分坑。',
            ],
          },
          {
            id: 'fe8-s2-c',
            label: [
              '因为积分区间是无穷大，直接判定该反常积分发散',
            ],
            isCorrect: false,
            pitfallFeedback: [
              '当 ',
              m(String.raw`x \to +\infty`),
              ' 时被积函数等价于 ',
              m(String.raw`\frac{1}{x^2}`),
              '（',
              m(String.raw`p = 2 > 1`),
              '），面积收敛且有限！',
            ],
          },
        ],
      },
      {
        id: 'fe8-s3',
        stepTitle: '第 3 步：代入上下限，防漏下限 arctan 1',
        prompt: [
          '计算 ',
          m(String.raw`\lim_{b \to +\infty}\arctan(b + 1) - \arctan 1`),
          '，得出反常积分精确值：',
        ],
        currentStateTex: String.raw`\lim_{b \to +\infty}\arctan(b + 1) - \arctan 1`,
        signalKeywords: [
          [m(String.raw`\lim_{u \to +\infty}\arctan u = \frac{\pi}{2}`)],
          [m(String.raw`\arctan 1 = \frac{\pi}{4}`)],
        ],
        options: [
          {
            id: 'fe8-s3-a',
            label: ['收敛，值为 ', m(String.raw`\frac{\pi}{2}`)],
            isCorrect: false,
            pitfallFeedback: [
              '踩坑！误把下限 ',
              m(String.raw`x = 0`),
              ' 当成 ',
              m(String.raw`\arctan 0 = 0`),
              ' 了，实际下限代入 ',
              m(String.raw`\arctan(x + 1)`),
              ' 是 ',
              m(String.raw`\arctan 1 = \frac{\pi}{4}`),
              '！',
            ],
          },
          {
            id: 'fe8-s3-b',
            label: [
              '收敛，值为 ',
              m(String.raw`\frac{\pi}{2} - \frac{\pi}{4} = \frac{\pi}{4}`),
            ],
            formulaHintTex: String.raw`\frac{\pi}{2} - \frac{\pi}{4} = \frac{\pi}{4}`,
            isCorrect: true,
            stepResultTex: String.raw`\int_{0}^{+\infty} \frac{1}{x^2 + 2x + 2}\,dx = \frac{\pi}{2} - \frac{\pi}{4} = \frac{\pi}{4}`,
            stepExplanation: [
              '干净利落！遇到平移后的原函数，代入 ',
              m(String.raw`x = 0`),
              ' 一定要慢半拍算清函数值。',
            ],
          },
          {
            id: 'fe8-s3-c',
            label: ['收敛，值为 ', m(String.raw`\frac{3\pi}{4}`)],
            isCorrect: false,
            pitfallFeedback: [
              '牛顿-莱布尼茨是上限减去下限，不是相加：',
              m(String.raw`\frac{\pi}{2} - \frac{\pi}{4} = \frac{\pi}{4}`),
              '。',
            ],
          },
        ],
      },
    ],
    summaryFormulaTex: String.raw`\int_{0}^{+\infty}\frac{1}{x^2+2x+2}\,dx = \lim_{b\to+\infty}\bigl[\arctan(x+1)\bigr]_{0}^{b} = \frac{\pi}{2} - \frac{\pi}{4} = \frac{\pi}{4}`,
    summaryTakeaway: [
      '反常积分拿满分三要点：① 二次分母 ',
      m(String.raw`\Delta < 0`),
      ' 立刻配方连 ',
      m(String.raw`\arctan`),
      '；② 规范写 ',
      m(String.raw`\lim_{b\to+\infty}`),
      '；③ 原函数带平移（如 ',
      m(String.raw`x+1`),
      '）时，下限 ',
      m(String.raw`x = 0`),
      ' 代入绝不等于 ',
      m(String.raw`0`),
      '！',
    ],
  },

  // =========================================================================
  // 9. 积分中值定理 + 罗尔定理联动证明（985/考研/期末压轴证明 · 12 分）
  // =========================================================================
  {
    id: 'fe-mvt-integral-rolle',
    title: '积分中值与罗尔定理联动证明',
    categoryTag: '中值定理',
    examSection: '证明大题',
    points: 12,
    examTag: '985/高校期末压轴 · 证明大题',
    difficulty: 3,
    problemStatement: [
      '设函数 ',
      m(String.raw`f(x)`),
      ' 在闭区间 ',
      m(String.raw`[0, 1]`),
      ' 上连续，在开区间 ',
      m(String.raw`(0, 1)`),
      ' 内可导，且满足 ',
      m(String.raw`f(1) = 2\int_{0}^{\frac{1}{2}} f(x)\,dx`),
      '。证明：存在 ',
      m(String.raw`\xi \in (0, 1)`),
      '，使得：',
    ],
    problemTex: String.raw`f'(\xi) = 0`,
    steps: [
      {
        id: 'fe9-s1',
        stepTitle: '第 1 步：看穿系数 2 与区间长度 1/2，触发积分中值定理',
        prompt: [
          '已知条件把函数值 ',
          m(String.raw`f(1)`),
          ' 和定积分 ',
          m(String.raw`2\int_{0}^{\frac{1}{2}} f(x)\,dx`),
          ' 绑在一起，第一步怎么把定积分变成某一点的函数值？',
        ],
        currentStateTex: String.raw`f(1) = 2\int_{0}^{\frac{1}{2}} f(x)\,dx`,
        signalKeywords: [
          ['区间长度 ', m(String.raw`\frac{1}{2} - 0 = \frac{1}{2}`), ' 与系数 ', m(String.raw`2`), ' 互为倒数'],
          ['积分中值定理'],
        ],
        options: [
          {
            id: 'fe9-s1-a',
            label: [
              '对 ',
              m(String.raw`f(x)`),
              ' 在 ',
              m(String.raw`\left[0, \frac{1}{2}\right]`),
              ' 上应用积分中值定理，得存在 ',
              m(String.raw`c \in \left[0, \frac{1}{2}\right]`),
              ' 使 ',
              m(String.raw`\int_{0}^{\frac{1}{2}} f(x)\,dx = \frac{1}{2}f(c)`),
            ],
            formulaHintTex: String.raw`\int_{a}^{b} f(x)\,dx = f(c)(b - a),\qquad c \in [a, b]`,
            isCorrect: true,
            stepResultTex: String.raw`\exists\, c \in \left[0, \frac{1}{2}\right] \;\text{使}\; \int_{0}^{\frac{1}{2}} f(x)\,dx = \left(\frac{1}{2} - 0\right)f(c) = \frac{1}{2}f(c)`,
            stepExplanation: [
              '一眼洞穿命题人意图！',
              m(String.raw`2 \times \frac{1}{2} = 1`),
              ' 根本不是巧合，出题老师就是特意配好系数让你用积分中值定理的！',
            ],
          },
          {
            id: 'fe9-s1-b',
            label: [
              '直接对等式 ',
              m(String.raw`f(1) = 2\int_{0}^{\frac{1}{2}} f(x)\,dx`),
              ' 两边关于 ',
              m(String.raw`x`),
              ' 求导',
            ],
            isCorrect: false,
            pitfallFeedback: [
              '两边都是常数！对常数等式求导只能得到 ',
              m(String.raw`0 = 0`),
              '，什么信息也得不到！',
            ],
          },
          {
            id: 'fe9-s1-c',
            label: [
              '直接把整个区间 ',
              m(String.raw`[0, 1]`),
              ' 代入罗尔定理，假设 ',
              m(String.raw`f(0) = f(1)`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '题干根本没给 ',
              m(String.raw`f(0) = f(1)`),
              '！不能自己凭空编造条件，必须利用积分条件去「造出」两个函数值相等的点。',
            ],
          },
        ],
      },
      {
        id: 'fe9-s2',
        stepTitle: '第 2 步：代入化简，锁定相等函数值与非退化子区间',
        prompt: [
          '将 ',
          m(String.raw`\int_{0}^{\frac{1}{2}} f(x)\,dx = \frac{1}{2}f(c)`),
          ' 代回题干等式，得到哪两个端点函数值相等？接下来应在哪段区间上发力？',
        ],
        currentStateTex: String.raw`f(1) = 2 \cdot \frac{1}{2}f(c), \qquad c \in \left[0, \frac{1}{2}\right]`,
        signalKeywords: [
          [m(String.raw`f(c) = f(1)`)],
          ['确认 ', m(String.raw`c \le \frac{1}{2} < 1`), ' 保证区间非退化'],
        ],
        options: [
          {
            id: 'fe9-s2-a',
            label: [
              '得到 ',
              m(String.raw`f(c) = f(1)`),
              '，但在区间 ',
              m(String.raw`\left[0, c\right]`),
              ' 上应用罗尔定理',
            ],
            isCorrect: false,
            pitfallFeedback: [
              '区间选错端点啦！相等的两个点是 ',
              m(String.raw`c`),
              ' 和 ',
              m(String.raw`1`),
              '（不是 ',
              m(String.raw`0`),
              ' 和 ',
              m(String.raw`c`),
              '），而且 ',
              m(String.raw`c`),
              ' 甚至有可能等于 ',
              m(String.raw`0`),
              '！',
            ],
          },
          {
            id: 'fe9-s2-b',
            label: [
              '得到 ',
              m(String.raw`f(c) = f(1)`),
              '；又因 ',
              m(String.raw`0 \le c \le \frac{1}{2} < 1`),
              '，锁定闭区间 ',
              m(String.raw`[c, 1] \subseteq [0, 1]`),
            ],
            formulaHintTex: String.raw`f(c) = f(1),\qquad 0 \le c \le \frac{1}{2} < 1`,
            isCorrect: true,
            stepResultTex: String.raw`f(c) = f(1) \quad\text{且}\quad [c, 1] \subseteq [0, 1]\;(c < 1)`,
            stepExplanation: [
              '严丝合缝！哪怕 ',
              m(String.raw`c`),
              ' 取到端点 ',
              m(String.raw`0`),
              ' 或 ',
              m(String.raw`\frac{1}{2}`),
              '，都有 ',
              m(String.raw`c < 1`),
              '，',
              m(String.raw`[c, 1]`),
              ' 始终是一个合法的非空闭区间。',
            ],
          },
          {
            id: 'fe9-s2-c',
            label: [
              '得到 ',
              m(String.raw`f(c) = 2f(1)`),
              '，需要再构造指数辅助函数',
            ],
            isCorrect: false,
            pitfallFeedback: [
              '系数算反了：',
              m(String.raw`f(1) = 2 \cdot \frac{1}{2}f(c) = f(c)`),
              '，系数已经正好抵消成 ',
              m(String.raw`1`),
              ' 了！',
            ],
          },
        ],
      },
      {
        id: 'fe9-s3',
        stepTitle: '第 3 步：验证罗尔定理三条件并完成收尾证明',
        prompt: [
          '在子区间 ',
          m(String.raw`[c, 1]`),
          ' 上完成最终证明，选出期末阅卷不扣步骤分的严密表述：',
        ],
        currentStateTex: String.raw`f(c) = f(1),\qquad [c, 1] \subseteq [0, 1]`,
        signalKeywords: [
          ['闭区间连续 + 开区间可导 + 端点相等'],
          [m(String.raw`(c, 1) \subset (0, 1)`)],
        ],
        options: [
          {
            id: 'fe9-s3-a',
            label: [
              '对 ',
              m(String.raw`[c, 1]`),
              ' 使用柯西中值定理得出 ',
              m(String.raw`f'(\xi) = 1`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '我们要证的是 ',
              m(String.raw`f'(\xi) = 0`),
              '，端点函数值相等 ',
              m(String.raw`f(c) = f(1)`),
              ' 对应的正是罗尔定理！',
            ],
          },
          {
            id: 'fe9-s3-b',
            label: [
              '因为 ',
              m(String.raw`f(x)`),
              ' 在 ',
              m(String.raw`[c, 1]`),
              ' 上连续、在 ',
              m(String.raw`(c, 1)`),
              ' 内可导且 ',
              m(String.raw`f(c) = f(1)`),
              '，由罗尔定理存在 ',
              m(String.raw`\xi \in (c, 1) \subset (0, 1)`),
              ' 使 ',
              m(String.raw`f'(\xi) = 0`),
            ],
            isCorrect: true,
            stepResultTex: String.raw`\text{由罗尔定理：}\exists\, \xi \in (c, 1) \subset (0, 1),\;\; f'(\xi) = 0`,
            stepExplanation: [
              '12 分压轴证明题满分收官！写清三个条件和 ',
              m(String.raw`(c, 1) \subset (0, 1)`),
              '，步骤分一分不丢。',
            ],
          },
          {
            id: 'fe9-s3-c',
            label: [
              '因为 ',
              m(String.raw`f(c) = f(1)`),
              '，所以 ',
              m(String.raw`f(x)`),
              ' 必为常函数，故处处 ',
              m(String.raw`f'(x) \equiv 0`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '逻辑跳跃！两个点函数值相等只能保证中间「至少存在一点」切线水平（罗尔定理），不能推出整个函数是常数！',
            ],
          },
        ],
      },
    ],
    summaryFormulaTex: String.raw`f(1) = 2\int_{0}^{\frac{1}{2}}f(x)\,dx = 2\cdot\frac{1}{2}f(c) = f(c) \;\xrightarrow{\text{Rolle on }[c, 1]}\; \exists\,\xi\in(c,1)\subset(0,1),\; f'(\xi)=0`,
    summaryTakeaway: [
      '证明题中看到「函数值 = 系数 × 某子区间定积分」，第一反应检查「系数 × 区间长度是否等于 1」，立刻触发积分中值定理构造 ',
      m(String.raw`f(c) = f(端点)`),
      '，随后接罗尔定理秒杀！',
    ],
  },

  // =========================================================================
  // 10. 积分因子构造辅助函数证明（期末压轴证明大题 · 12 分）
  // =========================================================================
  {
    id: 'fe-rolle-exp-factor',
    title: '积分因子构造辅助函数证明（罗尔定理）',
    categoryTag: '中值定理',
    examSection: '证明大题',
    points: 12,
    examTag: '期末压轴证明 · 构造辅助函数',
    difficulty: 3,
    problemStatement: [
      '设函数 ',
      m(String.raw`f(x)`),
      ' 在 ',
      m(String.raw`[0, 1]`),
      ' 上连续，在 ',
      m(String.raw`(0, 1)`),
      ' 内可导，且 ',
      m(String.raw`f(0) = 0,\; f(1) = 1`),
      '。证明：存在 ',
      m(String.raw`\xi \in (0, 1)`),
      '，使得：',
    ],
    problemTex: String.raw`f'(\xi) + f(\xi) = e^{1 - \xi}`,
    steps: [
      {
        id: 'fe10-s1',
        stepTitle: '第 1 步：逆向变形，识别「积分因子 e^x」结构',
        prompt: [
          '目标等式同时出现 ',
          m(String.raw`f'(\xi)`),
          '、',
          m(String.raw`f(\xi)`),
          ' 与 ',
          m(String.raw`e^{1 - \xi}`),
          '，如何移项变形才能一眼看出某个函数的导数？',
        ],
        currentStateTex: String.raw`f'(\xi) + f(\xi) = e^{1 - \xi}`,
        signalKeywords: [
          [m(String.raw`f' + f`), ' 呼唤积分因子 ', m(String.raw`e^x`)],
          ['同乘 ', m(String.raw`e^\xi`), ' 顺手消掉右边的 ', m(String.raw`e^{-\xi}`)],
        ],
        options: [
          {
            id: 'fe10-s1-a',
            label: [
              '两边同乘 ',
              m(String.raw`e^{\xi}`),
              ' 并移项，化为 ',
              m(String.raw`e^{\xi}\bigl[f'(\xi) + f(\xi)\bigr] - e = 0`),
              '，即 ',
              m(String.raw`\bigl[e^{x}f(x) - e x\bigr]'|_{x=\xi} = 0`),
            ],
            formulaHintTex: String.raw`\bigl[e^x f(x)\bigr]' = e^x\bigl(f'(x) + f(x)\bigr)`,
            isCorrect: true,
            stepResultTex: String.raw`e^\xi\bigl[f'(\xi) + f(\xi)\bigr] - e = 0 \;\Longleftrightarrow\; \bigl[e^x f(x) - e x\bigr]'_{x=\xi} = 0`,
            stepExplanation: [
              '神来之笔！乘上 ',
              m(String.raw`e^\xi`),
              ' 不仅把左边凑成 ',
              m(String.raw`[e^x f(x)]'`),
              '，还顺手把右边的 ',
              m(String.raw`e^{1 - \xi}`),
              ' 变成纯常数 ',
              m(String.raw`e`),
              '！',
            ],
          },
          {
            id: 'fe10-s1-b',
            label: [
              '直接把 ',
              m(String.raw`f'(\xi) + f(\xi) - e^{1-\xi} = 0`),
              ' 凑成 ',
              m(String.raw`F(x) = f(x) + x f(x) + e^{1 - x}`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '对 ',
              m(String.raw`x f(x)`),
              ' 求导是 ',
              m(String.raw`f(x) + x f'(x)`),
              '，凑不出系数都是 ',
              m(String.raw`1`),
              ' 的 ',
              m(String.raw`f'(x) + f(x)`),
              '！记住口诀：「',
              m(String.raw`f' + k f`),
              ' 配 ',
              m(String.raw`e^{kx}`),
              '」。',
            ],
          },
          {
            id: 'fe10-s1-c',
            label: [
              '直接对原函数 ',
              m(String.raw`f(x)`),
              ' 在 ',
              m(String.raw`[0, 1]`),
              ' 上套拉格朗日中值定理得 ',
              m(String.raw`f'(\xi) = 1`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '只能得出 ',
              m(String.raw`f'(\xi) = 1`),
              '，但并不知道 ',
              m(String.raw`f(\xi)`),
              ' 与 ',
              m(String.raw`e^{1-\xi}`),
              ' 的关系，没法直接证明结论！',
            ],
          },
        ],
      },
      {
        id: 'fe10-s2',
        stepTitle: '第 2 步：写出辅助函数 G(x) 并检验端点值',
        prompt: [
          '构造辅助函数 ',
          m(String.raw`G(x) = e^x f(x) - e x`),
          '，代入已知 ',
          m(String.raw`f(0) = 0,\; f(1) = 1`),
          ' 检验区间端点值：',
        ],
        currentStateTex: String.raw`G(x) = e^x f(x) - e x,\qquad f(0) = 0,\;\; f(1) = 1`,
        signalKeywords: [
          ['检验 ', m(String.raw`G(0)`), ' 与 ', m(String.raw`G(1)`)],
          ['看是否满足 ', m(String.raw`G(0) = G(1)`)],
        ],
        options: [
          {
            id: 'fe10-s2-a',
            label: [
              m(String.raw`G(0) = 1,\; G(1) = 0`),
              '，端点不相等，需要改用零点定理',
            ],
            isCorrect: false,
            pitfallFeedback: [
              '代入仔细算：',
              m(String.raw`G(0) = e^0 \cdot f(0) - e \cdot 0 = 1 \cdot 0 - 0 = 0`),
              '，不是 ',
              m(String.raw`1`),
              '！',
            ],
          },
          {
            id: 'fe10-s2-b',
            label: [
              '计算得 ',
              m(String.raw`G(0) = e^0 \cdot 0 - 0 = 0`),
              '，',
              m(String.raw`G(1) = e^1 \cdot 1 - e \cdot 1 = 0`),
              '，正好满足 ',
              m(String.raw`G(0) = G(1) = 0`),
            ],
            formulaHintTex: String.raw`G(0) = 0,\qquad G(1) = e\cdot 1 - e = 0`,
            isCorrect: true,
            stepResultTex: String.raw`G(0) = e^0 f(0) - 0 = 0,\qquad G(1) = e^1 f(1) - e = e - e = 0 \;\Longrightarrow\; G(0) = G(1)`,
            stepExplanation: [
              '严密吻合！（另解小彩蛋：直接对 ',
              m(String.raw`F(x) = e^x f(x)`),
              ' 在 ',
              m(String.raw`[0, 1]`),
              ' 上用拉格朗日中值定理也能一步得到 ',
              m(String.raw`F'(\xi) = \frac{F(1) - F(0)}{1 - 0} = e`),
              '，两种写法都拿满分！）',
            ],
          },
          {
            id: 'fe10-s2-c',
            label: [
              '改构造 ',
              m(String.raw`G(x) = e^x f(x) - e`),
              '，得 ',
              m(String.raw`G(0) = G(1) = 0`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '有两个错误：一是 ',
              m(String.raw`G(0) = 0 - e = -e \neq 0`),
              '；二是对常数 ',
              m(String.raw`-e`),
              ' 求导变成 ',
              m(String.raw`0`),
              '，还原不出原等式右边的 ',
              m(String.raw`e`),
              '！',
            ],
          },
        ],
      },
      {
        id: 'fe10-s3',
        stepTitle: '第 3 步：应用罗尔定理并消去非零因子 e^ξ',
        prompt: [
          '对 ',
          m(String.raw`G(x) = e^x f(x) - e x`),
          ' 应用罗尔定理并还原待证结论，最后一步关键说明是什么？',
        ],
        currentStateTex: String.raw`G'(\xi) = e^\xi\bigl[f'(\xi) + f(\xi)\bigr] - e = 0`,
        signalKeywords: [
          ['由 ', m(String.raw`e^\xi > 0`), ' 两边安全同除 ', m(String.raw`e^\xi`)],
          ['还原 ', m(String.raw`\frac{e}{e^\xi} = e^{1 - \xi}`)],
        ],
        options: [
          {
            id: 'fe10-s3-a',
            label: [
              '由罗尔定理存在 ',
              m(String.raw`\xi \in (0, 1)`),
              ' 使 ',
              m(String.raw`e^\xi[f'(\xi) + f(\xi)] = e`),
              '；因 ',
              m(String.raw`e^\xi > 0`),
              '，两边同除 ',
              m(String.raw`e^\xi`),
              ' 即得 ',
              m(String.raw`f'(\xi) + f(\xi) = e^{1 - \xi}`),
            ],
            isCorrect: true,
            stepResultTex: String.raw`e^\xi\bigl[f'(\xi) + f(\xi)\bigr] = e \;\xrightarrow{\div\, e^\xi > 0}\; f'(\xi) + f(\xi) = e^{1 - \xi}`,
            stepExplanation: [
              '12 分证明题完美通关！写明 ',
              m(String.raw`e^\xi > 0`),
              ' 再两边相除是高数证明严谨性的加分细节。',
            ],
          },
          {
            id: 'fe10-s3-b',
            label: [
              '求导误算为 ',
              m(String.raw`G'(\xi) = e^\xi f'(\xi) - e = 0`),
              '，漏掉乘积求导的第二项 ',
              m(String.raw`e^\xi f(\xi)`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              m(String.raw`e^x f(x)`),
              ' 是两个函数的乘积，按乘积求导法则必须得 ',
              m(String.raw`e^x f'(x) + e^x f(x)`),
              '！',
            ],
          },
          {
            id: 'fe10-s3-c',
            label: [
              '两边除以 ',
              m(String.raw`e^\xi`),
              ' 得到 ',
              m(String.raw`f'(\xi) + f(\xi) = e^{\xi - 1}`),
            ],
            isCorrect: false,
            pitfallFeedback: [
              '指数法则写反了：',
              m(String.raw`\frac{e^1}{e^\xi} = e^{1 - \xi}`),
              '，不是 ',
              m(String.raw`e^{\xi - 1}`),
              '！',
            ],
          },
        ],
      },
    ],
    summaryFormulaTex: String.raw`G(x) = e^x f(x) - e x,\quad G(0) = G(1) = 0 \;\xrightarrow{\text{Rolle}}\; e^\xi\bigl[f'(\xi)+f(\xi)\bigr] = e \;\Longrightarrow\; f'(\xi)+f(\xi) = e^{1-\xi}`,
    summaryTakeaway: [
      '中值定理构造辅助函数万能套路：「把 ',
      m(String.raw`\xi`),
      ' 换成 ',
      m(String.raw`x`),
      ' → 遇 ',
      m(String.raw`f' + k f`),
      ' 乘积分因子 ',
      m(String.raw`e^{kx}`),
      ' → 移项还原原函数 ',
      m(String.raw`G(x)`),
      ' → 验端点相等套罗尔（或直接对 ',
      m(String.raw`e^{kx}f(x)`),
      ' 套拉格朗日）」。',
    ],
  },
];

// ===========================================================================
// 模拟小卷组卷预设（供「期末实战演练 → 模拟小卷」抽题计时使用）
// ===========================================================================
export type MockExamPresetId =
  | 'standard_5'
  | 'calc_sprint_4'
  | 'hard_boss_4'
  | 'full_100';

export interface MockExamPreset {
  id: MockExamPresetId;
  title: string;
  subtitle: string;
  questionCount: number;
  suggestedMinutes: number;
  badge: string;
}

export const MOCK_EXAM_PRESETS: readonly MockExamPreset[] = [
  {
    id: 'standard_5',
    title: '标准期末全真小卷',
    subtitle: '模拟真实卷面比例：1 极限/连续 + 1 导数/性态 + 2 积分/几何应用 + 1 压轴证明（随机抽题）',
    questionCount: 5,
    suggestedMinutes: 35,
    badge: '推荐 · 5 题',
  },
  {
    id: 'calc_sprint_4',
    title: '高频计算速通卷',
    subtitle: '精选 4 道期末必拿分计算大题（极限可导、渐近线、变限积分、循环分部、区间再现、反常积分随机抽 4）',
    questionCount: 4,
    suggestedMinutes: 25,
    badge: '计算专练 · 4 题',
  },
  {
    id: 'hard_boss_4',
    title: '压轴应用与证明冲刺卷',
    subtitle: '聚焦拉分大题：函数性态 + 旋转体体积 + 两道中值定理压轴证明',
    questionCount: 4,
    suggestedMinutes: 35,
    badge: '高分拉分 · 4 题',
  },
  {
    id: 'full_100',
    title: '100 分完整期末大题全卷',
    subtitle: '涵盖本库全部 10 道高校期末大题，完整检验高数上册全章实战能力',
    questionCount: 10,
    suggestedMinutes: 75,
    badge: '满分 100 · 10 题',
  },
] as const;

/**
 * Generates an ordered paper of authentic final-exam problems for the chosen preset.
 */
export function buildMockExamPaper(
  presetId: MockExamPresetId,
): FinalExamProblem[] {
  const byId = (id: string) =>
    FINAL_EXAM_PROBLEMS.find((p) => p.id === id);

  if (presetId === 'full_100') {
    return [...FINAL_EXAM_PROBLEMS];
  }

  if (presetId === 'calc_sprint_4') {
    const calcPool = FINAL_EXAM_PROBLEMS.filter(
      (p) => p.examSection === '计算大题',
    );
    return shuffleArray(calcPool).slice(0, 4);
  }

  if (presetId === 'hard_boss_4') {
    const ids = [
      'fe-lnx-over-x',
      'fe-area-volume-parabola',
      'fe-mvt-integral-rolle',
      'fe-rolle-exp-factor',
    ];
    return ids
      .map(byId)
      .filter((p): p is FinalExamProblem => Boolean(p));
  }

  // standard_5: 1 limit/continuity + 1 deriv/asymptote/behavior + 2 integral/geometry + 1 proof
  const limitPick = shuffleArray(
    FINAL_EXAM_PROBLEMS.filter((p) => p.categoryTag === '极限与连续'),
  )[0];
  const derivPick = shuffleArray(
    FINAL_EXAM_PROBLEMS.filter((p) => p.categoryTag === '导数与微分'),
  )[0];
  const integralPicks = shuffleArray(
    FINAL_EXAM_PROBLEMS.filter((p) => p.categoryTag === '积分与应用'),
  ).slice(0, 2);
  const proofPick = shuffleArray(
    FINAL_EXAM_PROBLEMS.filter((p) => p.examSection === '证明大题'),
  )[0];

  return [limitPick, derivPick, ...integralPicks, proofPick].filter(
    (p): p is FinalExamProblem => Boolean(p),
  );
}
