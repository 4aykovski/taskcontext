/**
 * Имена файлов задач (ADR 0009): название — имя файла, запретные символы
 * заменяются, одинаковые названия разводятся суффиксом. Название отдельно
 * не хранится, поэтому замена и суффикс меняют само название задачи.
 */

/** Символы, запрещённые в имени файла Obsidian (объединение запретов всех платформ). */
const FORBIDDEN = /[\\/:*?"<>|\n\r\t]/g

/** Хвост имени: точки и пробелы в конце запрещает Windows, остальным они без пользы. */
const TRAILING = /[.\s]+$/g

/**
 * Имя файла из названия: запретные символы — прочерком, хвостовые точки и
 * пробелы обрезаны. Пустой результат (название целиком из запретных
 * символов и точек) заменяется резервом — id задачи, он непуст и уникален.
 */
export function sanitizeFileName(title: string, fallback: string): string {
  const name = title.replace(FORBIDDEN, '-').replace(TRAILING, '')
  return name === '' ? fallback : name
}

/**
 * Первое свободное имя из «основы», «основы 2», «основы 3»… против уже
 * существующих файлов папки. Занятость проверяется без учёта регистра —
 * файловые системы macOS и Windows регистронезависимы; расширение `.md`
 * добавляет функция, поэтому файл с тем же стемом, но другим расширением,
 * помехой не считается.
 */
export function uniqueFileName(base: string, taken: ReadonlySet<string>): string {
  const takenLower = new Set([...taken].map(name => name.toLowerCase()))

  let candidate = `${base}.md`
  let suffix = 2
  while (takenLower.has(candidate.toLowerCase())) {
    candidate = `${base} ${suffix}.md`
    suffix += 1
  }

  return candidate
}
