/**
 * JARVIS Mobile Expo config plugin.
 * - sherpa-onnx: FFmpeg gerekmediği için devre dışı (APK boyutunu küçültür)
 * - Android: bellek yoğun yerel yapay zekâ için büyük heap
 * - Android: otomatik bulut yedeklemesi kapalı (kişisel veriler izinsiz Google Drive'a gitmesin)
 */
const { withGradleProperties, withAndroidManifest } = require('expo/config-plugins');

function setProp(props, key, value) {
  const existing = props.find((p) => p.type === 'property' && p.key === key);
  if (existing) existing.value = value;
  else props.push({ type: 'property', key, value });
}

const withJarvisNative = (config) => {
  config = withGradleProperties(config, (c) => {
    setProp(c.modResults, 'sherpaOnnxDisableFfmpeg', 'true');
    // Gradle derleme belleği (llama.cpp / whisper.cpp / onnxruntime birlikte)
    setProp(c.modResults, 'org.gradle.jvmargs', '-Xmx4096m -XX:MaxMetaspaceSize=1024m');
    return c;
  });
  config = withAndroidManifest(config, (c) => {
    const app = c.modResults.manifest.application?.[0];
    if (app) {
      app.$ = app.$ || {};
      app.$['android:largeHeap'] = 'true';
      app.$['android:allowBackup'] = 'false';
      app.$['android:fullBackupContent'] = 'false';
    }
    return c;
  });
  return config;
};

module.exports = withJarvisNative;
