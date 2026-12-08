import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { Button, Header, HoloPanel, Input, Screen, Segmented, Toggle, sharedStyles } from '../../components/ui';
import { settingsStore, updateSettings, type AppSettings } from '../../core/settings';
import { downloadStore } from '../../core/models/downloads';
import { entriesOfKind } from '../../core/models/catalog';
import { appStore, showToast } from '../../core/appState';
import { loadModel, unloadModel } from '../../core/llm/engine';
import { releaseTts, speak } from '../../core/voice/tts';
import { releaseWhisper } from '../../core/voice/stt';
import { spacing } from '../../theme';

export default function SettingsScreen() {
  const s = settingsStore.use((x) => x);
  const installed = downloadStore.use((x) => x.installed);
  const loaded = appStore.use((x) => x.loadedModel);
  const [name, setName] = useState(s.userName);
  useEffect(() => setName(s.userName), [s.userName]);

  const set = (patch: Partial<AppSettings>) => void updateSettings(patch);

  /** Bağlam / GPU değişikliği model yeniden yüklenince geçerli olur. */
  const setAndReload = async (patch: Partial<AppSettings>) => {
    await updateSettings(patch);
    if (loaded) {
      try {
        await unloadModel();
        await loadModel(loaded.id);
        showToast('Model yeni ayarlarla yeniden yüklendi.', 'success');
      } catch {
        // hata mesajı panelde gösterilir
      }
    }
  };

  const voices = entriesOfKind('tts').filter((e) => installed[e.id]);
  const stts = entriesOfKind('stt').filter((e) => installed[e.id]);

  return (
    <Screen>
      <Header title="AYARLAR" subtitle={`JARVIS Mobile v${Constants.expoConfig?.version ?? '1.0.0'}`} />
      <ScrollView contentContainerStyle={sharedStyles.scroll} keyboardShouldPersistTaps="handled">
        <HoloPanel title="Kişisel" icon="person-outline">
          <Text style={sharedStyles.label}>SİZE NASIL HİTAP EDEYİM?</Text>
          <Input
            placeholder="Adınız (isteğe bağlı)"
            value={name}
            onChangeText={setName}
            onEndEditing={() => set({ userName: name.trim() })}
          />
        </HoloPanel>

        <HoloPanel title="Yapay zekâ" icon="hardware-chip-outline">
          <Text style={sharedStyles.label}>BAĞLAM UZUNLUĞU (TOKEN)</Text>
          <Segmented
            value={s.contextSize}
            onChange={(v) => void setAndReload({ contextSize: v })}
            options={[
              { label: 'Otomatik', value: 'auto' as const },
              { label: '1024', value: 1024 },
              { label: '2048', value: 2048 },
              { label: '4096', value: 4096 },
              { label: '8192', value: 8192 },
            ]}
          />
          <Text style={sharedStyles.dim}>Uzun bağlam daha çok bellek kullanır. Bellek hatası alırsanız düşürün.</Text>

          <Text style={sharedStyles.label}>GPU HIZLANDIRMA</Text>
          <Segmented
            value={s.gpuMode}
            onChange={(v) => void setAndReload({ gpuMode: v })}
            options={[
              { label: 'Otomatik', value: 'auto' as const },
              { label: 'Kapalı (yalnızca CPU)', value: 'off' as const },
            ]}
          />

          <Text style={sharedStyles.label}>EN UZUN YANIT</Text>
          <Segmented
            value={s.maxResponseTokens}
            onChange={(v) => set({ maxResponseTokens: v })}
            options={[
              { label: 'Kısa (256)', value: 256 },
              { label: 'Orta (512)', value: 512 },
              { label: 'Uzun (1024)', value: 1024 },
            ]}
          />

          <Text style={sharedStyles.label}>YARATICILIK</Text>
          <Segmented
            value={s.temperature}
            onChange={(v) => set({ temperature: v })}
            options={[
              { label: 'Tutarlı', value: 0.3 },
              { label: 'Dengeli', value: 0.7 },
              { label: 'Yaratıcı', value: 1.0 },
            ]}
          />
          <Button style={{ marginTop: spacing.md }} small variant="ghost" icon="cube-outline" label="Model yönetimi" onPress={() => router.push('/models')} />
        </HoloPanel>

        <HoloPanel title="Ses" icon="mic-outline">
          <Toggle label="Yanıtları sesli oku" value={s.autoSpeak} onChange={(v) => set({ autoSpeak: v })} />
          <Text style={sharedStyles.label}>KONUŞMA HIZI</Text>
          <Segmented
            value={s.ttsSpeed}
            onChange={(v) => set({ ttsSpeed: v })}
            options={[
              { label: 'Yavaş', value: 0.85 },
              { label: 'Normal', value: 1.0 },
              { label: 'Hızlı', value: 1.2 },
            ]}
          />
          <Text style={sharedStyles.label}>SES</Text>
          {voices.length ? (
            <Segmented
              value={s.ttsVoiceId}
              onChange={async (v) => {
                await releaseTts();
                set({ ttsVoiceId: v });
              }}
              options={voices.map((v) => ({ label: v.name.replace('Türkçe ses: ', ''), value: v.id }))}
            />
          ) : (
            <Text style={sharedStyles.dim}>Kurulu ses yok — Model Yönetimi’nden indirin.</Text>
          )}
          <Button
            style={{ marginTop: spacing.sm }}
            small
            variant="ghost"
            icon="volume-high-outline"
            label="Sesi dene"
            disabled={!voices.length}
            onPress={() => speak('Merhaba, ben JARVIS. Tüm işlemlerim bu telefonda, internete ihtiyaç duymadan çalışıyor.')}
          />
          <Text style={sharedStyles.label}>SES TANIMA MODELİ</Text>
          {stts.length ? (
            <Segmented
              value={s.sttModelId ?? ''}
              onChange={async (v) => {
                await releaseWhisper();
                set({ sttModelId: v });
              }}
              options={stts.map((v) => ({ label: v.name, value: v.id }))}
            />
          ) : (
            <Text style={sharedStyles.dim}>Kurulu ses tanıma modeli yok.</Text>
          )}
        </HoloPanel>

        <HoloPanel title="Gizlilik ve güvenlik" icon="shield-checkmark-outline">
          <Toggle
            label="Konuşmaları cihazda sakla"
            hint="Kapalıysa sohbetler uygulama kapanınca kaybolur."
            value={s.saveConversations}
            onChange={(v) => set({ saveConversations: v })}
          />
          <Toggle
            label="Kalıcı hafızayı kullan"
            hint="İlgili kayıtlar yanıt üretirken bağlama eklenir."
            value={s.useMemory}
            onChange={(v) => set({ useMemory: v })}
          />
          <Toggle
            label="Her telefon işlemi için onay iste"
            hint="Takvim, alarm, uygulama açma ve hafızaya kaydetme her zaman onay ister."
            value={s.confirmAllTools}
            onChange={(v) => set({ confirmAllTools: v })}
          />
          <Text style={[sharedStyles.dim, { marginTop: spacing.sm }]}>
            İnternet yalnızca model indirmek için kullanılır. Sohbet, ses tanıma, seslendirme ve hafıza tamamen cihaz üzerinde çalışır.
          </Text>
        </HoloPanel>

        <HoloPanel title="Sistem" icon="speedometer-outline">
          <View style={sharedStyles.row}>
            <Button small variant="ghost" icon="analytics-outline" label="Sistem bilgileri" onPress={() => router.push('/system')} />
            <Button small variant="ghost" icon="time-outline" label="Konuşma geçmişi" onPress={() => router.push('/history')} />
          </View>
        </HoloPanel>

        <HoloPanel title="Lisanslar" icon="document-outline">
          <Text style={sharedStyles.dim}>
            Qwen 3.5 modelleri: Apache-2.0. Whisper: MIT. llama.rn / whisper.rn / whisper.cpp / llama.cpp: MIT. sherpa-onnx: Apache-2.0.
            Piper sesleri: MIT; "fahrettin" ve "fettah" veri setleri CC0, "dfki" veri seti CC BY-NC-SA 4.0 (ticari kullanım yasak).
            espeak-ng-data: GPL-3.0. Arayüz ve çekirdek animasyonu bu proje için özgün olarak tasarlanmıştır.
          </Text>
        </HoloPanel>
      </ScrollView>
    </Screen>
  );
}
