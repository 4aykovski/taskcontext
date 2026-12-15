/**
 * Безопасный доступ к `localStorage`: само обращение к глобалу может
 * бросить `SecurityError` (ограниченный webview), и оно не должно ронять
 * вызывающий модуль. Через него ходят все потребители хранилища — сейчас
 * стор сессии (refresh-токен), позже состояния, которые должны пережить
 * перезагрузку.
 */
export function getSafeStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  }
  catch {
    // SecurityError во встраиваемых окружениях — хранилища нет.
    return null
  }
}

/**
 * Безопасный доступ к `sessionStorage` — хранилищу на вкладку. Нужен
 * OAuth-потоку: `state` и PKCE `code_verifier` живут до возврата с колбэка
 * и не должны переживать вкладку. Контракт тот же, что у `getSafeStorage`.
 */
export function getSafeSessionStorage(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null
  }
  catch {
    return null
  }
}
