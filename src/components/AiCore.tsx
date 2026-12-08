import React, { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, Path, RadialGradient, Stop } from 'react-native-svg';
import { appStore } from '../core/appState';
import { colors, statusMeta, type JarvisStatus } from '../theme';

/**
 * Özgün "enerji çekirdeği": iç içe dönen halkalar, ölçek çizgileri ve ses seviyesine
 * göre büyüyüp parlayan merkez. Hız ve renk JARVIS durumuna göre değişir.
 */

function speedFor(status: JarvisStatus): number {
  switch (status) {
    case 'thinking':
    case 'transcribing':
      return 2200;
    case 'loading-model':
      return 3500;
    case 'listening':
    case 'speaking':
      return 7000;
    case 'error':
    case 'no-model':
      return 40000;
    default:
      return 20000;
  }
}

function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const rad = (d: number) => ((d - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(rad(startDeg));
  const y1 = cy + r * Math.sin(rad(startDeg));
  const x2 = cx + r * Math.cos(rad(endDeg));
  const y2 = cy + r * Math.sin(rad(endDeg));
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
}

export function AiCore({ size = 260 }: { size?: number }) {
  const status = appStore.use((s) => s.status);
  const level = appStore.use((s) => s.level);
  const color = statusMeta[status].color;

  const rotA = useSharedValue(0);
  const rotB = useSharedValue(0);
  const rotC = useSharedValue(0);
  const lv = useSharedValue(0);
  const breath = useSharedValue(0);

  useEffect(() => {
    const d = speedFor(status);
    rotA.value = 0;
    rotB.value = 0;
    rotC.value = 0;
    rotA.value = withRepeat(withTiming(360, { duration: d, easing: Easing.linear }), -1);
    rotB.value = withRepeat(withTiming(-360, { duration: d * 1.6, easing: Easing.linear }), -1);
    rotC.value = withRepeat(withTiming(360, { duration: d * 0.55, easing: Easing.linear }), -1);
    return () => {
      cancelAnimation(rotA);
      cancelAnimation(rotB);
      cancelAnimation(rotC);
    };
  }, [status, rotA, rotB, rotC]);

  useEffect(() => {
    breath.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(breath);
  }, [breath]);

  useEffect(() => {
    lv.value = withTiming(level, { duration: 90 });
  }, [level, lv]);

  const sA = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotA.value}deg` }] }));
  const sB = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotB.value}deg` }] }));
  const sC = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotC.value}deg` }] }));
  const sCore = useAnimatedStyle(() => ({
    transform: [{ scale: 0.9 + breath.value * 0.05 + lv.value * 0.4 }],
    opacity: 0.85 + lv.value * 0.15,
  }));
  const sHalo = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + lv.value * 0.25 + breath.value * 0.03 }],
    opacity: 0.18 + lv.value * 0.45,
  }));

  const c = size / 2;
  const ticks = useMemo(
    () =>
      Array.from({ length: 72 }).map((_, i) => {
        const a = (i * 5 * Math.PI) / 180;
        const long = i % 6 === 0;
        const r1 = c * 0.78;
        const r2 = c * (long ? 0.7 : 0.74);
        return { x1: c + r1 * Math.cos(a), y1: c + r1 * Math.sin(a), x2: c + r2 * Math.cos(a), y2: c + r2 * Math.sin(a), long };
      }),
    [c],
  );

  const layer = { position: 'absolute' as const, width: size, height: size };

  return (
    <View style={{ width: size, height: size }} accessibilityLabel={`JARVIS durumu: ${statusMeta[status].label}`}>
      {/* Hale */}
      <Animated.View style={[layer, sHalo]}>
        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id="halo" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={color} stopOpacity={0.55} />
              <Stop offset="60%" stopColor={color} stopOpacity={0.12} />
              <Stop offset="100%" stopColor={color} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={c} cy={c} r={c} fill="url(#halo)" />
        </Svg>
      </Animated.View>

      {/* Dış kesikli halka */}
      <Animated.View style={[layer, sA]}>
        <Svg width={size} height={size}>
          <Circle cx={c} cy={c} r={c * 0.92} stroke={color} strokeOpacity={0.5} strokeWidth={2} strokeDasharray="22 10 4 10" fill="none" />
          <Path d={arcPath(c, c, c * 0.86, 20, 110)} stroke={color} strokeWidth={3} strokeLinecap="round" fill="none" />
          <Path d={arcPath(c, c, c * 0.86, 200, 250)} stroke={color} strokeWidth={3} strokeLinecap="round" fill="none" strokeOpacity={0.7} />
        </Svg>
      </Animated.View>

      {/* Ölçek çizgileri */}
      <Animated.View style={[layer, sB]}>
        <Svg width={size} height={size}>
          <G>
            {ticks.map((t, i) => (
              <Line
                key={i}
                x1={t.x1}
                y1={t.y1}
                x2={t.x2}
                y2={t.y2}
                stroke={color}
                strokeOpacity={t.long ? 0.9 : 0.35}
                strokeWidth={t.long ? 2 : 1}
              />
            ))}
          </G>
        </Svg>
      </Animated.View>

      {/* İç hızlı yaylar */}
      <Animated.View style={[layer, sC]}>
        <Svg width={size} height={size}>
          <Path d={arcPath(c, c, c * 0.6, 0, 70)} stroke={colors.white} strokeOpacity={0.8} strokeWidth={2} strokeLinecap="round" fill="none" />
          <Path d={arcPath(c, c, c * 0.6, 120, 170)} stroke={color} strokeWidth={2} strokeLinecap="round" fill="none" />
          <Path d={arcPath(c, c, c * 0.6, 240, 330)} stroke={color} strokeOpacity={0.6} strokeWidth={2} strokeLinecap="round" fill="none" />
          <Circle cx={c} cy={c} r={c * 0.52} stroke={color} strokeOpacity={0.25} strokeWidth={1} fill="none" />
        </Svg>
      </Animated.View>

      {/* Merkez */}
      <Animated.View style={[layer, sCore]}>
        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id="core" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={colors.white} stopOpacity={1} />
              <Stop offset="35%" stopColor={color} stopOpacity={0.95} />
              <Stop offset="100%" stopColor={colors.navy} stopOpacity={0.2} />
            </RadialGradient>
          </Defs>
          <Circle cx={c} cy={c} r={c * 0.36} fill="url(#core)" />
          <Circle cx={c} cy={c} r={c * 0.4} stroke={color} strokeWidth={1.5} strokeOpacity={0.8} fill="none" />
        </Svg>
      </Animated.View>
    </View>
  );
}

