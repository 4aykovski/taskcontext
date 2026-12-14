import type { Ref } from 'vue'
import { readonly, shallowRef } from 'vue'
import { SUMMARY_NUMBER_COUNT } from '../card-number'

/** Что помнят номера сводки: id по порядку списка и запись свежего списка. */
export interface SummaryNumbers {
  /** Id карточек с номером хоткея — в порядке последнего показанного списка. */
  ids: Readonly<Ref<readonly string[]>>
  /** Запоминает id карточек списка по порядку — первые десять, у которых есть номер. */
  remember: (ids: readonly string[]) => void
}

// Состояние модульное (правило AGENTS.md: то, что переживает уход со
// страницы, живёт в модуле): не pinia и не localStorage — живёт до
// перезагрузки страницы.
const ids = shallowRef<readonly string[]>([])

/** Запоминает id карточек списка по порядку — первые десять, у которых есть номер. */
function remember(next: readonly string[]): void {
  ids.value = next.slice(0, SUMMARY_NUMBER_COUNT)
}

/** Единственный экземпляр приложения: сводка одна, память общая. */
const numbers: SummaryNumbers = { ids: readonly(ids), remember }

/** Память номеров сводки для модуля: чтение через `readonly`, писатель рядом. */
export function useSummaryNumbers(): SummaryNumbers {
  return numbers
}
