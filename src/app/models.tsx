import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Button, Header, HoloPanel, IconButton, InfoRow, ProgressBar, Screen, sharedStyles } from '../components/ui';
import { appStore, requestConfirmation, showToast } from '../core/appState';
import { CatalogEntry, entriesOfKind, formatBytes } from '../core/models/catalog';
import {
  cancelDownload,
  deleteModel,
  downloadStore,
  pauseDownload,
  resumeDownload,
  startDownload,
} from '../core/models/downloads';
import { assessLlm, defaultContextLength, recommendLlm, recommendStt, type Compatibility } from '../core/models/recommender';
import { settingsStore, updateSettings } from '../core/settings';
import { loadModel, unloadModel } from '../core/llm/engine';
import { releaseWhisper } from '../core/voice/stt';
import { releaseTts } from '../core/voice/tts';
import { cpuSummary, gpuSummary } from '../core/hardware';
import { colors, fonts, spacing } from '../theme';

const COMPAT: Record<Compatibility, { label: string; color: string }> = {
  uygun: { label: 'UYUMLU', color: colors.success },
  riskli: { label: 'SINIRDA', color: colors.amber },
  'uygun-degil': { label: 'UYGUN DEĞİL', color: colors.danger },
};

function ModelCard({ entry, recommended }: { entry: CatalogEntry; recommended: boolean }) {
  const hw = appStore.use((s) => s.hardware);
  const attempts = appStore.use((s) => s.loadAttempts);
  const loaded = appStore.use((s) => s.loadedModel);
  const status = appStore.use((s) => s.status);
  const dl = downloadStore.use((s) => s.downloads[entry.id]);
  const inst = downloadStore.use((s) => s.installed[entry.id]);
  const settings = settingsStore.use((s) => s);

  const nCtx = settings.contextSize === 'auto' ? (hw ? defaultContextLength(hw.totalRamBytes) : 2048) : settings.contextSize;
  const a = entry.kind === 'llm' && hw ? assessLlm(entry, hw, { nCtx, attempts, actualFileBytes: inst?.size, installed: !!inst }) : null;
  const size = inst?.size ?? (dl?.total || entry.approxBytes);
  const isActive =
    (entry.kind === 'llm' && settings.activeLlmId === entry.id) ||
    (entry.kind === 'stt' && settings.sttModelId === entry.id) ||
    (entry.kind === 'tts' && settings.ttsVoiceId === entry.id);
  const isLoaded = loaded?.id === entry.id;
  const st = dl?.status ?? 'idle';
  const inProgress = ['resolving', 'downloading', 'verifying', 'extracting'].includes(st);

  const onDownload = async () => {
    if (a?.compatibility === 'uygun-degil') {
      const ok = await requestConfirmation(
        'Bu model cihaz için uygun görünmüyor',
        `${a.reasons.join(' ')}\n\nYine de indirmek istiyor musunuz?`,
        'Yine de indir',
      );
      if (!ok) return;
    }
    void startDownload(entry.id);
  };

  const onDelete = async () => {
    const ok = await requestConfirmation('Model silinsin mi?', `${entry.name} cihazdan silinecek (${formatBytes(size)} yer açılır).`, 'Sil');
    if (!ok) return;
    if (isLoaded) await unloadModel();
    if (entry.kind === 'stt' && isActive) await releaseWhisper();
    if (entry.kind === 'tts' && isActive) await releaseTts();
    await deleteModel(entry.id);
    showToast(`${entry.name} silindi.`, 'success');
  };

  const onActivate = async () => {
    if (entry.kind === 'llm') {
      await updateSettings({ activeLlmId: entry.id });
      try {
        await loadModel(entry.id);
        showToast(`${entry.name} yüklendi ve kullanıma hazır.`, 'success');
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Model yüklenemedi.', 'error');
      }
    } else if (entry.kind === 'stt') {
      await releaseWhisper();
      await updateSettings({ sttModelId: entry.id });
    } else {
      await releaseTts();
      await updateSettings({ ttsVoiceId: entry.id });
    }
  };

  return (
    <HoloPanel accent={isActive && inst ? colors.success : colors.electric}>
      <View style={styles.cardHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{entry.name}</Text>
          <View style={[sharedStyles.row, { marginTop: 4 }]}>
            {recommended ? <Badge text="ÖNERİLEN" color={colors.electric} /> : null}
            {a ? <Badge text={COMPAT[a.compatibility].label} color={COMPAT[a.compatibility].color} /> : null}
            {inst ? <Badge text="KURULU" color={colors.success} /> : null}
            {isActive && inst ? <Badge text="SEÇİLİ" color={colors.success} /> : null}
            {isLoaded ? <Badge text="BELLEKTE" color={colors.violet} /> : null}
          </View>
        </View>
        {inst ? <IconButton icon="trash-outline" label="Modeli sil" color={colors.danger} onPress={onDelete} disabled={inProgress} /> : null}
      </View>
      <Text style={[sharedStyles.dim, { marginVertical: 6 }]}>{entry.description}</Text>
      {entry.llm ? <InfoRow label="Parametre" value={`${entry.llm.paramsB} milyar · ${entry.llm.quant}`} /> : null}
      <InfoRow label={inst ? 'Dosya boyutu' : 'İndirme boyutu'} value={`${inst ? '' : '~'}${formatBytes(size)}`} />
      {a ? <InfoRow label={`Tahmini bellek (${a.nCtx} token)`} value={formatBytes(a.estimatedRuntimeBytes)} /> : null}
      <InfoRow label="Lisans" value={entry.license} />
      {a ? <Text style={[sharedStyles.dim, { marginTop: 4 }]}>{a.reasons.join(' ')}</Text> : null}

      {inProgress || st === 'paused' ? (
        <View style={{ marginTop: spacing.sm }}>
          <ProgressBar value={dl && dl.total ? dl.bytes / dl.total : 0} color={st === 'paused' ? colors.amber : colors.electric} />
          <Text style={styles.prog}>
            {st === 'resolving'
              ? 'Kaynak doğrulanıyor…'
              : st === 'verifying'
                ? 'Bütünlük doğrulanıyor (SHA-256)…'
                : st === 'extracting'
                  ? 'Arşiv açılıyor…'
                  : `${formatBytes(dl?.bytes ?? 0)} / ${formatBytes(dl?.total ?? 0)}${st === 'paused' ? ' · duraklatıldı' : ''}`}
          </Text>
        </View>
      ) : null}
      {st === 'error' && dl?.error ? <Text style={styles.err}>{dl.error}</Text> : null}

      <View style={[sharedStyles.row, { marginTop: spacing.sm }]}>
        {!inst && !inProgress && st !== 'paused' ? (
          <Button small icon="cloud-download-outline" label={st === 'error' ? 'Tekrar dene' : 'İndir'} onPress={onDownload} />
        ) : null}
        {st === 'downloading' ? <Button small variant="ghost" icon="pause" label="Duraklat" onPress={() => pauseDownload(entry.id)} /> : null}
        {st === 'paused' ? <Button small icon="play" label="Devam et" onPress={() => resumeDownload(entry.id)} /> : null}
        {st === 'downloading' || st === 'paused' || st === 'resolving' ? (
          <Button small variant="danger" icon="close" label="İptal" onPress={() => cancelDownload(entry.id)} />
        ) : null}
        {inst && entry.kind === 'llm' && !isLoaded ? (
          <Button
            small
            icon="flash-outline"
            label={isActive ? 'Belleğe yükle' : 'Etkinleştir'}
            loading={status === 'loading-model' && isActive}
            disabled={status === 'loading-model'}
            onPress={onActivate}
          />
        ) : null}
        {isLoaded ? <Button small variant="ghost" icon="power-outline" label="Bellekten çıkar" onPress={() => unloadModel()} /> : null}
        {inst && entry.kind !== 'llm' && !isActive ? <Button small icon="checkmark" label="Seç" onPress={onActivate} /> : null}
      </View>
    </HoloPanel>
  );
}

export default function ModelsScreen() {
  const hw = appStore.use((s) => s.hardware);
  const attempts = appStore.use((s) => s.loadAttempts);
  const installed = downloadStore.use((s) => s.installed);
  const ctxSetting = settingsStore.use((s) => s.contextSize);

  const rec = useMemo(() => {
    if (!hw) return null;
    const nCtx = ctxSetting === 'auto' ? defaultContextLength(hw.totalRamBytes) : ctxSetting;
    const list = entriesOfKind('llm').map((e) =>
      assessLlm(e, hw, { nCtx, attempts, actualFileBytes: installed[e.id]?.size, installed: !!installed[e.id] }),
    );
    return { llm: recommendLlm(list), stt: recommendStt(hw) };
  }, [hw, attempts, installed, ctxSetting]);

  return (
    <Screen>
      <Header
        title="MODEL YÖNETİMİ"
        subtitle="Tüm modeller cihazda çalışır"
        right={<IconButton icon="close" label="Kapat" onPress={() => router.back()} />}
      />
      <ScrollView contentContainerStyle={sharedStyles.scroll}>
        {hw ? (
          <HoloPanel title="Donanım analizi" icon="analytics-outline">
            <InfoRow label="Cihaz" value={`${hw.manufacturer} ${hw.deviceName}`} />
            <InfoRow
              label="Bellek"
              value={`${formatBytes(hw.availableRamBytes)}${hw.availableRamEstimated ? ' (tahmini)' : ''} boş / ${formatBytes(hw.totalRamBytes)}`}
            />
            <InfoRow label="İşlemci" value={cpuSummary(hw)} />
            <InfoRow label="Hızlandırma" value={gpuSummary(hw)} />
            <InfoRow label="Boş depolama" value={formatBytes(hw.freeStorageBytes)} />
            {rec ? <Text style={[sharedStyles.body, { marginTop: spacing.sm, color: colors.electric }]}>{rec.llm.note}</Text> : null}
          </HoloPanel>
        ) : null}

        <Text style={styles.section}>YAPAY ZEKÂ MODELLERİ (QWEN 3.5 · GGUF)</Text>
        {entriesOfKind('llm').map((e) => (
          <ModelCard key={e.id} entry={e} recommended={rec?.llm.recommended.entry.id === e.id} />
        ))}

        <Text style={styles.section}>SES TANIMA (WHISPER · ÇOK DİLLİ)</Text>
        {entriesOfKind('stt').map((e) => (
          <ModelCard key={e.id} entry={e} recommended={rec?.stt.id === e.id} />
        ))}

        <Text style={styles.section}>TÜRKÇE SESLENDİRME (PIPER · SHERPA-ONNX)</Text>
        {entriesOfKind('tts').map((e) => (
          <ModelCard key={e.id} entry={e} recommended={e.id === 'piper-tr-fahrettin'} />
        ))}

        <Text style={[sharedStyles.dim, { marginTop: spacing.md }]}>
          Kaynaklar: Hugging Face (unsloth, bartowski, ggerganov) ve GitHub k2-fsa/sherpa-onnx resmi sürümleri. Her dosyanın boyutu ve SHA-256 özeti
          indirme sonrası doğrulanır; uyuşmazsa dosya silinir. Yarım kalan indirmeler kaldığı yerden devam eder.
        </Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cardHead: { flexDirection: 'row', alignItems: 'flex-start' },
  name: { color: colors.text, fontSize: 17, fontWeight: '700', fontFamily: fonts.body },
  prog: { color: colors.textDim, fontSize: 12, fontFamily: fonts.mono },
  err: { color: colors.danger, fontSize: 13, marginTop: 6 },
  section: { color: colors.electric, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 2, marginTop: spacing.lg, marginBottom: spacing.sm },
});
