import { appStore, showToast } from '../appState';
import { sendMessage, chatStore } from '../chat';
import { UserFacingError, toTurkishError } from '../errors';
import { cancelRecording, isRecording, startRecording, stopAndTranscribe } from './stt';
import { isSpeaking, stopSpeaking } from './tts';

/**
 * Mikrofon butonu davranışı (bas-konuş):
 * 1. basış: seslendirme varsa durdurur ve kaydı başlatır
 * 2. basış: kaydı durdurur, Türkçe metne çevirir, ekranda gösterir ve modele gönderir
 */
export async function toggleMic(): Promise<void> {
  try {
    if (isRecording()) {
      const text = await stopAndTranscribe();
      await sendMessage(text, { fromVoice: true });
      return;
    }
    if (chatStore.get().busy) {
      showToast('JARVIS hâlâ yanıt veriyor. Önce durdurun.', 'info');
      return;
    }
    if (isSpeaking()) await stopSpeaking();
    await startRecording(() => {
      // Süre sınırı doldu: otomatik olarak gönder
      void toggleMic();
    });
  } catch (e) {
    const msg = e instanceof UserFacingError ? e.message : toTurkishError(e, 'Sesli komut başarısız oldu.');
    appStore.set({ lastError: msg });
    showToast(msg, 'error');
  }
}

export async function cancelMic() {
  await cancelRecording();
}
