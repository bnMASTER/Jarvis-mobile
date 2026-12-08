import { getDb } from './database';

export type Role = 'user' | 'assistant' | 'system' | 'tool';

export type Conversation = { id: string; title: string; created_at: number; updated_at: number };
export type MessageRow = {
  id: number;
  conversation_id: string;
  role: Role;
  content: string;
  meta: string | null;
  created_at: number;
};
export type MemoryKind = 'preference' | 'fact' | 'info';
export type Memory = {
  id: number;
  kind: MemoryKind;
  content: string;
  pinned: number;
  created_at: number;
  updated_at: number;
};
export type Note = { id: number; title: string; body: string; created_at: number; updated_at: number };
export type Task = {
  id: number;
  title: string;
  done: number;
  due_at: number | null;
  created_at: number;
  completed_at: number | null;
};
export type ReminderKind = 'reminder' | 'timer' | 'alarm';
export type Reminder = {
  id: number;
  kind: ReminderKind;
  title: string;
  body: string;
  fire_at: number;
  notification_id: string | null;
  created_at: number;
};
export type InstalledModel = {
  id: string;
  kind: string;
  path: string;
  size: number;
  sha256: string | null;
  installed_at: number;
};
export type LoadAttempt = {
  id: number;
  model_id: string;
  n_ctx: number;
  gpu_layers: number;
  status: 'pending' | 'ok' | 'failed' | 'crashed';
  error: string | null;
  load_ms: number | null;
  tokens_per_sec: number | null;
  created_at: number;
};

const now = () => Date.now();
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

// ---------- Ayarlar ----------
export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    JSON.stringify(value),
  );
}

export async function getAllSettings(): Promise<Record<string, unknown>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
  const out: Record<string, unknown> = {};
  for (const r of rows) {
    try {
      out[r.key] = JSON.parse(r.value);
    } catch {
      // bozuk ayar yok sayılır
    }
  }
  return out;
}

// ---------- Konuşmalar ----------
export async function createConversation(title = 'Yeni sohbet'): Promise<Conversation> {
  const db = await getDb();
  const c: Conversation = { id: newId(), title, created_at: now(), updated_at: now() };
  await db.runAsync(
    'INSERT INTO conversations (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)',
    c.id,
    c.title,
    c.created_at,
    c.updated_at,
  );
  return c;
}

export async function listConversations(limit = 100): Promise<(Conversation & { message_count: number })[]> {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT c.*, (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count
     FROM conversations c ORDER BY c.updated_at DESC LIMIT ?`,
    limit,
  );
}

export async function renameConversation(id: string, title: string) {
  const db = await getDb();
  await db.runAsync('UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?', title, now(), id);
}

export async function deleteConversation(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM messages WHERE conversation_id = ?', id);
  await db.runAsync('DELETE FROM conversations WHERE id = ?', id);
}

export async function addMessage(conversationId: string, role: Role, content: string, meta?: object): Promise<MessageRow> {
  const db = await getDb();
  const ts = now();
  const res = await db.runAsync(
    'INSERT INTO messages (conversation_id, role, content, meta, created_at) VALUES (?, ?, ?, ?, ?)',
    conversationId,
    role,
    content,
    meta ? JSON.stringify(meta) : null,
    ts,
  );
  await db.runAsync('UPDATE conversations SET updated_at = ? WHERE id = ?', ts, conversationId);
  return {
    id: res.lastInsertRowId,
    conversation_id: conversationId,
    role,
    content,
    meta: meta ? JSON.stringify(meta) : null,
    created_at: ts,
  };
}

export async function getMessages(conversationId: string, limit = 500): Promise<MessageRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<MessageRow>(
    'SELECT * FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT ?',
    conversationId,
    limit,
  );
  return rows.reverse();
}

export async function searchMessages(terms: string[], excludeConversation: string | null, limit = 4): Promise<MessageRow[]> {
  if (terms.length === 0) return [];
  const db = await getDb();
  const where = terms.map(() => 'LOWER(content) LIKE ?').join(' OR ');
  const params: (string | number)[] = terms.map((t) => `%${t}%`);
  let sql = `SELECT * FROM messages WHERE role = 'user' AND (${where})`;
  if (excludeConversation) {
    sql += ' AND conversation_id != ?';
    params.push(excludeConversation);
  }
  sql += ' ORDER BY id DESC LIMIT ?';
  params.push(limit);
  return db.getAllAsync<MessageRow>(sql, params);
}

// ---------- Kalıcı hafıza ----------
export async function listMemories(): Promise<Memory[]> {
  const db = await getDb();
  return db.getAllAsync<Memory>('SELECT * FROM memories ORDER BY pinned DESC, updated_at DESC');
}

export async function addMemory(kind: MemoryKind, content: string, pinned = false): Promise<number> {
  const db = await getDb();
  const existing = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM memories WHERE LOWER(content) = LOWER(?)',
    content.trim(),
  );
  if (existing) return existing.id;
  const res = await db.runAsync(
    'INSERT INTO memories (kind, content, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    kind,
    content.trim(),
    pinned ? 1 : 0,
    now(),
    now(),
  );
  return res.lastInsertRowId;
}

export async function updateMemory(id: number, patch: Partial<Pick<Memory, 'content' | 'kind' | 'pinned'>>) {
  const db = await getDb();
  const cur = await db.getFirstAsync<Memory>('SELECT * FROM memories WHERE id = ?', id);
  if (!cur) return;
  await db.runAsync(
    'UPDATE memories SET content = ?, kind = ?, pinned = ?, updated_at = ? WHERE id = ?',
    patch.content ?? cur.content,
    patch.kind ?? cur.kind,
    patch.pinned ?? cur.pinned,
    now(),
    id,
  );
}

export async function deleteMemory(id: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM memories WHERE id = ?', id);
}

export async function deleteAllMemories() {
  const db = await getDb();
  await db.runAsync('DELETE FROM memories');
}

// ---------- Notlar ----------
export async function listNotes(limit = 200): Promise<Note[]> {
  const db = await getDb();
  return db.getAllAsync<Note>('SELECT * FROM notes ORDER BY updated_at DESC LIMIT ?', limit);
}

export async function addNote(title: string, body = ''): Promise<Note> {
  const db = await getDb();
  const ts = now();
  const res = await db.runAsync(
    'INSERT INTO notes (title, body, created_at, updated_at) VALUES (?, ?, ?, ?)',
    title.trim(),
    body.trim(),
    ts,
    ts,
  );
  return { id: res.lastInsertRowId, title: title.trim(), body: body.trim(), created_at: ts, updated_at: ts };
}

export async function updateNote(id: number, title: string, body: string) {
  const db = await getDb();
  await db.runAsync('UPDATE notes SET title = ?, body = ?, updated_at = ? WHERE id = ?', title, body, now(), id);
}

export async function deleteNote(id: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM notes WHERE id = ?', id);
}

// ---------- Görevler ----------
export async function listTasks(includeDone = true): Promise<Task[]> {
  const db = await getDb();
  return db.getAllAsync<Task>(
    `SELECT * FROM tasks ${includeDone ? '' : 'WHERE done = 0'} ORDER BY done ASC, COALESCE(due_at, 9e15) ASC, created_at DESC`,
  );
}

export async function addTask(title: string, dueAt: number | null = null): Promise<Task> {
  const db = await getDb();
  const ts = now();
  const res = await db.runAsync(
    'INSERT INTO tasks (title, done, due_at, created_at) VALUES (?, 0, ?, ?)',
    title.trim(),
    dueAt,
    ts,
  );
  return { id: res.lastInsertRowId, title: title.trim(), done: 0, due_at: dueAt, created_at: ts, completed_at: null };
}

export async function setTaskDone(id: number, done: boolean) {
  const db = await getDb();
  await db.runAsync('UPDATE tasks SET done = ?, completed_at = ? WHERE id = ?', done ? 1 : 0, done ? now() : null, id);
}

export async function deleteTask(id: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM tasks WHERE id = ?', id);
}

export async function findTasksByTitle(query: string): Promise<Task[]> {
  const db = await getDb();
  return db.getAllAsync<Task>('SELECT * FROM tasks WHERE LOWER(title) LIKE ? ORDER BY done ASC LIMIT 5', `%${query.toLowerCase()}%`);
}

// ---------- Hatırlatıcılar ----------
export async function listReminders(upcomingOnly = false): Promise<Reminder[]> {
  const db = await getDb();
  return db.getAllAsync<Reminder>(
    `SELECT * FROM reminders ${upcomingOnly ? 'WHERE fire_at > ?' : 'WHERE ? IS NOT NULL'} ORDER BY fire_at ASC`,
    upcomingOnly ? now() : 0,
  );
}

export async function addReminder(r: Omit<Reminder, 'id' | 'created_at'>): Promise<Reminder> {
  const db = await getDb();
  const ts = now();
  const res = await db.runAsync(
    'INSERT INTO reminders (kind, title, body, fire_at, notification_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    r.kind,
    r.title,
    r.body,
    r.fire_at,
    r.notification_id,
    ts,
  );
  return { ...r, id: res.lastInsertRowId, created_at: ts };
}

export async function deleteReminder(id: number): Promise<Reminder | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<Reminder>('SELECT * FROM reminders WHERE id = ?', id);
  await db.runAsync('DELETE FROM reminders WHERE id = ?', id);
  return row ?? null;
}

// ---------- Yüklü modeller ----------
export async function listInstalledModels(): Promise<InstalledModel[]> {
  const db = await getDb();
  return db.getAllAsync<InstalledModel>('SELECT * FROM installed_models');
}

export async function markModelInstalled(m: InstalledModel) {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO installed_models (id, kind, path, size, sha256, installed_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET path = excluded.path, size = excluded.size, sha256 = excluded.sha256, installed_at = excluded.installed_at`,
    m.id,
    m.kind,
    m.path,
    m.size,
    m.sha256,
    m.installed_at,
  );
}

export async function removeInstalledModel(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM installed_models WHERE id = ?', id);
}

// ---------- Model yükleme denemeleri (cihaz üzerindeki gerçek sonuçlar) ----------
export async function startLoadAttempt(modelId: string, nCtx: number, gpuLayers: number): Promise<number> {
  const db = await getDb();
  const res = await db.runAsync(
    "INSERT INTO load_attempts (model_id, n_ctx, gpu_layers, status, created_at) VALUES (?, ?, ?, 'pending', ?)",
    modelId,
    nCtx,
    gpuLayers,
    now(),
  );
  return res.lastInsertRowId;
}

export async function finishLoadAttempt(id: number, status: 'ok' | 'failed', error: string | null, loadMs: number) {
  const db = await getDb();
  await db.runAsync('UPDATE load_attempts SET status = ?, error = ?, load_ms = ? WHERE id = ?', status, error, loadMs, id);
}

export async function recordSpeed(modelId: string, tokensPerSec: number) {
  const db = await getDb();
  await db.runAsync(
    "UPDATE load_attempts SET tokens_per_sec = ? WHERE id = (SELECT id FROM load_attempts WHERE model_id = ? AND status = 'ok' ORDER BY id DESC LIMIT 1)",
    tokensPerSec,
    modelId,
  );
}

/** Uygulama yükleme sırasında kapandıysa (genelde bellek yetersizliği) 'pending' kayıtları 'crashed' olur. */
export async function markInterruptedLoadsAsCrashed(): Promise<LoadAttempt[]> {
  const db = await getDb();
  const pending = await db.getAllAsync<LoadAttempt>("SELECT * FROM load_attempts WHERE status = 'pending'");
  if (pending.length > 0) {
    await db.runAsync(
      "UPDATE load_attempts SET status = 'crashed', error = 'Uygulama model yüklenirken kapandı (muhtemelen bellek yetersiz)' WHERE status = 'pending'",
    );
  }
  return pending;
}

export async function listLoadAttempts(): Promise<LoadAttempt[]> {
  const db = await getDb();
  return db.getAllAsync<LoadAttempt>('SELECT * FROM load_attempts ORDER BY id DESC LIMIT 50');
}
