import * as Battery from 'expo-battery';
import * as Calendar from 'expo-calendar';
import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, Platform } from 'react-native';
import { getFSInfo } from '@dr.pogodin/react-native-fs';
import {
  addMemory,
  addNote,
  addReminder,
  addTask,
  findTasksByTitle,
  listNotes,
  listTasks,
  setTaskDone,
  type MemoryKind,
} from '../db/repos';
import { formatBytes } from '../models/catalog';
import { quickVitals, thermalLabel } from '../hardware';
import { requestConfirmation } from '../appState';
import { settingsStore } from '../settings';
import { notifyNow, scheduleAt } from './notifications';

/**
 * Önceden tanımlanmış, doğrulanmış araçlar.
 * Yapay zekâ modeli asla doğrudan işletim sistemi komutu çalıştıramaz; yalnızca buradaki
 * araçları adıyla ve doğrulanan parametrelerle çağırabilir. Bilinmeyen araç veya geçersiz
 * parametre reddedilir. Hassas işlemler kullanıcı onayı olmadan yapılmaz.
 */

export type ToolResult = { ok: boolean; message: string; display?: string };

type ParamSpec =
  | { type: 'string'; description: string; required?: boolean; enum?: string[]; maxLength?: number }
  | { type: 'integer'; description: string; required?: boolean; min: number; max: number }
  | { type: 'boolean'; description: string; required?: boolean };

type ToolDef = {
  name: string;
  description: string;
  params: Record<string, ParamSpec>;
  sensitive: boolean;
  /** Onay penceresi metni */
  confirmText?: (args: Record<string, unknown>) => string;
  run: (args: Record<string, unknown>) => Promise<ToolResult>;
};

// ---------------- yardımcılar ----------------
const pad = (n: number) => String(n).padStart(2, '0');

export function formatDateTr(d: Date): string {
  const days = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${days[d.getDay()]} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "YYYY-MM-DDTHH:mm" yerel saat. Geçersiz/geçmiş/çok uzak tarihleri reddeder. */
function parseFutureDate(value: unknown, field: string): Date {
  if (typeof value !== 'string') throw new ToolInputError(`${field} tarih/saat olmalı (YYYY-AA-GGTSS:DD).`);
  const m = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2})?$/);
  if (!m) throw new ToolInputError(`${field} biçimi geçersiz: "${value}". Beklenen: 2026-12-09T09:00`);
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], 0, 0);
  if (Number.isNaN(d.getTime()) || d.getMonth() !== +m[2] - 1) throw new ToolInputError(`${field} geçerli bir tarih değil.`);
  if (d.getTime() < Date.now() + 5000) throw new ToolInputError(`${field} geçmişte kalıyor (${formatDateTr(d)}).`);
  if (d.getTime() > Date.now() + 2 * 365 * 24 * 3600 * 1000) throw new ToolInputError(`${field} çok ileri bir tarih.`);
  return d;
}

class ToolInputError extends Error {}

function validate(def: ToolDef, rawArgs: unknown): Record<string, unknown> {
  let args: Record<string, unknown> = {};
  if (typeof rawArgs === 'string') {
    try {
      args = rawArgs.trim() ? JSON.parse(rawArgs) : {};
    } catch {
      throw new ToolInputError('Araç parametreleri okunamadı (geçersiz JSON).');
    }
  } else if (rawArgs && typeof rawArgs === 'object') {
    args = rawArgs as Record<string, unknown>;
  }
  const out: Record<string, unknown> = {};
  for (const [key, spec] of Object.entries(def.params)) {
    let v = args[key];
    if (v === undefined || v === null || v === '') {
      if (spec.required) throw new ToolInputError(`"${key}" bilgisi eksik.`);
      continue;
    }
    if (spec.type === 'string') {
      if (typeof v !== 'string') v = String(v);
      const s = (v as string).trim();
      if (spec.enum && !spec.enum.includes(s)) throw new ToolInputError(`"${key}" için geçersiz değer: ${s}`);
      if (s.length > (spec.maxLength ?? 2000)) throw new ToolInputError(`"${key}" çok uzun.`);
      out[key] = s;
    } else if (spec.type === 'integer') {
      const n = typeof v === 'number' ? v : parseInt(String(v), 10);
      if (!Number.isFinite(n) || n < spec.min || n > spec.max)
        throw new ToolInputError(`"${key}" ${spec.min}-${spec.max} arasında bir sayı olmalı.`);
      out[key] = Math.round(n);
    } else if (spec.type === 'boolean') {
      out[key] = v === true || v === 'true';
    }
  }
  // Tanımsız ek parametreler sessizce yok sayılır.
  return out;
}

// ---------------- uygulama açma (izin verilen liste) ----------------
const APPS: Record<string, { label: string; open: () => Promise<void>; supported: boolean }> = {
  ayarlar: {
    label: 'Telefon ayarları',
    supported: true,
    open: async () => {
      if (Platform.OS === 'android') await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.SETTINGS);
      else await Linking.openSettings();
    },
  },
  uygulama_ayarlari: { label: 'JARVIS uygulama ayarları', supported: true, open: () => Linking.openSettings() },
  takvim: {
    label: 'Takvim',
    supported: true,
    open: async () => {
      if (Platform.OS === 'android') await Linking.openURL(`content://com.android.calendar/time/${Date.now()}`);
      else await Linking.openURL('calshow:');
    },
  },
  saat: {
    label: 'Saat / alarmlar',
    supported: Platform.OS === 'android',
    open: async () => {
      await IntentLauncher.startActivityAsync('android.intent.action.SHOW_ALARMS');
    },
  },
  haritalar: {
    label: 'Haritalar',
    supported: true,
    open: () => Linking.openURL(Platform.OS === 'ios' ? 'maps://' : 'geo:0,0'),
  },
  telefon: { label: 'Telefon (tuş takımı)', supported: true, open: () => Linking.openURL('tel:') },
  mesajlar: { label: 'Mesajlar', supported: true, open: () => Linking.openURL('sms:') },
  eposta: { label: 'E-posta', supported: true, open: () => Linking.openURL('mailto:') },
  kamera: {
    label: 'Kamera',
    supported: Platform.OS === 'android',
    open: async () => {
      await IntentLauncher.startActivityAsync('android.media.action.STILL_IMAGE_CAMERA');
    },
  },
  pil_ayarlari: {
    label: 'Pil ayarları',
    supported: Platform.OS === 'android',
    open: async () => {
      await IntentLauncher.startActivityAsync('android.intent.action.POWER_USAGE_SUMMARY');
    },
  },
  depolama_ayarlari: {
    label: 'Depolama ayarları',
    supported: Platform.OS === 'android',
    open: async () => {
      await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.INTERNAL_STORAGE_SETTINGS);
    },
  },
};

// ---------------- takvim ----------------
async function writableCalendar(): Promise<Calendar.ExpoCalendar> {
  const perm = await Calendar.requestCalendarPermissions();
  if (!perm.granted) throw new ToolInputError('Takvim izni verilmedi. Ayarlar > Uygulamalar > JARVIS > İzinler bölümünden açabilirsiniz.');
  if (Platform.OS === 'ios') return Calendar.getDefaultCalendarSync();
  const cals = await Calendar.getCalendars();
  const writable = cals.filter((c) => c.allowsModifications);
  const pick = writable.find((c) => c.isPrimary) ?? writable[0];
  if (!pick) throw new ToolInputError('Telefonda düzenlenebilir bir takvim bulunamadı (bir Google hesabı eklemeniz gerekebilir).');
  return pick;
}

// ---------------- araç tanımları ----------------
const TOOLS: ToolDef[] = [
  {
    name: 'create_note',
    description: 'Kullanıcı için yeni bir not oluşturur.',
    params: {
      title: { type: 'string', description: 'Not başlığı', required: true, maxLength: 200 },
      content: { type: 'string', description: 'Not içeriği', maxLength: 4000 },
    },
    sensitive: false,
    run: async (a) => {
      const n = await addNote(a.title as string, (a.content as string) ?? '');
      return { ok: true, message: `Not kaydedildi: "${n.title}".` };
    },
  },
  {
    name: 'list_notes',
    description: 'Kayıtlı notları listeler veya arar.',
    params: { query: { type: 'string', description: 'Aranacak kelime (isteğe bağlı)', maxLength: 100 } },
    sensitive: false,
    run: async (a) => {
      const all = await listNotes(50);
      const q = ((a.query as string) ?? '').toLocaleLowerCase('tr-TR');
      const notes = q ? all.filter((n) => `${n.title} ${n.body}`.toLocaleLowerCase('tr-TR').includes(q)) : all;
      if (!notes.length) return { ok: true, message: 'Kayıtlı not bulunamadı.' };
      return {
        ok: true,
        message: notes
          .slice(0, 10)
          .map((n) => `- ${n.title}${n.body ? `: ${n.body.slice(0, 120)}` : ''}`)
          .join('\n'),
      };
    },
  },
  {
    name: 'create_task',
    description: 'Yapılacaklar listesine görev ekler.',
    params: {
      title: { type: 'string', description: 'Görev', required: true, maxLength: 200 },
      due: { type: 'string', description: 'Son tarih, biçim YYYY-MM-DDTHH:mm (isteğe bağlı)' },
    },
    sensitive: false,
    run: async (a) => {
      const due = a.due ? parseFutureDate(a.due, 'Son tarih') : null;
      const t = await addTask(a.title as string, due ? due.getTime() : null);
      return { ok: true, message: `Görev eklendi: "${t.title}"${due ? ` (son tarih ${formatDateTr(due)})` : ''}.` };
    },
  },
  {
    name: 'list_tasks',
    description: 'Görevleri listeler.',
    params: { include_done: { type: 'boolean', description: 'Tamamlananlar da gösterilsin mi' } },
    sensitive: false,
    run: async (a) => {
      const tasks = await listTasks(!!a.include_done);
      if (!tasks.length) return { ok: true, message: 'Görev listesi boş.' };
      return {
        ok: true,
        message: tasks
          .slice(0, 15)
          .map((t) => `- [${t.done ? 'x' : ' '}] ${t.title}${t.due_at ? ` (son: ${formatDateTr(new Date(t.due_at))})` : ''}`)
          .join('\n'),
      };
    },
  },
  {
    name: 'complete_task',
    description: 'Adı verilen görevi tamamlandı olarak işaretler.',
    params: { title: { type: 'string', description: 'Görevin adı veya bir kısmı', required: true, maxLength: 200 } },
    sensitive: false,
    run: async (a) => {
      const matches = (await findTasksByTitle(a.title as string)).filter((t) => !t.done);
      if (matches.length === 0) return { ok: false, message: `"${a.title}" adlı açık görev bulunamadı.` };
      if (matches.length > 1)
        return { ok: false, message: `Birden fazla görev eşleşti: ${matches.map((m) => m.title).join(', ')}. Hangisi?` };
      await setTaskDone(matches[0].id, true);
      return { ok: true, message: `"${matches[0].title}" tamamlandı olarak işaretlendi.` };
    },
  },
  {
    name: 'create_reminder',
    description: 'Belirtilen tarih ve saatte telefon bildirimiyle hatırlatma kurar.',
    params: {
      title: { type: 'string', description: 'Hatırlatılacak şey', required: true, maxLength: 200 },
      datetime: { type: 'string', description: 'Zaman, biçim YYYY-MM-DDTHH:mm (yerel saat)', required: true },
    },
    sensitive: false,
    run: async (a) => {
      const when = parseFutureDate(a.datetime, 'Hatırlatma zamanı');
      const nid = await scheduleAt('JARVIS hatırlatıcı', a.title as string, when);
      await addReminder({ kind: 'reminder', title: a.title as string, body: '', fire_at: when.getTime(), notification_id: nid });
      return { ok: true, message: `Hatırlatıcı kuruldu: "${a.title}" — ${formatDateTr(when)}.` };
    },
  },
  {
    name: 'set_alarm',
    description: 'Telefonun saat uygulamasında alarm kurar (saat SS:DD).',
    params: {
      hour: { type: 'integer', description: 'Saat (0-23)', required: true, min: 0, max: 23 },
      minute: { type: 'integer', description: 'Dakika (0-59)', required: true, min: 0, max: 59 },
      label: { type: 'string', description: 'Alarm etiketi', maxLength: 80 },
    },
    sensitive: true,
    confirmText: (a) =>
      Platform.OS === 'android'
        ? `Saat uygulamasında ${pad(a.hour as number)}:${pad(a.minute as number)} için alarm kurulsun mu?`
        : `iOS, uygulamaların sistem alarmı kurmasına izin vermez. Bunun yerine ${pad(a.hour as number)}:${pad(
            a.minute as number,
          )} için sesli bir JARVIS bildirimi kurulsun mu?`,
    run: async (a) => {
      const h = a.hour as number;
      const m = a.minute as number;
      const label = (a.label as string) || 'JARVIS alarmı';
      if (Platform.OS === 'android') {
        await IntentLauncher.startActivityAsync('android.intent.action.SET_ALARM', {
          extra: {
            'android.intent.extra.alarm.HOUR': h,
            'android.intent.extra.alarm.MINUTES': m,
            'android.intent.extra.alarm.MESSAGE': label,
            'android.intent.extra.alarm.SKIP_UI': false,
          },
        });
        return { ok: true, message: `Saat uygulaması ${pad(h)}:${pad(m)} alarmı için açıldı.` };
      }
      const when = new Date();
      when.setHours(h, m, 0, 0);
      if (when.getTime() <= Date.now()) when.setDate(when.getDate() + 1);
      const nid = await scheduleAt('⏰ ' + label, `Saat ${pad(h)}:${pad(m)}`, when);
      await addReminder({ kind: 'alarm', title: label, body: '', fire_at: when.getTime(), notification_id: nid });
      return {
        ok: true,
        message: `iOS sistem alarmı kurulamadığı için ${formatDateTr(when)} için JARVIS bildirimi kuruldu (sessiz modda ses çalmayabilir).`,
      };
    },
  },
  {
    name: 'set_timer',
    description: 'Geri sayım zamanlayıcısı kurar.',
    params: {
      minutes: { type: 'integer', description: 'Dakika', required: true, min: 0, max: 1440 },
      seconds: { type: 'integer', description: 'Saniye', min: 0, max: 59 },
      label: { type: 'string', description: 'Etiket', maxLength: 80 },
    },
    sensitive: true,
    confirmText: (a) => `${a.minutes} dakika ${a.seconds ?? 0} saniyelik zamanlayıcı kurulsun mu?`,
    run: async (a) => {
      const total = (a.minutes as number) * 60 + ((a.seconds as number) ?? 0);
      if (total < 5) throw new ToolInputError('Zamanlayıcı en az 5 saniye olmalı.');
      const label = (a.label as string) || 'Zamanlayıcı';
      if (Platform.OS === 'android') {
        await IntentLauncher.startActivityAsync('android.intent.action.SET_TIMER', {
          extra: {
            'android.intent.extra.alarm.LENGTH': total,
            'android.intent.extra.alarm.MESSAGE': label,
            'android.intent.extra.alarm.SKIP_UI': false,
          },
        });
        return { ok: true, message: `Saat uygulamasında ${Math.round(total / 60)} dakikalık zamanlayıcı açıldı.` };
      }
      const when = new Date(Date.now() + total * 1000);
      const nid = await scheduleAt('⏱ ' + label, 'Süre doldu.', when);
      await addReminder({ kind: 'timer', title: label, body: '', fire_at: when.getTime(), notification_id: nid });
      return { ok: true, message: `Zamanlayıcı kuruldu; ${formatDateTr(when)} saatinde bildirim gelecek.` };
    },
  },
  {
    name: 'create_calendar_event',
    description: 'Telefonun takvimine etkinlik ekler.',
    params: {
      title: { type: 'string', description: 'Etkinlik adı', required: true, maxLength: 200 },
      start: { type: 'string', description: 'Başlangıç, biçim YYYY-MM-DDTHH:mm', required: true },
      duration_minutes: { type: 'integer', description: 'Süre (dakika), varsayılan 60', min: 5, max: 1440 },
      location: { type: 'string', description: 'Konum', maxLength: 200 },
    },
    sensitive: true,
    confirmText: (a) => `Takvime "${a.title}" etkinliği (${a.start}) eklensin mi?`,
    run: async (a) => {
      const start = parseFutureDate(a.start, 'Başlangıç');
      const end = new Date(start.getTime() + ((a.duration_minutes as number) ?? 60) * 60000);
      const cal = await writableCalendar();
      await cal.createEvent({
        title: a.title as string,
        startDate: start,
        endDate: end,
        location: (a.location as string) ?? undefined,
        notes: 'JARVIS tarafından eklendi',
        alarms: [{ relativeOffset: -15 }],
      });
      return { ok: true, message: `Takvime eklendi: "${a.title}" — ${formatDateTr(start)}.` };
    },
  },
  {
    name: 'list_calendar_events',
    description: 'Önümüzdeki günlerdeki takvim etkinliklerini listeler.',
    params: { days: { type: 'integer', description: 'Kaç gün ileriye bakılsın (1-30)', min: 1, max: 30 } },
    sensitive: false,
    run: async (a) => {
      const perm = await Calendar.requestCalendarPermissions();
      if (!perm.granted) throw new ToolInputError('Takvim izni verilmedi.');
      const cals = await Calendar.getCalendars();
      const from = new Date();
      const to = new Date(Date.now() + ((a.days as number) ?? 7) * 86400000);
      const events = await Calendar.listEvents(cals, from, to);
      if (!events.length) return { ok: true, message: 'Bu aralıkta etkinlik yok.' };
      return {
        ok: true,
        message: events
          .sort((x, y) => new Date(x.startDate as string).getTime() - new Date(y.startDate as string).getTime())
          .slice(0, 15)
          .map((e) => `- ${formatDateTr(new Date(e.startDate as string))}: ${e.title}`)
          .join('\n'),
      };
    },
  },
  {
    name: 'open_app',
    description: 'İzin verilen telefon uygulamalarından birini açar.',
    params: {
      app: {
        type: 'string',
        description: 'Açılacak uygulama',
        required: true,
        enum: Object.keys(APPS),
      },
    },
    sensitive: true,
    confirmText: (a) => `${APPS[a.app as string]?.label ?? a.app} açılsın mı?`,
    run: async (a) => {
      const app = APPS[a.app as string];
      if (!app.supported) return { ok: false, message: `${app.label} bu işletim sisteminde uygulama tarafından açılamıyor.` };
      await app.open();
      return { ok: true, message: `${app.label} açıldı.` };
    },
  },
  {
    name: 'get_device_status',
    description: 'Pil, depolama, bellek ve sıcaklık durumunu verir.',
    params: {},
    sensitive: false,
    run: async () => {
      const lines: string[] = [];
      try {
        const level = await Battery.getBatteryLevelAsync();
        const state = await Battery.getBatteryStateAsync();
        const stateTr: Record<number, string> = { 0: 'bilinmiyor', 1: 'şarj olmuyor', 2: 'şarj oluyor', 3: 'dolu' };
        if (level >= 0) lines.push(`Pil: %${Math.round(level * 100)} (${stateTr[state] ?? 'bilinmiyor'})`);
        else lines.push('Pil: bu cihazda okunamıyor');
      } catch {
        lines.push('Pil: okunamadı');
      }
      try {
        const fs = await getFSInfo();
        lines.push(`Depolama: ${formatBytes(fs.freeSpaceEx || fs.freeSpace)} boş / ${formatBytes(fs.totalSpaceEx || fs.totalSpace)}`);
      } catch {
        lines.push('Depolama: okunamadı');
      }
      const v = quickVitals();
      if (v.availableRamBytes) lines.push(`Kullanılabilir bellek: ${formatBytes(v.availableRamBytes)}`);
      lines.push(`Sıcaklık durumu: ${thermalLabel(v.thermalStatus)}`);
      if (v.powerSaveMode) lines.push('Güç tasarrufu modu açık');
      return { ok: true, message: lines.join('\n') };
    },
  },
  {
    name: 'remember',
    description: 'Kullanıcı açıkça istediğinde bir bilgiyi veya tercihi kalıcı hafızaya kaydeder.',
    params: {
      content: { type: 'string', description: 'Hatırlanacak bilgi (kısa, tek cümle)', required: true, maxLength: 400 },
      kind: { type: 'string', description: 'Tür', enum: ['preference', 'fact', 'info'] },
    },
    sensitive: true,
    confirmText: (a) => `Şu bilgi kalıcı hafızaya kaydedilsin mi?\n\n“${a.content}”`,
    run: async (a) => {
      await addMemory(((a.kind as MemoryKind) ?? 'info') as MemoryKind, a.content as string);
      return { ok: true, message: `Hafızaya kaydedildi: "${a.content}".` };
    },
  },
  {
    name: 'send_notification',
    description: 'Hemen bir yerel bildirim gösterir.',
    params: {
      title: { type: 'string', description: 'Başlık', required: true, maxLength: 100 },
      body: { type: 'string', description: 'Metin', maxLength: 300 },
    },
    sensitive: false,
    run: async (a) => {
      await notifyNow(a.title as string, (a.body as string) ?? '');
      return { ok: true, message: 'Bildirim gönderildi.' };
    },
  },
];

const BY_NAME = new Map(TOOLS.map((t) => [t.name, t]));

/** llama.rn'e (OpenAI uyumlu) araç şemaları. */
export function toolSchemas(): object[] {
  return TOOLS.map((t) => {
    const properties: Record<string, object> = {};
    const required: string[] = [];
    for (const [k, p] of Object.entries(t.params)) {
      const prop: Record<string, unknown> = { type: p.type, description: p.description };
      if (p.type === 'string' && p.enum) prop.enum = p.enum;
      if (p.type === 'integer') {
        prop.minimum = p.min;
        prop.maximum = p.max;
      }
      properties[k] = prop;
      if (p.required) required.push(k);
    }
    return {
      type: 'function',
      function: { name: t.name, description: t.description, parameters: { type: 'object', properties, required } },
    };
  });
}

/** Model tarafından istenen aracı doğrular, gerekirse onay alır ve çalıştırır. */
export async function executeTool(name: string, rawArgs: unknown): Promise<ToolResult> {
  const def = BY_NAME.get(name);
  if (!def) return { ok: false, message: `"${name}" adında bir araç yok; işlem reddedildi.` };
  let args: Record<string, unknown>;
  try {
    args = validate(def, rawArgs);
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Geçersiz parametre.' };
  }
  const needsConfirm = def.sensitive || settingsStore.get().confirmAllTools;
  if (needsConfirm) {
    const text = def.confirmText ? def.confirmText(args) : `"${def.description}" işlemi yapılsın mı?`;
    const ok = await requestConfirmation('JARVIS onay istiyor', text, 'Evet, yap');
    if (!ok) return { ok: false, message: 'Kullanıcı işlemi onaylamadı; hiçbir şey yapılmadı.' };
  }
  try {
    return await def.run(args);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, message: `İşlem başarısız: ${msg}` };
  }
}

export const TOOL_LABELS: Record<string, string> = {
  create_note: 'Not oluşturma',
  list_notes: 'Notları görüntüleme',
  create_task: 'Görev ekleme',
  list_tasks: 'Görevleri listeleme',
  complete_task: 'Görev tamamlama',
  create_reminder: 'Hatırlatıcı',
  set_alarm: 'Alarm',
  set_timer: 'Zamanlayıcı',
  create_calendar_event: 'Takvim etkinliği',
  list_calendar_events: 'Takvim',
  open_app: 'Uygulama açma',
  get_device_status: 'Sistem durumu',
  remember: 'Hafızaya kaydetme',
  send_notification: 'Bildirim',
};
