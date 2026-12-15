import { describe, expect, it } from 'bun:test'
import { createApp } from 'vue'
import { usePortalTarget } from './portal'

describe('селектор портала для общих компонентов', () => {
  it('вне вида — body: общие компоненты shared монтируются и без вида', () => {
    const app = createApp({ render: () => null })

    expect(app.runWithContext(() => usePortalTarget())).toBe('body')
  })
})
