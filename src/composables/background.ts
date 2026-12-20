import {computed, onUnmounted, ref} from "vue"

export interface BackgroundVideo {
  id: string
  name: string
  url: string
  builtin: boolean
  size?: number
}

const DB_NAME = "suk-tab-backgrounds"
const DB_VERSION = 2
const HANDLE_STORE = "handles"
const LEGACY_VIDEO_STORE = "videos"
const CURRENT_KEY = "SUK_TAB_BACKGROUND_CURRENT"
const VIDEO_RE = /\.(mp4|webm|ogg|mov|m4v)$/i

// 构建时打包进 src/assets 的 mp4（体积大，默认被 .gitignore 排除）
const builtinContext = require.context("../assets", false, /\.mp4$/)

const builtinVideos = (): BackgroundVideo[] =>
  builtinContext.keys().sort().map((key: string) => ({
    id: `builtin:${key}`,
    name: (key.split("/").pop() || key).replace(/\.mp4$/i, ""),
    url: builtinContext(key) as string,
    builtin: true
  }))

const openDb = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open(DB_NAME, DB_VERSION)
  request.onupgradeneeded = () => {
    const db = request.result
    // v1 会把视频 Blob 复制进 IndexedDB；v2 改为只存文件夹句柄，直接读本地文件。
    // 升级时删掉旧的 Blob 副本，释放空间。
    if (db.objectStoreNames.contains(LEGACY_VIDEO_STORE)) {
      db.deleteObjectStore(LEGACY_VIDEO_STORE)
    }
    if (!db.objectStoreNames.contains(HANDLE_STORE)) {
      db.createObjectStore(HANDLE_STORE)
    }
  }
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error || new Error("无法打开本地数据库"))
})

const dbOperation = <T = any>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
  openDb().then(db => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(HANDLE_STORE, mode)
    let result: T
    const request = run(tx.objectStore(HANDLE_STORE))
    request.onsuccess = () => {
      result = request.result
    }
    request.onerror = () => reject(request.error || new Error("本地存储操作失败"))
    tx.oncomplete = () => {
      db.close()
      resolve(result)
    }
    tx.onerror = () => {
      db.close()
      reject(tx.error || new Error("本地存储操作失败"))
    }
  }))

const readHandle = () => dbOperation<any>("readonly", store => store.get("directory"))
const writeHandle = (handle: any) => dbOperation("readwrite", store => store.put(handle, "directory"))
const removeHandle = () => dbOperation("readwrite", store => store.delete("directory"))

const queryPermission = async (handle: any): Promise<PermissionState | "unknown"> => {
  if (handle && typeof handle.queryPermission === "function") {
    try {
      return await handle.queryPermission({mode: "read"})
    } catch (e) {
      return "prompt"
    }
  }
  // 某些实现没暴露权限接口时，按已授权处理
  return "granted"
}

const requestPermission = async (handle: any): Promise<PermissionState | "unknown"> => {
  if (handle && typeof handle.requestPermission === "function") {
    try {
      return await handle.requestPermission({mode: "read"})
    } catch (e) {
      return "denied"
    }
  }
  return "granted"
}

// 只读取目录元数据并创建 File 引用（不复制文件内容），播放时由浏览器从磁盘流式读取
const scanHandle = async (handle: any): Promise<BackgroundVideo[]> => {
  const found: BackgroundVideo[] = []
  if (!handle || typeof handle.entries !== "function") {
    return found
  }
  for await (const [, entry] of handle.entries()) {
    if (!entry || entry.kind !== "file" || !VIDEO_RE.test(entry.name)) {
      continue
    }
    try {
      const file = await entry.getFile()
      if (!file || file.size === 0) {
        continue
      }
      found.push({
        id: `folder:${entry.name}`,
        name: entry.name,
        url: URL.createObjectURL(file),
        size: file.size,
        builtin: false
      })
    } catch (e) {
      console.warn("读取本地视频失败", entry.name, e)
    }
  }
  found.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"))
  return found
}

export const useBackground = () => {
  const videos = ref<BackgroundVideo[]>(builtinVideos())
  const currentId = ref(localStorage.getItem(CURRENT_KEY) || "")
  const loading = ref(true)
  const scanning = ref(false)
  const error = ref("")
  const folderName = ref("")
  const permission = ref<PermissionState | "unknown">("unknown")

  let folderHandle: any = null
  let folderUrls: string[] = []

  const current = computed(() => videos.value.find(video => video.id === currentId.value) || videos.value[0])

  const select = (id: string) => {
    currentId.value = id
    if (id) {
      localStorage.setItem(CURRENT_KEY, id)
    } else {
      localStorage.removeItem(CURRENT_KEY)
    }
  }

  const next = () => {
    if (videos.value.length < 2) {
      return
    }
    const index = videos.value.findIndex(video => video.id === current.value?.id)
    select(videos.value[(index + 1) % videos.value.length].id)
  }

  const setFolderVideos = (found: BackgroundVideo[]) => {
    folderUrls.forEach(url => URL.revokeObjectURL(url))
    folderUrls = found.map(video => video.url)
    videos.value = [...builtinVideos(), ...found]
    if (!videos.value.some(video => video.id === currentId.value)) {
      select(videos.value[0]?.id || "")
    }
  }

  const scanFolder = async () => {
    if (!folderHandle) {
      return
    }
    scanning.value = true
    error.value = ""
    try {
      const found = await scanHandle(folderHandle)
      setFolderVideos(found)
      if (found.length === 0) {
        error.value = "文件夹里没有找到视频文件（支持 mp4/webm/mov 等）"
      }
    } catch (e) {
      console.error("扫描文件夹失败", e)
      error.value = "扫描文件夹失败，请重新授权或更换文件夹"
    } finally {
      scanning.value = false
    }
  }

  const chooseFolder = async () => {
    const picker = (window as any).showDirectoryPicker
    if (typeof picker !== "function") {
      error.value = "当前浏览器不支持文件夹选择"
      return
    }
    error.value = ""
    try {
      const handle = await picker({id: "suk-tab-backgrounds", mode: "read"})
      folderHandle = handle
      folderName.value = handle.name || ""
      permission.value = await queryPermission(handle)
      if (permission.value !== "granted") {
        permission.value = await requestPermission(handle)
      }
      try {
        // 句柄本身很小，存进 IndexedDB，下次打开新标签页不用重新选择
        await writeHandle(handle)
      } catch (e) {
        console.warn("保存文件夹句柄失败，本次会话内仍可使用", e)
      }
      if (permission.value === "granted") {
        await scanFolder()
      } else {
        error.value = "未获得文件夹读取权限"
      }
    } catch (e: any) {
      if (e && e.name === "AbortError") {
        return
      }
      console.error("选择文件夹失败", e)
      error.value = "选择文件夹失败"
    }
  }

  const authorize = async () => {
    if (!folderHandle) {
      error.value = "请先选择文件夹"
      return
    }
    error.value = ""
    permission.value = await requestPermission(folderHandle)
    if (permission.value === "granted") {
      await scanFolder()
    } else {
      error.value = "未获得文件夹读取权限"
    }
  }

  const refresh = async () => {
    if (!folderHandle) {
      error.value = "请先选择文件夹"
      return
    }
    permission.value = await queryPermission(folderHandle)
    if (permission.value !== "granted") {
      error.value = "需要先授权访问文件夹"
      return
    }
    await scanFolder()
  }

  const clearFolder = async () => {
    folderHandle = null
    folderName.value = ""
    permission.value = "unknown"
    error.value = ""
    try {
      await removeHandle()
    } catch (e) {
      console.warn("清除文件夹句柄失败", e)
    }
    setFolderVideos([])
  }

  const init = async () => {
    try {
      const handle = await readHandle()
      if (handle && typeof handle.entries === "function") {
        folderHandle = handle
        folderName.value = handle.name || ""
        permission.value = await queryPermission(handle)
        if (permission.value === "granted") {
          const found = await scanHandle(handle)
          setFolderVideos(found)
        }
      } else if (handle) {
        // 句柄已失效（如浏览器版本变化），清掉让用户重新选择
        await removeHandle()
      }
    } catch (e) {
      console.error("恢复背景文件夹失败", e)
    } finally {
      loading.value = false
      if (!videos.value.some(video => video.id === currentId.value)) {
        select(videos.value[0]?.id || "")
      }
    }
  }
  init()

  onUnmounted(() => {
    folderUrls.forEach(url => URL.revokeObjectURL(url))
  })

  return {
    videos,
    current,
    currentId,
    loading,
    scanning,
    error,
    folderName,
    permission,
    select,
    next,
    chooseFolder,
    authorize,
    refresh,
    clearFolder
  }
}
