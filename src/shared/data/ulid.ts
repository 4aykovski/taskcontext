/**
 * Генератор ULID — id документа задачи (ADR 0009: ULID в верхнем регистре).
 *
 * Выбор сделан по замеру (тикет #7): `ulid@2.4` в бандле ≈ 2.1 КБ (min+gzip
 * ≈ 1.1 КБ), но тянет Node `crypto` и умеет незаметно падать на
 * `Math.random`; `ulidx@2.4` ≈ 5.6 КБ (min+gzip ≈ 2.4 КБ). Собственная
 * реализация занимает ≈ 1 КБ исходника, не добавляет зависимости и
 * монотонна по построению: в пределах одной миллисекунды случайный хвост
 * инкрементируется, поэтому id не повторяются и сортируются как время.
 *
 * API: только Web Crypto из глобального `crypto` (`getRandomValues`) —
 * в Electron-рендерере Obsidian, в Bun и в Node ≥ 19 он есть; отдельного
 * Node-API генератор не требует.
 */

/** Crockford base32 без I, L, O, U — алфавит из правила id (ADR 0009). */
const ENCODING = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** Хвост ULID: 80 случайных бит — максимум 2^80 значений. */
const RANDOM_MAX = 1n << 80n

/** Опции тестов: подмена часов. */
export interface UlidOptions {
  now?: () => number
}

/** Состояние монотонной генерации: момент и уже выданный случайный хвост. */
let lastTime = -1
let lastRandom = 0n

/** Кодирует 48-битный момент в первые десять символов ULID. */
function encodeTime(time: number): string {
  let rest = BigInt(time)
  let encoded = ''
  for (let i = 0; i < 10; i++) {
    encoded = ENCODING[Number(rest % 32n)]! + encoded
    rest /= 32n
  }
  return encoded
}

/** Кодирует 80-битный случайный хвост в последние шестнадцать символов. */
function encodeRandom(random: bigint): string {
  let rest = random
  let encoded = ''
  for (let i = 0; i < 16; i++) {
    encoded = ENCODING[Number(rest % 32n)]! + encoded
    rest /= 32n
  }
  return encoded
}

/** Читает время ULID: первые десять символов в миллисекундах. */
export function decodeUlidTime(id: string): number {
  let time = 0n
  for (let i = 0; i < 10; i++) {
    time = time * 32n + BigInt(ENCODING.indexOf(id[i]!))
  }
  return Number(time)
}

/** Случайные 80 бит из Web Crypto. */
function randomBits(): bigint {
  const bytes = new Uint8Array(10)
  crypto.getRandomValues(bytes)
  let value = 0n
  for (const byte of bytes) {
    value = (value << 8n) | BigInt(byte)
  }
  return value
}

/**
 * Создаёт генератор: тот же момент времени даёт инкремент случайного
 * хвоста — id в пределах миллисекунды уникальны и не убывают; новый момент
 * — новый случайный хвост. Переполнение хвоста (2^80 id за одну
 * миллисекунду) сдвигает время на миллисекунду вперёд.
 */
export function createUlidGenerator(options: UlidOptions = {}): () => string {
  const now = options.now ?? Date.now

  return () => {
    const time = now()

    if (time === lastTime) {
      lastRandom += 1n
      if (lastRandom >= RANDOM_MAX) {
        lastTime = time + 1
        lastRandom = 0n
      }
    }
    else {
      lastTime = time
      lastRandom = randomBits()
    }

    return encodeTime(lastTime) + encodeRandom(lastRandom)
  }
}
