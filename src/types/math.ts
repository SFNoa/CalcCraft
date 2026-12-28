export type CoreFormulaCategory =
  | 'trig_deriv'
  | 'equiv_inf'
  | 'maclaurin'
  | 'basic_integ'
  | 'reflex_pitfall';

export type ConceptCategory =
  | 'concept_ch1'
  | 'concept_ch2'
  | 'concept_ch3'
  | 'concept_ch4';

export type FormulaCategory =
  | CoreFormulaCategory
  | 'exam_tricks'
  | ConceptCategory;

export type TrickTopicTag =
  | '极限与连续'
  | '导数与微分'
  | '中值定理'
  | '积分技巧';

export const TRICK_TOPICS: readonly TrickTopicTag[] = [
  '极限与连续',
  '导数与微分',
  '中值定理',
  '积分技巧',
] as const;

export type DrillMode = 'flashcard' | 'quiz';

export type RichTextSegment = string | { tex: string };

export interface FormulaItem {
  id: string;
  category: FormulaCategory;
  title: string;
  /** Optional short Chinese + KaTeX scenario lead shown above the main expression (ideal for exam tricks) */
  promptLead?: readonly RichTextSegment[];
  /** Primary display-mode LaTeX expression (may be empty for pure text custom cards) */
  promptTex: string;
  /** Standard pure LaTeX answer */
  answerTex: string;
  /** Optional mixed Chinese + KaTeX answer (takes precedence over answerTex when set) */
  answerSegments?: readonly RichTextSegment[];
  /** 3 pure LaTeX distractors (custom cards may leave blank strings for automatic fallback) */
  distractorsTex: [string, string, string];
  /** Optional 3 mixed Chinese + KaTeX distractors (takes precedence over distractorsTex when set) */
  distractorsSegments?: readonly [
    readonly RichTextSegment[],
    readonly RichTextSegment[],
    readonly RichTextSegment[],
  ];
  conditionTex?: string;
  mnemonicFormulaTex?: string;
  mnemonic: readonly RichTextSegment[];
  /** Explicit exam trap / misuse prohibition shown as a red warning block on card back */
  pitfall?: readonly RichTextSegment[];
  /** Distinguishes pure formula recall vs. trigger reflex vs. spot-the-error vs. foundational concept cards */
  cardKind?: 'formula' | 'reflex' | 'spot_error' | 'concept';
  /** Topic tag used when category === 'exam_tricks' inside Trigger Battle */
  trickTopic?: TrickTopicTag;
  /** Marks user-created cards persisted in localStorage */
  isCustom?: boolean;
}

export interface FormulaCategoryMeta {
  id: CoreFormulaCategory;
  label: string;
  shortLabel: string;
  description: string;
  plannedCount: number;
}

export const FORMULA_CATEGORIES: readonly FormulaCategoryMeta[] = [
  {
    id: 'trig_deriv',
    label: '常用求导与高阶导',
    shortLabel: '常用求导',
    description: '三角/反三角、指对数、幂指函数与高阶求导符号和结构条件反射',
    plannedCount: 14,
  },
  {
    id: 'equiv_inf',
    label: '常用等价无穷小',
    shortLabel: '等价无穷小',
    description: 'x → 0 时一阶到三阶高频等价替换，扫清 0/0 型极限障碍',
    plannedCount: 12,
  },
  {
    id: 'maclaurin',
    label: '核心麦克劳林展开',
    shortLabel: '麦克劳林',
    description: '加减相消高阶无穷小必备，牢记系数、阶乘与正负交替',
    plannedCount: 12,
  },
  {
    id: 'basic_integ',
    label: '基础积分公式',
    shortLabel: '基础积分',
    description: '反导逆向联想与高频根式/有理分式积分模板，打通积分第一关',
    plannedCount: 15,
  },
  {
    id: 'reflex_pitfall',
    label: '条件反射与考场排雷',
    shortLabel: '条件排雷',
    description: '看特征秒选换元/审敛切入点，揪出洛必达、等价代换与反常积分致命陷阱',
    plannedCount: 14,
  },
] as const;

export interface ConceptCategoryMeta {
  id: ConceptCategory;
  label: string;
  shortLabel: string;
  description: string;
  plannedCount: number;
}

export const CONCEPT_CATEGORIES: readonly ConceptCategoryMeta[] = [
  {
    id: 'concept_ch1',
    label: '第1章 极限与连续',
    shortLabel: '极限连续',
    description: '极限存在充要条件、夹逼与单调有界、无穷小阶、连续与间断点、零点定理',
    plannedCount: 8,
  },
  {
    id: 'concept_ch2',
    label: '第2章 微分法与性态',
    shortLabel: '微分性态',
    description: '导数与微分本质、四则/链式求导、罗尔/拉格朗日、极值、凹凸性与拐点',
    plannedCount: 10,
  },
  {
    id: 'concept_ch3',
    label: '第3章 积分法则与定理',
    shortLabel: '积分法则',
    description: '原函数、凑微分与分部积分「反对幂指三」、牛顿-莱布尼茨、变限积分与反常积分',
    plannedCount: 8,
  },
  {
    id: 'concept_ch4',
    label: '第4章 无穷级数基础',
    shortLabel: '无穷级数',
    description: '必要条件、几何与 p-级数、比值/根值/莱布尼茨、绝对与条件收敛、收敛半径',
    plannedCount: 6,
  },
] as const;
