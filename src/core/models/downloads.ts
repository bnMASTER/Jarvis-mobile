import {
  DocumentDirectoryPath,
  exists,
  hash,
  mkdir,
  moveFile,
  read,
  readDir,
  stat,
  unlink,
} from '@dr.pogodin/react-native-fs';
import {
  completeHandler,
  createDownloadTask,
  getExistingDownloadTasks,
  setConfig,
  type DownloadTask,
} from '@kesha-antonov/react-native-background-downloader';
import { createStore } from '../store';
import { toTurkishError } from '../errors';
import { CATALOG, CatalogEntry, getEntry, HfSource, ModelKind } from './catalog';
import { listInstalledModels, markModelInstalled, removeInstalledModel, type InstalledModel } from '../db/repos';
import { settingsStore, updateSettings } from '../settings';

export type DownloadStatus =
  | 'idle'
  | 'resolving'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'extracting'
  | 'done'
  | 'error';

export type DownloadState = {
  status: DownloadStatus;
  bytes: number;
  total: number;
  error?: string;
};

export const downloadStore = createStore<{
  downloads: Record<string, DownloadState>;
  installed: Record<string, InstalledModel>;
}>({ downloads: {}, installed: {} });

const tasks = new Map<string, DownloadTask>();

export function modelsDir(kind: ModelKind): string {
  return `${DocumentDirectoryPath}/models/${kind}`;
}

export function localPathFor(entry: CatalogEntry): string {
  return `${modelsDir(entry.kind)}/${entry.localName}`;
}

function setDl(id: string, patch: Partial<DownloadState>) {
  downloadStore.set((s) => {
    const prev = s.downloads[id] ?? { status: 'idle', bytes: 0, total: 0 };
    return { downloads: { ...s.downloads, [id]: { ...prev, ...patch } } };
  });
}

type Resolved = { url: string; size: number; sha256: string | null };

/**
 * Hugging Face API'sinden dosyanın gerçekten var olduğunu, boyutunu ve SHA-256 özetini doğrular.
 * Birinci kaynak yanıt vermezse yedek kaynak denenir.
 */
async function resolveSource(entry: CatalogEntry): Promise<Resolved> {
  let lastError: unknown = null;
  for (const src of entry.sources) {
    if (src.type === 'url') {
      return { url: src.url, size: src.size, sha256: src.sha256 };
    }
    try {
      return await resolveHf(src);
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError ?? new Error('Model kaynağı bulunamadı');
}

async function resolveHf(src: HfSource): Promise<Resolved> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(`https://huggingface.co/api/models/${src.repo}/tree/main`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`Hugging Face yanıtı: HTTP ${res.status}`);
    const files = (await res.json()) as { path: string; size: number; lfs?: { oid: string; size: number } }[];
    const f = files.find((x) => x.path === src.file);
    if (!f) throw new Error(`${src.repo} deposunda ${src.file} bulunamadı`);
    return {
      url: `https://huggingface.co/${src.repo}/resolve/main/${encodeURIComponent(src.file)}?download=true`,
      size: f.lfs?.size ?? f.size,
      sha256: f.lfs?.oid ?? null,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Uygulama açılışında: kayıtlı modellerin dosyaları gerçekten duruyor mu kontrol et, yarım indirmelere yeniden bağlan. */
export async function initDownloads(): Promise<void> {
  setConfig({ progressInterval: 700, isLogsEnabled: false, showNotificationsEnabled: true });
  await refreshInstalled();
  try {
    const existing = await getExistingDownloadTasks();
    for (const task of existing) {
      const entry = getEntry(task.id);
      if (!entry) continue;
      const meta = (task.metadata ?? {}) as { size?: number; sha256?: string | null };
      tasks.set(entry.id, task);
      attachHandlers(task, entry, { url: '', size: meta.size ?? task.bytesTotal, sha256: meta.sha256 ?? null });
      setDl(entry.id, {
        status: task.state === 'PAUSED' ? 'paused' : 'downloading',
        bytes: task.bytesDownloaded,
        total: task.bytesTotal || entry.approxBytes,
      });
    }
  } catch {
    // native modül yoksa (ör. Expo Go) indirme sürdürülemez
  }
}

export async function refreshInstalled(): Promise<void> {
  const rows = await listInstalledModels();
  const installed: Record<string, InstalledModel> = {};
  for (const r of rows) {
    if (await exists(r.path)) installed[r.id] = r;
    else await removeInstalledModel(r.id);
  }
  downloadStore.set({ installed });
}

export function isInstalled(id: string): boolean {
  return !!downloadStore.get().installed[id];
}

export function installedPath(id: string): string | null {
  return downloadStore.get().installed[id]?.path ?? null;
}

export async function startDownload(id: string): Promise<void> {
  const entry = getEntry(id);
  if (!entry) throw new Error('Bilinmeyen model');
  const cur = downloadStore.get().downloads[id];
  if (cur && ['resolving', 'downloading', 'verifying', 'extracting'].includes(cur.status)) return;
  if (cur?.status === 'paused' && tasks.has(id)) {
    await resumeDownload(id);
    return;
  }

  setDl(id, { status: 'resolving', bytes: 0, total: entry.approxBytes, error: undefined });
  try {
    const resolved = await resolveSource(entry);
    await mkdir(modelsDir(entry.kind));
    const destination = `${modelsDir(entry.kind)}/${entry.localName}${entry.archive ? '.tar.bz2' : ''}.part`;
    const task = createDownloadTask({
      id: entry.id,
      url: resolved.url,
      destination,
      metadata: { size: resolved.size, sha256: resolved.sha256 },
      maxRedirects: 10,
      notificationTitle: `JARVIS: ${entry.name}`,
    });
    tasks.set(entry.id, task);
    attachHandlers(task, entry, resolved);
    setDl(id, { status: 'downloading', total: resolved.size });
    task.start();
  } catch (e) {
    setDl(id, { status: 'error', error: toTurkishError(e, 'İndirme başlatılamadı.') });
  }
}

function attachHandlers(task: DownloadTask, entry: CatalogEntry, resolved: Resolved) {
  task
    .begin(({ expectedBytes }) => {
      setDl(entry.id, { status: 'downloading', total: expectedBytes || resolved.size });
    })
    .progress(({ bytesDownloaded, bytesTotal }) => {
      setDl(entry.id, { status: 'downloading', bytes: bytesDownloaded, total: bytesTotal || resolved.size });
    })
    .done(async ({ location }) => {
      try {
        await completeHandler(entry.id);
      } catch {
        // yok sayılır
      }
      tasks.delete(entry.id);
      const part = `${modelsDir(entry.kind)}/${entry.localName}${entry.archive ? '.tar.bz2' : ''}.part`;
      await finalize(entry, location || part, resolved);
    })
    .error(async ({ error }) => {
      try {
        await completeHandler(entry.id);
      } catch {
        // yok sayılır
      }
      tasks.delete(entry.id);
      setDl(entry.id, { status: 'error', error: toTurkishError(error, 'İndirme başarısız oldu.') });
    });
}

async function finalize(entry: CatalogEntry, partPath: string, resolved: Resolved) {
  try {
    setDl(entry.id, { status: 'verifying' });
    const st = await stat(partPath);
    const size = Number(st.size);
    if (resolved.size > 0 && size !== resolved.size) {
      throw new Error(`integrity: boyut uyuşmuyor (${size} / ${resolved.size})`);
    }
    let digest: string | null = null;
    if (resolved.sha256) {
      digest = (await hash(partPath, 'sha256')).toLowerCase();
      if (digest !== resolved.sha256.toLowerCase()) throw new Error('integrity: SHA-256 uyuşmuyor');
    }
    if (entry.kind === 'llm') {
      const magic = await read(partPath, 4, 0, 'ascii');
      if (magic !== 'GGUF') throw new Error('integrity: geçerli bir GGUF dosyası değil');
    }

    let finalPath = localPathFor(entry);
    if (entry.archive) {
      setDl(entry.id, { status: 'extracting' });
      const { extractArchive } = await import('react-native-sherpa-onnx/extraction');
      if (await exists(finalPath)) await unlink(finalPath);
      const result = await extractArchive(
        { modelId: entry.localName, archivePath: partPath, format: 'tar.bz2', fileSize: size },
        modelsDir(entry.kind),
        { force: true, notificationTitle: 'JARVIS ses modeli açılıyor' },
      );
      if (!result.success) throw new Error('Arşiv açılamadı');
      await unlink(partPath);
      const items = await readDir(finalPath);
      const names = items.map((i) => i.name);
      if (!names.some((n) => n.endsWith('.onnx')) || !names.includes('tokens.txt')) {
        throw new Error('integrity: ses modeli dosyaları eksik');
      }
    } else {
      if (await exists(finalPath)) await unlink(finalPath);
      await moveFile(partPath, finalPath);
    }

    await markModelInstalled({
      id: entry.id,
      kind: entry.kind,
      path: finalPath,
      size,
      sha256: digest,
      installed_at: Date.now(),
    });
    await refreshInstalled();
    setDl(entry.id, { status: 'done', bytes: size, total: size });
    // İlgili türde seçili model yoksa yeni indirileni otomatik seç.
    const cfg = settingsStore.get();
    if (entry.kind === 'llm' && !cfg.activeLlmId) await updateSettings({ activeLlmId: entry.id });
    if (entry.kind === 'stt' && !cfg.sttModelId) await updateSettings({ sttModelId: entry.id });
    if (entry.kind === 'tts' && (cfg.ttsVoiceId === entry.id || !installedPath(cfg.ttsVoiceId)))
      await updateSettings({ ttsVoiceId: entry.id });
  } catch (e) {
    try {
      if (await exists(partPath)) await unlink(partPath);
    } catch {
      // yok sayılır
    }
    setDl(entry.id, { status: 'error', error: toTurkishError(e, 'Doğrulama başarısız oldu.') });
  }
}

export async function pauseDownload(id: string) {
  const t = tasks.get(id);
  if (!t) return;
  await t.pause();
  setDl(id, { status: 'paused' });
}

export async function resumeDownload(id: string) {
  const t = tasks.get(id);
  if (!t) return startDownload(id);
  await t.resume();
  setDl(id, { status: 'downloading' });
}

export async function cancelDownload(id: string) {
  const t = tasks.get(id);
  if (t) {
    await t.stop();
    tasks.delete(id);
  }
  const entry = getEntry(id);
  if (entry) {
    const part = `${modelsDir(entry.kind)}/${entry.localName}${entry.archive ? '.tar.bz2' : ''}.part`;
    if (await exists(part)) await unlink(part);
  }
  setDl(id, { status: 'idle', bytes: 0, error: undefined });
}

export async function deleteModel(id: string) {
  const inst = downloadStore.get().installed[id];
  if (inst && (await exists(inst.path))) await unlink(inst.path);
  await removeInstalledModel(id);
  await refreshInstalled();
  setDl(id, { status: 'idle', bytes: 0, error: undefined });
  const st = settingsStore.get();
  if (st.activeLlmId === id) await updateSettings({ activeLlmId: installedOfKind('llm')[0]?.id ?? null });
  if (st.sttModelId === id) await updateSettings({ sttModelId: installedOfKind('stt')[0]?.id ?? null });
}

export function installedOfKind(kind: ModelKind): CatalogEntry[] {
  const inst = downloadStore.get().installed;
  return CATALOG.filter((e) => e.kind === kind && inst[e.id]);
}
