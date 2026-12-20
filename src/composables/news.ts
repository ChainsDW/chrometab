import axios from "axios"

export interface NewsItem {
  id: string
  title: string
  url: string
  excerpt?: string
  image?: string
  heat?: string
}

export type NewsSourceKey = "zhihu" | "toutiao" | "bilibili" | "github" | "weibo" | "baidu" | "ithome" | "sspai" | "hn" | "producthunt" | "lobsters" | "techcrunch" | "theverge"

export interface NewsSource {
  key: NewsSourceKey
  name: string
}

export const NEWS_SOURCES: NewsSource[] = [
  {key: "zhihu", name: "知乎"},
  {key: "toutiao", name: "头条"},
  {key: "bilibili", name: "B站"},
  {key: "github", name: "GitHub"},
  {key: "weibo", name: "微博"},
  {key: "baidu", name: "百度"},
  {key: "ithome", name: "IT之家"},
  {key: "sspai", name: "少数派"},
  {key: "hn", name: "HN"},
  {key: "producthunt", name: "Product Hunt"},
  {key: "lobsters", name: "Lobsters"},
  {key: "techcrunch", name: "TechCrunch"},
  {key: "theverge", name: "The Verge"}
]

const CACHE_PREFIX = "SUK_TAB_NEWS_CACHE_V3_"
const CACHE_TTL = 10 * 60 * 1000

export interface NewsCache {
  ts: number
  items: NewsItem[]
}

const formatNumber = (value?: number | string) => {
  const num = Number(value)
  if (!isFinite(num) || num <= 0) {
    return ""
  }
  if (num >= 100000000) {
    return `${(num / 100000000).toFixed(1)}亿`
  }
  if (num >= 10000) {
    return `${(num / 10000).toFixed(1)}万`
  }
  return String(num)
}

// 知乎网页版热榜（旧接口 /hot-lists/total 现在返回 401）
const fetchZhihu = async (): Promise<NewsItem[]> => {
  const res = await axios.get("https://www.zhihu.com/api/v3/feed/topstory/hot-list-web?limit=10&desktop=true", {
    headers: {Accept: "application/json"}
  })
  const list = res.data && res.data.data ? res.data.data : []
  return list.map((item: any) => {
    const target = item.target || {}
    const url = target.link && target.link.url ? target.link.url : "https://www.zhihu.com/hot"
    const matched = url.match(/question\/(\d+)/)
    return {
      id: matched ? matched[1] : String(item.card_id || item.id),
      title: target.title_area ? target.title_area.text : "",
      excerpt: target.excerpt_area ? target.excerpt_area.text : "",
      image: target.image_area ? target.image_area.url : undefined,
      heat: target.metrics_area ? target.metrics_area.text : undefined,
      url
    }
  }).filter((item: NewsItem) => item.title)
}

// 今日头条热榜
const fetchToutiao = async (): Promise<NewsItem[]> => {
  const res = await axios.get("https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc", {
    headers: {Accept: "application/json"}
  })
  const list = res.data && res.data.data ? res.data.data : []
  return list.map((item: any) => {
    const clusterId = String(item.ClusterIdStr || item.ClusterId || item.Title || "")
    return {
      id: clusterId,
      title: item.Title || "",
      url: item.Url || `https://www.toutiao.com/trending/${clusterId}/`,
      image: item.Image && item.Image.url ? item.Image.url : undefined,
      heat: formatNumber(item.HotValue) ? `${formatNumber(item.HotValue)}热度` : undefined
    }
  }).filter((item: NewsItem) => item.title)
}

// B 站综合热门
const fetchBilibili = async (): Promise<NewsItem[]> => {
  const res = await axios.get("https://api.bilibili.com/x/web-interface/popular?ps=20&pn=1", {
    headers: {Accept: "application/json"}
  })
  const list = res.data && res.data.data && res.data.data.list ? res.data.data.list : []
  return list.map((item: any) => {
    const owner = item.owner && item.owner.name ? item.owner.name : ""
    const view = item.stat ? item.stat.view : 0
    return {
      id: item.bvid || String(item.aid || item.title),
      title: item.title || "",
      url: item.bvid ? `https://www.bilibili.com/video/${item.bvid}` : (item.short_link_v2 || "https://www.bilibili.com/v/popular/all"),
      excerpt: owner ? `UP主：${owner}` : "",
      image: item.pic ? String(item.pic).replace(/^http:/, "https:") : undefined,
      heat: formatNumber(view) ? `${formatNumber(view)}播放` : undefined
    }
  }).filter((item: NewsItem) => item.title)
}

// GitHub Trending（没有官方接口，解析趋势页 HTML）
const fetchGithub = async (): Promise<NewsItem[]> => {
  const res = await axios.get("https://github.com/trending?since=daily", {
    responseType: "text",
    headers: {Accept: "text/html"}
  })
  const html = typeof res.data === "string" ? res.data : ""
  const doc = new DOMParser().parseFromString(html, "text/html")
  const raws: Array<{
    fullName: string
    description: string
    language: string
    totalStars: string
    today: string
    image: string
  }> = []
  for (const article of Array.from(doc.querySelectorAll("article.Box-row"))) {
    const link = article.querySelector("h2 a")
    if (!link) {
      continue
    }
    const href = link.getAttribute("href") || ""
    const fullName = href.replace(/^\/+/, "").replace(/\/+$/, "")
    if (!fullName) {
      continue
    }
    // 描述不一定是第一个 <p>（页面结构会变），取非空且带 color-fg-muted 的那段
    const paragraphs = Array.from(article.querySelectorAll("p"))
      .map(el => ({el, text: (el.textContent || "").replace(/\s+/g, " ").trim()}))
      .filter(item => {
        if (!item.text || /stars today/i.test(item.text)) {
          return false
        }
        // GitHub 的描述是懒加载的，未加载时页面里只有这段占位错误文案
        if (/there was an error while loading/i.test(item.text) || /please reload this page/i.test(item.text)) {
          return false
        }
        return true
      })
    const preferred = paragraphs.find(item => typeof item.el.className === "string" && item.el.className.includes("color-fg-muted"))
    const description = (preferred || paragraphs[0]) ? (preferred || paragraphs[0]).text : ""
    const langEl = article.querySelector('[itemprop="programmingLanguage"]')
    const language = langEl && langEl.textContent ? langEl.textContent.trim() : ""
    const starsEl = article.querySelector('a[href$="/stargazers"]')
    const totalStars = starsEl && starsEl.textContent ? starsEl.textContent.replace(/\s+/g, "") : ""
    const todayMatch = (article.textContent || "").match(/([\d,]+)\s*stars today/)
    const today = todayMatch ? todayMatch[1] : ""
    let image = ""
    const imgEl = article.querySelector("img")
    if (imgEl) {
      image = imgEl.getAttribute("src") || ""
      if (image.includes("avatars.githubusercontent.com")) {
        image = image.replace(/([?&])s=\d+/, "$1s=160")
      }
    }
    raws.push({fullName, description, language, totalStars, today, image})
  }
  // 兜底：如果 HTML 里没拿到简介（页面改版 / 空 <p>），用 GitHub 搜索 API 批量补
  const missing = raws.filter(item => !item.description)
  if (missing.length > 0) {
    try {
      for (let i = 0; i < missing.length; i += 5) {
        const chunk = missing.slice(i, i + 5)
        const q = chunk.map(item => `repo:${item.fullName}`).join(" ")
        const apiRes = await axios.get("https://api.github.com/search/repositories", {
          params: {q, per_page: 50},
          headers: {Accept: "application/vnd.github+json"}
        })
        const items = apiRes.data && Array.isArray(apiRes.data.items) ? apiRes.data.items : []
        const byName = new Map<string, string>()
        for (const item of items) {
          if (item && item.full_name && item.description) {
            byName.set(String(item.full_name).toLowerCase(), String(item.description).replace(/\s+/g, " ").trim())
          }
        }
        for (const raw of chunk) {
          const found = byName.get(raw.fullName.toLowerCase())
          if (found) {
            raw.description = found
          }
        }
      }
    } catch (e) {
      // 兜底失败就保持无简介，不影响列表
    }
  }
  return raws.map(raw => ({
    id: raw.fullName,
    title: raw.fullName.replace("/", " / "),
    url: `https://github.com/${raw.fullName}`,
    excerpt: [raw.description, raw.language, raw.totalStars ? `★ ${raw.totalStars}` : ""].filter(Boolean).join(" · "),
    image: raw.image || undefined,
    heat: raw.today ? `+${raw.today} stars today` : undefined
  }))
}

// 微博热搜
const fetchWeibo = async (): Promise<NewsItem[]> => {
  const res = await axios.get("https://weibo.com/ajax/side/hotSearch", {
    headers: {Accept: "application/json"}
  })
  const list = res.data && res.data.data && Array.isArray(res.data.data.realtime) ? res.data.data.realtime : []
  return list
    .filter((item: any) => item && item.word && !item.is_ad)
    .slice(0, 20)
    .map((item: any, index: number) => {
      const word = String(item.word)
      const scheme = item.word_scheme ? String(item.word_scheme) : `#${word}#`
      const weight = formatNumber(item.num)
      return {
        id: `weibo:${index}:${word}`,
        title: word,
        url: `https://s.weibo.com/weibo?q=${encodeURIComponent(scheme)}`,
        heat: weight ? `${weight}热度` : undefined
      }
    })
}

// 百度热搜
const fetchBaidu = async (): Promise<NewsItem[]> => {
  const res = await axios.get("https://top.baidu.com/api/board?platform=wise&tab=realtime", {
    headers: {Accept: "application/json"}
  })
  const cards = res.data && res.data.data && Array.isArray(res.data.data.cards) ? res.data.data.cards : []
  const items: NewsItem[] = []
  for (const card of cards) {
    const units = card && Array.isArray(card.content) ? card.content : []
    for (const unit of units) {
      const list = unit && Array.isArray(unit.content) ? unit.content : []
      for (const item of list) {
        if (!item || !item.word) {
          continue
        }
        const word = String(item.word)
        items.push({
          id: `baidu:${items.length}:${word}`,
          title: word,
          url: item.url || `https://www.baidu.com/s?wd=${encodeURIComponent(word)}`
        })
      }
    }
  }
  return items.slice(0, 20)
}

// IT 之家
const fetchIthome = async (): Promise<NewsItem[]> => {
  const res = await axios.get("https://api.ithome.com/json/newslist/news", {
    headers: {Accept: "application/json"}
  })
  const list = res.data && Array.isArray(res.data.newslist) ? res.data.newslist : []
  return list.slice(0, 15).map((item: any) => {
    const weight = formatNumber(item.hitcount)
    const newsId = item.newsid ? String(item.newsid) : ""
    return {
      id: `ithome:${newsId || item.url}`,
      title: item.title || "",
      url: item.url || (newsId ? `https://www.ithome.com/0/${newsId.slice(0, 3)}/${newsId}.htm` : ""),
      excerpt: item.description || "",
      image: item.image || undefined,
      heat: weight ? `${weight}阅读` : undefined
    }
  }).filter((item: NewsItem) => item.title)
}

// 少数派
const fetchSspai = async (): Promise<NewsItem[]> => {
  const res = await axios.get("https://sspai.com/api/v1/article/index/page/get?limit=10&offset=0", {
    headers: {Accept: "application/json"}
  })
  const list = res.data && Array.isArray(res.data.data) ? res.data.data : []
  return list.map((item: any) => ({
    id: `sspai:${item.id}`,
    title: item.title || "",
    url: `https://sspai.com/post/${item.id}`,
    excerpt: item.summary || "",
    // 图片域名 cdnfile.sspai.com 需要特定 Referer，扩展页面里直接 img 会 403，暂时不显示图片
    image: undefined
  })).filter((item: NewsItem) => item.title)
}

// ---------------- 国外热点 / 科技资讯 ----------------

const stripTags = (html: string) => {
  const div = document.createElement("div")
  div.innerHTML = html || ""
  return (div.textContent || "").replace(/\s+/g, " ").trim()
}

const summarize = (text: string, max = 180) => {
  if (!text) {
    return ""
  }
  return text.length > max ? `${text.slice(0, max)}…` : text
}

const findFirst = (parent: Element, tagNames: string[]): Element | null => {
  for (const tag of tagNames) {
    const nodes = parent.getElementsByTagName(tag)
    if (nodes.length > 0) {
      return nodes[0]
    }
  }
  return null
}

const parseAtomFeed = (xml: string, prefix: string, limit = 15): NewsItem[] => {
  const doc = new DOMParser().parseFromString(xml, "text/xml")
  const entries = Array.from(doc.getElementsByTagName("entry")).slice(0, limit)
  const items: NewsItem[] = []
  entries.forEach((entry, index) => {
    const titleEl = findFirst(entry, ["title"])
    const title = titleEl ? (titleEl.textContent || "").trim() : ""
    if (!title) {
      return
    }
    const links = Array.from(entry.getElementsByTagName("link"))
    const alternate = links.find(link => {
      const rel = link.getAttribute("rel")
      return !rel || rel === "alternate"
    })
    const linkEl = alternate || links[0]
    const url = linkEl ? (linkEl.getAttribute("href") || (linkEl.textContent || "").trim()) : ""
    const summaryEl = findFirst(entry, ["summary", "content"])
    const excerpt = summaryEl ? summarize(stripTags(summaryEl.textContent || "")) : ""
    const idEl = findFirst(entry, ["id"])
    const id = idEl && idEl.textContent ? idEl.textContent.trim() : (url || `${prefix}:${index}`)
    items.push({
      id: `${prefix}:${id}`,
      title,
      url: url || `https://news.ycombinator.com/`,
      excerpt
    })
  })
  return items
}

const parseRssFeed = (xml: string, prefix: string, limit = 15): NewsItem[] => {
  const doc = new DOMParser().parseFromString(xml, "text/xml")
  const nodes = Array.from(doc.getElementsByTagName("item")).slice(0, limit)
  const items: NewsItem[] = []
  nodes.forEach((item, index) => {
    const titleEl = findFirst(item, ["title"])
    const title = titleEl ? (titleEl.textContent || "").trim() : ""
    if (!title) {
      return
    }
    const linkEl = findFirst(item, ["link"])
    const url = linkEl ? (linkEl.textContent || "").trim() : ""
    const descEl = findFirst(item, ["description"])
    const excerpt = descEl ? summarize(stripTags(descEl.textContent || "")) : ""
    let image = ""
    for (const tag of ["media:content", "media:thumbnail"]) {
      const media = item.getElementsByTagName(tag)
      if (media.length > 0) {
        const candidate = media[0].getAttribute("url") || ""
        if (candidate) {
          image = candidate
          break
        }
      }
    }
    if (!image) {
      const enclosure = item.getElementsByTagName("enclosure")
      if (enclosure.length > 0 && /^image\//i.test(enclosure[0].getAttribute("type") || "")) {
        image = enclosure[0].getAttribute("url") || ""
      }
    }
    items.push({
      id: `${prefix}:${url || index}`,
      title,
      url,
      excerpt,
      image: image || undefined
    })
  })
  return items
}

const fetchHackerNews = async (): Promise<NewsItem[]> => {
  const res = await axios.get("https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=20", {
    headers: {Accept: "application/json"}
  })
  const list = res.data && Array.isArray(res.data.hits) ? res.data.hits : []
  return list.map((item: any, index: number) => {
    const id = String(item.objectID || item.story_id || index)
    const points = Number(item.points)
    const comments = Number(item.num_comments)
    return {
      id: `hn:${id}`,
      title: item.title || "",
      url: item.url || `https://news.ycombinator.com/item?id=${id}`,
      excerpt: [
        isFinite(comments) ? `${comments} comments` : "",
        item.author ? `by ${item.author}` : ""
      ].filter(Boolean).join(" · "),
      heat: isFinite(points) && points > 0 ? `${points} points` : undefined
    }
  }).filter((item: NewsItem) => item.title)
}

const fetchLobsters = async (): Promise<NewsItem[]> => {
  const res = await axios.get("https://lobste.rs/hottest.json", {
    headers: {Accept: "application/json"}
  })
  const list = Array.isArray(res.data) ? res.data : []
  return list.slice(0, 20).map((item: any, index: number) => {
    const id = String(item.short_id || index)
    const score = Number(item.score)
    const comments = Number(item.comment_count)
    return {
      id: `lobsters:${id}`,
      title: item.title || "",
      url: item.url || `https://lobste.rs/s/${id}`,
      excerpt: isFinite(comments) ? `${comments} comments` : "",
      heat: isFinite(score) && score > 0 ? `${score} points` : undefined
    }
  }).filter((item: NewsItem) => item.title)
}

const fetchProductHunt = async (): Promise<NewsItem[]> => {
  const res = await axios.get("https://www.producthunt.com/feed", {
    responseType: "text",
    headers: {Accept: "application/atom+xml, application/xml, text/xml, */*"}
  })
  return parseAtomFeed(typeof res.data === "string" ? res.data : "", "producthunt", 15)
}

const fetchTechCrunch = async (): Promise<NewsItem[]> => {
  const res = await axios.get("https://techcrunch.com/feed/", {
    responseType: "text",
    headers: {Accept: "application/rss+xml, application/xml, text/xml, */*"}
  })
  return parseRssFeed(typeof res.data === "string" ? res.data : "", "techcrunch", 15)
}

const fetchTheVerge = async (): Promise<NewsItem[]> => {
  const res = await axios.get("https://www.theverge.com/rss/index.xml", {
    responseType: "text",
    headers: {Accept: "application/atom+xml, application/xml, text/xml, */*"}
  })
  return parseAtomFeed(typeof res.data === "string" ? res.data : "", "theverge", 15)
}

export const NEWS_FETCHERS: Record<NewsSourceKey, () => Promise<NewsItem[]>> = {
  zhihu: fetchZhihu,
  toutiao: fetchToutiao,
  bilibili: fetchBilibili,
  github: fetchGithub,
  weibo: fetchWeibo,
  baidu: fetchBaidu,
  ithome: fetchIthome,
  sspai: fetchSspai,
  hn: fetchHackerNews,
  producthunt: fetchProductHunt,
  lobsters: fetchLobsters,
  techcrunch: fetchTechCrunch,
  theverge: fetchTheVerge
}

export const readNewsCache = (key: NewsSourceKey): NewsCache | null => {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key)
    if (!raw) {
      return null
    }
    const parsed = JSON.parse(raw)
    if (!parsed || !parsed.ts || !Array.isArray(parsed.items)) {
      return null
    }
    return parsed
  } catch (e) {
    return null
  }
}

export const writeNewsCache = (key: NewsSourceKey, items: NewsItem[]) => {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ts: Date.now(), items}))
  } catch (e) {
    // 缓存失败不影响展示
  }
}

export const isNewsCacheFresh = (cache: NewsCache) => Date.now() - cache.ts < CACHE_TTL
