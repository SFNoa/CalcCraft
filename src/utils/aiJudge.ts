import type {
  AiChatTurn,
  AiConfig,
  AiJudgeResult,
  AiJudgeVerdict,
} from '../types/ai';
import type { FormulaItem, RichTextSegment } from '../types/math';
import type { TriggerProblem, TriggerStep } from '../types/trigger';

export interface UnlockedStepContext {
  stepTitle: string;
  resultTex: string;
}

type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

const MAX_CONTEXT_TURNS = 16;

export function buildChatCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error('请先填写接口 Base URL');
  }
  if (/\/chat\/completions$/i.test(trimmed)) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
}

function segmentsToPromptText(segments: readonly RichTextSegment[] | undefined): string {
  if (!segments) return '';
  return segments
    .map((seg) => (typeof seg === 'string' ? seg : `$${seg.tex}$`))
    .join('');
}

function extractMessageContent(data: unknown): string {
  if (!data || typeof data !== 'object') {
    throw new Error('模型返回格式异常（非 JSON 对象）');
  }
  const choices = (data as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new Error('模型未返回有效回复内容');
  }
  const message = (choices[0] as { message?: { content?: unknown } }).message;
  const content = message?.content;
  if (typeof content === 'string') {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string'
          ? (part as { text: string }).text
          : '',
      )
      .join('');
  }
  throw new Error('模型回复内容为空');
}

/**
 * Repairs unescaped LaTeX backslashes inside JSON string literals (e.g. `\sin`, `\frac`,
 * `\tan`, `\right`, `\neq`) that LLMs frequently emit when combining JSON + LaTeX.
 */
function repairLatexInJsonStrings(jsonText: string): string {
  let out = '';
  let inString = false;

  for (let i = 0; i < jsonText.length; i += 1) {
    const ch = jsonText[i];

    if (!inString) {
      out += ch;
      if (ch === '"') {
        inString = true;
      }
      continue;
    }

    if (ch === '"') {
      out += ch;
      inString = false;
      continue;
    }

    if (ch === '\\' && i + 1 < jsonText.length) {
      const next = jsonText[i + 1];
      const after = jsonText[i + 2] ?? '';

      if (next === '\\' || next === '"' || next === '/') {
        out += ch + next;
        i += 1;
      } else if (
        next === 'u' &&
        /^[0-9a-fA-F]{4}$/.test(jsonText.slice(i + 2, i + 6))
      ) {
        out += jsonText.slice(i, i + 6);
        i += 5;
      } else if (next === 'n' && !/[a-zA-Z]/.test(after)) {
        out += ch + next;
        i += 1;
      } else {
        out += '\\\\' + next;
        i += 1;
      }
      continue;
    }

    out += ch;
  }

  return out;
}

/**
 * Robustly extracts structured JSON from LLM outputs, stripping `<think>` blocks,
 * Markdown code fences, and repairing single-backslash LaTeX escapes if present.
 */
export function parseJudgeResponseJson(rawText: string): AiJudgeResult {
  const withoutThink = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const unfenced = withoutThink
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('模型未按 JSON 格式返回判定结果，请重试或更换指令遵循更好的模型');
  }

  const jsonSlice = unfenced.slice(start, end + 1);
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(repairLatexInJsonStrings(jsonSlice)) as Record<string, unknown>;
  } catch {
    try {
      parsed = JSON.parse(jsonSlice) as Record<string, unknown>;
    } catch {
      throw new Error('模型返回的 JSON 解析失败，请重试');
    }
  }

  const rawVerdict = String(parsed.verdict ?? '').toLowerCase().trim();
  let verdict: AiJudgeVerdict;
  if (
    rawVerdict === 'correct' ||
    rawVerdict === 'partial' ||
    rawVerdict === 'wrong'
  ) {
    verdict = rawVerdict;
  } else if (rawVerdict === 'pure_question' || rawVerdict === 'question') {
    verdict = 'question';
  } else {
    throw new Error(`模型返回了未知判定值：${rawVerdict || '空'}`);
  }

  const feedback =
    typeof parsed.feedback === 'string' && parsed.feedback.trim().length > 0
      ? parsed.feedback.trim()
      : verdict === 'correct'
        ? '你的思路方向很准确！已为你解锁本步标准推导。'
        : verdict === 'question'
          ? '好问题，先帮你把原理讲清楚：'
          : '当前思路有一点偏差，再结合题干里的关键信号词想想看。';

  const answerToQuestion =
    typeof parsed.answerToQuestion === 'string' &&
    parsed.answerToQuestion.trim().length > 0
      ? parsed.answerToQuestion.trim()
      : undefined;

  const suggestion =
    typeof parsed.suggestion === 'string' && parsed.suggestion.trim().length > 0
      ? parsed.suggestion.trim()
      : undefined;

  return { verdict, feedback, answerToQuestion, suggestion };
}

/**
 * Formats a structured judge verdict into clean assistant dialogue memory
 * so subsequent steps and follow-up questions in the same problem inherit full context.
 */
export function formatJudgeResultForHistory(
  stepTitle: string,
  result: AiJudgeResult,
): string {
  const parts = [`[${stepTitle} · 判定=${result.verdict}] ${result.feedback}`];
  if (result.answerToQuestion) {
    parts.push(`原理讲解：${result.answerToQuestion}`);
  }
  if (result.suggestion) {
    parts.push(`提示：${result.suggestion}`);
  }
  return parts.join('\n');
}

function formatHttpError(status: number, bodyText: string): string {
  if (status === 401 || status === 403) {
    return `鉴权失败（HTTP ${status}）：API Key 无效或没有该模型权限，请检查配置。`;
  }
  if (status === 404) {
    return `接口或模型不存在（HTTP 404）：请检查 Base URL 是否包含 /v1 以及模型名称是否拼写正确。`;
  }
  if (status === 429) {
    return `请求限流或余额不足（HTTP 429）：请稍后重试或检查账户额度。`;
  }
  const snippet = bodyText.trim().slice(0, 140);
  return `接口请求失败（HTTP ${status}）${snippet ? `：${snippet}` : ''}`;
}

async function callChatCompletion(
  config: AiConfig,
  messages: readonly ChatMessage[],
  options: {
    maxTokens: number;
    temperature?: number;
    signal?: AbortSignal;
    timeoutMs?: number;
  },
): Promise<string> {
  const url = buildChatCompletionsUrl(config.baseUrl);
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 35_000;

  const onExternalAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (config.apiKey.trim()) {
      headers.Authorization = `Bearer ${config.apiKey.trim()}`;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: config.model.trim(),
        messages,
        temperature: options.temperature ?? 0.2,
        max_tokens: options.maxTokens,
      }),
    });

    if (!response.ok) {
      const bodyText = await response.text().catch(() => '');
      throw new Error(formatHttpError(response.status, bodyText));
    }

    const data: unknown = await response.json();
    return extractMessageContent(data);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (options.signal?.aborted) {
        throw err;
      }
      throw new Error('请求超时（超过 35 秒未响应），请检查网络或更换响应更快的模型。');
    }
    if (err instanceof TypeError) {
      throw new Error(
        '无法连接到接口：可能是网络断开、Base URL 有误，或该服务商未开启浏览器 CORS 跨域支持。',
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    if (options.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

function buildUnlockedContextBlock(
  unlockedSteps: readonly UnlockedStepContext[],
): string {
  if (unlockedSteps.length === 0) {
    return '【已解锁前序推导】暂无（当前为第 1 步）';
  }
  return [
    '【本题已解锁的前序推导】',
    ...unlockedSteps.map(
      (item, idx) => `${idx + 1}. ${item.stepTitle}：$$${item.resultTex}$$`,
    ),
  ].join('\n');
}

/**
 * Tests connectivity and credentials against the configured OpenAI-compatible endpoint.
 */
export async function testAiConnection(
  config: AiConfig,
  signal?: AbortSignal,
): Promise<{ latencyMs: number; reply: string }> {
  const startedAt = performance.now();
  const reply = await callChatCompletion(
    config,
    [{ role: 'user', content: '请只回复两个字：联通' }],
    { maxTokens: 24, signal, timeoutMs: 20_000 },
  );
  return {
    latencyMs: Math.round(performance.now() - startedAt),
    reply: reply.trim().slice(0, 40),
  };
}

/**
 * Uses the configured LLM to semantically grade a student's natural-language next step,
 * inheriting the shared conversation history across the entire current problem.
 */
export async function judgeTriggerStep(
  config: AiConfig,
  problem: TriggerProblem,
  step: TriggerStep,
  userAnswer: string,
  history: readonly AiChatTurn[],
  unlockedSteps: readonly UnlockedStepContext[],
  signal?: AbortSignal,
): Promise<AiJudgeResult> {
  const correctOpt = step.options.find((o) => o.isCorrect);
  const wrongOpts = step.options.filter((o) => !o.isCorrect);

  const systemPrompt = [
    '你是「CalcCraft 高数直觉实验室」的 1 对 1 高等数学助教，正在围绕同一道母题与学习者进行连续多轮辅导。',
    '语气与角色要求：',
    '- 始终直接用第二人称「你」自然对话，承接前面轮次讨论过的上下文；严禁使用「学生」「该生」这类第三人称阅卷腔！',
    '- 如果学习者在输入中提出了任何疑问（例如“为什么/为啥/怎么来的/能讲讲吗/没看懂”），你必须在 answerToQuestion 字段里用直观易懂的推导把问题正面讲透，绝对不能敷衍夸一句却不解答！',
    '判定优先级规则（请严格按顺序判断，不可颠倒）：',
    '1. "correct"（最高优先级）：只要用户输入中已经说中了本步的数学核心方向或关键因子（允许口语化表达），无论他后面是否顺带提了问题（例如「容易漏 1/x\'(t)，顺便问下为啥？」），都**必须**判为 "correct" 让其通关，并在 answerToQuestion 字段把他的提问讲透！严禁因为句中有问号就把答对的输入判成 pure_question！',
    '2. "partial"：用户尝试了作答且大方向沾边，但漏掉关键条件、关键系数或关键一步（若顺带提问也同样在 answerToQuestion 中解答）。',
    '3. "wrong"：用户尝试了作答，但踩中常见考场陷阱、方法无效或答非所问。',
    '4. "pure_question"：仅当用户「完全没有给出任何解题操作/答案」、纯提问求讲解或求提示时（例如「没思路，提示一下？」「这一步是什么意思？」），才判为 "pure_question"，并在 answerToQuestion 中认真解答引导。',
    '输出要求（严格遵守）：',
    '即使前面有自然语言追问对话，本轮是判题任务，请只输出一个合法 JSON 对象，不要输出任何额外文字（JSON 字符串内的 LaTeX 反斜杠请双写，例如 \\\\frac{1}{x}）：',
    '{"verdict":"correct"|"partial"|"wrong"|"pure_question","feedback":"直接对「你」说的简明判题回复（1~2句，公式用 $...$ 包裹）","answerToQuestion":"如果用户在输入中提了任何疑问，在这里直接、透彻地用直觉+公式解答他的问题；若没有提问则填空字符串","suggestion":"当 verdict 非 correct 时给 1 句思考提示；correct 时填空字符串"}',
    '',
    `【当前母题】${problem.title}`,
    `【原题题干】${segmentsToPromptText(problem.problemStatement)} $$${problem.problemTex}$$`,
    buildUnlockedContextBlock(unlockedSteps),
  ].join('\n');

  const userPrompt = [
    `【当前进行到】${step.stepTitle}`,
    `【当前表达式】$$${step.currentStateTex}$$`,
    `【本步引导提问】${segmentsToPromptText(step.prompt)}`,
    `【参考标准思路】${correctOpt ? segmentsToPromptText(correctOpt.label) : ''}`,
    correctOpt?.stepResultTex ? `【标准推导结果】$$${correctOpt.stepResultTex}$$` : '',
    wrongOpts.length > 0
      ? `【常见错误坑点参考】\n${wrongOpts
          .map(
            (w, i) =>
              `${i + 1}. 误操作：${segmentsToPromptText(w.label)} → 避坑：${segmentsToPromptText(w.pitfallFeedback)}`,
          )
          .join('\n')}`
      : '',
    `【我这一轮的输入】${userAnswer.trim()}`,
    '请结合我们在这道题里的完整上下文进行判定，严格只输出 JSON 对象。',
  ]
    .filter(Boolean)
    .join('\n');

  const recentHistory = history.slice(-MAX_CONTEXT_TURNS);
  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...recentHistory.map((t) => ({ role: t.role, content: t.content })),
    { role: 'user', content: userPrompt },
  ];

  const raw = await callChatCompletion(config, messages, {
    maxTokens: 900,
    temperature: 0.2,
    signal,
  });

  return parseJudgeResponseJson(raw);
}

/**
 * Allows the learner to ask follow-up "why / how" questions at any point after clearing
 * a step (or upon problem completion), sharing the exact same per-problem conversation memory.
 */
export async function askTriggerFollowUp(
  config: AiConfig,
  problem: TriggerProblem,
  step: TriggerStep | null,
  history: readonly AiChatTurn[],
  unlockedSteps: readonly UnlockedStepContext[],
  question: string,
  signal?: AbortSignal,
): Promise<string> {
  const correctOpt = step?.options.find((o) => o.isCorrect);

  const systemPrompt = [
    '你是「CalcCraft 高数直觉实验室」的 1 对 1 高等数学助教，用第二人称「你」承接前面在这道母题中的全部对话上下文，直接、通俗、严谨地回答学习者的追问。',
    '要求：',
    '1. 直接输出自然语言回复（本轮不需要输出 JSON），直击本质讲清直觉与推导逻辑，避免空话与阅卷腔。',
    '2. 数学公式请使用 $...$（行内）或 $$...$$（独立块）书写，条理清晰、重点突出。',
    `【当前母题】${problem.title}：${segmentsToPromptText(problem.problemStatement)} $$${problem.problemTex}$$`,
    buildUnlockedContextBlock(unlockedSteps),
    step ? `【当前聚焦步骤】${step.stepTitle}（表达式：$$${step.currentStateTex}$$）` : '【当前状态】本题已全部通关总结阶段',
    correctOpt?.stepResultTex ? `【本步已解锁推导】$$${correctOpt.stepResultTex}$$` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const recentHistory = history.slice(-MAX_CONTEXT_TURNS);
  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...recentHistory.map((turn) => ({ role: turn.role, content: turn.content })),
    { role: 'user', content: question.trim() },
  ];

  const raw = await callChatCompletion(config, messages, {
    maxTokens: 900,
    temperature: 0.3,
    signal,
  });

  return raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

export interface GeneratedCardHelpers {
  distractors: [string, string, string];
  mnemonic: string;
}

/**
 * Generates 3 high-confusion exam distractors and a concise memory mnemonic
 * for a user-created custom formula/trick card via the configured OpenAI-compatible AI.
 */
export async function generateCustomCardHelpers(
  config: AiConfig,
  categoryLabel: string,
  title: string,
  promptRaw: string,
  answerRaw: string,
  signal?: AbortSignal,
): Promise<GeneratedCardHelpers> {
  const systemPrompt = [
    '你是高等数学出题专家，正在帮学习者完善一张自定义刷题卡片。',
    '请根据学习者填写的题干和正确答案，生成：',
    '1. 3 个高混淆度的考场易错干扰项（例如正负号反了、漏系数 1/2 或 1/a、阶乘记混、概念混淆等，必须与正确答案数学上严格不等价，且风格、长短与正确答案接近）。',
    '2. 1 条简短好记的记忆口诀（1~2 句，数学符号请用 $...$ 包裹）。',
    '输出要求：只输出一个合法 JSON 对象，不要输出任何额外文字（JSON 字符串内 LaTeX 反斜杠请双写如 \\\\frac{1}{2}）：',
    '{"distractors":["干扰项1","干扰项2","干扰项3"],"mnemonic":"简短记忆口诀"}',
  ].join('\n');

  const userPrompt = [
    `【分类】${categoryLabel}`,
    `【标题】${title}`,
    `【题干】${promptRaw}`,
    `【正确答案】${answerRaw}`,
  ].join('\n');

  const raw = await callChatCompletion(
    config,
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    { maxTokens: 600, temperature: 0.4, signal },
  );

  const withoutThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const unfenced = withoutThink
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('AI 未返回合法 JSON，请重试');
  }

  const jsonSlice = unfenced.slice(start, end + 1);
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(repairLatexInJsonStrings(jsonSlice)) as Record<string, unknown>;
  } catch {
    parsed = JSON.parse(jsonSlice) as Record<string, unknown>;
  }

  const rawDistractors = Array.isArray(parsed.distractors)
    ? parsed.distractors
        .map((x) => (typeof x === 'string' ? x.trim() : ''))
        .filter(Boolean)
    : [];

  if (rawDistractors.length < 3) {
    throw new Error('AI 生成的干扰项不足 3 个，请重试');
  }

  const mnemonic =
    typeof parsed.mnemonic === 'string' && parsed.mnemonic.trim()
      ? parsed.mnemonic.trim()
      : '对照标准答案默记符号与系数结构！';

  return {
    distractors: [rawDistractors[0], rawDistractors[1], rawDistractors[2]],
    mnemonic,
  };
}

function trickToPromptContext(trick: FormulaItem): string {
  const promptLeadText = trick.promptLead
    ? segmentsToPromptText(trick.promptLead)
    : '';
  const answerText = trick.answerSegments
    ? segmentsToPromptText(trick.answerSegments)
    : `$$${trick.answerTex}$$`;
  const mnemonicText = segmentsToPromptText(trick.mnemonic);
  const wrongHints = trick.distractorsSegments
    ? trick.distractorsSegments
        .map((segs, i) => `${i + 1}. ${segmentsToPromptText(segs)}`)
        .join('\n')
    : trick.distractorsTex
        .filter((t) => t.trim())
        .map((t, i) => `${i + 1}. $${t}$`)
        .join('\n');

  return [
    `【技巧标题】${trick.title}${trick.trickTopic ? `（专题：${trick.trickTopic}）` : ''}`,
    promptLeadText ? `【题面触发信号】${promptLeadText}` : '',
    trick.promptTex ? `【典型表达式】$$${trick.promptTex}$$` : '',
    `【标准秒杀动作】${answerText}`,
    trick.mnemonicFormulaTex
      ? `【核心公式结构】$$${trick.mnemonicFormulaTex}$$`
      : '',
    `【原理与记忆口诀】${mnemonicText}`,
    wrongHints ? `【常见误区参考】\n${wrongHints}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Semantically evaluates a learner's natural-language response to an exam-trick prompt,
 * preserving per-trick multi-turn chat history and answering inline "why" questions.
 */
export async function judgeExamTrick(
  config: AiConfig,
  trick: FormulaItem,
  userAnswer: string,
  history: readonly AiChatTurn[],
  signal?: AbortSignal,
): Promise<AiJudgeResult> {
  const systemPrompt = [
    '你是「CalcCraft 高数直觉实验室」的 1 对 1 高等数学助教，正在带学习者训练「看到题面信号 → 一秒触发秒杀动作」的解题条件反射。',
    '语气与角色要求：',
    '- 始终直接用第二人称「你」自然对话，严禁使用「学生」「该生」这类第三人称阅卷腔！',
    '- 如果学习者在作答时顺带提问（如“为什么/原理是什么/能举个例子吗”），必须在 answerToQuestion 字段里用直觉+公式正面讲透！',
    '判定优先级规则（请严格按顺序判断，不可颠倒）：',
    '1. "correct"（最高优先级）：只要你说中了该技巧的核心动作、关键变形或防坑要点（允许口语化表达，无需一字不差），即使顺带提了问题，也**必须**判为 "correct" 通过，并在 answerToQuestion 里解答提问！',
    '2. "partial"：大方向对，但漏掉了关键前提、负号、系数或易错细节（若顺带提问也同样在 answerToQuestion 中解答）。',
    '3. "wrong"：落入常见误区、方法错误或答非所问。',
    '4. "pure_question"：仅当输入完全没有给出任何做法/答案、纯提问求讲解或求提示时，才判为 "pure_question"。',
    '输出要求（严格遵守）：',
    '只输出一个合法 JSON 对象，不要输出任何额外文字（JSON 字符串内的 LaTeX 反斜杠请双写，例如 \\\\frac{1}{x}）：',
    '{"verdict":"correct"|"partial"|"wrong"|"pure_question","feedback":"直接对「你」说的简明回复（1~2句，公式用 $...$ 包裹）","answerToQuestion":"若用户提了疑问则正面讲透，没有提问则填空字符串","suggestion":"非 correct 时给 1 句思考提示；correct 时填空字符串"}',
    '',
    trickToPromptContext(trick),
  ].join('\n');

  const recentHistory = history.slice(-MAX_CONTEXT_TURNS);
  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...recentHistory.map((t) => ({ role: t.role, content: t.content })),
    {
      role: 'user',
      content: `【我的口述思路】${userAnswer.trim()}\n请严格只输出 JSON 对象。`,
    },
  ];

  const raw = await callChatCompletion(config, messages, {
    maxTokens: 900,
    temperature: 0.2,
    signal,
  });

  return parseJudgeResponseJson(raw);
}

/**
 * Handles post-answer follow-up questions on a specific exam trick with shared context.
 */
export async function askTrickFollowUp(
  config: AiConfig,
  trick: FormulaItem,
  history: readonly AiChatTurn[],
  question: string,
  signal?: AbortSignal,
): Promise<string> {
  const systemPrompt = [
    '你是「CalcCraft 高数直觉实验室」的 1 对 1 高等数学助教，用第二人称「你」承接这条秒杀技巧的对话上下文，直击本质地解答学习者的追问（如原理解释、举一道例题、讲清易错边界）。',
    '要求：直接输出自然语言回复（不需要 JSON），数学公式使用 $...$ 或 $$...$$ 包裹。',
    '',
    trickToPromptContext(trick),
  ].join('\n');

  const recentHistory = history.slice(-MAX_CONTEXT_TURNS);
  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...recentHistory.map((t) => ({ role: t.role, content: t.content })),
    { role: 'user', content: question.trim() },
  ];

  const raw = await callChatCompletion(config, messages, {
    maxTokens: 900,
    temperature: 0.3,
    signal,
  });

  return raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}
