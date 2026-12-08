import { requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import type { WhisperContext } from 'whisper.rn/index';
import { appStore, setIdleStatus, setStatus } from '../appState';
import { toTurkishError, UserFacingError } from '../errors';
import { installedPath } from '../models/downloads';
import { settingsStore } from '../settings';
import { stopSpeaking } from './tts';

/**
 * Çevrimdışı Türkçe ses tanıma.
 * Mikrofon: sherpa-onnx PCM canlı akışı (16 kHz, mono, native yeniden örnekleme)
 * Tanıma: whisper.rn (whisper.cpp), dil sabit 'tr'.
 */

const SAMPLE_RATE = 16000;
const MAX_SECONDS = 45;

type PcmHandle = {
  start: () => Promise<void>;
  stop: () => Promise<void>;
  onData: (cb: (samples: Float32Array, sampleRate: number) => void) => () => void;
  onError: (cb: (message: string) => void) => () => void;
};

let whisper: WhisperContext | null = null;
let whisperModelId: string | null = null;
let stream: PcmHandle | null = null;
let unsubData: (() => void) | null = null;
let unsubErr: (() => void) | null = null;
let chunks: Float32Array[] = [];
let totalSamples = 0;
let peakRms = 0;
let recording = false;
let autoStopTimer: ReturnType<typeof setTimeout> | null = null;
let onAutoStop: (() => void) | null = null;
let transcribeStop: (() => Promise<void>) | null = null;

export function isRecording() {
  return recording;
}

export async function ensureWhisper(): Promise<WhisperContext> {
  const id = settingsStore.get().sttModelId;
  const path = id ? installedPath(id) : null;
  if (!id || !path) throw new UserFacingError('Ses tanıma modeli indirilmemiş. Model Yönetimi ekranından indirin.');
  if (whisper && whisperModelId === id) return whisper;
  if (whisper) {
    await whisper.release().catch(() => undefined);
    whisper = null;
  }
  const { initWhisper } = await import('whisper.rn/index');
  whisper = await initWhisper({ filePath: path, useGpu: true, useCoreMLIos: false });
  whisperModelId = id;
  return whisper;
}

export async function releaseWhisper() {
  if (whisper) await whisper.release().catch(() => undefined);
  whisper = null;
  whisperModelId = null;
}

/** Kaydı başlatır. onMaxDuration: süre sınırına ulaşınca çağrılır. */
export async function startRecording(onMaxDuration?: () => void): Promise<void> {
  if (recording) return;
  await stopSpeaking(); // seslendirme ile mikrofon çakışmasın
  const perm = await requestRecordingPermissionsAsync();
  if (!perm.granted) {
    throw new UserFacingError(
      'Mikrofon izni verilmedi. Sesli komut için telefon Ayarlar > Uygulamalar > JARVIS > İzinler bölümünden mikrofonu açın.',
    );
  }
  await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });

  const { createPcmLiveStream } = await import('react-native-sherpa-onnx/audio');
  stream = createPcmLiveStream({ sampleRate: SAMPLE_RATE, channelCount: 1 });
  chunks = [];
  totalSamples = 0;
  peakRms = 0;
  onAutoStop = onMaxDuration ?? null;

  unsubData = stream.onData((samples, sr) => {
    const data = sr === SAMPLE_RATE ? samples : resample(samples, sr, SAMPLE_RATE);
    chunks.push(data);
    totalSamples += data.length;
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
    const rms = Math.sqrt(sum / Math.max(1, data.length));
    peakRms = Math.max(peakRms, rms);
    appStore.set({ level: Math.min(1, rms * 9) });
  });
  unsubErr = stream.onError((m) => {
    appStore.set({ lastError: `Mikrofon hatası: ${m}` });
  });

  try {
    await stream.start();
  } catch (e) {
    cleanupStream();
    throw new UserFacingError(toTurkishError(e, 'Mikrofon başlatılamadı.'));
  }
  recording = true;
  setStatus('listening');
  autoStopTimer = setTimeout(() => {
    onAutoStop?.();
  }, MAX_SECONDS * 1000);
}

function cleanupStream() {
  unsubData?.();
  unsubErr?.();
  unsubData = null;
  unsubErr = null;
  stream = null;
  if (autoStopTimer) clearTimeout(autoStopTimer);
  autoStopTimer = null;
}

async function stopStream() {
  const s = stream;
  recording = false;
  if (s) await s.stop().catch(() => undefined);
  cleanupStream();
  await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
  appStore.set({ level: 0 });
}

/** Kaydı iptal eder (metne çevirmeden). */
export async function cancelRecording() {
  await stopStream();
  chunks = [];
  if (transcribeStop) await transcribeStop().catch(() => undefined);
  setIdleStatus();
}

/** Kaydı durdurur ve Türkçe metne çevirir. Boş dönerse ses algılanmamıştır. */
export async function stopAndTranscribe(): Promise<string> {
  await stopStream();
  const seconds = totalSamples / SAMPLE_RATE;
  if (seconds < 0.4 || peakRms < 0.008) {
    chunks = [];
    setIdleStatus();
    throw new UserFacingError('Ses algılanmadı. Mikrofona daha yakın ve net konuşmayı deneyin.');
  }
  setStatus('transcribing');
  try {
    const pcm16 = toPcm16(chunks, totalSamples);
    chunks = [];
    const ctx = await ensureWhisper();
    const cores = appStore.get().hardware?.cpuCores ?? 4;
    const { stop, promise } = ctx.transcribeData(pcm16, {
      language: 'tr',
      translate: false,
      maxThreads: cores >= 8 ? 4 : 2,
      temperature: 0,
      prompt: 'Merhaba JARVIS. Bugün hava nasıl? Yarın saat dokuzda toplantım var.',
    });
    transcribeStop = stop;
    const res = await promise;
    transcribeStop = null;
    const text = cleanTranscript(res.result ?? '');
    setIdleStatus();
    if (!text) throw new UserFacingError('Konuşma anlaşılamadı. Lütfen tekrar deneyin.');
    return text;
  } catch (e) {
    setIdleStatus();
    if (e instanceof UserFacingError) throw e;
    throw new UserFacingError(toTurkishError(e, 'Ses metne çevrilemedi.'));
  }
}

function cleanTranscript(t: string): string {
  return t
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ') // [Müzik], (alkış) gibi etiketler
    .replace(/\s+/g, ' ')
    .trim();
}

function toPcm16(parts: Float32Array[], total: number): ArrayBuffer {
  const buf = new ArrayBuffer(total * 2);
  const view = new DataView(buf);
  let o = 0;
  for (const p of parts) {
    for (let i = 0; i < p.length; i++) {
      const s = Math.max(-1, Math.min(1, p[i]));
      view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return buf;
}

/** Doğrusal yeniden örnekleme (native taraf istenen hızı veremezse yedek). */
function resample(input: Float32Array, from: number, to: number): Float32Array {
  if (from === to || from <= 0) return input;
  const ratio = from / to;
  const outLen = Math.floor(input.length / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, input.length - 1);
    const frac = pos - i0;
    out[i] = input[i0] * (1 - frac) + input[i1] * frac;
  }
  return out;
}
