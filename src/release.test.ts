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

/** Числовой порядок «мажор.минор.патч» — ключи карты версий растут строго. */
function versionLess(a: string, b: string): boolean {
  const [am, an, ap] = a.split('.').map(Number)
  const [bm, bn, bp] = b.split('.').map(Number)
  return am !== bm ? am < bm : an !== bn ? an < bn : ap < bp
}

describe('release', () => {
  it('manifest.json несёт корректный semver, package.json — ту же версию', () => {
    const manifest = readJson('manifest.json') as Manifest
    const pkg = readJson('package.json') as { version: string }

    expect(SEMVER.test(manifest.version)).toBe(true)
    expect(pkg.version).toBe(manifest.version)
  })

  it('versions.json: последний ключ — версия манифеста, ключи по возрастанию', () => {
    const manifest = readJson('manifest.json') as Manifest
    const versions = readJson('versions.json') as Record<string, string>
    const keys = Object.keys(versions)

    expect(keys.length).toBeGreaterThan(0)
    for (let i = 1; i < keys.length; i++) {
      expect(versionLess(keys[i - 1], keys[i])).toBe(true)
    }
    expect(keys.at(-1)).toBe(manifest.version)
  })

  it('versions.json: значение последнего ключа — minAppVersion манифеста', () => {
    const manifest = readJson('manifest.json') as Manifest
    const versions = readJson('versions.json') as Record<string, string>
    const latest = Object.keys(versions).at(-1)

    expect(versions[latest ?? '']).toBe(manifest.minAppVersion)
  })

  it('CHANGELOG.md: запись версии манифеста и ссылка на её релиз', () => {
    const manifest = readJson('manifest.json') as Manifest
    const version = manifest.version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const changelog = readFileSync(join(REPO_ROOT, 'CHANGELOG.md'), 'utf8')

    expect(changelog).toMatch(new RegExp(`^## \\[${version}\\]$`, 'm'))
    expect(changelog).toMatch(
      new RegExp(`^\\[${version}\\]: https://github\\.com/4aykovski/taskcontext/releases/tag/v${version}$`, 'm'),
    )
  })
})
