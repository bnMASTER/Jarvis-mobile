import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Badge, Button, Empty, Header, HoloPanel, IconButton, Input, Screen, Segmented, sharedStyles } from '../../components/ui';
import { addMemory, deleteAllMemories, deleteMemory, listMemories, updateMemory, type Memory, type MemoryKind } from '../../core/db/repos';
import { wipeAllPersonalData } from '../../core/db/database';
import { cancelAllScheduledNotificationsAsync } from 'expo-notifications';
import { requestConfirmation, showToast } from '../../core/appState';
import { newConversation } from '../../core/chat';
import { settingsStore, updateSettings } from '../../core/settings';
import { formatDateTr } from '../../core/tools/registry';
import { colors, fonts, spacing } from '../../theme';

const KIND_LABEL: Record<MemoryKind, string> = { preference: 'Tercih', fact: 'Bilgi', info: 'Kayıt' };
const KIND_COLOR: Record<MemoryKind, string> = { preference: colors.violet, fact: colors.electric, info: colors.success };

export default function MemoryScreen() {
  const [items, setItems] = useState<Memory[]>([]);
  const [text, setText] = useState('');
  const [kind, setKind] = useState<MemoryKind>('fact');
  const [editing, setEditing] = useState<Memory | null>(null);
  const useMemory = settingsStore.use((s) => s.useMemory);

  const refresh = useCallback(async () => setItems(await listMemories()), []);
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const save = async () => {
    const t = text.trim();
    if (!t) return;
    if (editing) await updateMemory(editing.id, { content: t, kind });
    else await addMemory(kind, t);
    setText('');
    setEditing(null);
    await refresh();
  };

  return (
    <Screen>
      <Header title="KALICI HAFIZA" subtitle="JARVIS yalnızca sizin onayladığınız bilgileri hatırlar" />
      <ScrollView contentContainerStyle={sharedStyles.scroll} keyboardShouldPersistTaps="handled">
        <HoloPanel title="Gizlilik" icon="lock-closed-outline">
          <Text style={sharedStyles.dim}>
            Hafıza, notlar ve konuşmalar yalnızca bu telefondaki SQLite veritabanında tutulur ve hiçbir sunucuya gönderilmez. Her soruda
            tüm geçmiş değil, yalnızca ilgili kayıtlar modele verilir.
          </Text>
          <View style={[sharedStyles.row, { marginTop: spacing.sm }]}>
            <Button
              small
              variant={useMemory ? 'success' : 'ghost'}
              label={useMemory ? 'Hafıza kullanımı: AÇIK' : 'Hafıza kullanımı: KAPALI'}
              onPress={() => updateSettings({ useMemory: !useMemory })}
            />
            <Button small variant="ghost" label="Konuşma geçmişi" icon="time-outline" onPress={() => router.push('/history')} />
          </View>
        </HoloPanel>

        <HoloPanel title={editing ? 'Kaydı düzenle' : 'Yeni kayıt ekle'} icon="add-outline">
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              { label: 'Bilgi', value: 'fact' },
              { label: 'Tercih', value: 'preference' },
              { label: 'Kayıt', value: 'info' },
            ]}
          />
          <Input
            style={{ marginTop: spacing.sm }}
            placeholder="Örn: Kahvemi şekersiz içerim."
            value={text}
            onChangeText={setText}
            multiline
          />
          <View style={[sharedStyles.row, { marginTop: spacing.sm }]}>
            <Button small label={editing ? 'Güncelle' : 'Kaydet'} icon="save-outline" onPress={save} />
            {editing ? (
              <Button
                small
                variant="ghost"
                label="Vazgeç"
                onPress={() => {
                  setEditing(null);
                  setText('');
                }}
              />
            ) : null}
          </View>
        </HoloPanel>

        {items.length === 0 ? (
          <Empty icon="server-outline" text="Hafıza boş. Sohbette “Bunu hatırla: …” diyerek de ekleyebilirsiniz." />
        ) : null}
        {items.map((m) => (
          <HoloPanel key={m.id} accent={KIND_COLOR[m.kind]}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <View style={[sharedStyles.row, { marginBottom: 4 }]}>
                  <Badge text={KIND_LABEL[m.kind]} color={KIND_COLOR[m.kind]} />
                  {m.pinned ? <Badge text="SABİT" color={colors.amber} /> : null}
                </View>
                <Text style={styles.content}>{m.content}</Text>
                <Text style={styles.meta}>{formatDateTr(new Date(m.updated_at))}</Text>
              </View>
              <View>
                <IconButton
                  icon={m.pinned ? 'pin' : 'pin-outline'}
                  label={m.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle (her zaman bağlama ekle)'}
                  color={colors.amber}
                  onPress={async () => {
                    await updateMemory(m.id, { pinned: m.pinned ? 0 : 1 });
                    await refresh();
                  }}
                />
                <IconButton
                  icon="create-outline"
                  label="Düzenle"
                  onPress={() => {
                    setEditing(m);
                    setText(m.content);
                    setKind(m.kind);
                  }}
                />
                <IconButton
                  icon="trash-outline"
                  label="Sil"
                  color={colors.danger}
                  onPress={async () => {
                    await deleteMemory(m.id);
                    await refresh();
                  }}
                />
              </View>
            </View>
          </HoloPanel>
        ))}

        <HoloPanel title="Tehlikeli bölge" icon="warning-outline" accent={colors.danger}>
          <View style={{ gap: spacing.sm }}>
            <Button
              variant="danger"
              label="Tüm hafızayı sil"
              icon="trash-outline"
              onPress={async () => {
                if (await requestConfirmation('Tüm hafıza silinsin mi?', 'Kaydedilmiş tüm bilgi ve tercihler kalıcı olarak silinecek.', 'Hepsini sil')) {
                  await deleteAllMemories();
                  await refresh();
                  showToast('Hafıza temizlendi.', 'success');
                }
              }}
            />
            <Button
              variant="danger"
              label="Tüm kişisel verileri sil"
              icon="nuclear-outline"
              onPress={async () => {
                if (
                  await requestConfirmation(
                    'Tüm kişisel veriler silinsin mi?',
                    'Konuşmalar, hafıza, notlar, görevler ve hatırlatıcı kayıtları kalıcı olarak silinecek. İndirilen modeller korunur.',
                    'Hepsini sil',
                  )
                ) {
                  await wipeAllPersonalData();
                  await cancelAllScheduledNotificationsAsync().catch(() => undefined);
                  newConversation();
                  await refresh();
                  showToast('Tüm kişisel veriler silindi.', 'success');
                }
              }}
            />
          </View>
        </HoloPanel>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { color: colors.text, fontSize: 15, lineHeight: 21, fontFamily: fonts.body },
  meta: { color: colors.muted, fontSize: 11, fontFamily: fonts.mono, marginTop: 6 },
});
