/**
 * Model kataloğu. Yalnızca güvenilir kaynaklar kullanılır:
 *  - Hugging Face (unsloth / bartowski / ggerganov resmi depoları)
 *  - GitHub: k2-fsa/sherpa-onnx resmi "tts-models" sürüm dosyaları
 *
 * Hugging Face dosyalarının gerçek boyutu ve SHA-256 özeti indirmeden hemen önce
 * Hugging Face API'sinden okunur (bkz. downloads.ts). Buradaki boyutlar yalnızca
 * tahmini gösterim ve uyumluluk hesabı içindir.
 */

export type ModelKind = 'llm' | 'stt' | 'tts';

export type HfSource = { type: 'hf'; repo: string; file: string };
export type UrlSource = { type: 'url'; url: string; sha256: string; size: number };

export type LlmSpec = {
  /** Parametre sayısı (milyar) */
  paramsB: number;
  /** Tam dikkat katmanları için token başına KV önbellek (f16, bayt) — tahmini */
  kvBytesPerToken: number;
  /** Hesaplama tamponları vb. sabit ek yük (bayt) — tahmini */
  overheadBytes: number;
  quant: string;
};

export type CatalogEntry = {
  id: string;
  kind: ModelKind;
  name: string;
  description: string;
  license: string;
  approxBytes: number;
  sources: (HfSource | UrlSource)[];
  /** Yerel dosya/dizin adı */
  localName: string;
  /** Arşiv mi? (tar.bz2 açılacak) */
  archive?: boolean;
  llm?: LlmSpec;
  /** STT için */
  sttQuality?: 'temel' | 'iyi';
};

const MB = 1024 * 1024;
const GB = 1024 * MB;

export const CATALOG: CatalogEntry[] = [
  // ---------------- Yapay zekâ dil modelleri (Qwen 3.5) ----------------
  {
    id: 'qwen3.5-0.8b-q4km',
    kind: 'llm',
    name: 'Qwen 3.5 0.8B',
    description: 'En hafif model. 3-4 GB RAM’li telefonlar için. Hızlı, kısa yanıtlar.',
    license: 'Apache-2.0 (Qwen)',
    approxBytes: 533 * MB,
    localName: 'Qwen3.5-0.8B-Q4_K_M.gguf',
    sources: [
      { type: 'hf', repo: 'unsloth/Qwen3.5-0.8B-GGUF', file: 'Qwen3.5-0.8B-Q4_K_M.gguf' },
      { type: 'hf', repo: 'bartowski/Qwen_Qwen3.5-0.8B-GGUF', file: 'Qwen_Qwen3.5-0.8B-Q4_K_M.gguf' },
    ],
    llm: { paramsB: 0.8, kvBytesPerToken: 12 * 1024, overheadBytes: 300 * MB, quant: 'Q4_K_M' },
  },
  {
    id: 'qwen3.5-2b-q4km',
    kind: 'llm',
    name: 'Qwen 3.5 2B',
    description: 'Dengeli seçenek. 6 GB ve üzeri RAM’li telefonlar için önerilir.',
    license: 'Apache-2.0 (Qwen)',
    approxBytes: 1.28 * GB,
    localName: 'Qwen3.5-2B-Q4_K_M.gguf',
    sources: [
      { type: 'hf', repo: 'unsloth/Qwen3.5-2B-GGUF', file: 'Qwen3.5-2B-Q4_K_M.gguf' },
      { type: 'hf', repo: 'bartowski/Qwen_Qwen3.5-2B-GGUF', file: 'Qwen_Qwen3.5-2B-Q4_K_M.gguf' },
    ],
    llm: { paramsB: 2, kvBytesPerToken: 24 * 1024, overheadBytes: 400 * MB, quant: 'Q4_K_M' },
  },
  {
    id: 'qwen3.5-4b-q4km',
    kind: 'llm',
    name: 'Qwen 3.5 4B',
    description: 'En yetenekli model. 8 GB ve üzeri RAM’li üst seviye telefonlar için.',
    license: 'Apache-2.0 (Qwen)',
    approxBytes: 2.74 * GB,
    localName: 'Qwen3.5-4B-Q4_K_M.gguf',
    sources: [
      { type: 'hf', repo: 'unsloth/Qwen3.5-4B-GGUF', file: 'Qwen3.5-4B-Q4_K_M.gguf' },
      { type: 'hf', repo: 'bartowski/Qwen_Qwen3.5-4B-GGUF', file: 'Qwen_Qwen3.5-4B-Q4_K_M.gguf' },
    ],
    llm: { paramsB: 4, kvBytesPerToken: 32 * 1024, overheadBytes: 500 * MB, quant: 'Q4_K_M' },
  },

  // ---------------- Ses tanıma (Whisper, çok dilli — Türkçe destekli) ----------------
  {
    id: 'whisper-base-q5_1',
    kind: 'stt',
    name: 'Whisper Base (çok dilli)',
    description: 'Hafif Türkçe ses tanıma. Düşük donanımlı telefonlar için.',
    license: 'MIT (OpenAI Whisper / whisper.cpp)',
    approxBytes: 57 * MB,
    localName: 'ggml-base-q5_1.bin',
    sources: [{ type: 'hf', repo: 'ggerganov/whisper.cpp', file: 'ggml-base-q5_1.bin' }],
    sttQuality: 'temel',
  },
  {
    id: 'whisper-small-q5_1',
    kind: 'stt',
    name: 'Whisper Small (çok dilli)',
    description: 'Daha doğru Türkçe tanıma. 6 GB ve üzeri RAM önerilir.',
    license: 'MIT (OpenAI Whisper / whisper.cpp)',
    approxBytes: 181 * MB,
    localName: 'ggml-small-q5_1.bin',
    sources: [{ type: 'hf', repo: 'ggerganov/whisper.cpp', file: 'ggml-small-q5_1.bin' }],
    sttQuality: 'iyi',
  },

  // ---------------- Türkçe seslendirme (Piper / VITS — sherpa-onnx paketleri) ----------------
  {
    id: 'piper-tr-fahrettin',
    kind: 'tts',
    name: 'Türkçe ses: Fahrettin (erkek)',
    description: 'Piper "fahrettin-medium". Veri seti lisansı CC0 — serbestçe dağıtılabilir.',
    license: 'Model: MIT (Piper) · Veri: CC0 · espeak-ng-data: GPL-3.0',
    approxBytes: 67212827,
    localName: 'vits-piper-tr_TR-fahrettin-medium',
    archive: true,
    sources: [
      {
        type: 'url',
        url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-tr_TR-fahrettin-medium.tar.bz2',
        sha256: '2ee3c18b5dc0a5faf913f995b027163befa6e7a6ad2f5c6b8a2e99fe1aad8b6d',
        size: 67212827,
      },
    ],
  },
  {
    id: 'piper-tr-fettah',
    kind: 'tts',
    name: 'Türkçe ses: Fettah (erkek)',
    description: 'Piper "fettah-medium". Veri seti lisansı CC0.',
    license: 'Model: MIT (Piper) · Veri: CC0 · espeak-ng-data: GPL-3.0',
    approxBytes: 67174342,
    localName: 'vits-piper-tr_TR-fettah-medium',
    archive: true,
    sources: [
      {
        type: 'url',
        url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-tr_TR-fettah-medium.tar.bz2',
        sha256: '314a9910616fb17be882c77f0bcf76796a1914d4d606f3c984f9094cb9abf1e5',
        size: 67174342,
      },
    ],
  },
  {
    id: 'piper-tr-dfki',
    kind: 'tts',
    name: 'Türkçe ses: DFKI (yalnızca kişisel kullanım)',
    description: 'Piper "dfki-medium". Veri seti CC BY-NC-SA 4.0: ticari kullanım yasaktır.',
    license: 'Model: MIT (Piper) · Veri: CC BY-NC-SA 4.0 · espeak-ng-data: GPL-3.0',
    approxBytes: 67201221,
    localName: 'vits-piper-tr_TR-dfki-medium',
    archive: true,
    sources: [
      {
        type: 'url',
        url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-tr_TR-dfki-medium.tar.bz2',
        sha256: 'b63babaefcdd63202c7079aba25b72a2013825ad5895e2aeff03d1ae5a5b3bbf',
        size: 67201221,
      },
    ],
  },
];

export const DEFAULT_TTS_ID = 'piper-tr-fahrettin';

export function getEntry(id: string): CatalogEntry | undefined {
  return CATALOG.find((e) => e.id === id);
}

export function entriesOfKind(kind: ModelKind): CatalogEntry[] {
  return CATALOG.filter((e) => e.kind === kind);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes >= GB) return `${(bytes / GB).toFixed(2)} GB`;
  if (bytes >= MB) return `${Math.round(bytes / MB)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export { MB, GB };
