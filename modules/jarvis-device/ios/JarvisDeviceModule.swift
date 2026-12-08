import ExpoModulesCore
import Foundation
import os

/// JARVIS cihaz bilgisi modülü (iOS).
/// Yalnızca okuma yapar; sistemde hiçbir ayarı değiştirmez.
public class JarvisDeviceModule: Module {
  public func definition() -> ModuleDefinition {
    Name("JarvisDevice")

    Function("getMemoryInfo") { () -> [String: Any] in
      let total = Double(ProcessInfo.processInfo.physicalMemory)
      // iOS, uygulamanın kullanabileceği belleği doğrudan bildirir.
      let available = Double(os_proc_available_memory())
      return [
        "totalBytes": total,
        "availableBytes": available,
        "lowMemory": false,
        "thresholdBytes": 0.0,
        "isLowRamDevice": total < 3_500_000_000.0
      ]
    }

    Function("getCpuInfo") { () -> [String: Any] in
      var systemInfo = utsname()
      uname(&systemInfo)
      let machine = withUnsafePointer(to: &systemInfo.machine) {
        $0.withMemoryRebound(to: CChar.self, capacity: 1) { String(cString: $0) }
      }
      return [
        "cores": ProcessInfo.processInfo.activeProcessorCount,
        "abis": ["arm64"],
        "features": ["neon", "asimddp", "fp16", "metal"],
        "hardware": machine,
        "socModel": machine,
        "socManufacturer": "Apple"
      ]
    }

    // Android ölçeğine uyarlanmış: 0 normal, 1 hafif, 3 ciddi, 5 kritik
    Function("getThermalStatus") { () -> Int in
      switch ProcessInfo.processInfo.thermalState {
      case .nominal: return 0
      case .fair: return 1
      case .serious: return 3
      case .critical: return 5
      @unknown default: return -1
      }
    }

    Function("isPowerSaveMode") { () -> Bool in
      return ProcessInfo.processInfo.isLowPowerModeEnabled
    }

    // Kişisel veriler ve modeller iCloud yedeğine gönderilmesin.
    Function("excludeFromBackup") { (path: String) -> Bool in
      var url = URL(fileURLWithPath: path)
      guard FileManager.default.fileExists(atPath: path) else { return false }
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      do {
        try url.setResourceValues(values)
        return true
      } catch {
        return false
      }
    }
  }
}
