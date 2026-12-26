export type AiProviderPresetId =
  | 'deepseek'
  | 'siliconflow'
  | 'dashscope'
  | 'gemini'
  | 'openai'
  | 'openrouter'
  | 'ollama'
  | 'custom';

export interface AiProviderPreset {
  id: AiProviderPresetId;
  name: string;
  baseUrl: string;
  defaultModel: string;
  /** Default vision-capable model sharing the same provider API key/baseUrl when supported. */
  defaultVisionModel?: string;
  visionNote?: string;
  keyOptional?: boolean;
  note: string;
}

export interface AiConfig {
  presetId: AiProviderPresetId;
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Dedicated vision model for handwritten math photo recognition & grading (local-only). */
  visionModel?: string;
  /** Optional override baseUrl when main provider (e.g. DeepSeek) has no vision endpoint. */
  visionBaseUrl?: string;
  /** Optional override API key when using a separate vision provider (local-only, never synced). */
  visionApiKey?: string;
}

export interface EffectiveVisionConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  keyOptional: boolean;
  isInherited: boolean;
}

export type AiJudgeVerdict = 'correct' | 'partial' | 'wrong' | 'question';

export interface AiJudgeResult {
  verdict: AiJudgeVerdict;
  feedback: string;
  answerToQuestion?: string;
  suggestion?: string;
}

export interface AiChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export const AI_STORAGE_KEY = 'calccraft_ai_config_v1';

export const AI_PROVIDER_PRESETS: readonly AiProviderPreset[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    defaultVisionModel: '',
    visionNote: 'DeepSeek 官方暂不支持识图；如需拍照批改，可在下方单独填写阿里百炼/硅基流动/Gemini 识图端点',
    note: '性价比高、中文数学推导稳定，官方支持浏览器直连',
  },
  {
    id: 'siliconflow',
    name: '硅基流动',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-72B-Instruct',
    defaultVisionModel: 'Qwen/Qwen2.5-VL-72B-Instruct',
    visionNote: '复用同一 Key，默认调用 Qwen2.5-VL-72B 识图批改手写公式',
    note: '国内直连低延迟，支持 Qwen / DeepSeek 等多模型',
  },
  {
    id: 'dashscope',
    name: '阿里百炼',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    defaultVisionModel: 'qwen-vl-max',
    visionNote: '复用同一百炼 Key，默认调用 qwen-vl-max 识别手写推导与数学符号',
    note: '通义千问 OpenAI 兼容端点',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    defaultVisionModel: 'gemini-2.5-flash',
    visionNote: '原生多模态模型，直接复用主模型即可高质量识别手写微积分公式',
    note: 'Gemini 官方 OpenAI 兼容端点，响应快且数学强',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    defaultVisionModel: 'gpt-4o-mini',
    visionNote: '原生支持图像输入，可直接复用 gpt-4o-mini / gpt-4o',
    note: 'OpenAI 官方接口',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-2.5-flash',
    defaultVisionModel: 'google/gemini-2.5-flash',
    visionNote: '聚合多模态模型，默认复用 google/gemini-2.5-flash',
    note: '聚合多家模型接口，原生支持浏览器 CORS',
  },
  {
    id: 'ollama',
    name: '本地 Ollama',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5:7b',
    defaultVisionModel: 'qwen2.5vl:7b',
    visionNote: '本地运行需提前 pull 视觉模型（如 qwen2.5vl:7b）',
    keyOptional: true,
    note: '完全本地运行无需 Key（需开启 OLLAMA_ORIGINS="*"）',
  },
  {
    id: 'custom',
    name: '自定义兼容',
    baseUrl: '',
    defaultModel: '',
    defaultVisionModel: '',
    visionNote: '填写支持 OpenAI image_url 多模态输入的模型名',
    note: '任意 OpenAI Chat Completions 兼容接口',
  },
] as const;

export function getPresetById(id: AiProviderPresetId): AiProviderPreset {
  return (
    AI_PROVIDER_PRESETS.find((p) => p.id === id) ?? AI_PROVIDER_PRESETS[0]
  );
}

export function isAiConfigReady(config: AiConfig): boolean {
  const preset = getPresetById(config.presetId);
  const hasUrl = config.baseUrl.trim().length > 0;
  const hasModel = config.model.trim().length > 0;
  const hasKey = preset.keyOptional || config.apiKey.trim().length > 0;
  return hasUrl && hasModel && hasKey;
}

export function getEffectiveVisionConfig(config: AiConfig): EffectiveVisionConfig {
  const preset = getPresetById(config.presetId);
  const customUrl = (config.visionBaseUrl ?? '').trim();
  const customKey = (config.visionApiKey ?? '').trim();
  const explicitModel = (config.visionModel ?? '').trim();
  const defaultVisionModel = (preset.defaultVisionModel ?? '').trim();
  const model = explicitModel || defaultVisionModel;
  const isInherited = !customUrl && !customKey;

  return {
    baseUrl: customUrl || config.baseUrl.trim(),
    apiKey: customKey || config.apiKey.trim(),
    model,
    keyOptional: isInherited && Boolean(preset.keyOptional),
    isInherited,
  };
}

export function isVisionConfigReady(config: AiConfig): boolean {
  const eff = getEffectiveVisionConfig(config);
  const hasUrl = eff.baseUrl.length > 0;
  const hasModel = eff.model.length > 0;
  const hasKey = eff.keyOptional || eff.apiKey.length > 0;
  return hasUrl && hasModel && hasKey;
}
