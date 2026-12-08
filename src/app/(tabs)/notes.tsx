import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Empty, Header, HoloPanel, IconButton, Input, Screen, Segmented, sharedStyles } from '../../components/ui';
import {
  addNote,
  addReminder,
  addTask,
  deleteNote,
  deleteReminder,
  deleteTask,
  listNotes,
  listReminders,
  listTasks,
  setTaskDone,
  updateNote,
  type Note,
  type Reminder,
  type Task,
} from '../../core/db/repos';
import { formatDateTr } from '../../core/tools/registry';
import { cancelScheduled, scheduleAt } from '../../core/tools/notifications';
import { requestConfirmation, showToast } from '../../core/appState';
import { UserFacingError } from '../../core/errors';
import { colors, fonts, spacing } from '../../theme';

type Tab = 'notes' | 'tasks' | 'reminders';

export default function NotesScreen() {
  const [tab, setTab] = useState<Tab>('notes');
  const [notes, setNotes] = useState<Note[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [editing, setEditing] = useState<Note | null>(null);
  const [taskText, setTaskText] = useState('');
  const [remText, setRemText] = useState('');

  const refresh = useCallback(async () => {
    const [n, t, r] = await Promise.all([listNotes(), listTasks(true), listReminders(true)]);
    setNotes(n);
    setTasks(t);
    setReminders(r);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const saveNote = async () => {
    if (!title.trim()) return showToast('Not başlığı boş olamaz.', 'error');
    if (editing) await updateNote(editing.id, title.trim(), body.trim());
    else await addNote(title, body);
    setTitle('');
    setBody('');
    setEditing(null);
    await refresh();
  };

  const addQuickReminder = async (minutesFromNow: number | 'tomorrow9') => {
    const t = remText.trim();
    if (!t) return showToast('Önce hatırlatılacak şeyi yazın.', 'error');
    let when: Date;
    if (minutesFromNow === 'tomorrow9') {
      when = new Date();
      when.setDate(when.getDate() + 1);
      when.setHours(9, 0, 0, 0);
    } else when = new Date(Date.now() + minutesFromNow * 60000);
    try {
      const nid = await scheduleAt('JARVIS hatırlatıcı', t, when);
      await addReminder({ kind: 'reminder', title: t, body: '', fire_at: when.getTime(), notification_id: nid });
      setRemText('');
      showToast(`Hatırlatıcı kuruldu: ${formatDateTr(when)}`, 'success');
      await refresh();
    } catch (e) {
      showToast(e instanceof UserFacingError ? e.message : 'Hatırlatıcı kurulamadı.', 'error');
    }
  };

  return (
    <Screen>
      <Header title="NOTLAR VE GÖREVLER" subtitle="Tüm veriler yalnızca bu cihazda saklanır" />
      <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.md }}>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { label: `Notlar (${notes.length})`, value: 'notes' },
            { label: `Görevler (${tasks.filter((t) => !t.done).length})`, value: 'tasks' },
            { label: `Hatırlatıcılar (${reminders.length})`, value: 'reminders' },
          ]}
        />
      </View>
      <ScrollView contentContainerStyle={sharedStyles.scroll} keyboardShouldPersistTaps="handled">
        {tab === 'notes' ? (
          <>
            <HoloPanel title={editing ? 'Notu düzenle' : 'Yeni not'} icon="create-outline">
              <Input placeholder="Başlık" value={title} onChangeText={setTitle} />
              <Input
                placeholder="İçerik (isteğe bağlı)"
                value={body}
                onChangeText={setBody}
                multiline
                style={{ marginTop: spacing.sm, minHeight: 80, textAlignVertical: 'top' }}
              />
              <View style={[sharedStyles.row, { marginTop: spacing.sm }]}>
                <Button small label={editing ? 'Kaydet' : 'Not ekle'} icon="save-outline" onPress={saveNote} />
                {editing ? (
                  <Button
                    small
                    variant="ghost"
                    label="Vazgeç"
                    onPress={() => {
                      setEditing(null);
                      setTitle('');
                      setBody('');
                    }}
                  />
                ) : null}
              </View>
            </HoloPanel>
            {notes.length === 0 ? <Empty icon="document-text-outline" text="Henüz not yok. JARVIS’e “not al: …” diyebilirsiniz." /> : null}
            {notes.map((n) => (
              <HoloPanel key={n.id}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                  <Pressable
                    style={{ flex: 1 }}
                    onPress={() => {
                      setEditing(n);
                      setTitle(n.title);
                      setBody(n.body);
                    }}
                  >
                    <Text style={styles.itemTitle}>{n.title}</Text>
                    {n.body ? <Text style={sharedStyles.dim}>{n.body}</Text> : null}
                    <Text style={styles.meta}>{formatDateTr(new Date(n.updated_at))}</Text>
                  </Pressable>
                  <IconButton
                    icon="trash-outline"
                    label="Notu sil"
                    color={colors.danger}
                    onPress={async () => {
                      if (await requestConfirmation('Not silinsin mi?', `“${n.title}” kalıcı olarak silinecek.`, 'Sil')) {
                        await deleteNote(n.id);
                        await refresh();
                      }
                    }}
                  />
                </View>
              </HoloPanel>
            ))}
          </>
        ) : null}

        {tab === 'tasks' ? (
          <>
            <HoloPanel title="Yeni görev" icon="add-circle-outline">
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Input style={{ flex: 1 }} placeholder="Ne yapılacak?" value={taskText} onChangeText={setTaskText} onSubmitEditing={async () => {
                  if (!taskText.trim()) return;
                  await addTask(taskText);
                  setTaskText('');
                  await refresh();
                }} />
                <Button
                  small
                  label="Ekle"
                  onPress={async () => {
                    if (!taskText.trim()) return;
                    await addTask(taskText);
                    setTaskText('');
                    await refresh();
                  }}
                />
              </View>
            </HoloPanel>
            {tasks.length === 0 ? <Empty icon="checkbox-outline" text="Görev listesi boş." /> : null}
            {tasks.map((t) => (
              <View key={t.id} style={styles.taskRow}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: !!t.done }}
                  onPress={async () => {
                    await setTaskDone(t.id, !t.done);
                    await refresh();
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                >
                  <Ionicons name={t.done ? 'checkbox' : 'square-outline'} size={22} color={t.done ? colors.success : colors.electric} />
                  <View style={{ marginLeft: spacing.sm, flex: 1 }}>
                    <Text style={[styles.itemTitle, t.done ? styles.done : null]}>{t.title}</Text>
                    {t.due_at ? <Text style={styles.meta}>Son: {formatDateTr(new Date(t.due_at))}</Text> : null}
                  </View>
                </Pressable>
                <IconButton
                  icon="trash-outline"
                  label="Görevi sil"
                  color={colors.danger}
                  onPress={async () => {
                    await deleteTask(t.id);
                    await refresh();
                  }}
                />
              </View>
            ))}
          </>
        ) : null}

        {tab === 'reminders' ? (
          <>
            <HoloPanel title="Hızlı hatırlatıcı" icon="alarm-outline">
              <Input placeholder="Neyi hatırlatayım?" value={remText} onChangeText={setRemText} />
              <View style={[sharedStyles.row, { marginTop: spacing.sm }]}>
                <Button small label="15 dk sonra" onPress={() => addQuickReminder(15)} />
                <Button small label="1 saat sonra" onPress={() => addQuickReminder(60)} />
                <Button small label="Yarın 09:00" onPress={() => addQuickReminder('tomorrow9')} />
              </View>
              <Text style={[sharedStyles.dim, { marginTop: spacing.sm }]}>
                Belirli tarih/saat için JARVIS’e söyleyin: “Cuma 14:30’da dişçiyi hatırlat”.
              </Text>
            </HoloPanel>
            {reminders.length === 0 ? <Empty icon="notifications-outline" text="Yaklaşan hatırlatıcı yok." /> : null}
            {reminders.map((r) => (
              <View key={r.id} style={styles.taskRow}>
                <Ionicons
                  name={r.kind === 'timer' ? 'timer-outline' : r.kind === 'alarm' ? 'alarm-outline' : 'notifications-outline'}
                  size={20}
                  color={colors.electric}
                />
                <View style={{ marginLeft: spacing.sm, flex: 1 }}>
                  <Text style={styles.itemTitle}>{r.title}</Text>
                  <Text style={styles.meta}>{formatDateTr(new Date(r.fire_at))}</Text>
                </View>
                <IconButton
                  icon="close-circle-outline"
                  label="Hatırlatıcıyı iptal et"
                  color={colors.danger}
                  onPress={async () => {
                    const removed = await deleteReminder(r.id);
                    await cancelScheduled(removed?.notification_id ?? null);
                    await refresh();
                  }}
                />
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  itemTitle: { color: colors.text, fontSize: 15, fontWeight: '600', fontFamily: fonts.body, marginBottom: 2 },
  meta: { color: colors.muted, fontSize: 11, fontFamily: fonts.mono, marginTop: 4 },
  done: { textDecorationLine: 'line-through', color: colors.muted },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
});
