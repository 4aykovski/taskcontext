/**
 * Платформы Apple (дизайн §2.1): подпись клавиш — ⌘ на Apple, Ctrl на
 * остальных. Проверяются обе строки: `navigator.platform` браузеры
 * отдавать перестают, userAgent надёжнее на iOS.
 */
export function isApplePlatform(platform: string, userAgent: string): boolean {
  return /mac|iphone|ipad|ipod/i.test(platform) || /macintosh|iphone|ipad|ipod/i.test(userAgent)
}
