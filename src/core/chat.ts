import { createStore } from './store';
import { appStore, setIdleStatus, setStatus, showToast } from './appState';
import {
  addMessage,
  createConversation,
  getMessages,
  renameConversation,
  type MessageRow,
} from './db/repos';
import { toTurkishError, UserFacingError } from './errors';
import { complete, currentContextSize, estimateTokens, isModelLoaded, loadModel, stopGeneration, type ChatMessage } from './llm/engine';
import { buildMemoryContext, systemPrompt } from './memory/context';
import { settingsStore } from './settings';
import { executeTool, toolSchemas, TOOL_LABELS } from './tools/registry';
import { feedStream, flushStream, stopSpeaking, ttsAvailable } from './voice/tts';
import { installedPath } from './models/downloads';

export type UiMessage = {
  id: string;
  role: 'user' | 'assistant' | 'tool';
  content: string;
  toolName?: string;
  ok?: boolean;
  createdAt: number;
  fromVoice?: boolean;
};

export const chatStore = createStore<{
  conversationId: string | null;
  title: string;
  messages: UiMessage[];
  streaming: string | null;
  busy: boolean;
}>({ conversationId: null, title: 'Yeni sohbet', messages: [], streaming: null, busy: false });

let localCounter = 0;
const uid = () => `m${Date.now()}-${++localCounter}`;

function rowToUi(r: MessageRow): UiMessage | null {
  if (r.role === 'system') return null;
  const meta = r.meta ? (JSON.parse(r.meta) as { toolName?: string; ok?: boolean; fromVoice?: boolean }) : {};
  return {
    id: `db${r.id}`,
    role: r.role === 'tool' ? 'tool' : (r.role as 'user' | 'assistant'),
    content: r.content,
    toolName: meta.toolName,
    ok: meta.ok,
    fromVoice: meta.fromVoice,
    createdAt: r.created_at,
  };
}

function push(m: UiMessage) {
  chatStore.set((s) => ({ messages: [...s.messages, m] }));
}

export function newConversation() {
  void stopAll();
  chatStore.set({ conversationId: null, title: 'Yeni sohbet', messages: [], streaming: null, busy: false });
}

export async function openConversation(id: string, title: string) {
  await stopAll();
  const rows = await getMessages(id);
  chatStore.set({
    conversationId: id,
    title,
    messages: rows.map(rowToUi).filter((x): x is UiMessage => !!x),
    streaming: null,
    busy: false,
  });
}

export async function stopAll() {
  await stopGeneration();
  await stopSpeaking();
}

async function persist(role: 'user' | 'assistant' | 'tool', content: string, meta?: object) {
  if (!settingsStore.get().saveConversations) return;
  let id = chatStore.get().conversationId;
  if (!id) {
    const title = content.replace(/\s+/g, ' ').slice(0, 48) || 'Yeni sohbet';
    const c = await createConversation(title);
    id = c.id;
    chatStore.set({ conversationId: id, title });
  }
  await addMessage(id, role, content, meta);
}

/** Model belleğe yüklü değilse aktif modeli yükler. */
async function ensureModel() {
  if (isModelLoaded()) return;
  const active = settingsStore.get().activeLlmId;
  if (!active || !installedPath(active)) {
    throw new UserFacingError('Henüz bir yapay zekâ modeli seçilmedi. Model Yönetimi ekranından bir model indirip etkinleştirin.');
  }
  await loadModel(active);
}

/** Konuşma geçmişini bağlam bütçesine sığacak şekilde (en yeniden geriye) seçer. */
function historyForModel(budgetTokens: number): ChatMessage[] {
  const msgs = chatStore.get().messages.filter((m) => m.role !== 'tool');
  const out: ChatMessage[] = [];
  let used = 0;
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i];
    const t = estimateTokens(m.content) + 6;
    if (used + t > budgetTokens) break;
    used += t;
    out.unshift({ role: m.role, content: m.content });
  }
  return out;
}

export async function sendMessage(text: string, opts: { fromVoice?: boolean } = {}): Promise<void> {
  const content = text.trim();
  if (!content || chatStore.get().busy) return;
  await stopSpeaking();
  chatStore.set({ busy: true, streaming: '' });
  push({ id: uid(), role: 'user', content, createdAt: Date.now(), fromVoice: opts.fromVoice });

  const s = settingsStore.get();
  const speakOut = s.autoSpeak && ttsAvailable();

  try {
    await persist('user', content, { fromVoice: opts.fromVoice });
    await ensureModel();
    setStatus('thinking');

    const nCtx = currentContextSize();
    const memoryBlock = await buildMemoryContext(content, chatStore.get().conversationId, Math.floor(nCtx * 0.15));
    const sys = systemPrompt(memoryBlock);
    const tools = toolSchemas();
    const toolsTokens = estimateTokens(JSON.stringify(tools));
    const historyBudget = Math.max(256, nCtx - estimateTokens(sys) - toolsTokens - s.maxResponseTokens - 96);
    const convo: ChatMessage[] = [{ role: 'system', content: sys }, ...historyForModel(historyBudget)];

    for (let round = 0; round < 3; round++) {
      let spokenLen = 0;
      const out = await complete(convo, {
        tools: round < 2 ? tools : undefined,
        onText: (t) => {
          chatStore.set({ streaming: t });
          if (speakOut && t.length > spokenLen) {
            feedStream(t.slice(spokenLen));
            spokenLen = t.length;
          }
        },
      });

      if (out.toolCalls.length === 0 || round === 2) {
        const final = out.content.trim() || (out.interrupted ? '(Yanıt durduruldu.)' : '(Boş yanıt)');
        if (speakOut) flushStream();
        chatStore.set({ streaming: null });
        push({ id: uid(), role: 'assistant', content: final, createdAt: Date.now() });
        await persist('assistant', final);
        if (out.contextFull) showToast('Bağlam doldu; uzun sohbetlerde yeni sohbet başlatmanız önerilir.', 'info');
        break;
      }

      // Araç çağrıları: doğrula → (gerekirse onay al) → çalıştır → sonucu modele geri ver
      if (speakOut) flushStream();
      convo.push({ role: 'assistant', content: out.content, tool_calls: out.toolCalls });
      if (out.content.trim()) {
        push({ id: uid(), role: 'assistant', content: out.content.trim(), createdAt: Date.now() });
        await persist('assistant', out.content.trim());
      }
      for (const call of out.toolCalls) {
        const name = call.function?.name ?? '';
        setStatus('thinking', TOOL_LABELS[name] ?? name);
        const result = await executeTool(name, call.function?.arguments ?? '{}');
        push({ id: uid(), role: 'tool', content: result.message, toolName: name, ok: result.ok, createdAt: Date.now() });
        await persist('tool', result.message, { toolName: name, ok: result.ok });
        convo.push({ role: 'tool', content: result.message, tool_call_id: call.id, name });
      }
      chatStore.set({ streaming: '' });
      setStatus('thinking');
    }
  } catch (e) {
    const msg = e instanceof UserFacingError ? e.message : toTurkishError(e, 'Yanıt üretilemedi.');
    chatStore.set({ streaming: null });
    push({ id: uid(), role: 'tool', content: msg, toolName: 'error', ok: false, createdAt: Date.now() });
    appStore.set({ lastError: msg });
  } finally {
    chatStore.set({ busy: false, streaming: null });
    if (appStore.get().status === 'thinking') setIdleStatus();
  }
}

export async function renameCurrent(title: string) {
  const id = chatStore.get().conversationId;
  if (!id) return;
  await renameConversation(id, title);
  chatStore.set({ title });
}
