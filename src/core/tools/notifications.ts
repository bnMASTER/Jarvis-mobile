import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { UserFacingError } from '../errors';

export const REMINDER_CHANNEL = 'jarvis-reminders';

let initialized = false;

export async function initNotifications() {
  if (initialized) return;
  initialized = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
      name: 'Hatırlatıcılar ve zamanlayıcılar',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 300, 200, 300],
      lightColor: '#00D4FF',
      sound: 'default',
    });
  }
}

export async function ensureNotificationPermission(): Promise<void> {
  await initNotifications();
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return;
  const req = await Notifications.requestPermissionsAsync();
  if (!req.granted) {
    throw new UserFacingError(
      'Bildirim izni verilmedi. Hatırlatıcıların çalması için telefon Ayarlar > Uygulamalar > JARVIS > Bildirimler bölümünden izin verin.',
    );
  }
}

export async function scheduleAt(title: string, body: string, date: Date): Promise<string> {
  await ensureNotificationPermission();
  return Notifications.scheduleNotificationAsync({
    content: { title, body, sound: 'default' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: REMINDER_CHANNEL },
  });
}

export async function notifyNow(title: string, body: string): Promise<string> {
  await ensureNotificationPermission();
  return Notifications.scheduleNotificationAsync({
    content: { title, body, sound: 'default' },
    trigger: null,
  });
}

export async function cancelScheduled(id: string | null) {
  if (!id) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    // zaten tetiklenmiş olabilir
  }
}
