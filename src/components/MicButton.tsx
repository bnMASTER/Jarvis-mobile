import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { appStore } from '../core/appState';
import { toggleMic } from '../core/voice/controller';
import { colors } from '../theme';

/** Bas-konuş mikrofon butonu: 1. dokunuş kaydı başlatır, 2. dokunuş gönderir. */
export function MicButton({ size = 72, showHint = true }: { size?: number; showHint?: boolean }) {
  const status = appStore.use((s) => s.status);
  const recording = status === 'listening';
  const working = status === 'transcribing';
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (recording) pulse.value = withRepeat(withTiming(1, { duration: 900 }), -1, true);
    else {
      cancelAnimation(pulse);
      pulse.value = withTiming(0);
    }
  }, [recording, pulse]);

  const ring = useAnimatedStyle(() => ({ transform: [{ scale: 1 + pulse.value * 0.25 }], opacity: 0.6 - pulse.value * 0.4 }));
  const color = recording ? colors.success : colors.electric;

  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: size * 1.4, height: size * 1.4, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View
          style={[{ position: 'absolute', width: size * 1.3, height: size * 1.3, borderRadius: size, borderWidth: 2, borderColor: color }, ring]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={recording ? 'Kaydı bitir ve gönder' : 'Sesli komut ver'}
          disabled={working}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
            void toggleMic();
          }}
          style={({ pressed }) => [
            styles.btn,
            { width: size, height: size, borderRadius: size / 2, borderColor: color, shadowColor: color },
            recording && { backgroundColor: 'rgba(46,230,166,0.18)' },
            pressed && { transform: [{ scale: 0.95 }] },
            working && { opacity: 0.5 },
          ]}
        >
          <Ionicons name={recording ? 'stop' : 'mic'} size={size * 0.42} color={color} />
        </Pressable>
      </View>
      {showHint ? (
        <Text style={styles.hint}>
          {recording ? 'Dinliyorum… bitirmek için dokunun' : working ? 'Ses çözümleniyor…' : 'Konuşmak için dokunun'}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    backgroundColor: 'rgba(0,212,255,0.1)',
    shadowOpacity: 0.9,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  hint: { color: colors.textDim, fontSize: 12, marginTop: 2, letterSpacing: 0.5 },
});
