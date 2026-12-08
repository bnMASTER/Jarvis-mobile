import { CachesDirectoryPath, exists, unlink } from '@dr.pogodin/react-native-fs';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import type { TtsEngine } from 'react-native-sherpa-onnx/tts';
import { appStore, setIdleStatus, setStatus } from '../appState';
import { toTurkishError, UserFacingError } from '../errors';
import { installedPath } from '../models/downloads';
import { settingsStore } from '../settings';
import { splitSentences, textForSpeech } from '../llm/text';

/**
 * Yerel Türkçe seslendirme: Piper (VITS) sesi + sherpa-onnx motoru, oynatma expo-audio ile.
 * Cümle cümle üretilir; bir cümle çalarken sonraki hazırlanır. Her an durdurulabilir.
 */

let engine: TtsEngine | null = null;
let engineVoiceId: string | null = null;
let session = 0; // her stop() çağrısında artar; eski işler kendini iptal eder
let queue: string[] = [];
let streamBuffer = '';
let running = false;
let currentPlayer: AudioPlayer | null = null;
let levelTimer: ReturnType<typeof setInterval> | null = null;
let fileCounter = 0;

export function isSpeaking() {
  return running;
}

async function ensureEngine(): Promise<TtsEngine> {
  const voiceId = settingsStore.get().ttsVoiceId;
  const path = installedPath(voiceId);
  if (!path) throw new UserFacingError('Türkçe ses modeli indirilmemiş. Model Yönetimi ekranından indirin.');
  if (engine && engineVoiceId === voiceId) return engine;
  if (engine) await engine.destroy().catch(() => undefined);
  const { createTTS } = await import('react-native-sherpa-onnx/tts');
  engine = await createTTS({ modelPath: { type: 'file', path }, modelType: 'vits', numThreads: 2 });
  engineVoiceId = voiceId;
  return engine;
}

export async function releaseTts() {
  await stopSpeaking();
  if (engine) await engine.destroy().catch(() => undefined);
  engine = null;
  engineVoiceId = null;
}

export function ttsAvailable(): boolean {
  return !!installedPath(settingsStore.get().ttsVoiceId);
}

/** Tam bir metni seslendirir. */
export function speak(text: string) {
  const clean = textForSpeech(text);
  if (!clean) return;
  const { sentences, rest } = splitSentences(clean + ' ');
  queue.push(...sentences, ...(rest.trim() ? [rest.trim()] : []));
  void run();
}

/** Akış hâlindeki yanıtı parça parça besler; tamamlanan cümleler hemen seslendirilir. */
export function feedStream(deltaText: string) {
  streamBuffer += deltaText;
  const { sentences, rest } = splitSentences(streamBuffer);
  streamBuffer = rest;
  const ready = sentences.map(textForSpeech).filter(Boolean);
  if (ready.length) {
    queue.push(...ready);
    void run();
  }
}

export function flushStream() {
  const last = textForSpeech(streamBuffer);
  streamBuffer = '';
  if (last) {
    queue.push(last);
    void run();
  }
}

export async function stopSpeaking() {
  session += 1;
  queue = [];
  streamBuffer = '';
  stopLevel();
  const p = currentPlayer;
  currentPlayer = null;
  if (p) {
    try {
      p.pause();
      p.remove();
    } catch {
      // yok sayılır
    }
  }
  if (running) {
    running = false;
    setIdleStatus();
  }
}

type Prepared = { file: string; envelope: number[]; durationSec: number };

async function prepare(text: string, mySession: number): Promise<Prepared | null> {
  const eng = await ensureEngine();
  const audio = await eng.generateSpeech(text, { sid: 0, speed: settingsStore.get().ttsSpeed });
  if (mySession !== session) return null;
  const { saveAudioToFile } = await import('react-native-sherpa-onnx/tts');
  fileCounter += 1;
  const file = `${CachesDirectoryPath}/jarvis_tts_${fileCounter % 8}.wav`;
  await saveAudioToFile(audio, file);
  // Çekirdek animasyonu için 50 ms'lik pencerelerde ses zarfı
  const win = Math.max(1, Math.floor(audio.sampleRate * 0.05));
  const env: number[] = [];
  for (let i = 0; i < audio.samples.length; i += win) {
    let sum = 0;
    const end = Math.min(audio.samples.length, i + win);
    for (let j = i; j < end; j++) sum += audio.samples[j] * audio.samples[j];
    env.push(Math.min(1, Math.sqrt(sum / (end - i)) * 5));
  }
  return { file, envelope: env, durationSec: audio.samples.length / audio.sampleRate };
}

function stopLevel() {
  if (levelTimer) clearInterval(levelTimer);
  levelTimer = null;
  appStore.set({ level: 0 });
}

function play(p: Prepared, mySession: number): Promise<void> {
  return new Promise((resolve) => {
    if (mySession !== session) return resolve();
    const player = createAudioPlayer({ uri: `file://${p.file}` });
    currentPlayer = player;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(safety);
      sub.remove();
      stopLevel();
      try {
        player.remove();
      } catch {
        // yok sayılır
      }
      if (currentPlayer === player) currentPlayer = null;
      resolve();
    };
    const sub = player.addListener('playbackStatusUpdate', (st) => {
      if (st.didJustFinish) finish();
    });
    // Güvenlik: oynatma olayı gelmezse süre dolunca devam et
    const safety = setTimeout(finish, (p.durationSec + 3) * 1000);
    levelTimer = setInterval(() => {
      if (mySession !== session) return finish();
      const idx = Math.floor((player.currentTime || 0) / 0.05);
      appStore.set({ level: p.envelope[Math.min(idx, p.envelope.length - 1)] ?? 0 });
    }, 60);
    player.play();
  });
}

async function run() {
  if (running) return;
  running = true;
  const mySession = session;
  try {
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, interruptionMode: 'duckOthers' });
    setStatus('speaking');
    let next: Promise<Prepared | null> | null = null;
    while (mySession === session && (queue.length > 0 || next)) {
      const current: Promise<Prepared | null> = next ?? prepare(queue.shift()!, mySession);
      next = null;
      const prepared = await current;
      if (!prepared || mySession !== session) break;
      // Bir sonraki cümleyi çalarken hazırla
      if (queue.length > 0) next = prepare(queue.shift()!, mySession);
      await play(prepared, mySession);
      if (await exists(prepared.file)) await unlink(prepared.file).catch(() => undefined);
    }
  } catch (e) {
    appStore.set({ lastError: toTurkishError(e, 'Seslendirme yapılamadı.') });
  } finally {
    if (mySession === session) {
      running = false;
      stopLevel();
      setIdleStatus();
    }
  }
}
