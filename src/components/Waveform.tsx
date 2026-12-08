import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { appStore } from '../core/appState';
import { statusMeta } from '../theme';

/** Canlı ses dalgası: son ses seviyelerini simetrik çubuklar olarak çizer. */
export function Waveform({ bars = 31, height = 46 }: { bars?: number; height?: number }) {
  const level = appStore.use((s) => s.level);
  const status = appStore.use((s) => s.status);
  const history = useRef<number[]>(Array(bars).fill(0));
  const [, force] = useState(0);
  const active = status === 'listening' || status === 'speaking';

  useEffect(() => {
    if (!active) {
      history.current = Array(bars).fill(0);
      force((x) => x + 1);
      return;
    }
    history.current = [...history.current.slice(1), level];
    force((x) => x + 1);
  }, [level, active, bars]);

  const color = statusMeta[status].color;
  const values = history.current;
  return (
    <View style={[styles.row, { height }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {values.map((v, i) => {
        const centerWeight = 1 - Math.abs(i - (bars - 1) / 2) / (bars / 2);
        const h = Math.max(3, Math.min(height, (active ? v : 0.02) * height * (0.55 + centerWeight * 0.9)));
        return <View key={i} style={[styles.bar, { height: h, backgroundColor: color, opacity: 0.35 + centerWeight * 0.65 }]} />;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  bar: { width: 4, borderRadius: 2 },
});

