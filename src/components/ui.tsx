import React, { type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts, radius, spacing } from '../theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

/** Tüm ekranlar için arka plan: koyu lacivert degrade + ince ızgara çizgileri. */
export function Screen({ children, edges = ['top'] }: { children: ReactNode; edges?: ('top' | 'bottom')[] }) {
  return (
    <View style={styles.root}>
      <LinearGradient colors={[colors.navy, colors.bg, colors.bgDeep]} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {Array.from({ length: 14 }).map((_, i) => (
          <View key={`h${i}`} style={[styles.gridLine, { top: `${(i + 1) * 7}%` }]} />
        ))}
      </View>
      <SafeAreaView edges={edges} style={{ flex: 1 }}>
        {children}
      </SafeAreaView>
    </View>
  );
}

export function Header({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        <Text style={styles.headerTitle}>{title}</Text>
        {subtitle ? <Text style={styles.headerSub}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

/** Köşe çerçeveli holografik panel. */
export function HoloPanel({
  children,
  title,
  icon,
  style,
  accent = colors.electric,
  right,
}: {
  children?: ReactNode;
  title?: string;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  accent?: string;
  right?: ReactNode;
}) {
  return (
    <View style={[styles.panel, style]}>
      <View style={[styles.corner, styles.cTL, { borderColor: accent }]} />
      <View style={[styles.corner, styles.cTR, { borderColor: accent }]} />
      <View style={[styles.corner, styles.cBL, { borderColor: accent }]} />
      <View style={[styles.corner, styles.cBR, { borderColor: accent }]} />
      {title ? (
        <View style={styles.panelHead}>
          {icon ? <Ionicons name={icon} size={15} color={accent} style={{ marginRight: 6 }} /> : null}
          <Text style={[styles.panelTitle, { color: accent }]}>{title.toLocaleUpperCase('tr-TR')}</Text>
          <View style={{ flex: 1 }} />
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Button({
  label,
  onPress,
  icon,
  variant = 'primary',
  disabled,
  loading,
  small,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  variant?: 'primary' | 'ghost' | 'danger' | 'success';
  disabled?: boolean;
  loading?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const color =
    variant === 'danger' ? colors.danger : variant === 'success' ? colors.success : variant === 'ghost' ? colors.textDim : colors.electric;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        { borderColor: color, backgroundColor: variant === 'primary' ? colors.electricSoft : 'transparent' },
        (disabled || loading) && { opacity: 0.4 },
        pressed && { opacity: 0.7, transform: [{ scale: 0.98 }] },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={color} style={{ marginRight: 6 }} />
      ) : icon ? (
        <Ionicons name={icon} size={small ? 14 : 17} color={color} style={{ marginRight: 6 }} />
      ) : null}
      <Text style={[styles.btnText, small && { fontSize: 12 }, { color }]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  label,
  color = colors.electric,
  size = 22,
  disabled,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  color?: string;
  size?: number;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      style={({ pressed }) => [styles.iconBtn, { opacity: disabled ? 0.35 : pressed ? 0.6 : 1 }]}
    >
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
}

export function ProgressBar({ value, color = colors.electric }: { value: number; color?: string }) {
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${pct * 100}%`, backgroundColor: color, shadowColor: color }]} />
    </View>
  );
}

export function Badge({ text, color }: { text: string; color: string }) {
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <Text style={[styles.badgeText, { color }]}>{text}</Text>
    </View>
  );
}

export function InfoRow({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, color ? { color } : null]} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

export function Input(props: TextInputProps) {
  return <TextInput placeholderTextColor={colors.muted} {...props} style={[styles.input, props.style]} />;
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segment}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.value)}
            style={[styles.segItem, active && styles.segActive]}
          >
            <Text style={[styles.segText, active && { color: colors.bg }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={styles.toggleRow}
    >
      <View style={{ flex: 1, paddingRight: spacing.md }}>
        <Text style={styles.toggleLabel}>{label}</Text>
        {hint ? <Text style={styles.toggleHint}>{hint}</Text> : null}
      </View>
      <View style={[styles.toggleTrack, value && { backgroundColor: colors.electricSoft, borderColor: colors.electric }]}>
        <View style={[styles.toggleKnob, value ? { left: 20, backgroundColor: colors.electric } : { left: 2 }]} />
      </View>
    </Pressable>
  );
}

export function Empty({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={34} color={colors.muted} />
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  gridLine: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(0,212,255,0.05)' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md },
  headerTitle: { color: colors.text, fontSize: 22, fontFamily: fonts.heading, fontWeight: '700', letterSpacing: 3 },
  headerSub: { color: colors.textDim, fontSize: 12, marginTop: 2, fontFamily: fonts.body },
  panel: {
    backgroundColor: colors.panel,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  panelHead: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  panelTitle: { fontSize: 11, letterSpacing: 2, fontFamily: fonts.mono, fontWeight: '700' },
  corner: { position: 'absolute', width: 12, height: 12 },
  cTL: { top: -1, left: -1, borderTopWidth: 2, borderLeftWidth: 2, borderTopLeftRadius: radius.md },
  cTR: { top: -1, right: -1, borderTopWidth: 2, borderRightWidth: 2, borderTopRightRadius: radius.md },
  cBL: { bottom: -1, left: -1, borderBottomWidth: 2, borderLeftWidth: 2, borderBottomLeftRadius: radius.md },
  cBR: { bottom: -1, right: -1, borderBottomWidth: 2, borderRightWidth: 2, borderBottomRightRadius: radius.md },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 44,
  },
  btnSmall: { paddingVertical: 6, paddingHorizontal: 12, minHeight: 34 },
  btnText: { fontSize: 14, fontWeight: '700', letterSpacing: 0.5, fontFamily: fonts.body },
  iconBtn: { padding: 6, minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: 'rgba(0,212,255,0.12)', overflow: 'hidden', marginVertical: 6 },
  progressFill: { height: 6, borderRadius: 3, shadowOpacity: 0.8, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
  badge: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  badgeText: { fontSize: 11, fontWeight: '700', fontFamily: fonts.mono },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, gap: spacing.md },
  infoLabel: { color: colors.textDim, fontSize: 13, fontFamily: fonts.body },
  infoValue: { color: colors.text, fontSize: 13, fontFamily: fonts.mono, flexShrink: 1, textAlign: 'right' },
  input: {
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: 'rgba(2,8,20,0.6)',
    fontFamily: fonts.body,
  },
  segment: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  segItem: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingVertical: 7, paddingHorizontal: 12 },
  segActive: { backgroundColor: colors.electric, borderColor: colors.electric },
  segText: { color: colors.textDim, fontSize: 13, fontWeight: '600' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  toggleLabel: { color: colors.text, fontSize: 15, fontFamily: fonts.body },
  toggleHint: { color: colors.muted, fontSize: 12, marginTop: 2 },
  toggleTrack: { width: 44, height: 26, borderRadius: 13, borderWidth: 1, borderColor: colors.muted },
  toggleKnob: { position: 'absolute', top: 2, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.muted },
  empty: { alignItems: 'center', padding: spacing.xxl },
  emptyText: { color: colors.muted, marginTop: spacing.sm, textAlign: 'center', fontSize: 14 },
});

export const sharedStyles = StyleSheet.create({
  scroll: { paddingHorizontal: spacing.lg, paddingBottom: 120 },
  body: { color: colors.text, fontSize: 14, lineHeight: 20, fontFamily: fonts.body },
  dim: { color: colors.textDim, fontSize: 13, lineHeight: 18, fontFamily: fonts.body },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  label: { color: colors.textDim, fontSize: 12, letterSpacing: 1, marginTop: spacing.md, marginBottom: 6, fontFamily: fonts.mono },
});
