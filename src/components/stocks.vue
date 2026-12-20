<template>
  <div class="glass stocks">
    <div class="stocks-header">
      <span class="stocks-title">自选股</span>
      <span class="stocks-count">{{ watchlist.length }}/{{ MAX_STOCKS }}</span>
      <Button type="text" size="small" class="stocks-icon-btn" title="添加自选" @click="toggleSearch">
        <template #icon>
          <SearchOutlined />
        </template>
      </Button>
      <Button type="text" size="small" class="stocks-icon-btn" title="刷新行情" :loading="manualLoading" @click="refreshAll">
        <template #icon>
          <ReloadOutlined />
        </template>
      </Button>
    </div>
    <AutoComplete
        v-if="searchVisible"
        v-model:value="keyword"
        class="stocks-search"
        :options="searchOptions"
        :filter-option="false"
        placeholder="搜索股票代码或名称"
        @search="onSearch"
        @select="onSelect"
    >
      <template #option="{ label, market }">
        <div class="stocks-option">
          <span class="stocks-option-label">{{ label }}</span>
          <span class="stocks-option-market">{{ market }}</span>
        </div>
      </template>
    </AutoComplete>
    <div v-if="notice" class="stocks-notice">{{ notice }}</div>
    <div v-if="watchlist.length === 0" class="stocks-empty">右上角搜索图标添加自选（最多 5 只）</div>
    <div v-else class="stocks-list">
      <div v-for="(stock, index) in watchlist" :key="stock.secid" class="stocks-row">
        <div class="stocks-info">
          <div class="stocks-name" :title="stock.name">{{ stock.name }}</div>
          <div class="stocks-code">{{ stock.code }}</div>
        </div>
        <div v-if="hasTrend(stock)" class="stocks-spark">
          <svg viewBox="0 0 100 30" preserveAspectRatio="none" width="100%" height="30">
            <defs>
              <linearGradient :id="sparkGradientId(index)" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" :stop-color="trendColor(stock)" stop-opacity="0.35" />
                <stop offset="100%" :stop-color="trendColor(stock)" stop-opacity="0" />
              </linearGradient>
            </defs>
            <line
                v-if="baselineY(stock) !== null"
                x1="0"
                x2="100"
                :y1="baselineY(stock)"
                :y2="baselineY(stock)"
                :stroke="trendColor(stock)"
                stroke-opacity="0.45"
                stroke-dasharray="2 2"
                stroke-width="0.8"
            />
            <path v-if="areaPath(stock)" :d="areaPath(stock)" :fill="'url(#' + sparkGradientId(index) + ')'" />
            <path
                v-if="sparkPath(stock)"
                :d="sparkPath(stock)"
                fill="none"
                :stroke="trendColor(stock)"
                stroke-width="1.2"
                stroke-linejoin="round"
                stroke-linecap="round"
                vector-effect="non-scaling-stroke"
            />
          </svg>
        </div>
        <div v-else class="stocks-spark stocks-spark-empty"></div>
        <div class="stocks-quote">
          <div class="stocks-change" :class="changeClass(quotes[stock.secid])">{{ formatPct(quotes[stock.secid]) }}</div>
          <div class="stocks-price">{{ formatPrice(quotes[stock.secid]) }}</div>
        </div>
        <div class="stocks-delete-mask" title="删除自选" @click="removeStock(stock.secid)">
          <CloseOutlined />
          <span>删除</span>
        </div>
      </div>
    </div>
    <div v-if="error" class="stocks-error">{{ error }}</div>
  </div>
</template>

<script lang="ts" setup>
import {nextTick, onBeforeUnmount, onMounted, ref} from "vue"
import {AutoComplete, Button} from "ant-design-vue"
import {CloseOutlined, ReloadOutlined, SearchOutlined} from "@ant-design/icons-vue"

interface StockItem {
  secid: string
  code: string
  name: string
  market: string
}

interface StockQuote {
  price: number | null
  change: number | null
  pct: number | null
}

interface StockTrend {
  points: number[]
  preClose: number | null
}

interface SearchOption {
  value: string
  label: string
  name: string
  code: string
  market: string
}

const MAX_STOCKS = 5
const STORAGE_KEY = "SUK_TAB_STOCKS"
const REFRESH_INTERVAL = 10000
const SEARCH_URL = "https://searchapi.eastmoney.com/api/suggest/get"
const SEARCH_TOKEN = "D43BF722C8E33BDC906FB84D85E326E8"

const SPARK_W = 100
const SPARK_H = 30
const SPARK_PAD = 2

const watchlist = ref<StockItem[]>([])
const quotes = ref<Record<string, StockQuote>>({})
const trends = ref<Record<string, StockTrend>>({})
const keyword = ref("")
const searchOptions = ref<SearchOption[]>([])
const searchVisible = ref(false)
const notice = ref("")
const error = ref("")
const manualLoading = ref(false)
let searchTimer: number | undefined
let refreshTimer: number | undefined

const loadWatchlist = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    if (Array.isArray(parsed)) {
      watchlist.value = parsed
        .filter((item: any) => item && typeof item.secid === "string" && typeof item.name === "string")
        .slice(0, MAX_STOCKS)
    }
  } catch (e) {
    watchlist.value = []
  }
}

const saveWatchlist = () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(watchlist.value))
  } catch (e) {
    // 存储失败不影响当前展示
  }
}

const showNotice = (text: string) => {
  notice.value = text
  window.setTimeout(() => {
    if (notice.value === text) {
      notice.value = ""
    }
  }, 4000)
}

const toNumber = (value: any): number | null => {
  if (value === undefined || value === null || value === "" || value === "-") {
    return null
  }
  const num = Number(value)
  return isFinite(num) ? num : null
}

// 东方财富（主数据源）
const fetchEastmoneyQuote = async (stock: StockItem): Promise<StockQuote> => {
  const params = new URLSearchParams({
    secid: stock.secid,
    fltt: "2",
    fields: "f43,f57,f58,f60,f169,f170"
  })
  const res = await fetch(`https://push2.eastmoney.com/api/qt/stock/get?${params.toString()}`)
  if (!res.ok) {
    throw new Error(`eastmoney http ${res.status}`)
  }
  const json = await res.json()
  const data = json && json.data
  if (!data) {
    throw new Error("eastmoney empty")
  }
  return {
    price: toNumber(data.f43),
    change: toNumber(data.f169),
    pct: toNumber(data.f170)
  }
}

// 东财 secid（如 1.600000 / 116.00700 / 105.AAPL）转腾讯代码
const tencentCode = (secid: string) => {
  const [market, code] = secid.split(".")
  if (!code) {
    return ""
  }
  if (market === "1") {
    return `sh${code}`
  }
  if (market === "0") {
    return /^(4|8|92)/.test(code) ? `bj${code}` : `sz${code}`
  }
  if (market === "116") {
    return `hk${code}`
  }
  if (["105", "106", "107"].includes(market)) {
    return `us${code}`
  }
  return ""
}

// 腾讯行情（备用数据源），批量请求，GBK 解码
const fetchTencentQuotes = async (stocks: StockItem[]): Promise<Record<string, StockQuote>> => {
  const codes = stocks.map(stock => tencentCode(stock.secid)).filter(code => !!code)
  if (codes.length === 0) {
    return {}
  }
  const res = await fetch(`https://qt.gtimg.cn/q=${codes.join(",")}`)
  if (!res.ok) {
    throw new Error(`tencent http ${res.status}`)
  }
  const buffer = await res.arrayBuffer()
  const text = new TextDecoder("gbk").decode(buffer)
  const result: Record<string, StockQuote> = {}
  for (const line of text.split(";")) {
    const matched = line.match(/v_([a-zA-Z0-9_.$]+)="(.*)"/s)
    if (!matched) {
      continue
    }
    const fields = matched[2].split("~")
    if (fields.length < 33) {
      continue
    }
    const price = toNumber(fields[3])
    const prevClose = toNumber(fields[4])
    const change = toNumber(fields[31])
    let pct = toNumber(fields[32])
    if (pct === null && price !== null && prevClose) {
      pct = (price - prevClose) / prevClose * 100
    }
    result[matched[1]] = {price, change, pct}
  }
  return result
}

const fetchQuotes = async () => {
  const targets = [...watchlist.value]
  if (targets.length === 0) {
    return
  }
  const updates: Record<string, StockQuote> = {}
  const failed: StockItem[] = []
  await Promise.all(targets.map(async stock => {
    try {
      updates[stock.secid] = await fetchEastmoneyQuote(stock)
    } catch (e) {
      failed.push(stock)
    }
  }))
  let partialError = false
  if (failed.length > 0) {
    try {
      const tencentQuotes = await fetchTencentQuotes(failed)
      for (const stock of failed) {
        const key = tencentCode(stock.secid)
        const quote = key ? tencentQuotes[key] : undefined
        if (quote) {
          updates[stock.secid] = quote
        } else {
          partialError = true
        }
      }
    } catch (e) {
      partialError = true
    }
  }
  if (Object.keys(updates).length > 0) {
    quotes.value = {...quotes.value, ...updates}
  }
  error.value = partialError ? "部分行情获取失败" : ""
}

// 东财分时数据
const fetchEastmoneyTrend = async (stock: StockItem): Promise<StockTrend> => {
  const params = new URLSearchParams({
    secid: stock.secid,
    fields1: "f1,f2,f3,f4,f5,f6,f7,f8",
    fields2: "f51,f53",
    iscr: "0",
    ndays: "1"
  })
  const res = await fetch(`https://push2his.eastmoney.com/api/qt/stock/trends2/get?${params.toString()}`)
  if (!res.ok) {
    throw new Error(`eastmoney trend http ${res.status}`)
  }
  const json = await res.json()
  const data = json && json.data
  if (!data || !Array.isArray(data.trends)) {
    throw new Error("eastmoney trend empty")
  }
  const points = data.trends
    .map((line: any) => toNumber(String(line).split(",")[1]))
    .filter((value: number | null): value is number => value !== null)
  return {points, preClose: toNumber(data.preClose)}
}

// 腾讯分时（备用）
const fetchTencentTrend = async (stock: StockItem): Promise<StockTrend> => {
  const code = tencentCode(stock.secid)
  if (!code) {
    throw new Error("no tencent code")
  }
  const res = await fetch(`https://web.ifzq.gtimg.cn/appstock/app/minute/query?code=${code}`)
  if (!res.ok) {
    throw new Error(`tencent trend http ${res.status}`)
  }
  const json = await res.json()
  const node = json && json.data ? json.data[code] : null
  if (!node) {
    throw new Error("tencent trend empty")
  }
  const raw = node.data && Array.isArray(node.data.data) ? node.data.data : []
  const points = raw
    .map((line: any) => toNumber(String(line).split(" ")[1]))
    .filter((value: number | null): value is number => value !== null)
  const qt = node.qt ? node.qt[code] : null
  const preClose = qt ? toNumber(qt[4]) : null
  return {points, preClose}
}

const fetchTrend = async (stock: StockItem) => {
  try {
    const trend = await fetchEastmoneyTrend(stock)
    if (trend.points.length >= 2) {
      trends.value = {...trends.value, [stock.secid]: trend}
      return
    }
  } catch (e) {
    // 尝试腾讯备用
  }
  try {
    const trend = await fetchTencentTrend(stock)
    if (trend.points.length >= 2) {
      trends.value = {...trends.value, [stock.secid]: trend}
    }
  } catch (e) {
    // 分时获取失败时不显示迷你图，不影响行情
  }
}

const fetchTrends = async () => {
  await Promise.all(watchlist.value.map(stock => fetchTrend(stock)))
}

const refreshAll = async () => {
  manualLoading.value = true
  try {
    await Promise.all([fetchQuotes(), fetchTrends()])
  } finally {
    manualLoading.value = false
  }
}

const formatPrice = (quote?: StockQuote) => {
  return quote && quote.price !== null ? quote.price.toFixed(2) : "—"
}

const formatPct = (quote?: StockQuote) => {
  if (!quote || quote.pct === null) {
    return "—"
  }
  return `${quote.pct > 0 ? "+" : ""}${quote.pct.toFixed(2)}%`
}

const changeClass = (quote?: StockQuote) => {
  if (!quote || quote.pct === null || quote.pct === 0) {
    return "flat"
  }
  return quote.pct > 0 ? "up" : "down"
}

const trendColor = (stock: StockItem) => {
  const quote = quotes.value[stock.secid]
  let pct = quote ? quote.pct : null
  if (pct === null || pct === undefined) {
    const trend = trends.value[stock.secid]
    if (trend && trend.preClose && trend.points.length > 0) {
      const last = trend.points[trend.points.length - 1]
      pct = (last - trend.preClose) / trend.preClose * 100
    }
  }
  if (pct === null || pct === undefined || pct === 0) {
    return "rgba(255, 255, 255, 0.75)"
  }
  return pct > 0 ? "#ff7875" : "#52c41a"
}

const trendRange = (stock: StockItem) => {
  const trend = trends.value[stock.secid]
  if (!trend || trend.points.length < 2) {
    return null
  }
  const values = trend.preClose !== null ? [...trend.points, trend.preClose] : [...trend.points]
  let min = Math.min(...values)
  let max = Math.max(...values)
  if (!isFinite(min) || !isFinite(max)) {
    return null
  }
  if (max - min < 1e-9) {
    max += 0.01
    min -= 0.01
  }
  return {min, max}
}

const sparkY = (price: number, range: {min: number, max: number}) => {
  return SPARK_H - SPARK_PAD - (price - range.min) / (range.max - range.min) * (SPARK_H - SPARK_PAD * 2)
}

const sparkPath = (stock: StockItem) => {
  const trend = trends.value[stock.secid]
  const range = trendRange(stock)
  if (!trend || !range) {
    return ""
  }
  const step = SPARK_W / (trend.points.length - 1)
  return trend.points.map((price, i) => {
    const x = i * step
    const y = sparkY(price, range)
    return `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`
  }).join(" ")
}

const areaPath = (stock: StockItem) => {
  const line = sparkPath(stock)
  if (!line) {
    return ""
  }
  return `${line} L${SPARK_W},${SPARK_H} L0,${SPARK_H} Z`
}

const baselineY = (stock: StockItem): number | null => {
  const trend = trends.value[stock.secid]
  const range = trendRange(stock)
  if (!trend || !range || trend.preClose === null) {
    return null
  }
  return sparkY(trend.preClose, range)
}

const hasTrend = (stock: StockItem) => {
  const trend = trends.value[stock.secid]
  return !!trend && trend.points.length >= 2
}

const sparkGradientId = (index: number) => `stocks-spark-grad-${index}`

const doSearch = async (query: string) => {
  try {
    const params = new URLSearchParams({
      input: query,
      type: "14",
      token: SEARCH_TOKEN,
      count: "10"
    })
    const res = await fetch(`${SEARCH_URL}?${params.toString()}`)
    if (!res.ok) {
      throw new Error(`search http ${res.status}`)
    }
    const json = await res.json()
    const list = json && json.QuotationCodeTable && Array.isArray(json.QuotationCodeTable.Data)
      ? json.QuotationCodeTable.Data
      : []
    searchOptions.value = list
      .filter((item: any) => item && item.QuoteID && ["AStock", "HK", "UsStock"].includes(item.Classify))
      .slice(0, 8)
      .map((item: any) => ({
        value: item.QuoteID,
        label: `${item.Name}（${item.Code}）`,
        name: item.Name,
        code: item.Code,
        market: item.SecurityTypeName || ""
      }))
  } catch (e) {
    searchOptions.value = []
  }
}

const onSearch = (value: string) => {
  keyword.value = value
  if (searchTimer) {
    window.clearTimeout(searchTimer)
  }
  if (!value.trim()) {
    searchOptions.value = []
    return
  }
  searchTimer = window.setTimeout(() => {
    doSearch(value.trim())
  }, 300)
}

const addStock = (option: SearchOption) => {
  if (watchlist.value.some(item => item.secid === option.value)) {
    showNotice("该股票已在自选中")
    return false
  }
  if (watchlist.value.length >= MAX_STOCKS) {
    showNotice("最多添加 5 只自选股")
    return false
  }
  const stock: StockItem = {
    secid: option.value,
    code: option.code,
    name: option.name,
    market: option.market
  }
  watchlist.value.push(stock)
  saveWatchlist()
  fetchQuotes()
  fetchTrend(stock)
  return true
}

const onSelect = (value: string) => {
  const option = searchOptions.value.find(item => item.value === value)
  const added = option ? addStock(option) : false
  keyword.value = ""
  searchOptions.value = []
  if (added) {
    searchVisible.value = false
  }
  const active = document.activeElement as HTMLElement | null
  if (active && typeof active.blur === "function") {
    active.blur()
  }
}

const toggleSearch = () => {
  searchVisible.value = !searchVisible.value
  if (!searchVisible.value) {
    keyword.value = ""
    searchOptions.value = []
    return
  }
  nextTick(() => {
    const input = document.querySelector(".stocks-search input") as HTMLInputElement | null
    if (input) {
      input.focus()
    }
  })
}

const removeStock = (secid: string) => {
  watchlist.value = watchlist.value.filter(item => item.secid !== secid)
  saveWatchlist()
  const nextQuotes = {...quotes.value}
  delete nextQuotes[secid]
  quotes.value = nextQuotes
  const nextTrends = {...trends.value}
  delete nextTrends[secid]
  trends.value = nextTrends
  if (watchlist.value.length === 0) {
    error.value = ""
  }
}

onMounted(() => {
  loadWatchlist()
  fetchQuotes()
  fetchTrends()
  refreshTimer = window.setInterval(() => {
    if (!document.hidden) {
      fetchQuotes()
    }
  }, REFRESH_INTERVAL)
})

onBeforeUnmount(() => {
  if (refreshTimer) {
    window.clearInterval(refreshTimer)
  }
  if (searchTimer) {
    window.clearTimeout(searchTimer)
  }
})
</script>

<style scoped>
.stocks {
  width: 100%;
  height: 100%;
  padding: 8px 14px;
  box-sizing: border-box;
  overflow-y: auto;
}
.stocks-header {
  display: flex;
  align-items: center;
  gap: 8px;
}
.stocks-title {
  font-size: 14px;
  font-weight: 500;
}
.stocks-count {
  flex: 1;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.55);
}
.stocks-icon-btn {
  color: rgba(255, 255, 255, 0.75) !important;
}
.stocks-search {
  width: 100%;
  margin-top: 10px;
}
.stocks-notice {
  margin-top: 6px;
  font-size: 12px;
  color: #ffb37a;
}
.stocks-empty {
  margin-top: 6px;
  font-size: 11px;
  line-height: 16px;
  color: rgba(255, 255, 255, 0.6);
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.stocks-list {
  margin-top: 8px;
}
.stocks-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}
.stocks-row:first-child {
  border-top: none;
}
.stocks-info {
  flex: 0 0 auto;
  width: 70px;
  min-width: 0;
}
.stocks-name {
  font-size: 14px;
  line-height: 18px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.stocks-code {
  font-size: 11px;
  line-height: 15px;
  color: rgba(255, 255, 255, 0.55);
}
.stocks-spark {
  flex: 1 1 auto;
  min-width: 0;
  height: 30px;
  display: flex;
  align-items: center;
}
.stocks-spark svg {
  display: block;
  width: 100%;
  height: 30px;
  overflow: visible;
}
.stocks-spark-empty {
  opacity: 0;
}
.stocks-quote {
  flex: 0 0 auto;
  width: 56px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.stocks-change {
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
}
.stocks-price {
  font-size: 11px;
  line-height: 15px;
  color: rgba(255, 255, 255, 0.65);
}
.stocks-change.up {
  color: #ff7875;
}
.stocks-change.down {
  color: #52c41a;
}
.stocks-change.flat {
  color: rgba(255, 255, 255, 0.75);
}
.stocks-delete-mask {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: 6px;
  background: rgba(8, 16, 32, 0.55);
  backdrop-filter: blur(2px);
  color: #fff;
  font-size: 12px;
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s;
}
.stocks-row:hover .stocks-delete-mask {
  opacity: 1;
  pointer-events: auto;
}
.stocks-error {
  margin-top: 6px;
  font-size: 12px;
  color: #ff7875;
}
.stocks-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.stocks-option-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.stocks-option-market {
  flex: none;
  font-size: 12px;
  color: #999;
}
</style>
