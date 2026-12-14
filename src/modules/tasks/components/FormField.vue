<script setup lang="ts">
import { computed } from 'vue'
import Label from '@/shared/ui/label/Label.vue'

const props = defineProps<{
  /** Id поля: цель подписи `<label for>`, текст ошибки получает `${id}-error`. */
  id: string
  label: string
  /** Обязательное поле: звезда у подписи (дизайн §2.5). */
  required?: boolean
  /** Текст ошибки серверной валидации под полем. */
  error?: string
}>()

const errorId = computed(() => `${props.id}-error`)
</script>

<template>
  <!--
    Поле формы (дизайн §2.5, §3.1): подпись, контрол в слоте, ошибка
    сервера под полем (13px, --danger). Слот получает связки для
    aria-атрибутов контрола: `invalid` и `describedBy`.
  -->
  <div
    class="grid gap-1.5"
  >
    <Label
      :for="id"
    >
      {{ label }}
      <span
        v-if="required"
        aria-hidden="true"
      >*</span>
    </Label>
    <slot
      :described-by="error ? errorId : undefined"
      :invalid="Boolean(error)"
    />
    <p
      v-if="error"
      :id="errorId"
      class="text-[13px] leading-[1.45] text-destructive"
    >
      {{ error }}
    </p>
  </div>
</template>
