<script setup lang="ts">
import {computed, ref, watch} from "vue"
import {Button, List, ListItem, ListItemMeta} from "ant-design-vue"
import {ReloadOutlined, SortDescendingOutlined} from "@ant-design/icons-vue"
import {
  NEWS_FETCHERS,
  NEWS_SOURCES,
  isNewsCacheFresh,
  readNewsCache,
  writeNewsCache,
  type NewsItem,
  type NewsSource,
  type NewsSourceKey
} from "@/composables/news"
import {useNewsSettings} from "@/composables/settings"

const {orderedEnabledNewsSources} = useNewsSettings()
const availableSources = computed<NewsSource[]>(() => {
  return orderedEnabledNewsSources.value
    .map(key => NEWS_SOURCES.find(item => item.key === key))
    .filter((item): item is NewsSource => !!item)
})

const source = ref<NewsSourceKey>(availableSources.value[0]?.key || "zhihu")
const items = ref<NewsItem[]>([])
const loading = ref(false)
const error = ref("")
let requestToken = 0

// 只有标题、没有摘要和图片的来源用单行展示（标题 + 热度同一行）
const isLineSource = computed(() => ["toutiao", "weibo", "baidu"].includes(source.value))

const load = async (key: NewsSourceKey = source.value, force = false) => {
  requestToken += 1
  const token = requestToken
  error.value = ""
  const cached = readNewsCache(key)
  if (cached && key === source.value) {
    items.value = cached.items
  }
  if (!force && cached && isNewsCacheFresh(cached)) {
    return
  }
  loading.value = true
  try {
    const data = await NEWS_FETCHERS[key]()
    if (token !== requestToken || key !== source.value) {
      return
    }
    if (data.length === 0) {
      throw new Error("empty list")
    }
    items.value = data
    writeNewsCache(key, data)
  } catch (e) {
    if (token !== requestToken) {
      return
    }
    console.error("加载热榜失败", key, e)
    error.value = cached ? "刷新失败，显示的是缓存内容" : "加载失败；若刚更新此扩展，请到 chrome://extensions 重新加载扩展后再试"
  } finally {
    if (token === requestToken) {
      loading.value = false
    }
  }
}

const switchSource = (key: NewsSourceKey) => {
  if (key === source.value) {
    return
  }
  source.value = key
  items.value = []
  error.value = ""
  load(key)
}

// ---------------- 排序 ----------------
const SORT_KEY = "SUK_TAB_NEWS_SORT_V1"
const sortMode = ref<"default" | "heat">(localStorage.getItem(SORT_KEY) === "heat" ? "heat" : "default")
watch(sortMode, (value) => {
  try {
    localStorage.setItem(SORT_KEY, value)
  } catch (e) {
    // 忽略
  }
})
const parseHeat = (text?: string) => {
  if (!text) {
    return 0
  }
  const normalized = text.replace(/,/g, "")
  const matched = normalized.match(/(\d+(?:\.\d+)?)/)
  if (!matched) {
    return 0
  }
  let value = parseFloat(matched[1])
  if (normalized.includes("亿")) {
    value *= 100000000
  } else if (normalized.includes("万")) {
    value *= 10000
  }
  return value
}
const hasHeat = computed(() => items.value.some(item => parseHeat(item.heat) > 0))
const displayItems = computed(() => {
  if (sortMode.value !== "heat") {
    return items.value
  }
  return [...items.value].sort((a, b) => parseHeat(b.heat) - parseHeat(a.heat))
})
const toggleSort = () => {
  sortMode.value = sortMode.value === "heat" ? "default" : "heat"
}

// 设置里勾选/取消来源时同步标签页
watch(availableSources, (list) => {
  if (list.length === 0) {
    requestToken += 1
    items.value = []
    loading.value = false
    error.value = ""
    return
  }
  if (!list.some(item => item.key === source.value)) {
    source.value = list[0].key
    items.value = []
    error.value = ""
    load(source.value)
  }
})

if (availableSources.value.length > 0) {
  load(source.value)
}
</script>

<template>
  <div class="white">
    <div class="news-header">
      <div class="news-tabs">
        <button
            v-for="item in availableSources"
            :key="item.key"
            class="news-tab"
            :class="{active: source === item.key}"
            @click="switchSource(item.key)"
        >{{ item.name }}</button>
      </div>
      <Button
          v-if="availableSources.length > 0 && hasHeat"
          type="text"
          size="small"
          class="news-sort"
          :class="{active: sortMode === 'heat'}"
          :title="sortMode === 'heat' ? '恢复默认顺序' : '按热度从高到低排序'"
          @click="toggleSort"
      >
        <template #icon>
          <SortDescendingOutlined />
        </template>
      </Button>
      <Button
          v-if="availableSources.length > 0"
          type="text"
          size="small"
          class="news-refresh"
          title="刷新"
          :loading="loading"
          @click="load(source, true)"
      >
        <template #icon>
          <ReloadOutlined />
        </template>
      </Button>
    </div>
    <div v-if="availableSources.length === 0" class="glass news-status">请在设置中勾选要显示的新闻来源</div>
    <div v-else-if="loading && items.length === 0" class="glass news-status">加载中…</div>
    <div v-else-if="error && items.length === 0" class="glass news-status">{{ error }}</div>
    <template v-else>
      <List item-layout="vertical" size="large" :data-source="displayItems">
        <template #renderItem="{ item }">
          <ListItem :key="item.id" class="glass" :class="{'news-line-item': isLineSource}">
            <template #extra>
              <div v-if="item.image && !isLineSource" style="padding: 10px 0">
                <img width="100" height="100" :src="item.image" referrerpolicy="no-referrer">
              </div>
            </template>
            <ListItemMeta>
              <template v-if="!isLineSource" #description>
                <p v-if="item.excerpt" class="three-hidden">{{ item.excerpt }}</p>
                <span v-if="item.heat" class="news-heat">{{ item.heat }}</span>
              </template>
              <template #title>
                <div v-if="isLineSource" class="news-line">
                  <a :href="item.url" target="_blank" rel="noopener noreferrer" class="news-line-title">{{ item.title }}</a>
                  <span v-if="item.heat" class="news-line-heat">{{ item.heat }}</span>
                </div>
                <a v-else :href="item.url" target="_blank" rel="noopener noreferrer">{{ item.title }}</a>
              </template>
            </ListItemMeta>
          </ListItem>
        </template>
      </List>
      <div v-if="error" class="news-stale">{{ error }}</div>
    </template>
  </div>
</template>

<style>
.glass{
  color: white;
  overflow: hidden;
  background-color: rgba(0,0,0,0.2);
  backdrop-filter: blur(10px);
  border-radius: 5px;
}
.white {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  color: white!important;
  overflow-y: auto;
}
.news-header{
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  margin-bottom: 8px;
  border-radius: 7px;
  background-color: rgba(0, 0, 0, 0.25);
  backdrop-filter: blur(10px);
}
.news-tabs{
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  flex: 1;
  min-width: 0;
}
.news-tab{
  cursor: pointer;
  border: none;
  font-size: 12px;
  line-height: 18px;
  padding: 4px 8px;
  border-radius: 7px;
  color: #fff;
  background-color: rgba(0, 0, 0, 0.25);
  backdrop-filter: blur(5px);
  transition: background-color 0.2s;
  white-space: nowrap;
}
.news-tab:hover{
  background-color: rgba(255, 255, 255, 0.7);
  color: #000;
}
.news-tab.active{
  background-color: rgba(255, 255, 255, 0.9);
  color: #000;
}
.news-refresh{
  color: rgba(255, 255, 255, 0.85) !important;
  flex: none;
}
.news-refresh:hover{
  color: #fff !important;
  background-color: rgba(255, 255, 255, 0.15) !important;
}
.news-sort{
  color: rgba(255, 255, 255, 0.85) !important;
  flex: none;
}
.news-sort:hover{
  color: #fff !important;
  background-color: rgba(255, 255, 255, 0.15) !important;
}
.news-sort.active{
  color: #fff !important;
  background-color: rgba(22, 119, 255, 0.8) !important;
}
.news-status{
  padding: 16px;
  text-align: center;
  font-size: 13px;
}
.news-stale{
  color: #ffd591;
  font-size: 12px;
  padding: 6px 10px;
}
.news-heat{
  color: #ffb37a;
  font-size: 12px;
}
.ant-list-item-meta-title a{
  color: white!important;
}
.ant-list-item{
  padding: 1px 10px !important;
}
.ant-list-item-meta-description{
  color: #b3b3b3 !important;
}
.three-hidden{
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.news-line-item{
  padding: 6px 10px !important;
}
.news-line-item .ant-list-item-meta{
  margin-block-end: 0 !important;
}
.news-line-item .ant-list-item-meta-title{
  margin: 0 !important;
}
.news-line{
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
}
.news-line-title{
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.news-line-heat{
  flex: none;
  color: #ffb37a;
  font-size: 12px;
}
</style>
