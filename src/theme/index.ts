import { Platform } from 'react-native';

/** JARVIS görsel dili: siyah / koyu lacivert zemin, elektrik mavisi enerji. */
export const colors = {
  bg: '#02040B',
  bgDeep: '#010208',
  navy: '#061127',
  navy2: '#0A1B3D',
  panel: 'rgba(8, 26, 56, 0.62)',
  panelStrong: 'rgba(10, 34, 72, 0.88)',
  border: 'rgba(0, 212, 255, 0.28)',
  borderStrong: 'rgba(0, 212, 255, 0.65)',
  electric: '#00D4FF',
  electricSoft: 'rgba(0, 212, 255, 0.16)',
  blue: '#2F7BFF',
  violet: '#7C5CFF',
  amber: '#FFB020',
  success: '#2EE6A6',
  danger: '#FF4D6D',
  text: '#E6F7FF',
  textDim: '#9FC3E0',
  muted: '#5F7FA3',
  white: '#FFFFFF',
};

export const fonts = {
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  heading: Platform.select({ ios: 'Avenir Next', android: 'sans-serif-condensed', default: 'System' }),
  body: Platform.select({ ios: 'Avenir Next', android: 'sans-serif', default: 'System' }),
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 6, md: 12, lg: 18, pill: 999 };

export type JarvisStatus =
  | 'booting'
  | 'no-model'
  | 'loading-model'
  | 'ready'
  | 'listening'
  | 'transcribing'
  | 'thinking'
  | 'speaking'
  | 'error';

export const statusMeta: Record<JarvisStatus, { label: string; color: string }> = {
  booting: { label: 'Sistemler başlatılıyor', color: colors.muted },
  'no-model': { label: 'Model bekleniyor', color: colors.amber },
  'loading-model': { label: 'Model yükleniyor', color: colors.amber },
  ready: { label: 'Hazır', color: colors.electric },
  listening: { label: 'Dinliyor', color: colors.success },
  transcribing: { label: 'Ses çözümleniyor', color: colors.success },
  thinking: { label: 'Düşünüyor', color: colors.violet },
  speaking: { label: 'Konuşuyor', color: colors.blue },
  error: { label: 'Hata', color: colors.danger },
};
