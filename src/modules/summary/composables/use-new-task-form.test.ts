import { describe, expect, it } from 'bun:test'
import { nextTick, ref } from 'vue'
import { useNewTaskForm } from './use-new-task-form'

describe('useNewTaskForm — форма пустая при каждом открытии', () => {
  it('открытие окна сбрасывает значения, ошибки и полёт записи', async () => {
    const open = ref(false)
    const { values, errors, submitting } = useNewTaskForm(open)

    // Форма пожила: пользователь набирал, ловил ошибку валидации, запись шла.
    values.value = { title: 'Черновик', focus: 'фокус', category: 'Работа', tags: ['срочно'], deadline: '2026-12-20' }
    errors.value = { title: 'Укажите название' }
    submitting.value = true

    open.value = true
    await nextTick()

    expect(values.value).toEqual({ title: '', focus: '', category: '', tags: [], deadline: '' })
    expect(errors.value).toBeNull()
    expect(submitting.value).toBe(false)
  })

  it('закрытие форму не трогает', async () => {
    const open = ref(true)
    const { values } = useNewTaskForm(open)
    await nextTick()

    values.value = { title: 'Черновик', focus: '', category: '', tags: [], deadline: '' }
    open.value = false
    await nextTick()

    expect(values.value.title).toBe('Черновик')
  })

  it('повторное открытие снова пустая — след прошлой записи не остаётся', async () => {
    const open = ref(false)
    const { values } = useNewTaskForm(open)

    open.value = true
    await nextTick()
    values.value = { title: 'Первый набросок', focus: '', category: '', tags: [], deadline: '' }

    open.value = false
    await nextTick()
    open.value = true
    await nextTick()

    expect(values.value.title).toBe('')
  })

  it('открытие зовёт каркас для фокуса в название — один раз на открытие', async () => {
    const open = ref(false)
    let focuses = 0
    useNewTaskForm(open, {
      onOpen: () => {
        focuses += 1
      },
    })

    open.value = true
    await nextTick()
    open.value = false
    await nextTick()
    open.value = true
    await nextTick()

    expect(focuses).toBe(2)
  })

  it('явный сброс чистит форму и без смены окна', () => {
    const open = ref(false)
    const { values, errors, reset } = useNewTaskForm(open)
    values.value = { title: 'Черновик', focus: '', category: '', tags: [], deadline: '' }
    errors.value = { title: 'Укажите название' }

    reset()

    expect(values.value.title).toBe('')
    expect(errors.value).toBeNull()
  })
})
