import { describe, expect, it } from 'bun:test'
import { ref } from 'vue'
import { createReturnRestore } from './return-restore'

/** Полная подстановка зависимостей с записью порядка вызовов. */
function setup(saved: { scrollY: number, taskId: string | null } | null) {
  const calls: string[] = []
  let stored = saved

  const deps = {
    takeRestore: () => {
      calls.push('take')
      const taken = stored
      stored = null
      return taken
    },
    rememberLeave: (scrollY: number, taskId: string | null) => {
      calls.push(`remember ${scrollY} ${taskId ?? '—'}`)
      stored = { scrollY, taskId }
    },
    apply: async () => {
      calls.push('apply')
    },
    focusTitle: () => {
      calls.push('title')
    },
  }

  return { deps, calls, savedState: () => stored }
}

describe('createReturnRestore — порядок «читай до, применяй после»', () => {
  it('запрос возврата читается до загрузки и применяется после ответа', async () => {
    const { deps, calls } = setup({ scrollY: 120, taskId: 'card-a' })
    const restore = createReturnRestore(deps)
    const error = ref(null)

    await restore.load(error, async () => {
      // На момент запуска загрузки запрос уже должен быть у загрузки.
      expect(calls).toEqual(['take'])
      calls.push('run')
    })

    expect(calls).toEqual(['take', 'run', 'apply'])
  })

  it('открытие без запроса ставит фокус на заголовок', async () => {
    const { deps, calls } = setup(null)
    const restore = createReturnRestore(deps)
    const error = ref(null)

    await restore.load(error, async () => {
      calls.push('run')
    })

    expect(calls).toEqual(['take', 'run', 'title'])
  })

  it('повторная активация вкладки без запроса ничего не делает', async () => {
    const { deps, calls } = setup(null)
    const restore = createReturnRestore(deps)
    const error = ref(null)

    await restore.load(error, async () => {
      calls.push('run')
    }, 'none')

    expect(calls).toEqual(['take', 'run'])
  })

  it('падение загрузки возвращает запрос в память ухода и ставит фокус на заголовок', async () => {
    const { deps, calls, savedState } = setup({ scrollY: 80, taskId: 'card-b' })
    const restore = createReturnRestore(deps)
    const error = ref<unknown>(null)

    // Загрузка падает: «Повторить» применит возврат после успешной попытки.
    await restore.load(error, async () => {
      calls.push('run')
      error.value = new Error('vault: read failed')
    })

    expect(calls).toEqual(['take', 'run', 'remember 80 card-b', 'title'])
    expect(savedState()).toEqual({ scrollY: 80, taskId: 'card-b' })
  })

  it('падение загрузки без запроса — только фокус на заголовке', async () => {
    const { deps, calls, savedState } = setup(null)
    const restore = createReturnRestore(deps)
    const error = ref<unknown>(null)

    await restore.load(error, async () => {
      calls.push('run')
      error.value = new Error('vault: read failed')
    }, 'none')

    expect(calls).toEqual(['take', 'run', 'title'])
    expect(savedState()).toBeNull()
  })
})
