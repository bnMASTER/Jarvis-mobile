import { createStore } from './store';
import { getAllSettings, setSetting } from './db/repos';
import { DEFAULT_TTS_ID } from './models/catalog';

export type AppSettings = {
  /** Kullanıcının adı (hitap için, isteğe bağlı) */
  userName: string;
  activeLlmId: string | null;
  sttModelId: string | null;
  ttsVoiceId: string;
  /** 'auto' ya da token sayısı */
  contextSize: 'auto' | number;
  gpuMode: 'auto' | 'off';
  maxResponseTokens: number;
  temperature: number;
  /** Yanıtları otomatik seslendir */
  autoSpeak: boolean;
  ttsSpeed: number;
  /** Konuşmaları cihazda sakla */
  saveConversations: boolean;
  /** İlgili hafıza kayıtlarını bağlama ekle */
  useMemory: boolean;
  /** Tüm araç işlemleri için onay iste (hassas işlemler her zaman onaylanır) */
  confirmAllTools: boolean;
  /** Yalnızca Wi-Fi ile indir */
  wifiOnlyDownloads: boolean;
  onboardingDone: boolean;
};

export const DEFAULT_SETTINGS: AppSettings = {
  userName: '',
  activeLlmId: null,
  sttModelId: null,
  ttsVoiceId: DEFAULT_TTS_ID,
  contextSize: 'auto',
  gpuMode: 'auto',
  maxResponseTokens: 512,
  temperature: 0.7,
  autoSpeak: true,
  ttsSpeed: 1.0,
  saveConversations: true,
  useMemory: true,
  confirmAllTools: false,
  wifiOnlyDownloads: false,
  onboardingDone: false,
};

export const settingsStore = createStore<AppSettings>({ ...DEFAULT_SETTINGS });

export async function loadSettings(): Promise<AppSettings> {
  const stored = await getAllSettings();
  const merged = { ...DEFAULT_SETTINGS } as AppSettings;
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof AppSettings)[]) {
    if (key in stored) (merged as Record<string, unknown>)[key] = stored[key];
  }
  settingsStore.set(merged);
  return merged;
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<void> {
  settingsStore.set(patch);
  for (const [k, v] of Object.entries(patch)) {
    await setSetting(k, v);
  }
}
