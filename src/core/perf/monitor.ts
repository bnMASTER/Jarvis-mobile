import { AppState, type AppStateStatus, type NativeEventSubscription } from 'react-native';
import { appStore, showToast } from '../appState';
import { isGenerating, isModelLoaded, unloadModel } from '../llm/engine';
import { quickVitals } from '../hardware';
import { releaseWhisper } from '../voice/stt';
import { releaseTts, stopSpeaking } from '../voice/tts';
import { smallerLlmThan } from '../models/recommender';

/**
 * Performans ve güvenilirlik izleyicisi:
 * - Sistem bellek uyarısında boşta duran ses motorlarını, gerekirse modeli bellekten çıkarır
 * - Uygulama arka plana geçince seslendirmeyi durdurur, ses tanıma modelini serbest bırakır
 * - Uygulama açıkken düşük sıklıkta (45 sn) sıcaklık/bellek durumunu kontrol eder
 */
let subs: NativeEventSubscription[] = [];
let timer: ReturnType<typeof setInterval> | null = null;

export function startMonitor() {
  stopMonitor();
  subs.push(
    AppState.addEventListener('memoryWarning', () => {
      void handleMemoryPressure();
    }),
  );
  subs.push(
    AppState.addEventListener('change', (s: AppStateStatus) => {
      if (s === 'background') {
        void stopSpeaking();
        void releaseWhisper();
        pausePolling();
      } else if (s === 'active') {
        resumePolling();
      }
    }),
  );
  resumePolling();
}

function resumePolling() {
  if (timer) return;
  timer = setInterval(() => {
    if (!isModelLoaded()) return;
    const v = quickVitals();
    if (v.lowMemory && !isGenerating()) void handleMemoryPressure();
  }, 45000);
}

function pausePolling() {
  if (timer) clearInterval(timer);
  timer = null;
}

export function stopMonitor() {
  subs.forEach((s) => s.remove());
  subs = [];
  pausePolling();
}

async function handleMemoryPressure() {
  await releaseWhisper();
  await releaseTts();
  if (isModelLoaded() && !isGenerating()) {
    const lm = appStore.get().loadedModel;
    await unloadModel();
    const smaller = lm ? smallerLlmThan(lm.id) : undefined;
    showToast(
      `Bellek azaldığı için yapay zekâ modeli bellekten çıkarıldı.${smaller ? ` Sorun sürerse ${smaller.name} modelini deneyin.` : ''}`,
      'error',
    );
  }
}
