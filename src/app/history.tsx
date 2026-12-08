import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Empty, Header, IconButton, Screen } from '../components/ui';
import { deleteConversation, listConversations, type Conversation } from '../core/db/repos';
import { chatStore, newConversation, openConversation } from '../core/chat';
import { requestConfirmation } from '../core/appState';
import { formatDateTr } from '../core/tools/registry';
import { colors, fonts, spacing } from '../theme';

type Row = Conversation & { message_count: number };

export default function HistoryScreen() {
  const [rows, setRows] = useState<Row[]>([]);
  const refresh = useCallback(async () => setRows(await listConversations()), []);
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  return (
    <Screen>
      <Header title="KONUŞMA GEÇMİŞİ" subtitle={`${rows.length} konuşma`} right={<IconButton icon="close" label="Kapat" onPress={() => router.back()} />} />
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 60 }}
        ListEmptyComponent={<Empty icon="chatbubbles-outline" text="Kayıtlı konuşma yok." />}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Pressable
              style={{ flex: 1 }}
              accessibilityRole="button"
              onPress={async () => {
                await openConversation(item.id, item.title);
                router.navigate('/chat');
              }}
            >
              <Text style={styles.title} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={styles.meta}>
                {formatDateTr(new Date(item.updated_at))} · {item.message_count} mesaj
              </Text>
            </Pressable>
            <IconButton
              icon="trash-outline"
              label="Konuşmayı sil"
              color={colors.danger}
              onPress={async () => {
                if (await requestConfirmation('Konuşma silinsin mi?', `“${item.title}” kalıcı olarak silinecek.`, 'Sil')) {
                  await deleteConversation(item.id);
                  if (chatStore.get().conversationId === item.id) newConversation();
                  await refresh();
                }
              }}
            />
          </View>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  title: { color: colors.text, fontSize: 15, fontWeight: '600', fontFamily: fonts.body },
  meta: { color: colors.muted, fontSize: 11, fontFamily: fonts.mono, marginTop: 3 },
});
