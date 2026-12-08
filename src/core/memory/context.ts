import { listMemories, listNotes, listReminders, listTasks, searchMessages, type Memory } from '../db/repos';
import { keywords, normalizeTr } from '../llm/text';
import { estimateTokens } from '../llm/engine';
import { formatDateTr } from '../tools/registry';
import { settingsStore } from '../settings';

/**
 * Her mesajda tüm geçmişi göndermek yerine, yalnızca soruyla ilgili hafıza kayıtları,
 * notlar, görevler ve eski konuşma parçaları seçilerek bağlama eklenir.
 */

function score(text: string, terms: string[]): number {
  if (!terms.length) return 0;
  const norm = normalizeTr(text);
  let s = 0;
  for (const t of terms) if (norm.includes(t)) s += 1;
  return s;
}

const PAST_HINTS = ['daha önce', 'geçen', 'hatırlıyor', 'demiştim', 'söylemiştim', 'konuşmuştuk', 'önceki'];
const TASK_HINTS = ['görev', 'yapılacak', 'iş listes', 'todo', 'yapmam gereken'];
const REMINDER_HINTS = ['hatırlat', 'alarm', 'bugün', 'yarın', 'program', 'ajanda', 'zamanlayıcı'];
const NOTE_HINTS = ['not'];

export async function buildMemoryContext(query: string, conversationId: string | null, tokenBudget: number): Promise<string> {
  if (!settingsStore.get().useMemory) return '';
  const q = query.toLocaleLowerCase('tr-TR');
  const terms = keywords(query);
  const sections: string[] = [];

  // 1) Kalıcı hafıza: sabitlenmiş + tercihler her zaman, diğerleri ilgiye göre
  const memories = await listMemories();
  const always = memories.filter((m) => m.pinned || m.kind === 'preference').slice(0, 8);
  const scored = memories
    .filter((m) => !always.includes(m))
    .map((m) => ({ m, s: score(m.content, terms) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 6)
    .map((x) => x.m);
  const mem: Memory[] = [...always, ...scored];
  if (mem.length) sections.push('Kullanıcı hakkında bilinenler:\n' + mem.map((m) => `- ${m.content}`).join('\n'));

  // 2) Notlar
  const notes = await listNotes(100);
  const relNotes = notes
    .map((n) => ({ n, s: score(`${n.title} ${n.body}`, terms) + (NOTE_HINTS.some((h) => q.includes(h)) ? 0.5 : 0) }))
    .filter((x) => x.s >= 1)
    .sort((a, b) => b.s - a.s)
    .slice(0, 3);
  if (relNotes.length)
    sections.push('İlgili notlar:\n' + relNotes.map(({ n }) => `- ${n.title}: ${n.body.slice(0, 200)}`).join('\n'));

  // 3) Görevler
  if (TASK_HINTS.some((h) => q.includes(h))) {
    const tasks = (await listTasks(false)).slice(0, 8);
    if (tasks.length)
      sections.push(
        'Açık görevler:\n' +
          tasks.map((t) => `- ${t.title}${t.due_at ? ` (son: ${formatDateTr(new Date(t.due_at))})` : ''}`).join('\n'),
      );
  }

  // 4) Yaklaşan hatırlatıcılar
  if (REMINDER_HINTS.some((h) => q.includes(h))) {
    const rem = (await listReminders(true)).slice(0, 6);
    if (rem.length)
      sections.push('Yaklaşan hatırlatıcılar:\n' + rem.map((r) => `- ${formatDateTr(new Date(r.fire_at))}: ${r.title}`).join('\n'));
  }

  // 5) Eski konuşmalardan ilgili kullanıcı mesajları
  if (PAST_HINTS.some((h) => q.includes(h)) && terms.length) {
    const past = await searchMessages(terms.slice(0, 4), conversationId, 4);
    if (past.length)
      sections.push(
        'Önceki konuşmalardan ilgili ifadeler:\n' +
          past.map((m) => `- (${formatDateTr(new Date(m.created_at)).slice(0, 10)}) "${m.content.slice(0, 200)}"`).join('\n'),
      );
  }

  // Bütçeye sığdır
  let out = '';
  for (const s of sections) {
    if (estimateTokens(out + s) > tokenBudget) break;
    out += (out ? '\n\n' : '') + s;
  }
  return out;
}

export function systemPrompt(memoryBlock: string): string {
  const s = settingsStore.get();
  const nowText = formatDateTr(new Date());
  const iso = (() => {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  })();
  return [
    'Sen JARVIS adında, tamamen telefonda çevrimdışı çalışan kişisel bir yapay zekâ asistanısın.',
    'Her zaman Türkçe, kibar, net ve kısa yanıt ver. Gereksiz uzun açıklama yapma; sesli okunacağını düşünerek yaz.',
    s.userName ? `Kullanıcının adı: ${s.userName}.` : '',
    `Şu anki tarih ve saat: ${nowText} (ISO: ${iso}).`,
    'Telefonda bir işlem gerekiyorsa (not, görev, hatırlatıcı, alarm, zamanlayıcı, takvim, uygulama açma, cihaz durumu, hafızaya kaydetme) uygun aracı çağır.',
    'Tarih/saat parametrelerini YYYY-MM-DDTHH:mm biçiminde, yerel saate göre hesapla. Bilgi eksik veya belirsizse aracı çağırmadan önce kullanıcıya sor.',
    'Yalnızca kullanıcı açıkça isterse "remember" aracıyla hafızaya kaydet. Bir işlemi yapmadıysan yaptım deme.',
    'Bilmediğin veya internet gerektiren güncel bilgiler için bunu açıkça belirt; uydurma.',
    memoryBlock ? `\n${memoryBlock}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}
