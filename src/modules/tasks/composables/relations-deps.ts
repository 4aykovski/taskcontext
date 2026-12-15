import type { InjectionKey } from 'vue'
import type { RelationNavigator } from './relation-form'
import type { TaskGateway } from '@/shared/data'
import { inject } from 'vue'

/**
 * Зависимости вкладки «Связи», которые вид монтированием даёт из плагина
 * (#13): шлюз задач с операциями связей и навигатор перехода к соседней
 * задаче (тикет #11). Одна проводка со страницей задачи
 * (`useTaskPageHost`): вне вида вкладка не существует — отсутствие
 * зависимостей ошибка проводки, а не состояние; запасных заглушек нет.
 */

/** Ключ inject для зависимостей вкладки «Связи». */
export const RELATIONS_DEPS: InjectionKey<{ gateway: Pick<TaskGateway, 'createRelation' | 'deleteRelation' | 'updateRelation'>, navigator: RelationNavigator }> = Symbol('taskcontext:relations-deps')

/** Зависимости из внедрения; вне вида вкладка не существует. */
export function useRelationsDeps(): { gateway: Pick<TaskGateway, 'createRelation' | 'deleteRelation' | 'updateRelation'>, navigator: RelationNavigator } {
  const deps = inject(RELATIONS_DEPS)

  if (deps === undefined)
    throw new Error('taskcontext: вкладка «Связи» вне вида — зависимости не заданы')

  return deps
}

export type { RelationNavigator } from './relation-form'
