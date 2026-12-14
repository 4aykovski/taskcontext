/**
 * Домен ссылки для подписи под названием (дизайн §2.4.3): hostname без
 * префикса `www.`. Невалидный адрес возвращается как есть — показывать
 * пользователю нечего другого, а форма отвергает такой адрес до запроса.
 */
export function linkDomain(rawUrl: string): string {
  try {
    const { hostname } = new URL(rawUrl)
    return hostname.replace(/^www\./, '') || rawUrl
  }
  catch {
    return rawUrl
  }
}
