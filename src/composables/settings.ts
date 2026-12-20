import {computed, ref, watch} from "vue"
import {NEWS_SOURCES, type NewsSourceKey} from "./news"
import googleIcon from "../assets/google.png"
import bingIcon from "../assets/bing.png"

export type WidgetId = "clock" | "weather" | "quote" | "stocks" | "notes" | "search" | "bookmarks" | "news"

export interface WidgetMeta {
  id: WidgetId
  label: string
}

export interface WidgetRect {
  x: number
  y: number
  w: number
  h: number
}

// 屏幕网格：24 列 × 18 行；组件的位置/宽高都以格为单位
export const GRID_COLS = 24
export const GRID_ROWS = 18

export const WIDGETS: WidgetMeta[] = [
  {id: "clock", label: "时钟"},
  {id: "weather", label: "天气"},
  {id: "quote", label: "名言"},
  {id: "stocks", label: "自选股"},
  {id: "notes", label: "便签"},
  {id: "search", label: "搜索"},
  {id: "bookmarks", label: "书签"},
  {id: "news", label: "热榜"}
]

export const WIDGET_LABELS: Record<WidgetId, string> = WIDGETS.reduce((acc, item) => {
  acc[item.id] = item.label
  return acc
}, {} as Record<WidgetId, string>)

export interface LayoutSettings {
  widgets: Record<WidgetId, WidgetRect>
  visible: Record<WidgetId, boolean>
  editing: boolean
}

const LAYOUT_KEY = "SUK_TAB_LAYOUT_V3"
const LEGACY_LAYOUT_KEY = "SUK_TAB_LAYOUT_V2"

// 默认布局（24 列 × 18 行）：左侧卡片窄列紧凑排列，中栏搜索/书签，右栏热榜
const DEFAULT_RECTS: Record<WidgetId, WidgetRect> = {
  clock: {x: 1, y: 0, w: 4, h: 2},
  weather: {x: 1, y: 2, w: 4, h: 2},
  quote: {x: 1, y: 4, w: 4, h: 2},
  stocks: {x: 1, y: 6, w: 4, h: 3},
  notes: {x: 1, y: 9, w: 4, h: 2},
  search: {x: 6, y: 0, w: 10, h: 2},
  bookmarks: {x: 6, y: 2, w: 10, h: 12},
  news: {x: 16, y: 0, w: 8, h: 18}
}

const defaultVisible = (): Record<WidgetId, boolean> => ({
  clock: true,
  weather: true,
  quote: true,
  stocks: true,
  notes: true,
  search: true,
  bookmarks: true,
  news: true
})

const cloneDefaultRects = (): Record<WidgetId, WidgetRect> => {
  const result = {} as Record<WidgetId, WidgetRect>
  for (const item of WIDGETS) {
    result[item.id] = {...DEFAULT_RECTS[item.id]}
  }
  return result
}

const defaultLayout = (): LayoutSettings => ({
  widgets: cloneDefaultRects(),
  visible: defaultVisible(),
  editing: false
})

const clampInt = (value: any, min: number, max: number) => {
  const num = Math.round(Number(value))
  if (!isFinite(num)) {
    return min
  }
  return Math.max(min, Math.min(max, num))
}

const clampRect = (rect: WidgetRect): WidgetRect => {
  const w = clampInt(rect.w, 1, GRID_COLS)
  const h = clampInt(rect.h, 1, GRID_ROWS)
  const x = clampInt(rect.x, 0, GRID_COLS - w)
  const y = clampInt(rect.y, 0, GRID_ROWS - h)
  return {x, y, w, h}
}

const rectsOverlap = (a: WidgetRect, b: WidgetRect) => {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

const findFreeRect = (w: number, h: number, occupied: WidgetRect[]): WidgetRect | null => {
  for (let y = 0; y <= GRID_ROWS - h; y++) {
    for (let x = 0; x <= GRID_COLS - w; x++) {
      const candidate = {x, y, w, h}
      if (!occupied.some(rect => rectsOverlap(candidate, rect))) {
        return candidate
      }
    }
  }
  return null
}

const normalizeLayout = (raw: any): LayoutSettings => {
  const base = defaultLayout()
  if (!raw || typeof raw !== "object") {
    return base
  }
  const visible = defaultVisible()
  if (raw.visible && typeof raw.visible === "object") {
    for (const item of WIDGETS) {
      if (typeof raw.visible[item.id] === "boolean") {
        visible[item.id] = raw.visible[item.id]
      }
    }
  }
  const widgets = cloneDefaultRects()
  if (raw.widgets && typeof raw.widgets === "object") {
    for (const item of WIDGETS) {
      const rawRect = raw.widgets[item.id]
      if (rawRect && typeof rawRect === "object") {
        widgets[item.id] = clampRect({
          x: rawRect.x,
          y: rawRect.y,
          w: rawRect.w,
          h: rawRect.h
        })
      }
    }
  }
  // 清理可见组件之间的重叠（旧数据/手工修改导致的冲突）
  const placed: WidgetRect[] = []
  for (const item of WIDGETS) {
    if (!visible[item.id]) {
      continue
    }
    const rect = widgets[item.id]
    if (placed.some(other => rectsOverlap(other, rect))) {
      const free = findFreeRect(rect.w, rect.h, placed)
      if (free) {
        widgets[item.id] = free
      }
    }
    placed.push(widgets[item.id])
  }
  return {widgets, visible, editing: typeof raw.editing === "boolean" ? raw.editing : false}
}

// 旧版 V2（12 行）布局按 1.5 倍迁移到 18 行：y/h 等比放大
const migrateLegacyLayout = (raw: any): any => {
  if (!raw || typeof raw !== "object") {
    return null
  }
  const result: any = {visible: raw.visible, editing: false, widgets: {}}
  if (raw.widgets && typeof raw.widgets === "object") {
    for (const item of WIDGETS) {
      const oldRect = raw.widgets[item.id]
      if (oldRect && typeof oldRect === "object") {
        result.widgets[item.id] = {
          x: oldRect.x,
          y: Math.round(Number(oldRect.y) * 1.5),
          w: oldRect.w,
          h: Math.max(1, Math.round(Number(oldRect.h) * 1.5))
        }
      }
    }
  }
  return result
}

const loadLayout = (): LayoutSettings => {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY)
    if (raw) {
      return normalizeLayout(JSON.parse(raw))
    }
    const legacy = localStorage.getItem(LEGACY_LAYOUT_KEY)
    if (legacy) {
      const migrated = migrateLegacyLayout(JSON.parse(legacy))
      if (migrated) {
        return normalizeLayout(migrated)
      }
    }
    return defaultLayout()
  } catch (e) {
    return defaultLayout()
  }
}

const layout = ref<LayoutSettings>(loadLayout())
watch(layout, (value) => {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(value))
  } catch (e) {
    // 存储失败不影响当前会话
  }
}, {deep: true})

const setWidgetRect = (id: WidgetId, rect: WidgetRect): boolean => {
  if (!layout.value.widgets[id]) {
    return false
  }
  const candidate = clampRect(rect)
  const occupied = WIDGETS
    .filter(item => item.id !== id && layout.value.visible[item.id])
    .map(item => layout.value.widgets[item.id])
  if (occupied.some(other => rectsOverlap(other, candidate))) {
    return false
  }
  const current = layout.value.widgets[id]
  if (current.x === candidate.x && current.y === candidate.y && current.w === candidate.w && current.h === candidate.h) {
    return true
  }
  layout.value.widgets[id] = candidate
  return true
}

// 拖拽过程中允许临时重叠（只更新位置，不检查冲突）
const previewWidgetRect = (id: WidgetId, rect: WidgetRect) => {
  if (!layout.value.widgets[id]) {
    return
  }
  layout.value.widgets[id] = clampRect(rect)
}

// 拖拽结束后把与 priorityId 冲突的组件向下推 / 找空位；放不下则回滚到 snapshot
const resolveLayout = (priorityId: WidgetId, snapshot: LayoutSettings): boolean => {
  if (!layout.value.visible[priorityId]) {
    return true
  }
  const nextWidgets = {} as Record<WidgetId, WidgetRect>
  for (const item of WIDGETS) {
    nextWidgets[item.id] = {...layout.value.widgets[item.id]}
  }
  const visibleIds = WIDGETS.filter(item => layout.value.visible[item.id]).map(item => item.id)
  const priorityRect = nextWidgets[priorityId]
  const placed: WidgetRect[] = [priorityRect]
  const others = visibleIds
    .filter(id => id !== priorityId)
    .map(id => ({id, rect: {...nextWidgets[id]}}))
  others.sort((a, b) => (a.rect.y - b.rect.y) || (a.rect.x - b.rect.x))
  for (const other of others) {
    let rect = {...other.rect}
    let ok = false
    const maxY = GRID_ROWS - rect.h
    for (let y = Math.max(0, Math.min(rect.y, maxY)); y <= maxY; y++) {
      const candidate = {...rect, y}
      if (!placed.some(p => rectsOverlap(p, candidate))) {
        rect = candidate
        ok = true
        break
      }
    }
    if (!ok) {
      const free = findFreeRect(rect.w, rect.h, placed)
      if (free) {
        rect = free
        ok = true
      }
    }
    if (!ok) {
      layout.value = snapshot
      return false
    }
    nextWidgets[other.id] = rect
    placed.push(rect)
  }
  layout.value.widgets = nextWidgets
  return true
}

const toggleWidget = (id: WidgetId, checked?: boolean) => {
  const next = typeof checked === "boolean" ? checked : !layout.value.visible[id]
  if (next === layout.value.visible[id]) {
    return
  }
  if (next) {
    const rect = layout.value.widgets[id]
    const occupied = WIDGETS
      .filter(item => item.id !== id && layout.value.visible[item.id])
      .map(item => layout.value.widgets[item.id])
    if (occupied.some(other => rectsOverlap(other, rect))) {
      const free = findFreeRect(rect.w, rect.h, occupied)
      if (free) {
        layout.value.widgets[id] = free
      }
    }
  }
  layout.value.visible[id] = next
}

const resetLayout = () => {
  layout.value = defaultLayout()
}

const setEditing = (checked: boolean) => {
  layout.value.editing = checked
}

export const useLayoutSettings = () => ({
  layout,
  toggleWidget,
  setWidgetRect,
  previewWidgetRect,
  resolveLayout,
  setEditing,
  resetLayout
})

// ---------------- 新闻来源开关与排序 ----------------

const NEWS_SOURCES_KEY = "SUK_TAB_NEWS_SOURCES_V1"
const NEWS_ORDER_KEY = "SUK_TAB_NEWS_SOURCE_ORDER_V1"

const allNewsKeys = (): NewsSourceKey[] => NEWS_SOURCES.map(item => item.key)

const normalizeNewsKeys = (raw: any): NewsSourceKey[] => {
  const keys = allNewsKeys()
  const result: NewsSourceKey[] = []
  if (Array.isArray(raw)) {
    for (const key of raw) {
      if (keys.includes(key) && !result.includes(key)) {
        result.push(key)
      }
    }
  }
  for (const key of keys) {
    if (!result.includes(key)) {
      result.push(key)
    }
  }
  return result
}

const loadEnabledNews = (): NewsSourceKey[] => {
  try {
    const raw = localStorage.getItem(NEWS_SOURCES_KEY)
    if (!raw) {
      return allNewsKeys()
    }
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return allNewsKeys()
    }
    const keys = allNewsKeys()
    const result: NewsSourceKey[] = []
    for (const key of parsed) {
      if (keys.includes(key) && !result.includes(key)) {
        result.push(key)
      }
    }
    return result
  } catch (e) {
    return allNewsKeys()
  }
}

const loadNewsOrder = (): NewsSourceKey[] => {
  try {
    const raw = localStorage.getItem(NEWS_ORDER_KEY)
    if (!raw) {
      return allNewsKeys()
    }
    return normalizeNewsKeys(JSON.parse(raw))
  } catch (e) {
    return allNewsKeys()
  }
}

const enabledNewsSources = ref<NewsSourceKey[]>(loadEnabledNews())
const newsSourceOrder = ref<NewsSourceKey[]>(loadNewsOrder())

watch(enabledNewsSources, (value) => {
  try {
    localStorage.setItem(NEWS_SOURCES_KEY, JSON.stringify(value))
  } catch (e) {
    // 忽略
  }
}, {deep: true})

watch(newsSourceOrder, (value) => {
  try {
    localStorage.setItem(NEWS_ORDER_KEY, JSON.stringify(value))
  } catch (e) {
    // 忽略
  }
}, {deep: true})

const orderedEnabledNewsSources = computed<NewsSourceKey[]>(() => {
  return newsSourceOrder.value.filter(key => enabledNewsSources.value.includes(key))
})

const toggleNewsSource = (key: NewsSourceKey, checked?: boolean) => {
  const has = enabledNewsSources.value.includes(key)
  const enable = typeof checked === "boolean" ? checked : !has
  if (enable && !has) {
    enabledNewsSources.value = [...enabledNewsSources.value, key]
  } else if (!enable && has) {
    enabledNewsSources.value = enabledNewsSources.value.filter(item => item !== key)
  }
}

const setNewsSourceOrder = (order: NewsSourceKey[]) => {
  newsSourceOrder.value = normalizeNewsKeys(order)
}

const moveNewsSource = (from: number, to: number) => {
  const order = [...newsSourceOrder.value]
  if (from < 0 || from >= order.length || to < 0 || to >= order.length || from === to) {
    return
  }
  const [item] = order.splice(from, 1)
  order.splice(to, 0, item)
  newsSourceOrder.value = order
}

const resetNewsSources = () => {
  enabledNewsSources.value = allNewsKeys()
  newsSourceOrder.value = allNewsKeys()
}

export const useNewsSettings = () => ({
  enabledNewsSources,
  newsSourceOrder,
  orderedEnabledNewsSources,
  toggleNewsSource,
  setNewsSourceOrder,
  moveNewsSource,
  resetNewsSources
})

// ---------------- 搜索引擎配置 ----------------

export interface SearchEngine {
  id: string
  name: string
  url: string
  builtin: boolean
  icon?: string
  letter?: string
  color?: string
}

export const BUILTIN_ENGINES: SearchEngine[] = [
  {id: "google", name: "Google", url: "https://www.google.com/search?q={q}", builtin: true, icon: googleIcon},
  {id: "bing", name: "Bing", url: "https://cn.bing.com/search?q={q}", builtin: true, icon: bingIcon},
  {id: "baidu", name: "百度", url: "https://www.baidu.com/s?wd={q}", builtin: true, letter: "百", color: "#2932e1"},
  {id: "duckduckgo", name: "DuckDuckGo", url: "https://duckduckgo.com/?q={q}", builtin: true, letter: "D", color: "#de5833"},
  {id: "sogou", name: "搜狗", url: "https://www.sogou.com/web?query={q}", builtin: true, letter: "搜", color: "#ff6a00"},
  {id: "so360", name: "360搜索", url: "https://www.so.com/s?q={q}", builtin: true, letter: "3", color: "#3c9e3c"}
]

const ENGINES_KEY = "SUK_TAB_SEARCH_ENGINES_V1"
const CUSTOM_ENGINES_KEY = "SUK_TAB_SEARCH_CUSTOM_ENGINES_V1"
const CURRENT_ENGINE_KEY = "SUK_TAB_ENGINE"

const loadCustomEngines = (): SearchEngine[] => {
  try {
    const raw = localStorage.getItem(CUSTOM_ENGINES_KEY)
    if (!raw) {
      return []
    }
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return []
    }
    return parsed
      .filter((item: any) => item && typeof item.id === "string" && typeof item.name === "string" && typeof item.url === "string")
      .map((item: any) => ({
        id: item.id,
        name: item.name,
        url: item.url,
        builtin: false,
        letter: typeof item.letter === "string" ? item.letter : (item.name.charAt(0) || "?"),
        color: typeof item.color === "string" ? item.color : "#1677ff"
      }))
  } catch (e) {
    return []
  }
}

const customEngines = ref<SearchEngine[]>(loadCustomEngines())
const allEngines = computed<SearchEngine[]>(() => [...BUILTIN_ENGINES, ...customEngines.value])

const loadEnabledEngineIds = (): string[] => {
  const known = allEngines.value.map(item => item.id)
  try {
    const raw = localStorage.getItem(ENGINES_KEY)
    if (!raw) {
      return BUILTIN_ENGINES.map(item => item.id)
    }
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return BUILTIN_ENGINES.map(item => item.id)
    }
    const result: string[] = []
    for (const id of parsed) {
      if (known.includes(id) && !result.includes(id)) {
        result.push(id)
      }
    }
    return result.length > 0 ? result : BUILTIN_ENGINES.map(item => item.id)
  } catch (e) {
    return BUILTIN_ENGINES.map(item => item.id)
  }
}

const enabledEngineIds = ref<string[]>(loadEnabledEngineIds())

const availableEngines = computed<SearchEngine[]>(() => {
  const list = allEngines.value.filter(item => enabledEngineIds.value.includes(item.id))
  return list.length > 0 ? list : allEngines.value.slice(0, 1)
})

// 兼容旧版本存的 "Google Search" / "Bing Search"
const LEGACY_ENGINE_MAP: Record<string, string> = {
  "Google Search": "google",
  "Bing Search": "bing"
}

const loadCurrentEngine = (): string => {
  try {
    const raw = localStorage.getItem(CURRENT_ENGINE_KEY)
    if (raw) {
      const mapped = LEGACY_ENGINE_MAP[raw] || raw
      if (allEngines.value.some(item => item.id === mapped)) {
        return mapped
      }
    }
  } catch (e) {
    // 忽略
  }
  return availableEngines.value[0]?.id || BUILTIN_ENGINES[0].id
}

const currentEngineId = ref<string>(loadCurrentEngine())
const currentEngine = computed<SearchEngine>(() => {
  return allEngines.value.find(item => item.id === currentEngineId.value)
    || availableEngines.value[0]
    || BUILTIN_ENGINES[0]
})

watch(customEngines, (value) => {
  try {
    localStorage.setItem(CUSTOM_ENGINES_KEY, JSON.stringify(value.map(item => ({
      id: item.id,
      name: item.name,
      url: item.url,
      letter: item.letter,
      color: item.color
    }))))
  } catch (e) {
    // 忽略
  }
}, {deep: true})

watch(enabledEngineIds, (value) => {
  try {
    localStorage.setItem(ENGINES_KEY, JSON.stringify(value))
  } catch (e) {
    // 忽略
  }
}, {deep: true})

watch(currentEngineId, (value) => {
  try {
    localStorage.setItem(CURRENT_ENGINE_KEY, value)
  } catch (e) {
    // 忽略
  }
})

// 用户取消勾选当前引擎时，自动切到第一个可用引擎
watch(availableEngines, (list) => {
  if (list.length > 0 && !list.some(item => item.id === currentEngineId.value)) {
    currentEngineId.value = list[0].id
  }
})

const setCurrentEngine = (id: string) => {
  if (allEngines.value.some(item => item.id === id)) {
    currentEngineId.value = id
  }
}

const toggleEngine = (id: string, checked?: boolean) => {
  const has = enabledEngineIds.value.includes(id)
  const enable = typeof checked === "boolean" ? checked : !has
  if (!enable && has) {
    const validCount = enabledEngineIds.value.filter(item => allEngines.value.some(engine => engine.id === item)).length
    if (validCount <= 1) {
      return false
    }
    enabledEngineIds.value = enabledEngineIds.value.filter(item => item !== id)
  } else if (enable && !has) {
    enabledEngineIds.value = [...enabledEngineIds.value, id]
  }
  return true
}

const addCustomEngine = (name: string, url: string): string => {
  const trimmedName = name.trim()
  const trimmedUrl = url.trim()
  if (!trimmedName) {
    return "请输入引擎名称"
  }
  if (!trimmedUrl) {
    return "请输入搜索地址"
  }
  if (!/^https?:\/\//i.test(trimmedUrl)) {
    return "搜索地址需要以 http:// 或 https:// 开头"
  }
  if (!trimmedUrl.includes("{q}") && !trimmedUrl.includes("%s")) {
    return "搜索地址需要包含 {q} 或 %s 作为关键词占位符"
  }
  const id = `custom:${Date.now()}`
  const engine: SearchEngine = {
    id,
    name: trimmedName,
    url: trimmedUrl,
    builtin: false,
    letter: trimmedName.charAt(0) || "?",
    color: "#1677ff"
  }
  customEngines.value = [...customEngines.value, engine]
  enabledEngineIds.value = [...enabledEngineIds.value, id]
  return ""
}

const removeCustomEngine = (id: string) => {
  customEngines.value = customEngines.value.filter(item => item.id !== id)
  enabledEngineIds.value = enabledEngineIds.value.filter(item => item !== id)
}

const buildSearchUrl = (engine: SearchEngine, query: string) => {
  const encoded = encodeURIComponent(query)
  return engine.url.replace(/\{q\}|%s/g, encoded)
}

const resetSearchSettings = () => {
  customEngines.value = []
  enabledEngineIds.value = BUILTIN_ENGINES.map(item => item.id)
  currentEngineId.value = "google"
}

export const useSearchSettings = () => ({
  allEngines,
  availableEngines,
  enabledEngineIds,
  currentEngineId,
  currentEngine,
  customEngines,
  setCurrentEngine,
  toggleEngine,
  addCustomEngine,
  removeCustomEngine,
  buildSearchUrl,
  resetSearchSettings
})
