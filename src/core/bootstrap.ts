import { appStore, setIdleStatus } from './appState';
import { getDb } from './db/database';
import { listLoadAttempts, markInterruptedLoadsAsCrashed } from './db/repos';
import { analyzeHardware } from './hardware';
import { loadModel } from './llm/engine';
import { getEntry } from './models/catalog';
import { initDownloads, installedPath } from './models/downloads';
import { smallerLlmThan } from './models/recommender';
import { startMonitor } from './perf/monitor';
import { loadSettings } from './settings';
import { initNotifications } from './tools/notifications';
import { toTurkishError } from './errors';
import { DocumentDirectoryPath, mkdir } from '@dr.pogodin/react-native-fs';
import { Platform } from 'react-native';
import { excludeFromBackup } from '../../modules/jarvis-device/src';

/** iOS: veritabanı ve modeller iCloud yedeğine gitmesin (gizlilik + gereksiz yükleme). */
async function protectFromCloudBackup() {
  if (Platform.OS !== 'ios') return;
  for (const dir of [`${DocumentDirectoryPath}/SQLite`, `${DocumentDirectoryPath}/models`]) {
    try {
      await mkdir(dir);
      excludeFromBackup(dir);
    } catch {
      // yok sayılır
    }
  }
}

let started = false;

export async function bootstrap(): Promise<void> {
  if (started) return;
  started = true;
  try {
    await getDb();
    await protectFromCloudBackup();
    const settings = await loadSettings();

    // Önceki açılışta model yüklenirken uygulama kapandıysa (bellek yetersizliği) bunu kaydet.
    const crashed = await markInterruptedLoadsAsCrashed();
    if (crashed.length) {
      const e = getEntry(crashed[0].model_id);
      const smaller = smallerLlmThan(crashed[0].model_id);
      appStore.set({
        crashNotice: `Önceki açılışta ${e?.name ?? 'model'} yüklenirken uygulama kapandı (büyük ihtimalle bellek yetersiz).${
          smaller ? ` ${smaller.name} modelini kullanmanız önerilir.` : ' Bağlam uzunluğunu düşürmeyi deneyin.'
        }`,
      });
    }

    const [hardware, loadAttempts] = await Promise.all([analyzeHardware(), listLoadAttempts()]);
    appStore.set({ hardware, loadAttempts });
    await initDownloads();
    await initNotifications().catch(() => undefined);
    startMonitor();

    appStore.set({ booted: true });
    setIdleStatus();

    // Etkin model kuruluysa ve en son denemesi çökme değilse arka planda yükle.
    const active = settings.activeLlmId;
    if (active && installedPath(active) && !crashed.some((c) => c.model_id === active)) {
      loadModel(active).catch(() => undefined);
    }
  } catch (e) {
    appStore.set({ booted: true, lastError: toTurkishError(e, 'Uygulama başlatılamadı.') });
    setIdleStatus();
  }
}
