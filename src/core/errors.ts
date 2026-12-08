/** Teknik hataları kullanıcıya anlaşılır Türkçe mesajlara çevirir. */
export function toTurkishError(err: unknown, fallback = 'Beklenmeyen bir hata oluştu.'): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const msg = raw.toLowerCase();
  if (!raw) return fallback;
  if (msg.includes('out of memory') || msg.includes('oom') || msg.includes('failed to allocate') || msg.includes('bad_alloc'))
    return 'Cihaz belleği yetersiz. Daha küçük bir model seçin veya bağlam uzunluğunu düşürün.';
  if (msg.includes('failed to load model') || msg.includes('unable to load model') || msg.includes('model file'))
    return 'Model dosyası yüklenemedi. Dosya bozuk olabilir; Model Yönetimi ekranından silip yeniden indirin.';
  if (msg.includes('unknown model architecture') || msg.includes('unsupported'))
    return 'Bu model mimarisi yapay zekâ motoru tarafından desteklenmiyor.';
  if (msg.includes('network') || msg.includes('timed out') || msg.includes('timeout') || msg.includes('unable to resolve host') || msg.includes('internet'))
    return 'İnternet bağlantısı kurulamadı. Bağlantınızı kontrol edip tekrar deneyin.';
  if (msg.includes('no space') || msg.includes('enospc') || msg.includes('insufficient storage'))
    return 'Depolama alanı yetersiz. Gereksiz dosyaları veya kullanılmayan modelleri silin.';
  if (msg.includes('permission') || msg.includes('denied'))
    return 'Gerekli izin verilmedi. Telefon Ayarlar > Uygulamalar > JARVIS bölümünden izni açabilirsiniz.';
  if (msg.includes('context not found') || msg.includes('context is not loaded') || msg.includes('released'))
    return 'Yapay zekâ modeli bellekte değil. Modeli yeniden yükleyin.';
  if (msg.includes('sha') || msg.includes('integrity') || msg.includes('checksum'))
    return 'Dosya bütünlük doğrulaması başarısız oldu. Dosya silindi; lütfen yeniden indirin.';
  if (msg.includes('cancel') || msg.includes('abort'))
    return 'İşlem iptal edildi.';
  return `${fallback} (${raw.slice(0, 160)})`;
}

export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}
