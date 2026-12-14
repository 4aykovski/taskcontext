import type { TaskGateway } from '@/shared/data'
import { onMounted, ref } from 'vue'

/**
 * Подсказки полей формы (дизайн §2.5): существующие категории и теги
 * любого статуса из фасетов — общие для формы деталей и «Новой задачи».
 * Фасеты — необязательное улучшение: ошибка загрузки не блокирует ввод и
 * не показывается, поля остаются свободным текстом.
 */
export function useFormSuggestions(gateway: Pick<TaskGateway, 'getTaskFacets'>) {
  const categorySuggestions = ref<string[]>([])
  const tagSuggestions = ref<string[]>([])

  onMounted(() => {
    void gateway.getTaskFacets()
      .then((facets) => {
        categorySuggestions.value = facets.categories.map(category => category.name)
        tagSuggestions.value = facets.tags.map(tag => tag.name)
      })
      .catch(() => {})
  })

  return { categorySuggestions, tagSuggestions }
}
