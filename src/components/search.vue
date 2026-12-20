<template>
  <div class="search-widget">
    <div class="search-region">
      <InputGroup compact>
        <Select class="tubiao" v-model:value="engineId" size="large">
          <template #suffixIcon></template>
          <SelectOption v-for="item in availableEngines" :key="item.id" :value="item.id">
            <Avatar v-if="item.icon" :src="item.icon" :size="26"></Avatar>
            <Avatar v-else :size="26" :style="{backgroundColor: item.color || '#1677ff'}">{{ item.letter || item.name[0] }}</Avatar>
            <span class="engine-option-name">{{ item.name }}</span>
          </SelectOption>
        </Select>
        <AutoComplete
            style="width: 80%"
            v-model:value="search"
            :options="options"
            :default-active-first-option="false"
            @search="searchHandle"
            @select="onSelect"
            @keydown="onAutoKeydown"
        >
          <template #option="{ value: val, history: hh }">
            <div :style="hh ? {color: '#1677ff'} : {}">{{ val }}</div>
          </template>
          <InputSearch size="large" @focus="handfocus" @search="handleInputSearch" placeholder="搜索…">
          </InputSearch>
        </AutoComplete>
      </InputGroup>
    </div>
  </div>
</template>

<script lang="ts" setup>
import {ref, watch, computed, onBeforeUnmount} from "vue"
import axios from "axios"
import {AutoComplete, Avatar, InputGroup, InputSearch, Select, SelectOption} from "ant-design-vue"
import {useSearchSettings} from "@/composables/settings"

const {
  availableEngines,
  currentEngineId,
  currentEngine,
  setCurrentEngine,
  buildSearchUrl
} = useSearchSettings()

const engineId = ref(currentEngineId.value)
const search = ref("")
const HISTORY_KEY = "SUK_TAB_HISTORY"
const HISTORY_LIMIT = 15

interface SearchOptionItem {
  value: string
  history: boolean
}

const loadHistory = (): string[] => {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    if (!raw) {
      return []
    }
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return parsed.filter(item => typeof item === "string").slice(0, HISTORY_LIMIT)
      }
    } catch (e) {
      // 旧版本用逗号分隔保存，兼容一下
    }
    return raw.split(",").map(item => item.trim()).filter(Boolean).slice(0, HISTORY_LIMIT)
  } catch (e) {
    return []
  }
}

const history = ref<string[]>(loadHistory())
const saveHistory = () => {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.value))
  } catch (e) {
    // 忽略
  }
}

const options = ref<SearchOptionItem[]>([])
let suggestTimer: number | undefined
let suggestToken = 0

const stripHtml = (text: string) => {
  const div = document.createElement("div")
  div.innerHTML = text || ""
  return (div.textContent || "").trim()
}

const historyOptions = (keyword: string): SearchOptionItem[] => {
  const lower = keyword.toLowerCase()
  return history.value
    .filter(item => !keyword || item.toLowerCase().includes(lower))
    .slice(0, 8)
    .map(item => ({value: item, history: true}))
}

watch(engineId, (id) => {
  setCurrentEngine(id)
  options.value = []
})

watch(currentEngineId, (id) => {
  if (id !== engineId.value) {
    engineId.value = id
  }
})

const searchHandle = (value: string) => {
  if (suggestTimer) {
    window.clearTimeout(suggestTimer)
  }
  const keyword = (value || "").trim()
  if (!keyword) {
    options.value = historyOptions("")
    return
  }
  const token = ++suggestToken
  options.value = []
  suggestTimer = window.setTimeout(() => {
    axios.get(`https://www.baidu.com/sugrec?pre=1&p=3&ie=utf-8&json=1&prod=pc&from=pc_web&wd=${encodeURIComponent(keyword)}`).then(res => {
      if (token !== suggestToken) {
        return
      }
      const list = res.data && Array.isArray(res.data.g) ? res.data.g : []
      const result: SearchOptionItem[] = []
      const seen = new Set<string>()
      const push = (raw: string, isHistory: boolean) => {
        const text = stripHtml(raw)
        if (!text || seen.has(text)) {
          return
        }
        seen.add(text)
        result.push({value: text, history: isHistory})
      }
      historyOptions(keyword).forEach(item => push(item.value, true))
      push(keyword, false)
      list.forEach((item: any) => push(item && item.q ? String(item.q) : "", false))
      options.value = result
    }).catch(() => {
      if (token === suggestToken) {
        options.value = historyOptions(keyword)
      }
    })
  }, 200)
}

// 选中建议/历史记录（鼠标点击，或方向键 + 回车）后直接提交搜索
let selectedJustNow = false
const onSelect = (value: string) => {
  const text = stripHtml(value)
  search.value = text
  options.value = []
  selectedJustNow = true
  window.setTimeout(() => {
    selectedJustNow = false
  }, 0)
  if (text) {
    submit(text)
  }
}

// InputSearch 的 @search 既会因回车触发，也会因点击搜索按钮触发。
// 回车交给 AutoComplete 处理（有高亮项时选高亮项，否则提交输入内容）；
// 这里只处理搜索按钮的点击。
const handleInputSearch = (value: string, event?: Event) => {
  if (event && event.type === "click") {
    submit(typeof value === "string" ? value : search.value)
  }
}

const onAutoKeydown = (event: KeyboardEvent) => {
  if (event.key !== "Enter" && event.keyCode !== 13) {
    return
  }
  if (selectedJustNow) {
    // 已经由 onSelect 提交了高亮的选项
    return
  }
  // 没有高亮的选项时，回车提交输入框里的内容
  submit(search.value)
}

const submit = (value?: string) => {
  const query = (typeof value === "string" ? value : search.value || "").trim()
  if (!query) {
    return
  }
  search.value = query
  const next = [query, ...history.value.filter(item => item !== query)]
  history.value = next.slice(0, HISTORY_LIMIT)
  saveHistory()
  options.value = []
  const engine = currentEngine.value
  if (!engine) {
    return
  }
  window.location.href = buildSearchUrl(engine, query)
}

const handfocus = () => {
  if (!search.value) {
    options.value = historyOptions("")
  }
}

onBeforeUnmount(() => {
  if (suggestTimer) {
    window.clearTimeout(suggestTimer)
  }
})
</script>

<style>
.search-widget{
  width: 100%;
  height: 100%;
  min-width: 0;
  display: flex;
  align-items: center;
}
.search-region{
  width: 100%;
}
.tubiao .ant-select-selection-item {
  padding-inline-end: 0 !important;
}
.tubiao .ant-select-selector {
  border-start-start-radius: 18px !important;
  border-end-start-radius: 18px !important;
}
.ant-select-item-option {
  padding: 5px !important;
}
.ant-input-search-button {
  border-start-end-radius: 18px !important;
  border-end-end-radius: 18px !important;
}
.search-region .ant-input:focus, .search-region .ant-input:hover {
  border-color: #d9d9d9 !important;
  box-shadow: none !important;
  border-inline-end-width: 0;
  outline: 0;
}
.search-region .ant-input {
  border-left: none !important;
  border-right: none !important;
}
.search-region .ant-select-selection-item {
  display: flex !important;
  align-items: center !important;
}
.search-region .ant-select-selector:hover {
  border-color: #d9d9d9 !important;
  border-right: none !important;
  border-inline-end-width: 0
}
.search-region .ant-select-selector {
  border-right: none !important;
  border-inline-end-width: 0
}
.search-region .ant-select-focused:where(.css-dev-only-do-not-override-kqecok).ant-select:not(.ant-select-disabled):not(.ant-select-customize-input):not(.ant-pagination-size-changer) .ant-select-selector {
  border-color: #d9d9d9 !important;
  box-shadow: none !important;
}
.search-region .ant-input-search-button {
  border-left: none;
  color: #d9d9d9 !important;
}
.engine-option-name {
  margin-left: 6px;
  vertical-align: middle;
}
</style>
