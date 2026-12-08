import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Stack, ThemeProvider, DarkTheme } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SystemUI from 'expo-system-ui';
import { bootstrap } from '../core/bootstrap';
import { ConfirmModal, Toast } from '../components/Overlays';
import { colors } from '../theme';

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.navy, primary: colors.electric, text: colors.text, border: colors.border },
};

export default function RootLayout() {
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.bg).catch(() => undefined);
    void bootstrap();
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider value={theme}>
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.bg },
              animation: 'fade_from_bottom',
            }}
          >
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="models" />
            <Stack.Screen name="system" />
            <Stack.Screen name="history" />
          </Stack>
          <Toast />
          <ConfirmModal />
        </View>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
