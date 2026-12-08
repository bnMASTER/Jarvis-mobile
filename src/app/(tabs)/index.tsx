import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { useBatteryLevel } from 'expo-battery';
import { AiCore } from '../../components/AiCore';
import { MicButton } from '../../components/MicButton';
import { Waveform } from '../../components/Waveform';
import { Badge, Button, HoloPanel, InfoRow, ProgressBar, Screen, sharedStyles } from '../../components/ui';
import { appStore } from '../../core/appState';
import { downloadStore, startDownload } from '../../core/models/downloads';
import { assessAllLlms, recommendLlm, recommendStt } from '../../core/models/recommender';
import { DEFAULT_TTS_ID, formatBytes, getEntry } from '../../core/models/catalog';
import { settingsStore } from '../../core/settings';
import { loadModel, stopGeneration } from '../../core/llm/engine';
import { stopSpeaking } from '../../core/voice/tts';
import { thermalLabel } from '../../core/hardware';
import { chatStore } from '../../core/chat';
import { colors, fonts, spacing, statusMeta } from '../../theme';

export default function Dashboard() {
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const status = appStore.use((s) => s.status);
  const detail = appStore.use((s) => s.statusDetail);
  const hw = appStore.use((s) => s.hardware);
  const attempts = appStore.use((s) => s.loadAttempts);
  const loaded = appStore.use((s) => s.loadedModel);
  const loadProgress = appStore.use((s) => s.loadProgress);
  const lastError = appStore.use((s) => s.lastError);
  const crashNotice = appStore.use((s) => s.crashNotice);
  const installed = downloadStore.use((s) => s.installed);
  const downloads = downloadStore.use((s) => s.downloads);
  const settings = settingsStore.use((s) => s);
  const lastMessage = chatStore.use((s) => s.messages[s.messages.length - 1]);
  const streaming = chatStore.use((s) => s.streaming);
  const battery = useBatteryLevel();

  const rec = useMemo(() => {
    if (!hw) return null;
    const sizes: Record<string, number> = {};
    Object.values(installed).forEach((m) => (sizes[m.id] = m.size));
    const llm = recommendLlm(assessAllLlms(hw, attempts, sizes));
    return { llm, stt: recommendStt(hw) };
  }, [hw, attempts, installed]);

  const hasLlm = !!settings.activeLlmId && !!installed[settings.activeLlmId];
  const hasStt = !!settings.sttModelId && !!installed[settings.sttModelId];
  const hasTts = !!installed[settings.ttsVoiceId];
  const offlineReady = hasLlm && hasStt && hasTts;
  const missing = rec
    ? [
        !hasLlm ? rec.llm.recommended.entry.id : null,
        !hasStt ? rec.stt.id : null,
        !hasTts ? DEFAULT_TTS_ID : null,
      ].filter((x): x is string => !!x)
    : [];
  const missingBytes = missing.reduce((a, id) => a + (getEntry(id)?.approxBytes ?? 0), 0);
  const activeDownloads = Object.entries(downloads).filter(([, d]) =>
    ['resolving', 'downloading', 'verifying', 'extracting', 'paused'].includes(d.status),
  );

  const busy = status === 'thinking' || status === 'speaking';
  const coreSize = landscape ? Math.min(height * 0.62, 300) : Math.min(width * 0.72, 320);

  const corePanel = (
    <View style={styles.coreWrap}>
      <Text style={styles.brand}>JARVIS</Text>
      <Text style={styles.brandSub}>YEREL YAPAY ZEKÂ ÇEKİRDEĞİ</Text>
      <AiCore size={coreSize} />
      <View style={styles.statusRow}>
        <View style={[styles.dot, { backgroundColor: statusMeta[status].color, shadowColor: statusMeta[status].color }]} />
        <Text style={[styles.status, { color: statusMeta[status].color }]}>{statusMeta[status].label}</Text>
      </View>
      {status === 'loading-model' ? (
        <View style={{ width: coreSize * 0.8 }}>
          <ProgressBar value={loadProgress / 100} color={colors.amber} />
          <Text style={sharedStyles.dim}>{detail}</Text>
        </View>
      ) : detail ? (
        <Text style={sharedStyles.dim}>{detail}</Text>
      ) : null}
      {offlineReady ? <Badge text="ÇEVRİMDIŞI KULLANIMA HAZIR" color={colors.success} /> : null}
      <Waveform />
      <View style={sharedStyles.row}>
        <MicButton />
      </View>
      {busy ? (
        <Button
          label="Durdur"
          icon="stop-circle-outline"
          variant="danger"
          small
          onPress={() => {
            void stopGeneration();
            void stopSpeaking();
          }}
        />
      ) : null}
      {streaming || lastMessage ? (
        <Text style={styles.lastLine} numberOfLines={3}>
          {streaming ? streaming : `${lastMessage?.role === 'user' ? 'Siz: ' : 'JARVIS: '}${lastMessage?.content}`}
        </Text>
      ) : null}
    </View>
  );

  const panels = (
    <View>
      {crashNotice ? (
        <HoloPanel title="Uyarı" icon="warning-outline" accent={colors.amber}>
          <Text style={sharedStyles.body}>{crashNotice}</Text>
          <View style={[sharedStyles.row, { marginTop: spacing.sm }]}>
            <Button small label="Modellere git" onPress={() => router.push('/models')} />
            <Button small variant="ghost" label="Kapat" onPress={() => appStore.set({ crashNotice: null })} />
          </View>
        </HoloPanel>
      ) : null}

      {lastError && status === 'error' ? (
        <HoloPanel title="Hata" icon="alert-circle-outline" accent={colors.danger}>
          <Text style={sharedStyles.body}>{lastError}</Text>
        </HoloPanel>
      ) : null}

      {!offlineReady && rec ? (
        <HoloPanel title="İlk kurulum" icon="rocket-outline" accent={colors.amber}>
          <Text style={sharedStyles.body}>
            Cihazınız analiz edildi. {rec.llm.note} Çevrimdışı çalışmak için {missing.length} bileşen indirilmeli (yaklaşık{' '}
            {formatBytes(missingBytes)}). İndirme sonrası internet gerekmez.
          </Text>
          {missing.map((id) => (
            <Text key={id} style={[sharedStyles.dim, { marginTop: 4 }]}>
              • {getEntry(id)?.name} — {formatBytes(getEntry(id)?.approxBytes ?? 0)}
            </Text>
          ))}
          <View style={[sharedStyles.row, { marginTop: spacing.md }]}>
            <Button
              label="Önerilenleri indir"
              icon="cloud-download-outline"
              disabled={missing.length === 0 || activeDownloads.length > 0}
              onPress={() => missing.forEach((id) => void startDownload(id))}
            />
            <Button label="Ayrıntılı seçim" variant="ghost" onPress={() => router.push('/models')} />
          </View>
        </HoloPanel>
      ) : null}

      {activeDownloads.length ? (
        <HoloPanel title="İndirmeler" icon="download-outline">
          {activeDownloads.map(([id, d]) => (
            <View key={id} style={{ marginBottom: 6 }}>
              <Text style={sharedStyles.dim}>
                {getEntry(id)?.name} — {d.status === 'verifying' ? 'doğrulanıyor' : d.status === 'extracting' ? 'açılıyor' : d.status === 'paused' ? 'duraklatıldı' : `${formatBytes(d.bytes)} / ${formatBytes(d.total)}`}
              </Text>
              <ProgressBar value={d.total ? d.bytes / d.total : 0} />
            </View>
          ))}
        </HoloPanel>
      ) : null}

      <HoloPanel title="Yapay zekâ modeli" icon="hardware-chip-outline" right={<Button small variant="ghost" label="Yönet" onPress={() => router.push('/models')} />}>
        {loaded ? (
          <>
            <InfoRow label="Model" value={loaded.name} />
            <InfoRow label="Hızlandırma" value={loaded.gpu ? `GPU (${loaded.devices.join(', ') || 'etkin'})` : 'CPU'} />
            <InfoRow label="Bağlam" value={`${loaded.nCtx} token`} />
            {loaded.tokensPerSec ? <InfoRow label="Hız" value={`${loaded.tokensPerSec.toFixed(1)} token/sn`} /> : null}
          </>
        ) : hasLlm ? (
          <>
            <Text style={sharedStyles.dim}>{getEntry(settings.activeLlmId!)?.name} kurulu ama belleğe yüklenmedi.</Text>
            <Button
              style={{ marginTop: spacing.sm }}
              small
              label="Belleğe yükle"
              icon="flash-outline"
              disabled={status === 'loading-model'}
              onPress={() => loadModel(settings.activeLlmId!).catch(() => undefined)}
            />
          </>
        ) : (
          <Text style={sharedStyles.dim}>Kurulu model yok.</Text>
        )}
      </HoloPanel>

      <HoloPanel title="Ses sistemleri" icon="pulse-outline">
        <InfoRow label="Ses tanıma (Whisper)" value={hasStt ? getEntry(settings.sttModelId!)!.name : 'İndirilmedi'} color={hasStt ? colors.success : colors.amber} />
        <InfoRow label="Seslendirme (Piper)" value={hasTts ? getEntry(settings.ttsVoiceId)!.name.replace('Türkçe ses: ', '') : 'İndirilmedi'} color={hasTts ? colors.success : colors.amber} />
      </HoloPanel>

      {hw ? (
        <HoloPanel title="Cihaz" icon="phone-portrait-outline" right={<Button small variant="ghost" label="Ayrıntı" onPress={() => router.push('/system')} />}>
          <InfoRow label="Bellek" value={`${formatBytes(hw.availableRamBytes)} boş / ${formatBytes(hw.totalRamBytes)}`} />
          <InfoRow label="Depolama" value={`${formatBytes(hw.freeStorageBytes)} boş`} />
          <InfoRow label="Pil" value={battery >= 0 ? `%${Math.round(battery * 100)}` : 'Okunamıyor'} />
          <InfoRow label="Sıcaklık" value={thermalLabel(hw.thermalStatus)} />
        </HoloPanel>
      ) : null}
    </View>
  );

  return (
    <Screen>
      {landscape ? (
        <View style={styles.landscape}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ alignItems: 'center', paddingBottom: 40 }}>
            {corePanel}
          </ScrollView>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={[sharedStyles.scroll, { paddingTop: spacing.lg }]}>
            {panels}
          </ScrollView>
        </View>
      ) : (
        <ScrollView contentContainerStyle={sharedStyles.scroll}>
          {corePanel}
          {panels}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  landscape: { flex: 1, flexDirection: 'row' },
  coreWrap: { alignItems: 'center', paddingTop: spacing.md, paddingBottom: spacing.lg, gap: spacing.sm },
  brand: { color: colors.text, fontSize: 26, letterSpacing: 12, fontFamily: fonts.heading, fontWeight: '700' },
  brandSub: { color: colors.electric, fontSize: 10, letterSpacing: 4, fontFamily: fonts.mono, marginBottom: spacing.sm },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 5, shadowOpacity: 1, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
  status: { fontSize: 16, letterSpacing: 2, fontFamily: fonts.mono, fontWeight: '700' },
  lastLine: { color: colors.textDim, fontSize: 13, textAlign: 'center', paddingHorizontal: spacing.xl, fontStyle: 'italic' },
});
