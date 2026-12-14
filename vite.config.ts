import type { Plugin } from 'vite'
import { readFileSync } from 'node:fs'
import { builtinModules } from 'node:module'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { transform } from 'lightningcss'
import { defineConfig } from 'vite'
// Расширение .js обязательно для nodenext; при сборке конфига Vite
// разворачивает его в src/root.ts.
import { ROOT_CLASS } from './src/root.js'

/** Имя файла стилей в dist: его ждёт Obsidian рядом с main.js. */
const STYLES_FILE = 'styles.css'

/**
 * Внешние модули: Obsidian даёт плагину свой obsidian, electron и пакеты
 * CodeMirror, встроенные модули Node доступны в Electron — всё это в бандл
 * не собирается, иначе плагин не загрузится.
 */
function isExternal(id: string): boolean {
  return id === 'obsidian'
    || id === 'electron'
    || id.startsWith('node:')
    || builtinModules.includes(id)
    || id.startsWith('@codemirror/')
    || id.startsWith('@lezer/')
}

/** Копирует manifest.json в dist: Obsidian читает его рядом с main.js. */
function manifestPlugin(): Plugin {
  return {
    name: 'taskcontext:manifest',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.json',
        source: readFileSync(path.resolve(import.meta.dirname, 'manifest.json')),
      })
    },
  }
}

/**
 * Доводит собранный styles.css до изоляции плагина (D3): правило вне
 * области корня недопустимо. Tailwind добавляет слой `@layer properties`
 * — инициализацию `--tw-*` для браузеров без поддержки `@property`; слой
 * мёртвый в Obsidian — только современный Chromium (ADR 0008) — и
 * выбрасывается. Правила с селекторами только из `:root` и `:host`
 * (хвост Tailwind, если переменная темы всё же окажется используемой)
 * переезжают на корневой контейнер; токены контейнера объявлены раньше и
 * в слое, поэтому при коллизии выигрывают они.
 */
function scopedStyles(): Plugin {
  return {
    name: 'taskcontext:scoped-styles',
    // post: CSS-ассет в bundle кладёт vite:css-post, его хук должен
    // отработать первым.
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const asset = bundle[STYLES_FILE]
      if (asset?.type !== 'asset')
        return

      const source = typeof asset.source === 'string'
        ? new TextEncoder().encode(asset.source)
        : asset.source
      const { code } = transform({
        filename: STYLES_FILE,
        code: source,
        minify: true,
        visitor: {
          Rule(rule) {
            // Инициализация `--tw-*` для браузеров без поддержки @property.
            if (rule.type === 'layer-block' && rule.value.name?.join(' ') === 'properties')
              return []

            if (rule.type !== 'style')
              return

            const { selectors } = rule.value
            const isRootHost = selectors.length > 0
              && selectors.every(selector =>
                selector.length === 1
                && selector[0]!.type === 'pseudo-class'
                && (selector[0]!.kind === 'root' || selector[0]!.kind === 'host'),
              )
            if (!isRootHost)
              return

            // lightningcss переносит только вернувшееся правило, мутации
            // на месте игнорирует.
            rule.value.selectors = [[{ type: 'class', name: ROOT_CLASS }]]
            return rule
          },
        },
      })

      asset.source = code
    },
  }
}

export default defineConfig({
  plugins: [vue(), tailwindcss(), manifestPlugin(), scopedStyles()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  define: {
    // Флаги Vue заданы явно: в CJS-бандле они обязаны быть константами.
    __VUE_OPTIONS_API__: true,
    __VUE_PROD_DEVTOOLS__: false,
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false,
  },
  build: {
    lib: {
      entry: path.resolve(import.meta.dirname, 'src/main.ts'),
      formats: ['cjs'],
      fileName: () => 'main.js',
      cssFileName: 'styles',
    },
    rollupOptions: {
      external: isExternal,
    },
  },
})
