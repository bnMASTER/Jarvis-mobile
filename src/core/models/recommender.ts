import type { HardwareProfile } from '../hardware';
import type { LoadAttempt } from '../db/repos';
import { CATALOG, CatalogEntry, GB, MB, entriesOfKind, formatBytes } from './catalog';

export type Compatibility = 'uygun' | 'riskli' | 'uygun-degil';

export type LlmAssessment = {
  entry: CatalogEntry;
  fileBytes: number;
  nCtx: number;
  estimatedRuntimeBytes: number;
  compatibility: Compatibility;
  reasons: string[];
  lastLoad?: LoadAttempt;
};

/** Cihaz belleğine göre başlangıç bağlam uzunluğu (token). */
export function defaultContextLength(totalRam: number): number {
  if (totalRam < 4.5 * GB) return 2048;
  if (totalRam < 9 * GB) return 4096;
  return 8192;
}

export function estimateRuntimeBytes(entry: CatalogEntry, fileBytes: number, nCtx: number): number {
  const spec = entry.llm;
  if (!spec) return fileBytes;
  // Model ağırlıkları (mmap) + KV önbellek + hesaplama tamponları + %10 güvenlik payı
  const kv = spec.kvBytesPerToken * nCtx;
  return Math.round((fileBytes + kv + spec.overheadBytes) * 1.1);
}

/**
 * Tek bir modelin cihaza uygunluğunu değerlendirir.
 * Yalnızca toplam RAM'e bakılmaz: kullanılabilir bellek, gerçek dosya boyutu,
 * bağlam uzunluğu, boş depolama ve bu cihazdaki önceki yükleme sonuçları birlikte değerlendirilir.
 */
export function assessLlm(
  entry: CatalogEntry,
  hw: HardwareProfile,
  opts: { nCtx?: number; actualFileBytes?: number; attempts?: LoadAttempt[]; installed?: boolean } = {},
): LlmAssessment {
  const reasons: string[] = [];
  const fileBytes = opts.actualFileBytes ?? entry.approxBytes;
  const nCtx = opts.nCtx ?? defaultContextLength(hw.totalRamBytes);
  const need = estimateRuntimeBytes(entry, fileBytes, nCtx);

  // Android, kullanılabilir belleği önbellekleri saymadan düşük bildirebilir;
  // bu yüzden toplam belleğin bir oranını da üst sınır olarak dikkate alıyoruz.
  const comfortable = Math.max(hw.availableRamBytes * 0.9, 0);
  const ceiling = hw.totalRamBytes * 0.55;

  let compat: Compatibility;
  if (need <= comfortable && need <= ceiling) {
    compat = 'uygun';
    reasons.push(`Tahmini bellek ihtiyacı ${formatBytes(need)}; kullanılabilir bellek ${formatBytes(hw.availableRamBytes)}.`);
  } else if (need <= ceiling) {
    compat = 'riskli';
    reasons.push(
      `Tahmini ${formatBytes(need)} gerekiyor; şu an boş bellek ${formatBytes(hw.availableRamBytes)}. Arka plandaki uygulamaları kapatmak gerekebilir.`,
    );
  } else {
    compat = 'uygun-degil';
    reasons.push(`Tahmini ${formatBytes(need)} bellek gerekiyor; bu cihaz için fazla (toplam ${formatBytes(hw.totalRamBytes)}).`);
  }

  if (hw.isLowRamDevice && entry.llm && entry.llm.paramsB > 1 && compat === 'uygun') {
    compat = 'riskli';
    reasons.push('Cihaz "düşük bellekli" olarak işaretlenmiş.');
  }

  if (!opts.installed && hw.freeStorageBytes > 0 && hw.freeStorageBytes < fileBytes + 300 * MB) {
    compat = 'uygun-degil';
    reasons.push(`Boş depolama yetersiz (${formatBytes(hw.freeStorageBytes)} boş, ${formatBytes(fileBytes)} gerekli).`);
  }

  const attempts = (opts.attempts ?? []).filter((a) => a.model_id === entry.id);
  const last = attempts[0];
  if (last) {
    if (last.status === 'crashed' || last.status === 'failed') {
      // Aynı veya daha büyük bağlamda başarısız olduysa uyumsuz say.
      if (last.n_ctx <= nCtx) {
        compat = compat === 'uygun' ? 'riskli' : 'uygun-degil';
        reasons.push(`Bu cihazda daha önce yüklenemedi (${last.n_ctx} token bağlam). Daha küçük model veya bağlam önerilir.`);
      }
    } else if (last.status === 'ok') {
      reasons.push(
        `Bu cihazda başarıyla yüklendi${last.tokens_per_sec ? ` (~${last.tokens_per_sec.toFixed(1)} token/sn)` : ''}.`,
      );
      if (compat === 'riskli') compat = 'uygun';
    }
  }

  return { entry, fileBytes, nCtx, estimatedRuntimeBytes: need, compatibility: compat, reasons, lastLoad: last };
}

export function assessAllLlms(
  hw: HardwareProfile,
  attempts: LoadAttempt[],
  installedSizes: Record<string, number> = {},
  nCtx?: number,
): LlmAssessment[] {
  return entriesOfKind('llm').map((e) =>
    assessLlm(e, hw, {
      nCtx,
      attempts,
      actualFileBytes: installedSizes[e.id],
      installed: installedSizes[e.id] != null,
    }),
  );
}

/** En büyük "uygun" modeli; yoksa en küçük modeli önerir. */
export function recommendLlm(assessments: LlmAssessment[]): { recommended: LlmAssessment; note: string } {
  const sorted = [...assessments].sort((a, b) => (b.entry.llm?.paramsB ?? 0) - (a.entry.llm?.paramsB ?? 0));
  const ok = sorted.find((a) => a.compatibility === 'uygun');
  if (ok) return { recommended: ok, note: `${ok.entry.name} bu cihaz için en uygun model.` };
  const risky = sorted.filter((a) => a.compatibility === 'riskli').pop();
  if (risky)
    return {
      recommended: risky,
      note: `${risky.entry.name} çalışabilir ama bellek sınırda. Diğer uygulamaları kapatmanız önerilir.`,
    };
  const smallest = sorted[sorted.length - 1];
  return {
    recommended: smallest,
    note: 'Cihaz belleği çok sınırlı. En küçük model öneriliyor; bağlam uzunluğunu 1024’e düşürmeniz gerekebilir.',
  };
}

export function recommendStt(hw: HardwareProfile): CatalogEntry {
  const small = CATALOG.find((e) => e.id === 'whisper-small-q5_1')!;
  const base = CATALOG.find((e) => e.id === 'whisper-base-q5_1')!;
  return hw.totalRamBytes >= 5.5 * GB ? small : base;
}

/** Daha küçük bir alternatif öner (bellek hatası sonrası). */
export function smallerLlmThan(id: string): CatalogEntry | undefined {
  const llms = entriesOfKind('llm').sort((a, b) => (a.llm?.paramsB ?? 0) - (b.llm?.paramsB ?? 0));
  const idx = llms.findIndex((e) => e.id === id);
  return idx > 0 ? llms[idx - 1] : undefined;
}
