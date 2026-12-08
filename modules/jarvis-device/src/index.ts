import { requireOptionalNativeModule } from 'expo';

export type NativeMemoryInfo = {
  totalBytes: number;
  availableBytes: number;
  lowMemory: boolean;
  thresholdBytes: number;
  isLowRamDevice: boolean;
};

export type NativeCpuInfo = {
  cores: number;
  abis: string[];
  features: string[];
  hardware: string;
  socModel: string;
  socManufacturer: string;
};

type JarvisDeviceNative = {
  getMemoryInfo(): NativeMemoryInfo;
  getCpuInfo(): NativeCpuInfo;
  getThermalStatus(): number;
  isPowerSaveMode(): boolean;
  excludeFromBackup(path: string): boolean;
};

// Expo Go veya web gibi native modülün bulunmadığı ortamlarda null döner.
const native = requireOptionalNativeModule<JarvisDeviceNative>('JarvisDevice');

export const isJarvisDeviceAvailable = native != null;

export function getMemoryInfo(): NativeMemoryInfo | null {
  try {
    return native ? native.getMemoryInfo() : null;
  } catch {
    return null;
  }
}

export function getCpuInfo(): NativeCpuInfo | null {
  try {
    return native ? native.getCpuInfo() : null;
  } catch {
    return null;
  }
}

/** 0 normal, 1 hafif, 2 orta, 3 ciddi, 4 kritik, 5 acil, 6 kapanma, -1 bilinmiyor */
export function getThermalStatus(): number {
  try {
    return native ? native.getThermalStatus() : -1;
  } catch {
    return -1;
  }
}

export function isPowerSaveMode(): boolean {
  try {
    return native ? native.isPowerSaveMode() : false;
  } catch {
    return false;
  }
}

/** iOS: dosya/dizini iCloud yedeğinden hariç tutar. Android'de manifest ayarı yeterlidir. */
export function excludeFromBackup(path: string): boolean {
  try {
    return native ? native.excludeFromBackup(path) : false;
  } catch {
    return false;
  }
}
