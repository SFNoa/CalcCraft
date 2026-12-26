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
  keyOptional?: boolean;
  note: string;
}

export interface AiConfig {
  presetId: AiProviderPresetId;
  baseUrl: string;
  apiKey: string;
  model: string;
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
    note: '性价比高、中文数学推导稳定，官方支持浏览器直连',
  },
  {
    id: 'siliconflow',
    name: '硅基流动',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-72B-Instruct',
    note: '国内直连低延迟，支持 Qwen / DeepSeek 等多模型',
  },
  {
    id: 'dashscope',
    name: '阿里百炼',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    note: '通义千问 OpenAI 兼容端点',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    note: 'Gemini 官方 OpenAI 兼容端点，响应快且数学强',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    note: 'OpenAI 官方接口',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-2.5-flash',
    note: '聚合多家模型接口，原生支持浏览器 CORS',
  },
  {
    id: 'ollama',
    name: '本地 Ollama',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5:7b',
    keyOptional: true,
    note: '完全本地运行无需 Key（需开启 OLLAMA_ORIGINS="*"）',
  },
  {
    id: 'custom',
    name: '自定义兼容',
    baseUrl: '',
    defaultModel: '',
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
