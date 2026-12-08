/**
 * Model çıktısını kullanıcıya gösterilecek hâle getirir:
 * - <think>…</think> düşünme bloklarını (kapanmamış olanlar dahil) kaldırır
 * - <tool_call>…</tool_call> etiketlerini gizler
 */
export function cleanModelOutput(text: string): string {
  let t = text;
  t = t.replace(/<think>[\s\S]*?<\/think>/g, '');
  const openThink = t.indexOf('<think>');
  if (openThink !== -1) t = t.slice(0, openThink);
  t = t.replace(/<tool_call>[\s\S]*?<\/tool_call>/g, '');
  const openTool = t.indexOf('<tool_call>');
  if (openTool !== -1) t = t.slice(0, openTool);
  t = t.replace(/<\|im_(start|end)\|>/g, '');
  return t.replace(/^\s+/, '');
}

/** Seslendirme için metni sadeleştirir (markdown, bağlantı, emoji vb.). */
export function textForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' Kod bloğu ekranda. ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/https?:\/\/\S+/g, ' bağlantı ')
    .replace(/[*_#>|~]+/g, ' ')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Akış hâlindeki metinden tamamlanmış cümleleri ayırır. */
export function splitSentences(buffer: string): { sentences: string[]; rest: string } {
  const sentences: string[] = [];
  const re = /[^.!?…:\n]+[.!?…:\n]+(\s|$)/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(buffer)) !== null) {
    const s = m[0].trim();
    if (s.length > 0) sentences.push(s);
    lastIndex = re.lastIndex;
  }
  return { sentences, rest: buffer.slice(lastIndex) };
}

/** Türkçe karakterlere duyarlı küçük harfe çevirme ve sözcüklere ayırma. */
export function normalizeTr(text: string): string {
  return text.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}\s]/gu, ' ');
}

const STOPWORDS = new Set(
  'acaba ama ancak artık aslında az bana bazı belki ben beni benim bir biraz birkaç biz bize bizi bu buna bunu bunun çok çünkü da daha de değil diye en gibi hem hep hepsi her hiç için ile ise kadar ki kim mi mı mu mü nasıl ne neden nerede niye o olan olarak olsun on ona onu onun öyle sadece şey şu sen sana seni siz ve veya ya yani yok var lütfen bana söyle misin musun mısın merhaba selam tamam evet hayır jarvis'.split(
    ' ',
  ),
);

/** Basit anahtar sözcük çıkarımı (Türkçe ekler için 5 harflik kök yaklaşımı). */
export function keywords(text: string): string[] {
  const words = normalizeTr(text)
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  const stems = words.map((w) => (w.length > 5 ? w.slice(0, 5) : w));
  return Array.from(new Set(stems));
}
