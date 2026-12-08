import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { appStore } from '../core/appState';
import { colors, radius, spacing } from '../theme';
import { Button } from './ui';

/** Hassas işlemler için kullanıcı onay penceresi. */
export function ConfirmModal() {
  const c = appStore.use((s) => s.confirmation);
  return (
    <Modal visible={!!c} transparent animationType="fade" onRequestClose={() => c?.resolve(false)}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{c?.title}</Text>
          <Text style={styles.desc}>{c?.description}</Text>
          <View style={styles.actions}>
            <Button label="Vazgeç" variant="ghost" onPress={() => c?.resolve(false)} style={{ flex: 1 }} />
            <Button label={c?.confirmLabel ?? 'Onayla'} icon="checkmark" onPress={() => c?.resolve(true)} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function Toast() {
  const t = appStore.use((s) => s.toast);
  if (!t) return null;
  const color = t.tone === 'error' ? colors.danger : t.tone === 'success' ? colors.success : colors.electric;
  return (
    <View pointerEvents="none" style={styles.toastWrap}>
      <View style={[styles.toast, { borderColor: color }]}>
        <Text style={styles.toastText}>{t.text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: spacing.xl },
  card: {
    backgroundColor: colors.panelStrong,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.xl,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  title: { color: colors.electric, fontSize: 16, fontWeight: '700', letterSpacing: 1, marginBottom: spacing.sm },
  desc: { color: colors.text, fontSize: 15, lineHeight: 22 },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xl },
  toastWrap: { position: 'absolute', left: 0, right: 0, bottom: 100, alignItems: 'center', paddingHorizontal: spacing.lg },
  toast: {
    backgroundColor: colors.panelStrong,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: 10,
    paddingHorizontal: 14,
    maxWidth: 560,
  },
  toastText: { color: colors.text, fontSize: 14, lineHeight: 20 },
});
