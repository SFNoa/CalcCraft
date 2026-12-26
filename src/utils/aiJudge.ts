import {
  getEffectiveVisionConfig,
  isVisionConfigReady,
  type AiChatTurn,
  type AiConfig,
  type AiJudgeResult,
  type AiJudgeVerdict,
} from '../types/ai';
import type { FormulaItem, RichTextSegment } from '../types/math';
import type {
  PracticeFillQuestion,
  PracticeQuestion,
  PracticeWrittenQuestion,
  ThreeTierHint,
} from '../types/practice';
import type { TriggerProblem, TriggerStep } from '../types/trigger';

export interface UnlockedStepContext {
  stepTitle: string;
  resultTex: string;
}

type ChatContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string | readonly ChatContentPart[];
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

export function segmentsToPromptText(
  segments: readonly RichTextSegment[] | undefined,
): string {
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

async function callEndpointCompletion(
  endpoint: { baseUrl: string; apiKey: string; model: string },
  messages: readonly ChatMessage[],
  options: {
    maxTokens: number;
    temperature?: number;
    signal?: AbortSignal;
    timeoutMs?: number;
  },
): Promise<string> {
  const url = buildChatCompletionsUrl(endpoint.baseUrl);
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
    if (endpoint.apiKey.trim()) {
      headers.Authorization = `Bearer ${endpoint.apiKey.trim()}`;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: endpoint.model.trim(),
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
      throw new Error('请求超时（未在规定时间内响应），请检查网络或更换响应更快的模型。');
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

export async function callChatCompletion(
  config: AiConfig,
  messages: readonly ChatMessage[],
  options: {
    maxTokens: number;
    temperature?: number;
    signal?: AbortSignal;
    timeoutMs?: number;
  },
): Promise<string> {
  return callEndpointCompletion(
    { baseUrl: config.baseUrl, apiKey: config.apiKey, model: config.model },
    messages,
    options,
  );
}

async function callVisionCompletion(
  config: AiConfig,
  messages: readonly ChatMessage[],
  options: {
    maxTokens: number;
    temperature?: number;
    signal?: AbortSignal;
    timeoutMs?: number;
  },
): Promise<string> {
  if (!isVisionConfigReady(config)) {
    throw new Error('尚未配置识图/视觉模型，请先在「AI 设置」中填写视觉模型（如 qwen-vl-max 或 gemini-2.5-flash）。');
  }
  const eff = getEffectiveVisionConfig(config);
  return callEndpointCompletion(
    { baseUrl: eff.baseUrl, apiKey: eff.apiKey, model: eff.model },
    messages,
    { ...options, timeoutMs: options.timeoutMs ?? 55_000 },
  );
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

export function parseLooseJsonObject(rawText: string): Record<string, unknown> {
  const withoutThink = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const unfenced = withoutThink
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('模型未按 JSON 格式返回结果，请重试。');
  }
  const jsonSlice = unfenced.slice(start, end + 1);
  try {
    return JSON.parse(repairLatexInJsonStrings(jsonSlice)) as Record<string, unknown>;
  } catch {
    return JSON.parse(jsonSlice) as Record<string, unknown>;
  }
}

/**
 * Tests connectivity against the configured Vision LLM model.
 */
export async function testVisionConnection(
  config: AiConfig,
  signal?: AbortSignal,
): Promise<{ latencyMs: number; model: string }> {
  const eff = getEffectiveVisionConfig(config);
  const startedAt = performance.now();
  await callVisionCompletion(
    config,
    [{ role: 'user', content: '请只回复两个字：联通' }],
    { maxTokens: 24, signal, timeoutMs: 25_000 },
  );
  return {
    latencyMs: Math.round(performance.now() - startedAt),
    model: eff.model,
  };
}

export interface FillAiCheckResult {
  isEquivalent: boolean;
  feedback: string;
  suggestion?: string;
}

/**
 * Semantically checks whether a student's fill-in-the-blank answer is mathematically
 * equivalent to the official answer (used as an optional AI re-check).
 */
export async function evaluateFillAnswerWithAi(
  config: AiConfig,
  question: PracticeFillQuestion,
  userAnswer: string,
  signal?: AbortSignal,
): Promise<FillAiCheckResult> {
  const systemPrompt = [
    '你是「CalcCraft 高数刷题练兵场」的 1 对 1 高等数学助教，用第二人称「你」复核学习者的填空题答案。',
    '判断原则：只要你的答案与标准答案在数学上严格等价（允许恒等变形、分数/小数、有理化前后、项的顺序不同、对数合并拆分），就判 isEquivalent 为 true；若不定积分漏写 +C、符号错误、端点开闭错或数值不等，则判为 false 并指出具体差在哪。',
    '只输出一个合法 JSON 对象（JSON 字符串内 LaTeX 反斜杠请双写如 \\\\frac{1}{2}）：',
    '{"isEquivalent":true|false,"feedback":"1~2 句直接对「你」说的判题说明（公式用 $...$ 包裹）","suggestion":"若判错则给 1 句针对性纠错提示，答对填空字符串"}',
  ].join('\n');

  const userPrompt = [
    `【题目】${segmentsToPromptText(question.promptSegments)} ${question.promptFormulaTex ? `$$${question.promptFormulaTex}$$` : ''}`,
    `【参考标准答案】$$${question.answerTex}$$`,
    `【参考解析】${segmentsToPromptText(question.solutionSegments)}`,
    `【我的填空作答】${userAnswer.trim()}`,
    '请严格只输出 JSON 对象。',
  ].join('\n');

  const raw = await callChatCompletion(
    config,
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    { maxTokens: 600, temperature: 0.15, signal },
  );

  const parsed = parseLooseJsonObject(raw);
  const isEquivalent = Boolean(parsed.isEquivalent);
  const feedback =
    typeof parsed.feedback === 'string' && parsed.feedback.trim()
      ? parsed.feedback.trim()
      : isEquivalent
        ? '经 AI 复核，你的表达与标准答案数学上等价，判定通过！'
        : '经 AI 复核，你的答案与标准答案存在差异，请对照解析检查符号与细节。';
  const suggestion =
    typeof parsed.suggestion === 'string' && parsed.suggestion.trim()
      ? parsed.suggestion.trim()
      : undefined;

  return { isEquivalent, feedback, suggestion };
}

/**
 * Recognizes handwritten calculus work from a compressed photo and returns
 * clean editable Chinese + LaTeX text for insertion into the IDE math editor.
 */
export async function ocrHandwritingToMath(
  config: AiConfig,
  imageDataUrl: string,
  question: PracticeQuestion,
  signal?: AbortSignal,
): Promise<string> {
  const isFill = question.type === 'fill';
  const promptText = isFill
    ? [
        '请准确识别这张手写数学照片中的最终答案表达式。',
        `题目背景：${question.title}（${segmentsToPromptText(question.promptSegments)}）`,
        '要求：直接输出纯 LaTeX 数学表达式（不要外层 $ 或 $$，不要多余解释，不要代码块）。如果手写包含多步草稿，只提取最底部的最终答案。',
      ].join('\n')
    : [
        '请准确识别这张高等数学手写解题照片中的全部推导过程与公式。',
        `题目背景：${question.title}（${segmentsToPromptText(question.promptSegments)}）`,
        '要求：',
        '1. 忠实还原手写步骤，不要擅自替作者纠正错误，以便后续真实批改；',
        '2. 中文说明与公式混排，所有数学符号/公式用 $...$（行内）或 $$...$$（独立行）规范写出；',
        '3. 直接输出识别后的正文，不要添加「识别结果如下」等客套话，不要包 Markdown 代码块。',
      ].join('\n');

  const raw = await callVisionCompletion(
    config,
    [
      {
        role: 'user',
        content: [
          { type: 'text', text: promptText },
          { type: 'image_url', image_url: { url: imageDataUrl } },
        ],
      },
    ],
    { maxTokens: 1200, temperature: 0.1, signal },
  );

  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:latex|tex|markdown|text)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

export interface WrittenStepReview {
  title: string;
  earned: number;
  maxPoints: number;
  comment: string;
}

export interface WrittenAiGradeResult {
  score: number;
  maxScore: number;
  verdict: 'correct' | 'partial' | 'wrong';
  recognizedText?: string;
  stepReviews: WrittenStepReview[];
  feedback: string;
  suggestion?: string;
  /** 3-tier progressive guidance when score < maxScore */
  threeTierGuidance?: ThreeTierHint;
}

/**
 * Grades a written calculus solution (typed in the IDE editor and/or uploaded as a
 * handwritten photo) step-by-step against the official rubric.
 */
export async function gradeWrittenAnswerWithAi(
  config: AiConfig,
  question: PracticeWrittenQuestion,
  payload: { textAnswer?: string; imageDataUrl?: string },
  signal?: AbortSignal,
): Promise<WrittenAiGradeResult> {
  const hasImage = Boolean(payload.imageDataUrl);
  const rubricLines = question.rubric
    .map(
      (step, idx) =>
        `${idx + 1}. 【${step.title}】（满分 ${step.points} 分）：${segmentsToPromptText(step.description)}${step.keyFormulaTex ? ` 核心式：$$${step.keyFormulaTex}$$` : ''}`,
    )
    .join('\n');

  const systemPrompt = [
    '你是「CalcCraft 高数刷题练兵场」的 1 对 1 高等数学阅卷助教，用第二人称「你」按采分点批改学习者的解答题。',
    '批改原则：',
    '- 允许与参考解答不同的正确数学方法（如换元法不同、用泰勒代替洛必达等），只要逻辑严密、关键条件无遗漏、结果正确，对应采分点给满分！',
    '- 若有照片输入，请先忠实转写你在照片中看到的手写过程到 recognizedText 字段（中英+LaTeX 用 $...$ 包裹），再逐采分点打分。',
    '- 总分 score 必须等于各步 earned 之和，且在 0 到 maxScore 之间；score === maxScore 时 verdict 为 "correct"，0 < score < maxScore 为 "partial"，score === 0 为 "wrong"。',
    '输出要求：只输出一个合法 JSON 对象（JSON 字符串内 LaTeX 反斜杠请双写如 \\\\frac{1}{2}）：',
    '{"score":8,"verdict":"partial","recognizedText":"若上传了图片则填识别出的手写内容，纯文字作答则填空字符串","stepReviews":[{"title":"采分点标题","earned":3,"maxPoints":3,"comment":"1句点评"}],"feedback":"2~3 句总评（用第二人称「你」，公式用 $...$）","suggestion":"若未满分，给 1 句核心改进建议；满分可填空字符串","tier1Idea":"若未满分：一阶提示（只点破修正思路与关键切入点，不直接泄底）；满分可填空","tier2KeySteps":"若未满分：二阶提示（给出最关键的 1~2 步变形或计算）；满分可填空","tier3FullAndCause":"若未满分：三阶提示（完整展开补救推导并剖析本次扣分的根因与防错法则）；满分可填空"}',
  ].join('\n');

  const baseContext = [
    `【题目】${question.title}（满分 ${question.maxScore} 分）`,
    `【题干】${segmentsToPromptText(question.promptSegments)} ${question.promptFormulaTex ? `$$${question.promptFormulaTex}$$` : ''}`,
    `【标准采分点】\n${rubricLines}`,
    `【参考完整解答】${segmentsToPromptText(question.solutionSegments)} ${question.solutionFormulaTex ? `$$${question.solutionFormulaTex}$$` : ''}`,
    payload.textAnswer?.trim()
      ? `【我输入的文字/公式作答】\n${payload.textAnswer.trim()}`
      : '【我的作答】见下方手写照片，请先识别手写步骤再逐项打分。',
    '请严格只输出 JSON 对象。',
  ].join('\n');

  const userContent: string | ChatContentPart[] = hasImage
    ? [
        { type: 'text', text: baseContext },
        { type: 'image_url', image_url: { url: payload.imageDataUrl! } },
      ]
    : baseContext;

  const raw = hasImage
    ? await callVisionCompletion(
        config,
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
        { maxTokens: 1500, temperature: 0.15, signal },
      )
    : await callChatCompletion(
        config,
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
        { maxTokens: 1400, temperature: 0.15, signal },
      );

  const parsed = parseLooseJsonObject(raw);
  const rawReviews = Array.isArray(parsed.stepReviews) ? parsed.stepReviews : [];
  const stepReviews: WrittenStepReview[] = question.rubric.map((step, idx) => {
    const found = rawReviews[idx] as Record<string, unknown> | undefined;
    const earnedRaw =
      typeof found?.earned === 'number' && Number.isFinite(found.earned)
        ? Math.round(found.earned)
        : 0;
    const earned = Math.max(0, Math.min(step.points, earnedRaw));
    const comment =
      typeof found?.comment === 'string' && found.comment.trim()
        ? found.comment.trim()
        : earned === step.points
          ? '本步推导准确，拿到满分。'
          : '本步有欠缺或推导不完整，建议对照标准采分点检查。';
    return {
      title: typeof found?.title === 'string' && found.title.trim() ? found.title.trim() : step.title,
      earned,
      maxPoints: step.points,
      comment,
    };
  });

  const sumScore = stepReviews.reduce((acc, s) => acc + s.earned, 0);
  const rawScore =
    typeof parsed.score === 'number' && Number.isFinite(parsed.score)
      ? Math.max(0, Math.min(question.maxScore, Math.round(parsed.score)))
      : sumScore;
  const score = rawReviews.length > 0 ? Math.min(question.maxScore, sumScore) : rawScore;

  const verdict: 'correct' | 'partial' | 'wrong' =
    score >= question.maxScore ? 'correct' : score > 0 ? 'partial' : 'wrong';

  const recognizedText =
    typeof parsed.recognizedText === 'string' && parsed.recognizedText.trim()
      ? parsed.recognizedText.trim()
      : undefined;
  const feedback =
    typeof parsed.feedback === 'string' && parsed.feedback.trim()
      ? parsed.feedback.trim()
      : verdict === 'correct'
        ? '步骤清晰严谨，关键采分点全部拿下！'
        : '已完成逐步骤批改，请重点查看扣分步骤的解析。';
  const suggestion =
    typeof parsed.suggestion === 'string' && parsed.suggestion.trim()
      ? parsed.suggestion.trim()
      : undefined;

  const t1 = typeof parsed.tier1Idea === 'string' ? parsed.tier1Idea.trim() : '';
  const t2 = typeof parsed.tier2KeySteps === 'string' ? parsed.tier2KeySteps.trim() : '';
  const t3 = typeof parsed.tier3FullAndCause === 'string' ? parsed.tier3FullAndCause.trim() : '';
  const threeTierGuidance: ThreeTierHint | undefined =
    verdict !== 'correct' && (t1 || t2 || t3)
      ? {
          tier1Idea: t1 || suggestion || '先对照扣分步骤，定位卡壳或漏条件的关键节点。',
          tier2KeySteps: t2 || feedback,
          tier3FullAndCause: t3 || feedback,
        }
      : undefined;

  return {
    score,
    maxScore: question.maxScore,
    verdict,
    recognizedText,
    stepReviews,
    feedback,
    suggestion,
    threeTierGuidance,
  };
}

/**
 * Multi-turn follow-up Q&A for any Practice Arena question.
 */
export async function askPracticeFollowUp(
  config: AiConfig,
  question: PracticeQuestion,
  history: readonly AiChatTurn[],
  userQuestion: string,
  signal?: AbortSignal,
): Promise<string> {
  const systemPrompt = [
    '你是「CalcCraft 高数刷题练兵场」的 1 对 1 高等数学助教，用第二人称「你」承接当前习题的批改与追问上下文，讲透推导逻辑、易错边界与直觉。',
    '要求：直接输出自然语言回复（不要输出 JSON），所有数学公式用 $...$（行内）或 $$...$$（独立行）包裹。',
    `【题目】${question.title}（${question.section} ${question.sectionTitle}）`,
    `【题干】${segmentsToPromptText(question.promptSegments)} ${question.promptFormulaTex ? `$$${question.promptFormulaTex}$$` : ''}`,
    `【参考解析】${segmentsToPromptText(question.solutionSegments)} ${question.solutionFormulaTex ? `$$${question.solutionFormulaTex}$$` : ''}`,
  ].join('\n');

  const recentHistory = history.slice(-MAX_CONTEXT_TURNS);
  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...recentHistory.map((turn) => ({ role: turn.role, content: turn.content })),
    { role: 'user', content: userQuestion.trim() },
  ];

  const raw = await callChatCompletion(config, messages, {
    maxTokens: 950,
    temperature: 0.3,
    signal,
  });

  return raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}
