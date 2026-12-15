import { describe, expect, it } from 'bun:test'
import { NOT_FOUND_TEXTS } from '@/model'
import { TEXTS } from './task-page.texts'

describe('task-page — состояние «Задача не найдена»', () => {
  it('заголовок — общий текст модели «не найдено», без своей копии', () => {
    expect(TEXTS.notFoundTitle).toBe(NOT_FOUND_TEXTS.task_not_found)
  })
})
