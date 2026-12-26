export interface MathSnippet {
  id: string;
  label: string;
  /** KaTeX preview shown inside the IDE completion popup */
  previewTex: string;
  /** Snippet template with $1, $2, ... tab stops and optional $0 exit cursor */
  template: string;
  /** Trigger keywords: Chinese, Pinyin, English, LaTeX command */
  keywords: readonly string[];
  /** Human-readable hint shown on the right side of the popup */
  hint: string;
  category: 'structure' | 'calculus' | 'function' | 'symbol' | 'greek';
}

export const MATH_SNIPPETS: readonly MathSnippet[] = [
  // --- Core Structures (fractions, roots, powers, brackets) ---
  {
    id: 'sqrt',
    label: '平方根 √',
    previewTex: String.raw`\sqrt{\Box}`,
    template: String.raw`\sqrt{$1}$0`,
    keywords: ['sqrt', 'squa', 'square', 'root', 'genhao', 'gh', '根号', '平方根', '开方', '\\sqrt'],
    hint: 'Tab 跳出根号',
    category: 'structure',
  },
  {
    id: 'nthroot',
    label: 'n 次方根 ⁿ√',
    previewTex: String.raw`\sqrt[n]{\Box}`,
    template: String.raw`\sqrt[$1]{$2}$0`,
    keywords: ['nthroot', 'nroot', 'sqrt', 'squa', 'ncigen', 'cigen', 'n次根', '次方根', '开n次方', '根号'],
    hint: '槽位: 根次 → 被开方数',
    category: 'structure',
  },
  {
    id: 'cbrt',
    label: '立方根 ³√',
    previewTex: String.raw`\sqrt[3]{\Box}`,
    template: String.raw`\sqrt[3]{$1}$0`,
    keywords: ['cbrt', 'cube', 'lifanggen', '3cigen', '立方根', '三次根', '根号'],
    hint: '三次根号',
    category: 'structure',
  },
  {
    id: 'frac',
    label: '分式',
    previewTex: String.raw`\frac{\Box}{\Box}`,
    template: String.raw`\frac{$1}{$2}$0`,
    keywords: ['frac', 'fraction', 'fenshu', 'fs', 'chufa', '分数', '分式', '分子', '\\frac'],
    hint: '槽位: 分子 → 分母',
    category: 'structure',
  },
  {
    id: 'pow',
    label: '上标 / 乘方',
    previewTex: String.raw`x^{\Box}`,
    template: String.raw`^{$1}$0`,
    keywords: ['pow', 'power', 'shangbiao', 'mi', 'cifang', '上标', '次方', '幂'],
    hint: '指数大括号',
    category: 'structure',
  },
  {
    id: 'sub',
    label: '下标',
    previewTex: String.raw`a_{\Box}`,
    template: String.raw`_{$1}$0`,
    keywords: ['sub', 'xiabiao', 'xb', '下标'],
    hint: '下标大括号',
    category: 'structure',
  },
  {
    id: 'abs',
    label: '绝对值',
    previewTex: String.raw`\left|\Box\right|`,
    template: String.raw`\left|$1\right|$0`,
    keywords: ['abs', 'jueduizhi', 'jdz', '绝对值', '模'],
    hint: '自适应竖线',
    category: 'structure',
  },
  {
    id: 'paren',
    label: '自适应圆括号',
    previewTex: String.raw`\left(\Box\right)`,
    template: String.raw`\left($1\right)$0`,
    keywords: ['paren', 'kuohao', 'kh', '括号', '圆括号', '\\left'],
    hint: '自动拉高括号',
    category: 'structure',
  },
  {
    id: 'exp_e',
    label: '自然指数 e^□',
    previewTex: String.raw`e^{\Box}`,
    template: String.raw`e^{$1}$0`,
    keywords: ['exp', 'ex', 'zhishu', '自然指数', '指数', 'e的'],
    hint: '自然底数幂',
    category: 'structure',
  },

  // --- Calculus & Series ---
  {
    id: 'lim',
    label: '极限 lim',
    previewTex: String.raw`\lim_{x \to \Box}`,
    template: String.raw`\lim_{$1 \to $2} $3$0`,
    keywords: ['lim', 'limit', 'jixian', 'jx', '极限', '\\lim'],
    hint: '变量 → 趋向 → 表达式',
    category: 'calculus',
  },
  {
    id: 'lim_x0',
    label: 'x→0 极限',
    previewTex: String.raw`\lim_{x \to 0}`,
    template: String.raw`\lim_{x \to 0} $1$0`,
    keywords: ['lim0', 'lim', 'jixian', 'x0', '趋于0', '极限'],
    hint: '高频 x→0',
    category: 'calculus',
  },
  {
    id: 'lim_inf',
    label: 'x→∞ 极限',
    previewTex: String.raw`\lim_{x \to \infty}`,
    template: String.raw`\lim_{x \to \infty} $1$0`,
    keywords: ['liminf', 'lim', 'jixian', '无穷极限', '极限'],
    hint: '高频 x→∞',
    category: 'calculus',
  },
  {
    id: 'int_indef',
    label: '不定积分 ∫',
    previewTex: String.raw`\int \Box \,dx`,
    template: String.raw`\int $1 \,dx$0`,
    keywords: ['int', 'integral', 'jifen', 'jf', 'budingjifen', '积分', '不定积分', '\\int'],
    hint: '自动补 dx',
    category: 'calculus',
  },
  {
    id: 'int_def',
    label: '定积分 ∫ₐᵇ',
    previewTex: String.raw`\int_{\Box}^{\Box} \Box \,dx`,
    template: String.raw`\int_{$1}^{$2} $3 \,dx$0`,
    keywords: ['dint', 'defint', 'int', 'dingjifen', 'djf', 'jifen', '定积分', '积分'],
    hint: '下限 → 上限 → 被积函数',
    category: 'calculus',
  },
  {
    id: 'sum_series',
    label: '级数求和 Σ',
    previewTex: String.raw`\sum_{n=1}^{\infty}`,
    template: String.raw`\sum_{$1}^{$2} $3$0`,
    keywords: ['sum', 'sigma', 'qiuhe', 'jishu', 'qh', '求和', '级数', '\\sum'],
    hint: '下限 → 上限 → 通项',
    category: 'calculus',
  },
  {
    id: 'sum_n1_inf',
    label: '无穷级数 Σ(n=1→∞)',
    previewTex: String.raw`\sum_{n=1}^{\infty} \Box`,
    template: String.raw`\sum_{n=1}^{\infty} $1$0`,
    keywords: ['series', 'sum', 'wuqiongjishu', 'jishu', '无穷级数', '级数'],
    hint: '常用 n=1 到 ∞',
    category: 'calculus',
  },
  {
    id: 'deriv',
    label: '一阶导数 dy/dx',
    previewTex: String.raw`\frac{dy}{dx}`,
    template: String.raw`\frac{d$1}{d$2}$0`,
    keywords: ['dydx', 'deriv', 'daoshu', 'ds', '导数', '微商'],
    hint: 'dy/dx 形式',
    category: 'calculus',
  },
  {
    id: 'deriv2',
    label: '二阶导数 d²y/dx²',
    previewTex: String.raw`\frac{d^2 y}{dx^2}`,
    template: String.raw`\frac{d^2 $1}{d$2^2}$0`,
    keywords: ['d2y', 'erjiedao', 'daoshu', '二阶导', '高阶导'],
    hint: 'd²y/dx² 形式',
    category: 'calculus',
  },
  {
    id: 'eval_bar',
    label: '牛顿-莱布尼茨竖线',
    previewTex: String.raw`\Big|_{\Box}^{\Box}`,
    template: String.raw`\Big|_{$1}^{$2}$0`,
    keywords: ['eval', 'bar', 'shangxiaxian', '上下限', '代入', '竖线'],
    hint: '下限 → 上限',
    category: 'calculus',
  },

  // --- Elementary Functions ---
  {
    id: 'ln',
    label: '自然对数 ln',
    previewTex: String.raw`\ln \Box`,
    template: String.raw`\ln($1)$0`,
    keywords: ['ln', 'duishu', '对数', '自然对数', '\\ln'],
    hint: '自然对数',
    category: 'function',
  },
  {
    id: 'ln_abs',
    label: 'ln|□|（积分常用）',
    previewTex: String.raw`\ln\left|\Box\right|`,
    template: String.raw`\ln\left|$1\right|$0`,
    keywords: ['lnabs', 'ln', 'jueduizhi', '积分对数', '对数绝对值'],
    hint: '防漏绝对值',
    category: 'function',
  },
  {
    id: 'log',
    label: '一般对数 logₐ',
    previewTex: String.raw`\log_{a} \Box`,
    template: String.raw`\log_{$1}($2)$0`,
    keywords: ['log', 'duishu', '一般对数', '对数', '\\log'],
    hint: '底数 → 真数',
    category: 'function',
  },
  {
    id: 'sin',
    label: '正弦 sin',
    previewTex: String.raw`\sin \Box`,
    template: String.raw`\sin $1$0`,
    keywords: ['sin', 'zhengxian', '正弦', '\\sin'],
    hint: '三角函数',
    category: 'function',
  },
  {
    id: 'cos',
    label: '余弦 cos',
    previewTex: String.raw`\cos \Box`,
    template: String.raw`\cos $1$0`,
    keywords: ['cos', 'yuxian', '余弦', '\\cos'],
    hint: '三角函数',
    category: 'function',
  },
  {
    id: 'tan',
    label: '正切 tan',
    previewTex: String.raw`\tan \Box`,
    template: String.raw`\tan $1$0`,
    keywords: ['tan', 'zhengqie', '正切', '\\tan'],
    hint: '三角函数',
    category: 'function',
  },
  {
    id: 'cot',
    label: '余切 cot',
    previewTex: String.raw`\cot \Box`,
    template: String.raw`\cot $1$0`,
    keywords: ['cot', 'yuqie', '余切', '\\cot'],
    hint: '三角函数',
    category: 'function',
  },
  {
    id: 'sec',
    label: '正割 sec',
    previewTex: String.raw`\sec \Box`,
    template: String.raw`\sec $1$0`,
    keywords: ['sec', 'zhengge', '正割', '\\sec'],
    hint: '1/cos',
    category: 'function',
  },
  {
    id: 'csc',
    label: '余割 csc',
    previewTex: String.raw`\csc \Box`,
    template: String.raw`\csc $1$0`,
    keywords: ['csc', 'yuge', '余割', '\\csc'],
    hint: '1/sin',
    category: 'function',
  },
  {
    id: 'arcsin',
    label: '反正弦 arcsin',
    previewTex: String.raw`\arcsin \Box`,
    template: String.raw`\arcsin $1$0`,
    keywords: ['arcsin', 'asin', 'fanzhengxian', '反正弦', '\\arcsin'],
    hint: '反三角',
    category: 'function',
  },
  {
    id: 'arccos',
    label: '反余弦 arccos',
    previewTex: String.raw`\arccos \Box`,
    template: String.raw`\arccos $1$0`,
    keywords: ['arccos', 'acos', 'fanyuxian', '反余弦', '\\arccos'],
    hint: '反三角',
    category: 'function',
  },
  {
    id: 'arctan',
    label: '反正切 arctan',
    previewTex: String.raw`\arctan \Box`,
    template: String.raw`\arctan $1$0`,
    keywords: ['arctan', 'atan', 'fanzhengqie', '反正切', '\\arctan'],
    hint: '反三角',
    category: 'function',
  },
  {
    id: 'sinh',
    label: '双曲正弦 sinh',
    previewTex: String.raw`\sinh \Box`,
    template: String.raw`\sinh $1$0`,
    keywords: ['sinh', 'sh', 'shuangqu', '双曲正弦', '双曲'],
    hint: '双曲函数',
    category: 'function',
  },
  {
    id: 'cosh',
    label: '双曲余弦 cosh',
    previewTex: String.raw`\cosh \Box`,
    template: String.raw`\cosh $1$0`,
    keywords: ['cosh', 'ch', 'shuangqu', '双曲余弦', '双曲'],
    hint: '双曲函数',
    category: 'function',
  },

  // --- Symbols & Relations ---
  {
    id: 'pi',
    label: '圆周率 π',
    previewTex: String.raw`\pi`,
    template: String.raw`\pi$0`,
    keywords: ['pi', 'pai', '圆周率', '派', '\\pi'],
    hint: '常数 π',
    category: 'symbol',
  },
  {
    id: 'infty',
    label: '无穷大 ∞',
    previewTex: String.raw`\infty`,
    template: String.raw`\infty$0`,
    keywords: ['inf', 'infty', 'infinity', 'wuqiong', 'wq', '无穷', '无穷大', '\\infty'],
    hint: '符号 ∞',
    category: 'symbol',
  },
  {
    id: 'pos_infty',
    label: '正无穷 +∞',
    previewTex: String.raw`+\infty`,
    template: String.raw`+\infty$0`,
    keywords: ['+inf', 'posinf', 'zhengwuqiong', '正无穷', '无穷'],
    hint: '+∞',
    category: 'symbol',
  },
  {
    id: 'neg_infty',
    label: '负无穷 -∞',
    previewTex: String.raw`-\infty`,
    template: String.raw`-\infty$0`,
    keywords: ['-inf', 'neginf', 'fuwuqiong', '负无穷', '无穷'],
    hint: '-∞',
    category: 'symbol',
  },
  {
    id: 'pm',
    label: '正负号 ±',
    previewTex: String.raw`\pm`,
    template: String.raw`\pm $0`,
    keywords: ['pm', '+-', 'zhengfu', '正负', '\\pm'],
    hint: '±',
    category: 'symbol',
  },
  {
    id: 'leq',
    label: '小于等于 ≤',
    previewTex: String.raw`\le`,
    template: String.raw`\le $0`,
    keywords: ['le', 'leq', '<=', 'xiaoyudengyu', '小于等于', '\\le'],
    hint: '≤',
    category: 'symbol',
  },
  {
    id: 'geq',
    label: '大于等于 ≥',
    previewTex: String.raw`\ge`,
    template: String.raw`\ge $0`,
    keywords: ['ge', 'geq', '>=', 'dayudengyu', '大于等于', '\\ge'],
    hint: '≥',
    category: 'symbol',
  },
  {
    id: 'neq',
    label: '不等于 ≠',
    previewTex: String.raw`\neq`,
    template: String.raw`\neq $0`,
    keywords: ['neq', 'ne', '!=', 'budengyu', '不等于', '\\neq'],
    hint: '≠',
    category: 'symbol',
  },
  {
    id: 'to',
    label: '趋向箭头 →',
    previewTex: String.raw`\to`,
    template: String.raw`\to $0`,
    keywords: ['to', '->', 'quyu', 'quxiang', '趋于', '趋向', '箭头', '\\to'],
    hint: '→',
    category: 'symbol',
  },
  {
    id: 'sim',
    label: '等价无穷小 ~',
    previewTex: String.raw`\sim`,
    template: String.raw`\sim $0`,
    keywords: ['sim', 'dengjia', '等价', '\\sim'],
    hint: '等价符号',
    category: 'symbol',
  },
  {
    id: 'cdot',
    label: '点乘 ·',
    previewTex: String.raw`\cdot`,
    template: String.raw`\cdot $0`,
    keywords: ['cdot', 'dot', 'cheng', '点乘', '乘号', '\\cdot'],
    hint: '·',
    category: 'symbol',
  },
  {
    id: 'in_set',
    label: '属于 ∈',
    previewTex: String.raw`\in`,
    template: String.raw`\in $0`,
    keywords: ['in', 'shuyu', '属于', '\\in'],
    hint: '集合属于',
    category: 'symbol',
  },
  {
    id: 'plus_c',
    label: '任意常数 + C',
    previewTex: String.raw`+ C`,
    template: String.raw`+ C$0`,
    keywords: ['+c', 'changshu', '任意常数', '积分常数'],
    hint: '不定积分必备',
    category: 'symbol',
  },

  // --- Greek Letters ---
  {
    id: 'alpha',
    label: '阿尔法 α',
    previewTex: String.raw`\alpha`,
    template: String.raw`\alpha$0`,
    keywords: ['alpha', 'aerfa', '阿尔法', '\\alpha'],
    hint: 'α',
    category: 'greek',
  },
  {
    id: 'beta',
    label: '贝塔 β',
    previewTex: String.raw`\beta`,
    template: String.raw`\beta$0`,
    keywords: ['beta', 'beita', '贝塔', '\\beta'],
    hint: 'β',
    category: 'greek',
  },
  {
    id: 'theta',
    label: '西塔 θ',
    previewTex: String.raw`\theta`,
    template: String.raw`\theta$0`,
    keywords: ['theta', 'xita', '西塔', '角度', '\\theta'],
    hint: 'θ',
    category: 'greek',
  },
  {
    id: 'xi',
    label: '克西 ξ（中值点）',
    previewTex: String.raw`\xi`,
    template: String.raw`\xi$0`,
    keywords: ['xi', 'kexi', 'zhongzhi', '中值点', '克西', '\\xi'],
    hint: '中值定理常用',
    category: 'greek',
  },
  {
    id: 'delta',
    label: '德尔塔 Δ',
    previewTex: String.raw`\Delta`,
    template: String.raw`\Delta$0`,
    keywords: ['delta', 'deerta', 'zengliang', '增量', '德尔塔', '\\Delta'],
    hint: 'Δ',
    category: 'greek',
  },
  {
    id: 'epsilon',
    label: '艾普西隆 ε',
    previewTex: String.raw`\varepsilon`,
    template: String.raw`\varepsilon$0`,
    keywords: ['eps', 'epsilon', 'aipuxilong', '任意小', '\\varepsilon'],
    hint: 'ε',
    category: 'greek',
  },
  {
    id: 'lambda',
    label: '拉姆达 λ',
    previewTex: String.raw`\lambda`,
    template: String.raw`\lambda$0`,
    keywords: ['lambda', 'lamuda', '拉姆达', '\\lambda'],
    hint: 'λ',
    category: 'greek',
  },
] as const;

export const QUICK_MATH_SNIPPET_IDS = [
  'frac',
  'sqrt',
  'nthroot',
  'pow',
  'sub',
  'abs',
  'lim',
  'int_def',
  'sum_n1_inf',
  'ln',
  'exp_e',
  'pi',
  'infty',
  'plus_c',
] as const;

export function getSnippetById(id: string): MathSnippet | undefined {
  return MATH_SNIPPETS.find((s) => s.id === id);
}

export interface TriggerToken {
  query: string;
  start: number;
  end: number;
}

/**
 * Extracts the completion token immediately preceding the cursor.
 * Supports:
 * - LaTeX backslash commands: `\sq`, `\fr`
 * - English / Pinyin prefixes: `squa`, `genhao`, `fenshu`
 * - Chinese keywords: `根号`, `次根`, `分式`, `积分`
 * - Symbolic digraphs: `<=`, `>=`, `!=`, `->`, `+-`
 */
export function extractTriggerToken(text: string, cursor: number): TriggerToken | null {
  const before = text.slice(0, cursor);
  if (!before) return null;

  // 1. Symbolic digraphs
  const digraphMatch = before.match(/(<=|>=|!=|->|\+-|\+c|\+inf|-inf)$/i);
  if (digraphMatch) {
    const query = digraphMatch[1];
    return { query, start: cursor - query.length, end: cursor };
  }

  // 2. LaTeX command prefix (\abc)
  const latexMatch = before.match(/(\\[a-zA-Z]{1,16})$/);
  if (latexMatch) {
    const query = latexMatch[1];
    return { query, start: cursor - query.length, end: cursor };
  }

  // 3. Chinese trigger (1 to 4 CJK chars)
  const cjkMatch = before.match(/([\u4e00-\u9fa5]{1,4})$/);
  if (cjkMatch) {
    const query = cjkMatch[1];
    // Only return if at least one snippet matches this CJK query (avoid popping on regular prose)
    if (searchMathSnippets(query, 1).length > 0) {
      return { query, start: cursor - query.length, end: cursor };
    }
    return null;
  }

  // 4. ASCII/Pinyin word (require >= 2 chars to avoid noise on single variables like x, y, n)
  const wordMatch = before.match(/(?:^|[^a-zA-Z\\])([a-zA-Z]{2,14})$/);
  if (wordMatch) {
    const query = wordMatch[1];
    return { query, start: cursor - query.length, end: cursor };
  }

  return null;
}

export function searchMathSnippets(query: string, limit = 7): MathSnippet[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const scored: { snippet: MathSnippet; score: number }[] = [];

  for (const snippet of MATH_SNIPPETS) {
    let best = 0;
    for (const kw of snippet.keywords) {
      const k = kw.toLowerCase();
      if (k === q) {
        best = Math.max(best, 100);
      } else if (k.startsWith(q)) {
        best = Math.max(best, 80 - Math.min(20, k.length - q.length));
      } else if (q.length >= 2 && k.includes(q)) {
        best = Math.max(best, 45);
      }
    }
    if (best > 0) {
      scored.push({ snippet, score: best });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.snippet);
}

export interface SnippetSlot {
  index: number;
  start: number;
  end: number;
}

export interface ExpandedSnippet {
  nextValue: string;
  selectionStart: number;
  selectionEnd: number;
  /** Remaining tab stops after the first one (including final $0 exit point) */
  slots: SnippetSlot[];
}

/**
 * Expands a template like `\sqrt[$1]{$2}$0` at `[replaceStart, replaceEnd)` inside `currentText`,
 * inserting clean empty/placeholder slots and returning exact selection offsets for Tab navigation.
 */
export function expandSnippetTemplate(
  template: string,
  replaceStart: number,
  replaceEnd: number,
  currentText: string,
  wrapSelectedText?: string,
): ExpandedSnippet {
  const prefix = currentText.slice(0, replaceStart);
  const suffix = currentText.slice(replaceEnd);

  const markerRegex = /\$(\d)/g;
  let rendered = '';
  let lastIdx = 0;
  const rawStops: { num: number; pos: number; len: number }[] = [];

  let match: RegExpExecArray | null;
  while ((match = markerRegex.exec(template)) !== null) {
    rendered += template.slice(lastIdx, match.index);
    const num = Number(match[1]);
    const insertPos = replaceStart + rendered.length;

    if (num === 1 && wrapSelectedText && wrapSelectedText.length > 0) {
      rendered += wrapSelectedText;
      rawStops.push({ num, pos: insertPos, len: wrapSelectedText.length });
    } else {
      rawStops.push({ num, pos: insertPos, len: 0 });
    }

    lastIdx = match.index + match[0].length;
  }
  rendered += template.slice(lastIdx);

  // Order stops: $1, $2, $3, ..., then $0 last
  const ordered = [...rawStops].sort((a, b) => {
    if (a.num === 0 && b.num === 0) return 0;
    if (a.num === 0) return 1;
    if (b.num === 0) return -1;
    return a.num - b.num;
  });

  const slots: SnippetSlot[] = ordered.map((s, i) => ({
    index: i,
    start: s.pos,
    end: s.pos + s.len,
  }));

  const first = slots[0] ?? {
    index: 0,
    start: replaceStart + rendered.length,
    end: replaceStart + rendered.length,
  };

  return {
    nextValue: `${prefix}${rendered}${suffix}`,
    selectionStart: first.start,
    selectionEnd: first.end,
    slots,
  };
}

export interface ScopeHint {
  label: string;
  depth: number;
}

/**
 * Inspects braces/brackets around the cursor so the user always knows
 * whether they are still inside a radical `\sqrt{...}`, radical index `\sqrt[...]`,
 * fraction numerator/denominator `\frac{...}{...}`, exponent `^{...}`, or subscript `_{...}`.
 */
export function findEnclosingScope(text: string, cursor: number): ScopeHint | null {
  const stack: { ch: '{' | '['; start: number; label: string }[] = [];
  const limit = Math.min(cursor, text.length);

  for (let i = 0; i < limit; i += 1) {
    const ch = text[i];
    if (ch === '\\') {
      i += 1; // skip escaped char
      continue;
    }
    if (ch === '{' || ch === '[') {
      const before = text.slice(Math.max(0, i - 20), i);
      let label = ch === '{' ? '分组 { ... }' : '方括号 [ ... ]';

      if (ch === '[' && /\\sqrt\s*$/.test(before)) {
        label = '正在根次内 \\sqrt[n]';
      } else if (ch === '{') {
        if (/\\sqrt(?:\[[^\]]*\])?\s*$/.test(before)) {
          label = '正在根号内 \\sqrt{ ... }';
        } else if (/\\(?:d|t)?frac\s*$/.test(before)) {
          label = '正在分式分子内';
        } else if (/\\(?:d|t)?frac\{[^{}]*\}\s*$/.test(before)) {
          label = '正在分式分母内';
        } else if (/\^\s*$/.test(before)) {
          label = '正在上标/指数内 ^{ ... }';
        } else if (/_\s*$/.test(before)) {
          label = '正在下标内 _{ ... }';
        }
      }

      stack.push({ ch, start: i, label });
    } else if (ch === '}' || ch === ']') {
      const want = ch === '}' ? '{' : '[';
      for (let j = stack.length - 1; j >= 0; j -= 1) {
        if (stack[j].ch === want) {
          stack.splice(j, 1);
          break;
        }
      }
    }
  }

  if (stack.length === 0) return null;
  const top = stack[stack.length - 1];
  return { label: top.label, depth: stack.length };
}
