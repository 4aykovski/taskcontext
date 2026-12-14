/**
 * Минимальная подставка DOM для теста монтирования вида: ровно то, что
 * трогают `mountViewScreen`, `app.mount` Vue и Teleport. DOM-инфраструктуры
 * у тестов нет (AGENTS.md), а порядок «хост портала — корень Vue — mount»
 * проверяется только настоящей последовательностью вызовов, поэтому
 * подставка честна в главном: `app.mount` очищает контейнер монтирования
 * (`container.textContent = ''` в runtime-dom) — подставка воспроизводит
 * это поведение дословно. Хост порталов внутри корня Vue погибает, рядом
 * с корнем переживает — ровно как в живом Obsidian.
 */

/** Узел подставки: элементы, текст и комментарии одним классом. */
class ShimNode {
  nodeType: number
  tagName: string
  childNodes: ShimNode[] = []
  parentNode: ShimNode | null = null
  attrs: Record<string, string> = {}
  classList = {
    add: (...names: string[]) => names.forEach(name => this.classList.names.add(name)),
    remove: (...names: string[]) => names.forEach(name => this.classList.names.delete(name)),
    contains: (name: string) => this.classList.names.has(name),
    names: new Set<string>(),
  }

  style: Record<string, string> = {}
  text = ''

  constructor(type: number, tag = '') {
    this.nodeType = type
    this.tagName = tag
  }

  // Свойство `id` и атрибут — одно и то же: портал вида ищется по `#id`.
  get id(): string | undefined {
    return this.attrs.id
  }

  set id(value: string) {
    this.attrs.id = value
  }

  setAttribute(name: string, value: string): void {
    this.attrs[name] = String(value)
  }

  getAttribute(name: string): string | null {
    return this.attrs[name] ?? null
  }

  removeAttribute(name: string): void {
    delete this.attrs[name]
  }

  hasAttribute(name: string): boolean {
    return name in this.attrs
  }

  appendChild(child: ShimNode): ShimNode {
    // Настоящий appendChild переносит узел: у узла один родитель, и старый
    // родитель его больше не видит — иначе подставка дублирует узла в двух
    // списках детей и монтирование выглядит живее, чем оно есть.
    child.parentNode?.removeChild(child)
    child.parentNode = this
    this.childNodes.push(child)
    return child
  }

  insertBefore(child: ShimNode, anchor: ShimNode | null): ShimNode {
    child.parentNode?.removeChild(child)
    child.parentNode = this
    const index = anchor === null ? -1 : this.childNodes.indexOf(anchor)
    if (index === -1)
      this.childNodes.push(child)
    else
      this.childNodes.splice(index, 0, child)
    return child
  }

  removeChild(child: ShimNode): ShimNode {
    const index = this.childNodes.indexOf(child)
    if (index !== -1)
      this.childNodes.splice(index, 1)
    child.parentNode = null
    return child
  }

  remove(): void {
    this.parentNode?.removeChild(this)
  }

  get firstChild(): ShimNode | null {
    return this.childNodes[0] ?? null
  }

  get nextSibling(): ShimNode | null {
    if (this.parentNode === null)
      return null
    const siblings = this.parentNode.childNodes
    return siblings[siblings.indexOf(this) + 1] ?? null
  }

  get textContent(): string {
    return this.nodeType === 3 ? this.text : this.childNodes.map(child => child.textContent).join('')
  }

  set textContent(value: string) {
    if (this.nodeType === 3) {
      this.text = value
      return
    }
    for (const child of [...this.childNodes])
      child.parentNode = null
    this.childNodes = []
    if (value !== '') {
      const text = new ShimNode(3)
      text.text = value
      text.parentNode = this
      this.childNodes.push(text)
    }
  }

  contains(other: ShimNode | null): boolean {
    let node = other
    while (node !== null) {
      if (node === this)
        return true
      node = node.parentNode
    }
    return false
  }
}

/** Документ подставки: сам документ и есть тело — поиск по id ищет только подключённые узлы. */
class ShimDocument extends ShimNode {
  all = new Set<ShimNode>()

  /** Сколько раз каркас просил createElementNS: честная проверка «корень — не SVG». */
  nsCreateCount = 0

  constructor() {
    super(1, 'BODY')
  }

  get body(): ShimDocument {
    return this
  }

  /** Фокуса в подставке нет — как в каркасе `src/main.test.ts`. */
  get activeElement(): null {
    return null
  }

  createElement(tag: string): ShimNode {
    const node = new ShimNode(1, tag.toUpperCase())
    this.all.add(node)
    return node
  }

  createElementNS(_namespace: string | null, tag: string): ShimNode {
    // Пространства имён подставка не разделяет: SVG ведёт себя как элемент.
    this.nsCreateCount += 1
    return this.createElement(tag)
  }

  createTextNode(text: string): ShimNode {
    const node = new ShimNode(3)
    node.text = text
    return node
  }

  createComment(text: string): ShimNode {
    const node = new ShimNode(8)
    node.text = text
    return node
  }

  querySelector(selector: string): ShimNode | null {
    // Селектор подставки — только `#id`, другого тест монтирования не ищет.
    const wanted = selector.slice(1)
    const walk = (node: ShimNode): ShimNode | null => {
      for (const child of node.childNodes) {
        if (child.nodeType === 1 && child.attrs.id === wanted)
          return child
        const found = walk(child)
        if (found !== null)
          return found
      }
      return null
    }
    return walk(this)
  }

  isElementInDocument(node: ShimNode): boolean {
    return this.contains(node)
  }
}

const documentShim = new ShimDocument()

// Все тестовые файлы bun выполняет в одном процессе. Подстановка ставится
// preload'ом (bunfig.toml) и держится за глобал: присваивание document
// соседом по процессу не должно затирать подставку до Vue — иначе Vue
// запечатлит каркас без тела документа. Присваивания подставка молча
// отбрасывает, и её поверхность покрывает всех соседей (активность фокуса
// и создание элементов — src/main.test.ts): своей подмены им держать не нужно.
Object.defineProperty(globalThis, 'document', {
  configurable: true,
  get: () => documentShim as unknown as Document,
  set: () => {},
})
globalThis.window = globalThis as unknown as Window & typeof globalThis
globalThis.navigator = { userAgent: 'bun-dom-shim' } as Navigator
globalThis.Element = ShimNode as unknown as typeof Element
globalThis.HTMLElement = ShimNode as unknown as typeof HTMLElement

// Vue по `container instanceof SVGElement` (resolveRootNamespace в
// runtime-dom) решает, создавать ли весь каркас через createElementNS —
// как SVG. Каркас вида в Obsidian — обычные HTML-элементы, поэтому класс
// подставки не производная ShimNode: `instanceof` честно отрицает.
class ShimSVGElement {}
globalThis.SVGElement = ShimSVGElement as unknown as typeof SVGElement

/** Дочерние узлы элемента подставки: разбор результата монтирования. */
export function shimChildren(element: Element): Element[] {
  return [...(element as unknown as ShimNode).childNodes] as unknown as Element[]
}

/** Значение атрибута у элемента подставки; null — атрибута нет. */
export function shimAttribute(element: Element, name: string): string | null {
  const value = (element as unknown as ShimNode).attrs[name]
  return value === undefined ? null : value
}

/** Удалён ли элемент из документа подставки. */
export function shimDetached(element: Element): boolean {
  return !documentShim.contains(element as unknown as ShimNode)
}
