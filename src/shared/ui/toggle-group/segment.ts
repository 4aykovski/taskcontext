/**
 * Оформление сегментных переключателей (сортировка сводки и вид шагов):
 * дорожка и сегмент заданы одним источником, чтобы тач-зона 44px на
 * `<768px` и выбранное состояние не расходились между ними.
 */

/** Дорожка: утопленный трек `--focus-bg` с рамкой, радиус 10px, отступ 3px. */
export const SEGMENT_TRACK_CLASS = 'gap-0 rounded-[10px] border border-border bg-focus-bg p-[3px]'

/**
 * Сегмент: выбранная опция — поднятая вкладка `--surface-3` с рамкой
 * `--border-strong`; ниже 768px тач-зона 44px при треке 36px —
 * псевдоэлементом, чтобы не двигать раскладку.
 */
export const SEGMENT_ITEM_CLASS = `relative h-[30px] rounded-[7px] border border-transparent px-2.5 text-sm leading-none font-medium transition-colors duration-150 data-[state=on]:border-border-strong data-[state=on]:bg-surface-3 data-[state=on]:text-fg data-[state=off]:text-fg-3 data-[state=off]:hover:text-fg-2 focus-visible:outline-2 focus-visible:outline-ring max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-[8px] max-md:after:content-['']`
