import React from 'react';
import type { ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts } from '../../theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const tab = (title: string, icon: IconName) => ({
  title,
  tabBarIcon: ({ color, size }: { color: ColorValue; size: number }) => <Ionicons name={icon} size={size - 2} color={color} />,
});

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.electric,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: 'rgba(4,10,24,0.97)',
          borderTopColor: colors.border,
          borderTopWidth: 1,
        },
        tabBarLabelStyle: { fontFamily: fonts.body, fontSize: 11, letterSpacing: 0.4 },
        animation: 'shift',
      }}
    >
      <Tabs.Screen name="index" options={tab('Panel', 'planet-outline')} />
      <Tabs.Screen name="chat" options={tab('Sohbet', 'chatbubbles-outline')} />
      <Tabs.Screen name="notes" options={tab('Notlar', 'document-text-outline')} />
      <Tabs.Screen name="memory" options={tab('Hafıza', 'server-outline')} />
      <Tabs.Screen name="settings" options={tab('Ayarlar', 'options-outline')} />
    </Tabs>
  );
}
