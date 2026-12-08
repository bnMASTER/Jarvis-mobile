import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { router } from 'expo-router';
import * as Battery from 'expo-battery';
import { Button, Header, HoloPanel, IconButton, InfoRow, ProgressBar, Screen, sharedStyles } from '../components/ui';
import { appStore } from '../core/appState';
import { analyzeHardware, cpuSummary, gpuSummary, quickVitals, thermalLabel } from '../core/hardware';
import { formatBytes, getEntry } from '../core/models/catalog';
import { listLoadAttempts } from '../core/db/repos';
import { colors, spacing } from '../theme';

const BATTERY_STATE: Record<number, string> = { 0: 'Bilinmiyor', 1: 'Şarj olmuyor', 2: 'Şarj oluyor', 3: 'Dolu' };

export default function SystemScreen() {
  const hw = appStore.use((s) => s.hardware);
  const loaded = appStore.use((s) => s.loadedModel);
  const attempts = appStore.use((s) => s.loadAttempts);
  const [battery, setBattery] = useState<{ level: number; state: number; lowPower: boolean } | null>(null);
  const [vitals, setVitals] = useState(quickVitals());
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      const [h, a] = await Promise.all([analyzeHardware(), listLoadAttempts()]);
      appStore.set({ hardware: h, loadAttempts: a });
      setVitals(quickVitals());
      const [level, state, lowPower] = await Promise.all([
        Battery.getBatteryLevelAsync(),
        Battery.getBatteryStateAsync(),
        Battery.isLowPowerModeEnabledAsync(),
      ]);
      setBattery({ level, state, lowPower });
    } catch {
      // bazı bilgiler okunamayabilir
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <Screen>
      <Header title="SİSTEM BİLGİLERİ" right={<IconButton icon="close" label="Kapat" onPress={() => router.back()} />} />
      <ScrollView contentContainerStyle={sharedStyles.scroll}>
        <Button small variant="ghost" icon="refresh" label="Yenile" loading={busy} onPress={refresh} style={{ alignSelf: 'flex-start', marginBottom: spacing.md }} />
        {hw ? (
          <>
            <HoloPanel title="Cihaz" icon="phone-portrait-outline">
              <InfoRow label="Model" value={`${hw.manufacturer} ${hw.deviceName}`} />
              <InfoRow label="İşletim sistemi" value={`${hw.os} ${hw.osVersion}`} />
              <InfoRow label="Fiziksel cihaz" value={hw.isPhysicalDevice ? 'Evet' : 'Hayır (emülatör/simülatör)'} />
              <InfoRow label="Yonga" value={hw.soc} />
            </HoloPanel>
            <HoloPanel title="Bellek" icon="albums-outline">
              <InfoRow label="Toplam RAM" value={formatBytes(hw.totalRamBytes)} />
              <InfoRow
                label="Kullanılabilir RAM"
                value={`${formatBytes(vitals.availableRamBytes ?? hw.availableRamBytes)}${hw.availableRamEstimated ? ' (tahmini)' : ''}`}
              />
              <ProgressBar value={1 - (vitals.availableRamBytes ?? hw.availableRamBytes) / Math.max(1, hw.totalRamBytes)} color={colors.violet} />
              <InfoRow label="Düşük bellek durumu" value={vitals.lowMemory ? 'Evet' : 'Hayır'} color={vitals.lowMemory ? colors.danger : undefined} />
            </HoloPanel>
            <HoloPanel title="İşlemci ve hızlandırma" icon="hardware-chip-outline">
              <InfoRow label="İşlemci" value={cpuSummary(hw)} />
              <InfoRow label="Mimari" value={hw.cpuArchitectures.join(', ') || '—'} />
              <InfoRow label="Hızlandırma" value={gpuSummary(hw)} />
              {hw.accelerators.map((a) => (
                <InfoRow key={a.name} label={`${a.backend} · ${a.type}`} value={`${a.name}${a.memoryBytes ? ` (${formatBytes(a.memoryBytes)})` : ''}`} />
              ))}
            </HoloPanel>
            <HoloPanel title="Depolama" icon="folder-outline">
              <InfoRow label="Toplam" value={formatBytes(hw.totalStorageBytes)} />
              <InfoRow label="Boş" value={formatBytes(hw.freeStorageBytes)} />
              <ProgressBar value={1 - hw.freeStorageBytes / Math.max(1, hw.totalStorageBytes)} />
            </HoloPanel>
          </>
        ) : null}
        <HoloPanel title="Pil ve sıcaklık" icon="battery-half-outline">
          <InfoRow label="Pil" value={battery && battery.level >= 0 ? `%${Math.round(battery.level * 100)}` : 'Okunamıyor'} />
          <InfoRow label="Durum" value={battery ? BATTERY_STATE[battery.state] ?? '—' : '—'} />
          <InfoRow label="Güç tasarrufu" value={battery?.lowPower || vitals.powerSaveMode ? 'Açık' : 'Kapalı'} />
          <InfoRow label="Sıcaklık durumu" value={thermalLabel(vitals.thermalStatus)} color={vitals.thermalStatus >= 3 ? colors.danger : undefined} />
          <Text style={[sharedStyles.dim, { marginTop: 4 }]}>
            Cihaz ısındığında veya güç tasarrufu açıkken JARVIS daha az işlemci çekirdeği kullanır; aşırı ısınmada yanıt üretimini durdurur.
          </Text>
        </HoloPanel>
        <HoloPanel title="Yapay zekâ motoru" icon="flash-outline">
          {loaded ? (
            <>
              <InfoRow label="Yüklü model" value={loaded.name} />
              <InfoRow label="GPU" value={loaded.gpu ? `Kullanılıyor (${loaded.devices.join(', ')})` : `Kullanılmıyor${loaded.gpuReason ? ` — ${loaded.gpuReason}` : ''}`} />
              <InfoRow label="Bağlam" value={`${loaded.nCtx} token`} />
              <InfoRow label="Yükleme süresi" value={`${(loaded.loadMs / 1000).toFixed(1)} sn`} />
              <InfoRow label="Son hız" value={loaded.tokensPerSec ? `${loaded.tokensPerSec.toFixed(1)} token/sn` : '—'} />
            </>
          ) : (
            <Text style={sharedStyles.dim}>Bellekte model yok.</Text>
          )}
        </HoloPanel>
        <HoloPanel title="Bu cihazdaki yükleme sonuçları" icon="list-outline">
          {attempts.length === 0 ? <Text style={sharedStyles.dim}>Henüz deneme yok.</Text> : null}
          {attempts.slice(0, 10).map((a) => (
            <InfoRow
              key={a.id}
              label={`${getEntry(a.model_id)?.name ?? a.model_id} · ${a.n_ctx} · ${a.gpu_layers > 0 ? 'GPU' : 'CPU'}`}
              value={
                a.status === 'ok'
                  ? `Başarılı${a.load_ms ? ` ${(a.load_ms / 1000).toFixed(1)} sn` : ''}${a.tokens_per_sec ? ` · ${a.tokens_per_sec.toFixed(1)} t/sn` : ''}`
                  : a.status === 'crashed'
                    ? 'Uygulama kapandı'
                    : a.status === 'failed'
                      ? 'Başarısız'
                      : 'Sürüyor'
              }
              color={a.status === 'ok' ? colors.success : a.status === 'pending' ? colors.amber : colors.danger}
            />
          ))}
        </HoloPanel>
      </ScrollView>
    </Screen>
  );
}
