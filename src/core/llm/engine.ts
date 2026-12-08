import { Platform } from 'react-native';
import type { LlamaContext, RNLlamaOAICompatibleMessage, ToolCall } from 'llama.rn';
import { appStore, setIdleStatus, setStatus } from '../appState';
import { finishLoadAttempt, listLoadAttempts, recordSpeed, startLoadAttempt } from '../db/repos';
import { toTurkishError, UserFacingError } from '../errors';
import { getEntry, GB } from '../models/catalog';
import { installedPath } from '../models/downloads';
import { defaultContextLength } from '../models/recommender';
import { settingsStore } from '../settings';
import { quickVitals } from '../hardware';
import { cleanModelOutput } from './text';

export type ChatMessage = RNLlamaOAICompatibleMessage & {
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  name?: string;
};

export type CompletionOutput = {
  content: string;
  toolCalls: ToolCall[];
  tokensPerSec: number;
  interrupted: boolean;
  contextFull: boolean;
};

let ctx: LlamaContext | null = null;
let loadingPromise: Promise<void> | null = null;
let generating = false;
let baseThreads = 4;

export function isModelLoaded() {
  return ctx != null;
}

export function isGenerating() {
  return generating;
}

function pickThreads(cores: number): number {
  // big.LITTLE işlemcilerde tüm çekirdekleri kullanmak genelde yavaşlatır.
  if (cores >= 8) return 4;
  if (cores >= 6) return 4;
  if (cores >= 4) return 2;
  return 1;
}

/** Cihaz ısınırsa / güç tasarrufu açıksa iş parçacığı sayısını azalt. */
function throttledThreads(): { threads: number; blocked: string | null; note: string | null } {
  const v = quickVitals();
  if (v.thermalStatus >= 4) {
    return { threads: 1, blocked: 'Cihaz çok ısındı. Yapay zekâ işlemleri cihaz soğuyana kadar durduruldu.', note: null };
  }
  if (v.thermalStatus >= 2 || v.powerSaveMode) {
    return {
      threads: Math.max(1, Math.floor(baseThreads / 2)),
      blocked: null,
      note: v.powerSaveMode ? 'Güç tasarrufu modu: yanıt hızı düşürüldü.' : 'Cihaz ısındı: yanıt hızı düşürüldü.',
    };
  }
  return { threads: baseThreads, blocked: null, note: null };
}

export async function unloadModel(): Promise<void> {
  if (generating) await stopGeneration();
  const c = ctx;
  ctx = null;
  appStore.set({ loadedModel: null });
  if (c) {
    try {
      await c.release();
    } catch {
      // zaten serbest bırakılmış
    }
  }
  setIdleStatus();
}

export async function loadModel(modelId: string): Promise<void> {
  if (loadingPromise) await loadingPromise.catch(() => undefined);
  if (appStore.get().loadedModel?.id === modelId && ctx) return;
  loadingPromise = doLoad(modelId);
  try {
    await loadingPromise;
  } finally {
    loadingPromise = null;
  }
}

async function doLoad(modelId: string) {
  const entry = getEntry(modelId);
  const path = installedPath(modelId);
  if (!entry || !path) throw new UserFacingError('Model cihazda bulunamadı. Önce Model Yönetimi ekranından indirin.');

  await unloadModel();
  const hw = appStore.get().hardware;
  const s = settingsStore.get();
  const totalRam = hw?.totalRamBytes ?? 4 * GB;
  const nCtx = s.contextSize === 'auto' ? defaultContextLength(totalRam) : s.contextSize;
  baseThreads = pickThreads(hw?.cpuCores ?? 4);

  // GPU: iOS'ta Metal; Android'de yalnızca OpenCL destekli GPU bulunursa.
  let gpuLayers = 0;
  if (s.gpuMode === 'auto') {
    if (Platform.OS === 'ios') gpuLayers = hw?.isPhysicalDevice === false ? 0 : 99;
    else if (hw?.accelerators.some((a) => a.type.toLowerCase().includes('gpu'))) gpuLayers = 99;
  }

  setStatus('loading-model', entry.name);
  appStore.set({ loadProgress: 0, lastError: null });

  const tryInit = async (layers: number) => {
    const { initLlama } = await import('llama.rn');
    const attemptId = await startLoadAttempt(modelId, nCtx, layers);
    const t0 = Date.now();
    try {
      const c = await initLlama(
        {
          model: path,
          n_ctx: nCtx,
          n_batch: 512,
          n_ubatch: 256,
          n_parallel: 1,
          n_threads: baseThreads,
          n_gpu_layers: layers,
          use_mlock: false,
          use_mmap: true,
          flash_attn_type: layers > 0 ? 'auto' : 'off',
          ctx_shift: false,
          state_cache_budget_mb: totalRam < 6 * GB ? 32 : 96,
        },
        (p) => appStore.set({ loadProgress: p }),
      );
      const ms = Date.now() - t0;
      await finishLoadAttempt(attemptId, 'ok', null, ms);
      return { c, ms };
    } catch (e) {
      await finishLoadAttempt(attemptId, 'failed', e instanceof Error ? e.message : String(e), Date.now() - t0);
      throw e;
    }
  };

  try {
    let result: { c: LlamaContext; ms: number };
    try {
      result = await tryInit(gpuLayers);
    } catch (e) {
      if (gpuLayers === 0) throw e;
      // GPU ile yüklenemediyse CPU ile tekrar dene.
      result = await tryInit(0);
    }
    ctx = result.c;
    appStore.set({
      loadedModel: {
        id: modelId,
        name: entry.name,
        nCtx,
        gpu: result.c.gpu,
        gpuReason: result.c.reasonNoGPU,
        devices: result.c.devices ?? [],
        loadMs: result.ms,
      },
      loadAttempts: await listLoadAttempts(),
    });
    setIdleStatus();
  } catch (e) {
    const msg = toTurkishError(e, 'Model yüklenemedi.');
    appStore.set({ lastError: msg, loadAttempts: await listLoadAttempts() });
    setStatus('error', msg);
    throw new UserFacingError(msg);
  }
}

export async function stopGeneration(): Promise<void> {
  if (ctx && generating) {
    try {
      await ctx.stopCompletion();
    } catch {
      // yok sayılır
    }
  }
}

/**
 * Akışlı (token token) yanıt üretir. onText her güncellemede "temizlenmiş" metni verir
 * (düşünme blokları ve araç çağrısı etiketleri kullanıcıya gösterilmez).
 */
export async function complete(
  messages: ChatMessage[],
  opts: { tools?: object[]; onText?: (text: string) => void; maxTokens?: number },
): Promise<CompletionOutput> {
  if (!ctx) throw new UserFacingError('Yapay zekâ modeli yüklü değil.');
  if (generating) throw new UserFacingError('Önceki yanıt hâlâ üretiliyor.');
  const th = throttledThreads();
  if (th.blocked) throw new UserFacingError(th.blocked);

  const s = settingsStore.get();
  generating = true;
  let raw = '';
  try {
    const res = await ctx.completion(
      {
        messages: messages as RNLlamaOAICompatibleMessage[],
        jinja: true,
        tools: opts.tools && opts.tools.length ? opts.tools : undefined,
        tool_choice: opts.tools && opts.tools.length ? 'auto' : undefined,
        enable_thinking: false,
        reasoning_format: 'auto',
        chat_template_kwargs: { enable_thinking: false },
        n_predict: opts.maxTokens ?? s.maxResponseTokens,
        n_threads: th.threads,
        temperature: s.temperature,
        top_p: 0.8,
        top_k: 20,
        min_p: 0,
        penalty_repeat: 1.05,
        penalty_last_n: 128,
        stop: ['<|im_end|>', '<|endoftext|>'],
      },
      (data) => {
        if (typeof data.content === 'string') raw = data.content;
        else raw += data.token;
        opts.onText?.(cleanModelOutput(raw));
      },
    );
    const tps = res.timings?.predicted_per_second ?? 0;
    const lm = appStore.get().loadedModel;
    if (lm && tps > 0) {
      appStore.set({ loadedModel: { ...lm, tokensPerSec: tps } });
      recordSpeed(lm.id, tps).catch(() => undefined);
    }
    return {
      content: cleanModelOutput(res.content ?? res.text ?? raw),
      toolCalls: res.tool_calls ?? [],
      tokensPerSec: tps,
      interrupted: !!res.interrupted,
      contextFull: !!res.context_full,
    };
  } finally {
    generating = false;
  }
}

/** Kaba token tahmini (Türkçe için ~3.2 karakter/token). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3.2);
}

export function currentContextSize(): number {
  return appStore.get().loadedModel?.nCtx ?? 2048;
}
