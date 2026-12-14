import { describe, expect, it } from 'bun:test'
import { DEFAULT_SETTINGS, resolveSettings } from './settings'

describe('resolveSettings', () => {
  it('без сохранённых данных отдаёт умолчания: папка TaskContext/', () => {
    expect(resolveSettings(null)).toEqual({ tasksFolder: 'TaskContext/' })
    expect(resolveSettings(undefined)).toEqual({ ...DEFAULT_SETTINGS })
  })

  it('сохранённая папка перекрывает умолчание', () => {
    expect(resolveSettings({ tasksFolder: 'Работа/Задачи' })).toEqual({ tasksFolder: 'Работа/Задачи' })
  })

  it('лишние поля сохранённых данных в настройки не попадают', () => {
    expect(resolveSettings({ tasksFolder: 'Работа/Задачи', future: true })).toEqual({ tasksFolder: 'Работа/Задачи' })
  })

  it('испорченный data.json загрузку не роняет', () => {
    expect(resolveSettings('oops')).toEqual({ tasksFolder: 'TaskContext/' })
    expect(resolveSettings(42)).toEqual({ tasksFolder: 'TaskContext/' })
    expect(resolveSettings({ tasksFolder: 5 })).toEqual({ tasksFolder: 'TaskContext/' })
  })
})
