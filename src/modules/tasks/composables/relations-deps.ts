import type { InjectionKey } from 'vue'
import type { RelationNavigator } from './relation-form'
import type { TaskGateway } from '@/shared/data'
import { noOpNavigator } from './relation-form'

/**
 * Зависимости вкладки «Связи», которые вид монтированием даёт из плагина
 * (#13): шлюз задач и навигатор (контракт #11). Ввод через inject, чтобы
 * компонент монтировался и без плагина — с запасными заглушками.
 */

/** Шлюз с безопасной заглушкой: операции отклоняются, интерфейс показывает ошибку. */
const stubGateway: Pick<TaskGateway, 'createRelation' | 'deleteRelation'> = {
  createRelation: async () => {
    throw new Error('Шлюз задач недоступен — вид подключён без плагина')
  },
  deleteRelation: async () => {
    throw new Error('Шлюз задач недоступен — вид подключён без плагина')
  },
}

/** Ключ inject для зависимостей вкладки «Связи». */
export const RELATIONS_DEPS: InjectionKey<{ gateway: Pick<TaskGateway, 'createRelation' | 'deleteRelation'>, navigator: RelationNavigator }> = Symbol('taskcontext:relations-deps')

/** Зависимости по умолчанию: заглушки — компонент монтируется без плагина. */
export function relationsDepsOrDefault(deps: { gateway: Pick<TaskGateway, 'createRelation' | 'deleteRelation'>, navigator: RelationNavigator } | null | undefined): { gateway: Pick<TaskGateway, 'createRelation' | 'deleteRelation'>, navigator: RelationNavigator } {
  return deps ?? { gateway: stubGateway, navigator: noOpNavigator }
}

export type { RelationNavigator } from './relation-form'
export { noOpNavigator } from './relation-form'
