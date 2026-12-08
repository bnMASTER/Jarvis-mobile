import { createStore } from './store';
import type { HardwareProfile } from './hardware';
import type { JarvisStatus } from '../theme';
import type { LoadAttempt } from './db/repos';

export type LoadedModelInfo = {
  id: string;
  name: string;
  nCtx: number;
  gpu: boolean;
  gpuReason: string;
  devices: string[];
  loadMs: number;
  tokensPerSec?: number;
};

export type PendingConfirmation = {
  id: string;
  title: string;
  description: string;
  confirmLabel: string;
  resolve: (ok: boolean) => void;
};

export const appStore = createStore<{
  booted: boolean;
  status: JarvisStatus;
  statusDetail: string;
  /** 0..1 — mikrofon veya hoparlör ses seviyesi (çekirdek animasyonu için) */
  level: number;
  hardware: HardwareProfile | null;
  loadAttempts: LoadAttempt[];
  loadedModel: LoadedModelInfo | null;
  loadProgress: number;
  lastError: string | null;
  crashNotice: string | null;
  confirmation: PendingConfirmation | null;
  toast: { id: number; text: string; tone: 'info' | 'error' | 'success' } | null;
}>({
  booted: false,
  status: 'booting',
  statusDetail: '',
  level: 0,
  hardware: null,
  loadAttempts: [],
  loadedModel: null,
  loadProgress: 0,
  lastError: null,
  crashNotice: null,
  confirmation: null,
  toast: null,
});

export function setStatus(status: JarvisStatus, statusDetail = '') {
  appStore.set({ status, statusDetail });
}

/** Çekirdek; çalışan bir işlem yoksa model durumuna göre "hazır" ya da "model bekleniyor" gösterir. */
export function setIdleStatus() {
  const { loadedModel } = appStore.get();
  appStore.set({ status: loadedModel ? 'ready' : 'no-model', statusDetail: '', level: 0 });
}

let toastCounter = 0;
export function showToast(text: string, tone: 'info' | 'error' | 'success' = 'info') {
  toastCounter += 1;
  const id = toastCounter;
  appStore.set({ toast: { id, text, tone } });
  setTimeout(() => {
    if (appStore.get().toast?.id === id) appStore.set({ toast: null });
  }, 4200);
}

/** Kullanıcıdan açık onay ister (hassas işlemler için). */
export function requestConfirmation(title: string, description: string, confirmLabel = 'Onayla'): Promise<boolean> {
  return new Promise((resolve) => {
    const prev = appStore.get().confirmation;
    if (prev) prev.resolve(false);
    appStore.set({
      confirmation: {
        id: `${Date.now()}`,
        title,
        description,
        confirmLabel,
        resolve: (ok) => {
          appStore.set({ confirmation: null });
          resolve(ok);
        },
      },
    });
  });
}
