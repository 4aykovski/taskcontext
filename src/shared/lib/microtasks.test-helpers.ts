/** Прокручивает цепочку микрозадач ответа до ассертов — только они, без часов. */
export async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 10; i++)
    await Promise.resolve()
}
