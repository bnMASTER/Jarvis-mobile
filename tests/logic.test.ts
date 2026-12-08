/**
 * Saf mantık testleri (native modül gerektirmez).
 * Çalıştırma: npm run test:logic
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOG, GB, MB, entriesOfKind, formatBytes, getEntry } from '../src/core/models/catalog';
import {
  assessAllLlms,
  assessLlm,
  defaultContextLength,
  recommendLlm,
  recommendStt,
  smallerLlmThan,
} from '../src/core/models/recommender';
import { cleanModelOutput, keywords, splitSentences, textForSpeech } from '../src/core/llm/text';
import type { HardwareProfile } from '../src/core/hardware';
import type { LoadAttempt } from '../src/core/db/repos';

function hw(totalGb: number, availGb: number, freeGb = 64): HardwareProfile {
  return {
    deviceName: 'Test',
    manufacturer: 'Test',
    os: 'Android',
    osVersion: '15',
    isPhysicalDevice: true,
    totalRamBytes: totalGb * GB,
    availableRamBytes: availGb * GB,
    availableRamEstimated: false,
    isLowRamDevice: totalGb < 3.5,
    cpuArchitectures: ['arm64-v8a'],
    cpuCores: 8,
    cpuFeatures: ['asimddp'],
    soc: 'test',
    totalStorageBytes: 128 * GB,
    freeStorageBytes: freeGb * GB,
    accelerators: [],
    supportsDotProd: true,
    supportsI8mm: false,
    supportsFp16: true,
    thermalStatus: 0,
    powerSaveMode: false,
    analyzedAt: 0,
  };
}

test('katalog: Qwen 3.5 0.8B/2B/4B Q4_K_M ve çok dilli Whisper içerir', () => {
  const llms = entriesOfKind('llm');
  assert.deepEqual(
    llms.map((e) => e.llm?.paramsB),
    [0.8, 2, 4],
  );
  for (const e of llms) {
    assert.equal(e.llm?.quant, 'Q4_K_M');
    assert.ok(e.sources[0].type === 'hf' && e.sources[0].file.endsWith('Q4_K_M.gguf'));
  }
  for (const e of entriesOfKind('stt')) assert.ok(!e.localName.includes('.en'), 'yalnızca İngilizce model olmamalı');
  for (const e of entriesOfKind('tts')) {
    const s = e.sources[0];
    assert.ok(s.type === 'url' && /^[0-9a-f]{64}$/.test(s.sha256));
  }
  assert.equal(new Set(CATALOG.map((e) => e.id)).size, CATALOG.length, 'kimlikler benzersiz');
});

test('bağlam uzunluğu RAM’e göre seçilir', () => {
  assert.equal(defaultContextLength(3 * GB), 2048);
  assert.equal(defaultContextLength(6 * GB), 4096);
  assert.equal(defaultContextLength(12 * GB), 8192);
});

test('3 GB cihazda 0.8B önerilir, 4B uygun değildir', () => {
  const list = assessAllLlms(hw(3, 1.4), []);
  const rec = recommendLlm(list);
  assert.equal(rec.recommended.entry.id, 'qwen3.5-0.8b-q4km');
  assert.equal(list.find((a) => a.entry.id === 'qwen3.5-4b-q4km')!.compatibility, 'uygun-degil');
});

test('8 GB cihazda yeterli boş bellekle 2B veya 4B önerilir', () => {
  const rec = recommendLlm(assessAllLlms(hw(8, 4.5), []));
  assert.ok(['qwen3.5-2b-q4km', 'qwen3.5-4b-q4km'].includes(rec.recommended.entry.id));
});

test('12 GB cihazda 4B önerilir', () => {
  const rec = recommendLlm(assessAllLlms(hw(12, 7), []));
  assert.equal(rec.recommended.entry.id, 'qwen3.5-4b-q4km');
});

test('yalnızca toplam RAM değil: boş bellek azsa model "sınırda" olur', () => {
  const a = assessLlm(getEntry('qwen3.5-2b-q4km')!, hw(8, 1.0), { nCtx: 4096 });
  assert.equal(a.compatibility, 'riskli');
});

test('önceki çökme kaydı uyumluluğu düşürür ve daha küçük model önerilir', () => {
  const crash: LoadAttempt = {
    id: 1,
    model_id: 'qwen3.5-4b-q4km',
    n_ctx: 4096,
    gpu_layers: 0,
    status: 'crashed',
    error: null,
    load_ms: null,
    tokens_per_sec: null,
    created_at: 0,
  };
  const list = assessAllLlms(hw(12, 7), [crash], {}, 4096);
  const a4 = list.find((a) => a.entry.id === 'qwen3.5-4b-q4km')!;
  assert.notEqual(a4.compatibility, 'uygun');
  assert.equal(recommendLlm(list).recommended.entry.id, 'qwen3.5-2b-q4km');
  assert.equal(smallerLlmThan('qwen3.5-4b-q4km')?.id, 'qwen3.5-2b-q4km');
  assert.equal(smallerLlmThan('qwen3.5-0.8b-q4km'), undefined);
});

test('depolama yetersizse indirme uygun değildir', () => {
  const a = assessLlm(getEntry('qwen3.5-4b-q4km')!, hw(12, 7, 1), {});
  assert.equal(a.compatibility, 'uygun-degil');
});

test('uygun model yoksa en küçük model önerilir', () => {
  const rec = recommendLlm(assessAllLlms(hw(1.5, 0.3), []));
  assert.equal(rec.recommended.entry.id, 'qwen3.5-0.8b-q4km');
});

test('ses tanıma modeli RAM’e göre seçilir', () => {
  assert.equal(recommendStt(hw(4, 2)).id, 'whisper-base-q5_1');
  assert.equal(recommendStt(hw(8, 4)).id, 'whisper-small-q5_1');
});

test('düşünme blokları ve araç etiketleri kullanıcıdan gizlenir', () => {
  assert.equal(cleanModelOutput('<think>uzun düşünce</think>Merhaba!'), 'Merhaba!');
  assert.equal(cleanModelOutput('Merhaba <think>yarım kalan'), 'Merhaba ');
  assert.equal(cleanModelOutput('Tamam.<tool_call>{"name":"x"}</tool_call>'), 'Tamam.');
  assert.equal(cleanModelOutput('Not alıyorum <tool_call>{"na'), 'Not alıyorum ');
});

test('akış hâlindeki metin cümlelere bölünür', () => {
  const r = splitSentences('Merhaba efendim. Bugün hava güzel! Yarın');
  assert.deepEqual(r.sentences, ['Merhaba efendim.', 'Bugün hava güzel!']);
  assert.equal(r.rest, 'Yarın');
});

test('seslendirme metni markdown ve bağlantılardan arındırılır', () => {
  assert.equal(textForSpeech('**Önemli:** bkz. https://ornek.com `kod`'), 'Önemli: bkz. bağlantı kod');
});

test('Türkçe anahtar sözcük çıkarımı (İ/ı duyarlı, gereksiz kelimeler hariç)', () => {
  const k = keywords('İSTANBUL toplantısını bana hatırlat lütfen');
  assert.ok(k.includes('istan'));
  assert.ok(!k.includes('bana'));
  assert.ok(!k.includes('lütfen'));
});

test('bayt biçimlendirme', () => {
  assert.equal(formatBytes(533 * MB), '533 MB');
  assert.equal(formatBytes(2.74 * GB), '2.74 GB');
  assert.equal(formatBytes(0), '—');
});
