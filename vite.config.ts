import type { Plugin } from 'vite'
import { readFileSync } from 'node:fs'
import { builtinModules } from 'node:module'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
// Расширение .js обязательно для nodenext; при сборке конфига Vite
// разворачивает его в src/build/scope-styles.ts.
import { scopeStylesCss } from './src/build/scope-styles.js'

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
 * Изоляция CSS плагина (D3): правила вне корневого контейнера
 * недопустимы. Логика переписывания — чистая функция `scopeStylesCss`
 * (src/build/scope-styles.ts), покрытая тестами рядом с собой.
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
        ? asset.source
        : new TextDecoder().decode(asset.source)
      asset.source = scopeStylesCss(source)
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
      output: {
        // Obsidian загружает из папки плагина только main.js — динамические импорты остаются внутри него.
        inlineDynamicImports: true,
      },
    },
  },
})
