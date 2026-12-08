import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { getFSInfo } from '@dr.pogodin/react-native-fs';
import { getCpuInfo, getMemoryInfo, getThermalStatus, isPowerSaveMode } from '../../modules/jarvis-device/src';

export type Accelerator = {
  name: string;
  backend: string;
  type: string;
  memoryBytes: number;
};

export type HardwareProfile = {
  deviceName: string;
  manufacturer: string;
  os: string;
  osVersion: string;
  isPhysicalDevice: boolean;
  totalRamBytes: number;
  availableRamBytes: number;
  /** Gerçek ölçüm değil, tahmin kullanıldıysa true */
  availableRamEstimated: boolean;
  isLowRamDevice: boolean;
  cpuArchitectures: string[];
  cpuCores: number;
  cpuFeatures: string[];
  soc: string;
  totalStorageBytes: number;
  freeStorageBytes: number;
  accelerators: Accelerator[];
  supportsDotProd: boolean;
  supportsI8mm: boolean;
  supportsFp16: boolean;
  thermalStatus: number;
  powerSaveMode: boolean;
  analyzedAt: number;
};

async function getAccelerators(): Promise<Accelerator[]> {
  try {
    // llama.rn native modülü yüklenemezse (ör. Expo Go) sessizce boş döner.
    const { getBackendDevicesInfo } = await import('llama.rn');
    const devices = await getBackendDevicesInfo();
    return devices.map((d) => ({
      name: d.deviceName,
      backend: d.backend,
      type: d.type,
      memoryBytes: d.maxMemorySize,
    }));
  } catch {
    return [];
  }
}

export async function analyzeHardware(): Promise<HardwareProfile> {
  const mem = getMemoryInfo();
  const cpu = getCpuInfo();
  const total = mem?.totalBytes ?? Device.totalMemory ?? 0;
  let available = mem?.availableBytes ?? 0;
  let estimated = false;
  if (!available || available <= 0) {
    // Native bilgi yoksa: toplam belleğin ~%40'ı kullanılabilir kabul edilir (temkinli).
    available = total * 0.4;
    estimated = true;
  }

  let totalStorage = 0;
  let freeStorage = 0;
  try {
    const fs = await getFSInfo();
    totalStorage = fs.totalSpaceEx || fs.totalSpace;
    freeStorage = fs.freeSpaceEx || fs.freeSpace;
  } catch {
    // depolama bilgisi okunamadı
  }

  const features = (cpu?.features ?? []).map((f) => f.toLowerCase());
  const isIos = Platform.OS === 'ios';
  const accelerators = await getAccelerators();

  return {
    deviceName: Device.modelName ?? Device.deviceName ?? 'Bilinmeyen cihaz',
    manufacturer: Device.manufacturer ?? (isIos ? 'Apple' : 'Bilinmiyor'),
    os: Device.osName ?? Platform.OS,
    osVersion: Device.osVersion ?? String(Platform.Version),
    isPhysicalDevice: Device.isDevice,
    totalRamBytes: total,
    availableRamBytes: available,
    availableRamEstimated: estimated,
    isLowRamDevice: mem?.isLowRamDevice ?? total < 3.5e9,
    cpuArchitectures: cpu?.abis ?? Device.supportedCpuArchitectures ?? [],
    cpuCores: cpu?.cores ?? 4,
    cpuFeatures: features,
    soc: cpu?.socModel || cpu?.hardware || 'Bilinmiyor',
    totalStorageBytes: totalStorage,
    freeStorageBytes: freeStorage,
    accelerators,
    supportsDotProd: isIos || features.includes('asimddp'),
    supportsI8mm: features.includes('i8mm'),
    supportsFp16: isIos || features.includes('fphp') || features.includes('asimdhp'),
    thermalStatus: getThermalStatus(),
    powerSaveMode: isPowerSaveMode(),
    analyzedAt: Date.now(),
  };
}

/** Anlık bellek / sıcaklık bilgisini tazeler (performans izleme için). */
export function quickVitals() {
  const mem = getMemoryInfo();
  return {
    availableRamBytes: mem?.availableBytes ?? null,
    lowMemory: mem?.lowMemory ?? false,
    thermalStatus: getThermalStatus(),
    powerSaveMode: isPowerSaveMode(),
  };
}

export function gpuSummary(p: HardwareProfile): string {
  if (Platform.OS === 'ios') return p.isPhysicalDevice ? 'Apple Metal GPU' : 'Simülatör (yalnızca CPU)';
  const gpu = p.accelerators.filter((a) => a.type.toLowerCase().includes('gpu'));
  const npu = p.accelerators.filter((a) => a.name.startsWith('HTP'));
  const parts: string[] = [];
  if (gpu.length) parts.push(`GPU: ${gpu.map((g) => `${g.name} (${g.backend})`).join(', ')}`);
  if (npu.length) parts.push(`NPU: ${npu.map((n) => n.name).join(', ')}`);
  return parts.length ? parts.join(' · ') : 'GPU hızlandırma yok — CPU kullanılacak';
}

export function cpuSummary(p: HardwareProfile): string {
  const ext: string[] = [];
  if (p.supportsDotProd) ext.push('DotProd');
  if (p.supportsI8mm) ext.push('i8mm');
  if (p.supportsFp16) ext.push('FP16');
  return `${p.cpuCores} çekirdek · ${p.cpuArchitectures[0] ?? '?'}${ext.length ? ` · ${ext.join(', ')}` : ''}`;
}

export function thermalLabel(s: number): string {
  switch (s) {
    case 0:
      return 'Normal';
    case 1:
      return 'Hafif ılık';
    case 2:
      return 'Ilık';
    case 3:
      return 'Sıcak — performans düşürülüyor';
    case 4:
    case 5:
    case 6:
      return 'Çok sıcak — yapay zekâ duraklatıldı';
    default:
      return 'Bilinmiyor';
  }
}
