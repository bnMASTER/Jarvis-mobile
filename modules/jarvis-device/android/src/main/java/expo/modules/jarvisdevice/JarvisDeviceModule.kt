package expo.modules.jarvisdevice

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.os.PowerManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * JARVIS cihaz bilgisi modülü (Android).
 * Yalnızca okuma yapar; sistemde hiçbir ayarı değiştirmez.
 */
class JarvisDeviceModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("React context hazır değil")

  override fun definition() = ModuleDefinition {
    Name("JarvisDevice")

    Function("getMemoryInfo") {
      val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val info = ActivityManager.MemoryInfo()
      am.getMemoryInfo(info)
      mapOf(
        "totalBytes" to info.totalMem.toDouble(),
        "availableBytes" to info.availMem.toDouble(),
        "lowMemory" to info.lowMemory,
        "thresholdBytes" to info.threshold.toDouble(),
        "isLowRamDevice" to am.isLowRamDevice
      )
    }

    Function("getCpuInfo") {
      val features = mutableSetOf<String>()
      var hardware = ""
      try {
        File("/proc/cpuinfo").forEachLine { line ->
          val parts = line.split(":", limit = 2)
          if (parts.size == 2) {
            val key = parts[0].trim().lowercase()
            val value = parts[1].trim()
            if (key == "features") {
              value.split(" ").filter { it.isNotBlank() }.forEach { features.add(it) }
            } else if (key == "hardware" && hardware.isEmpty()) {
              hardware = value
            }
          }
        }
      } catch (e: Exception) {
        // /proc/cpuinfo bazı cihazlarda okunamayabilir; boş liste döner.
      }
      val socModel = if (Build.VERSION.SDK_INT >= 31) Build.SOC_MODEL ?: "" else ""
      val socManufacturer = if (Build.VERSION.SDK_INT >= 31) Build.SOC_MANUFACTURER ?: "" else ""
      mapOf(
        "cores" to Runtime.getRuntime().availableProcessors(),
        "abis" to Build.SUPPORTED_ABIS.toList(),
        "features" to features.toList(),
        "hardware" to (if (hardware.isNotEmpty()) hardware else Build.HARDWARE),
        "socModel" to socModel,
        "socManufacturer" to socManufacturer
      )
    }

    // 0 = normal ... 6 = kapanma; -1 = desteklenmiyor
    Function("getThermalStatus") {
      val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
      if (Build.VERSION.SDK_INT >= 29) pm.currentThermalStatus else -1
    }

    Function("isPowerSaveMode") {
      val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
      pm.isPowerSaveMode
    }

    // Android'de yedekleme manifest'te (allowBackup=false) kapatılır; burada işlem gerekmez.
    Function("excludeFromBackup") { _: String ->
      true
    }
  }
}
