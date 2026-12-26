import { useCallback, useEffect, useState } from 'react';
import {
  AI_PROVIDER_PRESETS,
  AI_STORAGE_KEY,
  isAiConfigReady,
  isVisionConfigReady,
  type AiConfig,
  type AiProviderPresetId,
} from '../types/ai';

function createDefaultAiConfig(): AiConfig {
  const first = AI_PROVIDER_PRESETS[0];
  return {
    presetId: first.id,
    baseUrl: first.baseUrl,
    apiKey: '',
    model: first.defaultModel,
    visionModel: first.defaultVisionModel ?? '',
    visionBaseUrl: '',
    visionApiKey: '',
  };
}

function loadAiConfig(): AiConfig {
  const defaults = createDefaultAiConfig();
  if (typeof window === 'undefined') {
    return defaults;
  }

  try {
    const raw = window.localStorage.getItem(AI_STORAGE_KEY);
    if (!raw) {
      return defaults;
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return defaults;
    }

    const validPreset = AI_PROVIDER_PRESETS.some(
      (p) => p.id === parsed.presetId,
    );
    const presetId: AiProviderPresetId = validPreset
      ? (parsed.presetId as AiProviderPresetId)
      : defaults.presetId;

    return {
      presetId,
      baseUrl:
        typeof parsed.baseUrl === 'string' ? parsed.baseUrl : defaults.baseUrl,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: typeof parsed.model === 'string' ? parsed.model : defaults.model,
      visionModel:
        typeof parsed.visionModel === 'string' ? parsed.visionModel : '',
      visionBaseUrl:
        typeof parsed.visionBaseUrl === 'string' ? parsed.visionBaseUrl : '',
      visionApiKey:
        typeof parsed.visionApiKey === 'string' ? parsed.visionApiKey : '',
    };
  } catch {
    return defaults;
  }
}

export function useAiConfig() {
  const [config, setConfig] = useState<AiConfig>(loadAiConfig);

  useEffect(() => {
    try {
      window.localStorage.setItem(AI_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore storage errors
    }
  }, [config]);

  const updateConfig = useCallback((next: AiConfig) => {
    setConfig({
      presetId: next.presetId,
      baseUrl: next.baseUrl.trim(),
      apiKey: next.apiKey.trim(),
      model: next.model.trim(),
      visionModel: (next.visionModel ?? '').trim(),
      visionBaseUrl: (next.visionBaseUrl ?? '').trim(),
      visionApiKey: (next.visionApiKey ?? '').trim(),
    });
  }, []);

  const clearConfig = useCallback(() => {
    setConfig(createDefaultAiConfig());
  }, []);

  return {
    config,
    isConfigured: isAiConfigReady(config),
    isVisionConfigured: isVisionConfigReady(config),
    updateConfig,
    clearConfig,
  };
}
