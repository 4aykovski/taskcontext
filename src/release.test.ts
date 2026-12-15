import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'bun:test'

/**
 * Тест согласованности релиза (тикет #23, ADR 0008): до тега три файла
 * версии и CHANGELOG.md не должны разойтись — Obsidian ставит плагин
 * из GitHub-релиза, а карту версий читает его обновитель.
 *
 * Файлы лежат в корне репозитория, тест — в `src/`, поэтому читаются
 * на уровень выше `import.meta.dir`.
 */

const REPO_ROOT = join(import.meta.dir, '..')

/** Канонический regex SemVer 2.0.0 с semver.org: проверка `test` — группы не нужны. */
const SEMVER = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[a-z-][0-9a-z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-z-][0-9a-z-]*))*)?(?:\+[0-9a-z-]+(?:\.[0-9a-z-]+)*)?$/i

interface Manifest {
  version: string
  minAppVersion: string
}

function readJson(name: string): unknown {
  return JSON.parse(readFileSync(join(REPO_ROOT, name), 'utf8'))
}

const MANIFEST = readJson('manifest.json') as Manifest
const VERSIONS = readJson('versions.json') as Record<string, string>

/**
 * Числовой порядок «мажор.минор.патч» — ключи карты версий растут строго;
 * при равных числах версия с пре-релизом младше релиза (SemVer 2.0.0,
 * пре-релиз в сравнении не разбирается).
 */
function versionLess(a: string, b: string): boolean {
  const [am, an, ap] = (a.split('-')[0] ?? a).split('.').map(Number)
  const [bm, bn, bp] = (b.split('-')[0] ?? b).split('.').map(Number)
  if (am !== bm)
    return am < bm
  if (an !== bn)
    return an < bn
  if (ap !== bp)
    return ap < bp
  return a.includes('-') && !b.includes('-')
}

describe('release', () => {
  it('manifest.json несёт корректный semver, package.json — ту же версию', () => {
    const pkg = readJson('package.json') as { version: string }

    expect(SEMVER.test(MANIFEST.version)).toBe(true)
    expect(pkg.version).toBe(MANIFEST.version)
  })

  it('versions.json: ключи — semver, последний — версия манифеста, по возрастанию', () => {
    const keys = Object.keys(VERSIONS)

    expect(keys.length).toBeGreaterThan(0)
    for (const key of keys) {
      expect(SEMVER.test(key)).toBe(true)
    }
    for (let i = 1; i < keys.length; i++) {
      expect(versionLess(keys[i - 1], keys[i])).toBe(true)
    }
    expect(keys.at(-1)).toBe(MANIFEST.version)
  })

  it('версия с пре-релизом при равных числах младше релиза', () => {
    expect(versionLess('1.0.0-beta.1', '1.0.0')).toBe(true)
  })

  it('versions.json: значение последнего ключа — minAppVersion манифеста', () => {
    const latest = Object.keys(VERSIONS).at(-1)

    expect(VERSIONS[latest ?? '']).toBe(MANIFEST.minAppVersion)
  })

  it('CHANGELOG.md: запись версии манифеста и ссылка на её релиз', () => {
    const version = MANIFEST.version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const changelog = readFileSync(join(REPO_ROOT, 'CHANGELOG.md'), 'utf8')

    expect(changelog).toMatch(new RegExp(`^## \\[${version}\\]$`, 'm'))
    // Ссылка на релиз — в обоих видах: `releases/tag/<версия>` и
    // `releases/tag/v<версия>` (тикет #25). Запись 0.1.0 ссылается на
    // уже существующий тег v0.1.0, дальнейшие записи — на теги без
    // префикса: каталог Obsidian ищет релиз по тегу, дословно равному
    // версии манифеста.
    expect(changelog).toMatch(
      new RegExp(`^\\[${version}\\]: https://github\\.com/4aykovski/taskcontext/releases/tag/(?:v)?${version}$`, 'm'),
    )
  })
})
