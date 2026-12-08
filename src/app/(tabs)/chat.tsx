import React, { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Header, IconButton, Input, Screen } from '../../components/ui';
import { MicButton } from '../../components/MicButton';
import { Waveform } from '../../components/Waveform';
import { chatStore, newConversation, sendMessage, stopAll, type UiMessage } from '../../core/chat';
import { appStore } from '../../core/appState';
import { speak, stopSpeaking, ttsAvailable } from '../../core/voice/tts';
import { TOOL_LABELS } from '../../core/tools/registry';
import { colors, fonts, radius, spacing, statusMeta } from '../../theme';

function Bubble({ m }: { m: UiMessage }) {
  if (m.role === 'tool') {
    const isError = m.toolName === 'error';
    const color = m.ok ? colors.success : isError ? colors.danger : colors.amber;
    return (
      <View style={[styles.toolCard, { borderColor: color }]}>
        <Ionicons
          name={m.ok ? 'checkmark-circle-outline' : isError ? 'alert-circle-outline' : 'information-circle-outline'}
          size={18}
          color={color}
          style={{ marginRight: 8, marginTop: 1 }}
        />
        <View style={{ flex: 1 }}>
          {!isError ? <Text style={[styles.toolTitle, { color }]}>{TOOL_LABELS[m.toolName ?? ''] ?? m.toolName}</Text> : null}
          <Text style={styles.toolText}>{m.content}</Text>
        </View>
      </View>
    );
  }
  const mine = m.role === 'user';
  return (
    <View style={[styles.bubbleRow, mine ? { justifyContent: 'flex-end' } : null]}>
      <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
        {mine && m.fromVoice ? (
          <View style={styles.voiceTag}>
            <Ionicons name="mic" size={11} color={colors.success} />
            <Text style={styles.voiceTagText}>sesli</Text>
          </View>
        ) : null}
        <Text selectable style={styles.msgText}>
          {m.content}
        </Text>
        {!mine && ttsAvailable() ? (
          <Pressable accessibilityLabel="Yanıtı seslendir" onPress={() => speak(m.content)} hitSlop={8} style={styles.speakBtn}>
            <Ionicons name="volume-medium-outline" size={16} color={colors.textDim} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export default function ChatScreen() {
  const messages = chatStore.use((s) => s.messages);
  const streaming = chatStore.use((s) => s.streaming);
  const busy = chatStore.use((s) => s.busy);
  const title = chatStore.use((s) => s.title);
  const status = appStore.use((s) => s.status);
  const [text, setText] = useState('');
  const listRef = useRef<FlatList<UiMessage>>(null);

  useEffect(() => {
    const t = setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [messages.length, streaming]);

  const submit = () => {
    const t = text.trim();
    if (!t || busy) return;
    setText('');
    void sendMessage(t);
  };

  const speaking = status === 'speaking';
  const listening = status === 'listening' || status === 'transcribing';

  return (
    <Screen>
      <Header
        title="SOHBET"
        subtitle={title}
        right={
          <View style={{ flexDirection: 'row' }}>
            <IconButton icon="time-outline" label="Konuşma geçmişi" onPress={() => router.push('/history')} />
            <IconButton icon="add-circle-outline" label="Yeni sohbet" onPress={newConversation} />
          </View>
        }
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => <Bubble m={item} />}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="sparkles-outline" size={30} color={colors.electric} />
              <Text style={styles.emptyTitle}>Size nasıl yardımcı olabilirim?</Text>
              <Text style={styles.emptyText}>
                Örnek: “Yarın 09:00’da toplantıyı hatırlat”, “Alışveriş listesine süt ekle”, “Pil durumum nasıl?”
              </Text>
            </View>
          }
          ListFooterComponent={
            streaming !== null ? (
              <View style={styles.bubbleRow}>
                <View style={[styles.bubble, styles.theirs]}>
                  <Text style={styles.msgText}>{streaming || '…'}</Text>
                  <Text style={[styles.typing, { color: statusMeta[status].color }]}>{statusMeta[status].label}</Text>
                </View>
              </View>
            ) : null
          }
        />

        {listening || speaking ? (
          <View style={{ paddingVertical: 4 }}>
            <Waveform height={30} />
          </View>
        ) : null}

        <View style={styles.inputBar}>
          <MicButton size={46} showHint={false} />
          <Input
            value={text}
            onChangeText={setText}
            placeholder={busy ? 'JARVIS yanıtlıyor…' : 'Mesaj yazın…'}
            multiline
            style={styles.input}
            onSubmitEditing={submit}
            accessibilityLabel="Mesaj"
          />
          {busy || speaking ? (
            <IconButton
              icon="stop-circle"
              label="Durdur"
              color={colors.danger}
              size={34}
              onPress={() => {
                void stopAll();
                void stopSpeaking();
              }}
            />
          ) : (
            <IconButton icon="send" label="Gönder" size={26} onPress={submit} disabled={!text.trim()} />
          )}
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bubbleRow: { flexDirection: 'row', marginBottom: spacing.sm },
  bubble: { maxWidth: '86%', borderRadius: radius.lg, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1 },
  mine: { backgroundColor: 'rgba(0,212,255,0.12)', borderColor: colors.borderStrong, borderBottomRightRadius: 4 },
  theirs: { backgroundColor: colors.panel, borderColor: colors.border, borderBottomLeftRadius: 4 },
  msgText: { color: colors.text, fontSize: 15, lineHeight: 22, fontFamily: fonts.body },
  speakBtn: { alignSelf: 'flex-end', marginTop: 4 },
  typing: { fontSize: 11, marginTop: 4, fontFamily: fonts.mono, letterSpacing: 1 },
  voiceTag: { flexDirection: 'row', alignItems: 'center', gap: 3, marginBottom: 2 },
  voiceTagText: { color: colors.success, fontSize: 10, fontFamily: fonts.mono },
  toolCard: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 10,
    marginBottom: spacing.sm,
    backgroundColor: 'rgba(4,14,30,0.8)',
  },
  toolTitle: { fontSize: 11, fontFamily: fonts.mono, letterSpacing: 1, marginBottom: 2 },
  toolText: { color: colors.text, fontSize: 14, lineHeight: 20 },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: 'rgba(3,8,20,0.95)',
  },
  input: { flex: 1, maxHeight: 120, minHeight: 44 },
  empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: spacing.xl, gap: spacing.sm },
  emptyTitle: { color: colors.text, fontSize: 17, fontWeight: '600' },
  emptyText: { color: colors.textDim, textAlign: 'center', fontSize: 13, lineHeight: 19 },
});
