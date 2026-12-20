<template>
  <div class="bookmarks">
        <Space direction="vertical" :size="15">
          <Menu v-if="bookmarks.length > 0" v-model:selectedKeys="activeBookMark" mode="horizontal" :items="bookmarks"></Menu>
          <div v-else class="bookmarks-status">{{ bookmarksLoading ? '书签加载中…' : (bookmarksError || '暂无书签') }}</div>
          <Space :size="40" wrap v-if="sites.length > 0">
            <div v-for="site in sites" style="cursor: pointer">
              <Space direction="vertical" v-if="site.url" @click="open(site.url)">
                <!-- 有图标时用图标（背景透明）；图标加载失败时回退到首字母 -->
                <Avatar v-contextmenu:contextmenu @contextmenu="() => handleContextMenu(site.id)" shape="square" :size="50" :src="iconUrl(site)" :style="{ backgroundColor: iconUrl(site) ? 'transparent' : '#90caf9' }" :load-error="() => handleIconError(site)">{{
                    (site.title || '?')[0]
                  }}
                </Avatar>
                <div class="double-line" style="width: 50px; color: white; text-align: center">{{ site.title }}</div>
              </Space>
            </div>
          </Space>
        </Space>
    <Contextmenu ref="contextmenu">
      <ContextmenuItem @click="replaceShow=true">替换图标</ContextmenuItem>
    </Contextmenu>
    <Modal v-model:open="replaceShow" title="替换图标" @ok="replaceIcon">
      <Input v-model:value="currentIconUrl"></Input>
    </Modal>
  </div>
</template>

<script lang="ts" setup>
import {ref, computed} from "vue"
import { directive, Contextmenu, ContextmenuItem } from "v-contextmenu"
import "v-contextmenu/dist/themes/default.css"
import { Avatar, Input, Menu, Modal, Space } from "ant-design-vue"

const activeBookMark = ref<string[]>([])
const bookmarks = ref<any[]>([])
const bookmarksLoading = ref(true)
const bookmarksError = ref("")

const LEGACY_THIRD_PARTY_ICONS = ["google.com/s2/favicons", "t3.gstatic.com", "favicon.im/", "favicon.cccyun.cc/"]
const IconMap = ref<Record<string, string>>({})
let _iconMap =  localStorage.getItem("SUK_TAB_ICON_MAP")
if (_iconMap){
  try {
    // 丢弃旧版本缓存的第三方 favicon 服务地址，改用浏览器本地缓存
    const stored = JSON.parse(_iconMap)
    IconMap.value = Object.fromEntries(Object.entries(stored).filter(([, url]) => {
      return typeof url === "string" && !LEGACY_THIRD_PARTY_ICONS.some(host => url.includes(host))
    }))
  }catch (e){
    IconMap.value = {}
  }
}

// 图标加载失败（比如站点拦截或服务不可用）时，回退到首字母并避免重复尝试
const failedIconIds = ref<string[]>([])
const iconUrl = (site: any) => {
  const url = IconMap.value[site.id]
  if (!url || failedIconIds.value.indexOf(site.id) > -1) {
    return undefined
  }
  return url
}
const handleIconError = (site: any) => {
  if (failedIconIds.value.indexOf(site.id) === -1) {
    failedIconIds.value = failedIconIds.value.concat(site.id)
  }
  return true
}

// 用 getTree() 从书签树根节点读取，避免依赖固定的节点 id（如书签栏"1"），
// 否则部分 Chrome 版本会抛出 "Can't find bookmark for id" 导致书签区空白。
const loadBookmarks = async () => {
  const hasBookmarksApi = typeof chrome !== "undefined" && !!chrome.bookmarks && typeof chrome.bookmarks.getTree === "function"
  if (!hasBookmarksApi) {
    bookmarksError.value = "未获得书签权限"
    bookmarksLoading.value = false
    return
  }
  try {
    const tree = await chrome.bookmarks.getTree()
    const root = tree && tree.length > 0 ? tree[0] : null
    // root.children 是「书签栏 / 其他书签 / 移动设备书签」等固定根，
    // 真正的分组是它们的下一层文件夹（如 运维、k8s、前端），站点再往下一层。
    const roots = root && root.children ? root.children : []
    const marks = []
    const collect = (sites: any[]) => {
      for (const site of sites) {
        if (IconMap.value.hasOwnProperty(site.id)) {
          continue
        }
        getIconUrl(site.url).then(url => {
          IconMap.value[site.id] = url
          localStorage.setItem("SUK_TAB_ICON_MAP", JSON.stringify(IconMap.value))
        }).catch(err => {
          console.log(err)
        })
      }
      return sites
    }
    for (const permanent of roots) {
      const children = permanent.children || []
      const loose = []
      for (const folder of children) {
        // 直接放在书签栏上的书签，单独归到以书签栏命名的分组里
        if (folder.url) {
          loose.push(folder)
          continue
        }
        if (!folder.children) {
          continue
        }
        marks.push({
          "key": folder.id,
          "label": folder.title,
          "title": folder.title,
          "sites": collect(folder.children.filter((site: any) => !!site.url))
        })
      }
      if (loose.length > 0) {
        marks.push({
          "key": permanent.id,
          "label": permanent.title,
          "title": permanent.title,
          "sites": collect(loose)
        })
      }
    }
    bookmarks.value = marks
    const first = marks.find(mark => mark.sites.length > 0) || marks[0]
    activeBookMark.value = first ? [first.key] : []
  } catch (err) {
    console.error("读取书签失败", err)
    bookmarksError.value = "书签读取失败"
  } finally {
    bookmarksLoading.value = false
  }
}
loadBookmarks()

const sites = computed(() => {
  if (!activeBookMark.value || activeBookMark.value.length === 0) {
    return []
  }
  const mark = bookmarks.value.find(item => item.key === activeBookMark.value[0])
  return mark && mark.sites ? mark.sites : []
})

const open = (url) => {
  window.location.href = url
}

// 站点图标优先用 Chrome 本地 favicon 缓存（不上传书签数据到第三方服务），
// 取不到时再回退到站点自己的 /favicon.ico
const localFaviconUrl = (siteUrl: string) => {
  if (typeof chrome === "undefined" || !chrome.runtime || !chrome.runtime.getURL) {
    return ""
  }
  const url = new URL(chrome.runtime.getURL("/_favicon/"))
  url.searchParams.set("pageUrl", siteUrl)
  url.searchParams.set("size", "64")
  return url.toString()
}

const iconCandidates = (siteUrl: string) => {
  let parsed: URL
  try {
    parsed = new URL(siteUrl)
  } catch (e) {
    return []
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return []
  }
  const candidates: string[] = []
  const local = localFaviconUrl(siteUrl)
  if (local) {
    candidates.push(local)
  }
  candidates.push(`${parsed.origin}/favicon.ico`)
  return candidates
}

const loadIconImage = (url: string) => {
  return new Promise<string>((resolve, reject) => {
    const img = new Image()
    img.referrerPolicy = "no-referrer"
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(url)
      } else {
        reject(new Error("网站 icon 为空"))
      }
    }
    img.onerror = () => {
      reject(new Error("网站 icon 加载失败"))
    }
    img.src = url
  })
}

const getIconUrl = async (siteUrl: string) => {
  for (const candidate of iconCandidates(siteUrl)) {
    try {
      return await loadIconImage(candidate)
    } catch (e) {
      // 尝试下一个来源
    }
  }
  throw new Error("无法获取网站 icon 地址")
}

const  vContextmenu = directive
const replaceShow = ref(false)
const currentSiteId = ref()
const currentIconUrl = ref()
const replaceIcon = () => {
  console.log(currentIconUrl.value)
  IconMap.value[currentSiteId.value] = currentIconUrl.value
  console.log(IconMap.value)
  localStorage.setItem("SUK_TAB_ICON_MAP", JSON.stringify(IconMap.value))
  replaceShow.value = false
}
const handleContextMenu = (id) => {
  currentSiteId.value = id
  currentIconUrl.value = IconMap.value[currentSiteId.value]
}
</script>

<style>
.bookmarks{
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  overflow-y: auto;
}
.ant-menu-root {
  background: none !important;
  line-height: 20px !important;
}
:where(.css-kqecok).ant-menu-light {
  background-color: rgba(0, 0, 0, 0) !important;
}
:where(.css-kqecok).ant-menu-horizontal {
  line-height: 20px !important;
}
.ant-menu-submenu-title {
  line-height: 20px !important;
}
.ant-menu-item-selected {
  color: black !important;
  background-color: rgba(255, 255, 255, 0.9) !important;
  border-radius: 7px !important;
  margin-right: 10px !important;
  overflow: hidden;
}
.ant-menu-item {
  color: white;
  background-color: rgba(0, 0, 0, 0.2);
  backdrop-filter: blur(5px);
  border-radius: 7px !important;
  margin-right: 10px !important;
  overflow: hidden;
}
.ant-menu-item:hover{
  background-color: rgba(255, 255, 255, 0.7) !important
}
.double-line {
  word-break: break-all;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
}
.bookmarks-status {
  color: rgba(255, 255, 255, 0.75);
  font-size: 13px;
  padding: 4px 0;
}
</style>
