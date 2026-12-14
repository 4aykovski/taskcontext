import { describe, expect, it } from 'bun:test'
import { useProfileCounts } from './use-profile'

describe('useProfileCounts — счётчики профиля', () => {
  it('загружает три счётчика из шлюза', async () => {
    const profile = useProfileCounts(async () => ({ active: 4, completed: 1, archived: 2 }))

    expect(profile.counts.value).toBeNull()
    await profile.reload()

    expect(profile.counts.value).toEqual({ active: 4, completed: 1, archived: 2 })
  })

  it('падение загрузки не блокирует профиль — прежние числа остаются', async () => {
    let fail = false
    const profile = useProfileCounts(async () => {
      if (fail)
        throw new Error('счётчики недоступны')
      return { active: 1, completed: 0, archived: 0 }
    })

    await profile.reload()
    fail = true
    await profile.reload()

    expect(profile.counts.value).toEqual({ active: 1, completed: 0, archived: 0 })
  })
})
