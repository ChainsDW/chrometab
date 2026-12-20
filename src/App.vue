<template>
  <div class="wallpaper">
    <div class="wallpaper-fallback"></div>
    <video
        v-if="currentVideo && !videoError"
        :key="currentVideo.id"
        :src="currentVideo.url"
        style="width: 100%;height: 100%;object-fit: cover;position: absolute;top: 0;left: 0;"
        autoplay loop muted playsinline
        @error="videoError = true"
        @loadeddata="videoError = false"
    ></video>
    <Layout style="background-color: rgba(0,0,0,0)">
      <LayoutHeader :style="headerStyle"></LayoutHeader>
      <LayoutContent>
        <div v-if="layout.editing" class="edit-mode-tip">布局编辑中：拖动组件左下角移动，右下角调整大小</div>
        <div class="grid-wrap" v-if="anyVisible">
          <div class="grid-stage" ref="gridStage" :class="{'is-dragging': dragState.id !== null, 'is-editing': layout.editing}">
            <div
                v-for="item in WIDGETS"
                :key="item.id"
                v-show="layout.visible[item.id]"
                class="grid-widget"
                :data-widget="item.id"
                :class="{dragging: dragState.id === item.id}"
                :style="gridStyle(item.id)"
            >
              <div class="widget-content">
                <component :is="widgetComponents[item.id]" />
              </div>
              <div
                  v-if="layout.editing"
                  class="widget-handle drag-handle"
                  title="拖动移动"
                  @pointerdown.stop="startInteraction(item.id, $event, 'move')"
              >
                <HolderOutlined />
              </div>
              <div
                  v-if="layout.editing"
                  class="widget-handle resize-handle"
                  title="拖动调整大小"
                  @pointerdown.stop="startInteraction(item.id, $event, 'resize')"
              ></div>
            </div>
          </div>
        </div>
        <div v-else class="all-hidden">
          所有组件都已隐藏，可在右侧「设置」中重新打开
        </div>
      </LayoutContent>
    </Layout>
    <div class="glass setting-right">
      <div></div>
      <div class="setting-actions">
        <Button v-if="folderName && permission !== 'granted'" size="small" ghost title="授权背景文件夹" @click="authorizeFolder">
          <template #icon>
            <FolderOpenOutlined />
          </template>
        </Button>
        <Button v-if="videos.length > 1" size="small" ghost title="切换背景" @click="nextBackground">
          <template #icon>
            <DeliveredProcedureOutlined />
          </template>
        </Button>
        <Button size="small" ghost title="设置" @click="settingsPanel = true">
          <template #icon>
            <SlidersOutlined />
          </template>
        </Button>
        <Button size="small" ghost title="背景管理" @click="backgroundPanel = true">
          <template #icon>
            <SettingOutlined />
          </template>
        </Button>
      </div>
    </div>

    <Modal v-model:open="backgroundPanel" title="背景视频" :footer="null" width="520px">
      <div class="background-folder">
        <div class="background-folder-line">
          <span class="background-folder-name">{{ folderName ? `文件夹：${folderName}` : '未选择本地文件夹' }}</span>
          <span v-if="folderName && permission !== 'granted'" class="background-tag warn">待授权</span>
        </div>
        <div class="background-folder-actions">
          <Button size="small" @click="chooseFolder">{{ folderName ? '更换文件夹' : '选择文件夹' }}</Button>
          <Button size="small" :loading="scanning" :disabled="!folderName" @click="refreshFolder">刷新</Button>
          <Button v-if="folderName && permission !== 'granted'" size="small" type="primary" @click="authorizeFolder">授权访问</Button>
          <Button v-if="folderName" size="small" danger @click="clearFolder">取消</Button>
        </div>
        <div class="background-tip">直接读取本地文件，不会复制到浏览器存储；添加或删除文件后点「刷新」重新扫描。</div>
      </div>
      <div class="background-list">
        <div
            v-for="video in videos"
            :key="video.id"
            class="background-item"
            :class="{active: video.id === currentId}"
        >
          <div class="background-item-name" @click="selectBackground(video.id)">
            <span class="background-item-text">{{ video.name }}</span>
            <span class="background-tag">{{ video.builtin ? '内置' : '本地' }}</span>
            <span v-if="video.id === currentId" class="background-tag active">使用中</span>
            <span v-if="video.size" class="background-size">{{ formatSize(video.size) }}</span>
          </div>
        </div>
        <div v-if="videos.length === 0 && !loading" class="background-empty">
          还没有可用的背景视频。选择一个存放 mp4 的文件夹，然后点「刷新」。
        </div>
      </div>
      <div v-if="backgroundError" class="background-error">{{ backgroundError }}</div>
    </Modal>
    <SettingsPanel v-model:open="settingsPanel" />
  </div>
</template>

<script lang="ts">
import {computed, defineComponent, onBeforeUnmount, ref, watch} from 'vue';
import type {CSSProperties} from 'vue';
import Clock from './components/clock.vue';
import Cloud from './components/cloud.vue';
import Quote from './components/quote.vue';
import Stocks from './components/stocks.vue';
import Note from './components/note.vue';
import SearchWidget from './components/search.vue';
import BookmarksWidget from './components/bookmarks.vue';
import Right from './components/right.vue';
import SettingsPanel from './components/SettingsPanel.vue';
import {Layout, LayoutHeader, LayoutContent, Button, Modal} from "ant-design-vue"
import {DeliveredProcedureOutlined, FolderOpenOutlined, HolderOutlined, SettingOutlined, SlidersOutlined} from "@ant-design/icons-vue"
import {useBackground} from "./composables/background"
import {GRID_COLS, GRID_ROWS, WIDGETS, useLayoutSettings, type LayoutSettings, type WidgetId, type WidgetRect} from "./composables/settings"

interface InteractionState {
  id: WidgetId | null
  mode: "move" | "resize" | null
  startX: number
  startY: number
  startRect: WidgetRect | null
  cellW: number
  cellH: number
  gapX: number
  gapY: number
  snapshot: LayoutSettings | null
}

const emptyInteraction = (): InteractionState => ({
  id: null,
  mode: null,
  startX: 0,
  startY: 0,
  startRect: null,
  cellW: 0,
  cellH: 0,
  gapX: 0,
  gapY: 0,
  snapshot: null
})

export default defineComponent({
  name: 'App',
  components: {
    Layout,
    LayoutHeader,
    LayoutContent,
    Button,
    Modal,
    SettingsPanel,
    DeliveredProcedureOutlined,
    FolderOpenOutlined,
    HolderOutlined,
    SettingOutlined,
    SlidersOutlined
  },
  setup() {
    const {
      videos,
      current,
      currentId,
      loading,
      scanning,
      error: backgroundError,
      folderName,
      permission,
      select,
      next,
      chooseFolder,
      authorize,
      refresh,
      clearFolder
    } = useBackground()
    const {layout, previewWidgetRect, resolveLayout} = useLayoutSettings()
    const backgroundPanel = ref(false)
    const settingsPanel = ref(false)
    const videoError = ref(false)
    const gridStage = ref<HTMLElement | null>(null)
    const dragState = ref<InteractionState>(emptyInteraction())

    const widgetComponents = {
      clock: Clock,
      weather: Cloud,
      quote: Quote,
      stocks: Stocks,
      notes: Note,
      search: SearchWidget,
      bookmarks: BookmarksWidget,
      news: Right
    }

    const anyVisible = computed(() => WIDGETS.some(item => layout.value.visible[item.id]))

    const gridStyle = (id: WidgetId): CSSProperties => {
      const rect = layout.value.widgets[id]
      return {
        gridColumn: `${rect.x + 1} / span ${rect.w}`,
        gridRow: `${rect.y + 1} / span ${rect.h}`
      }
    }

    const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

    const onPointerMove = (event: PointerEvent) => {
      const state = dragState.value
      if (!state.id || !state.startRect || !state.mode) {
        return
      }
      const stepX = state.cellW + state.gapX
      const stepY = state.cellH + state.gapY
      if (stepX <= 0 || stepY <= 0) {
        return
      }
      const dx = Math.round((event.clientX - state.startX) / stepX)
      const dy = Math.round((event.clientY - state.startY) / stepY)
      const start = state.startRect
      if (state.mode === "move") {
        const x = clamp(start.x + dx, 0, GRID_COLS - start.w)
        const y = clamp(start.y + dy, 0, GRID_ROWS - start.h)
        previewWidgetRect(state.id, {...start, x, y})
      } else {
        const w = clamp(start.w + dx, 1, GRID_COLS - start.x)
        const h = clamp(start.h + dy, 1, GRID_ROWS - start.y)
        previewWidgetRect(state.id, {...start, w, h})
      }
    }

    const stopInteraction = () => {
      const state = dragState.value
      if (state.id && state.snapshot) {
        resolveLayout(state.id, state.snapshot)
      }
      dragState.value = emptyInteraction()
      window.removeEventListener("pointermove", onPointerMove)
      window.removeEventListener("pointerup", stopInteraction)
      window.removeEventListener("pointercancel", stopInteraction)
    }

    const startInteraction = (id: WidgetId, event: PointerEvent, mode: "move" | "resize") => {
      const stage = gridStage.value
      if (!stage) {
        return
      }
      const rect = layout.value.widgets[id]
      if (!rect) {
        return
      }
      const stageRect = stage.getBoundingClientRect()
      const computedStyle = window.getComputedStyle(stage)
      const gapX = parseFloat(computedStyle.columnGap || "0") || 0
      const gapY = parseFloat(computedStyle.rowGap || "0") || 0
      const cellW = (stageRect.width - gapX * (GRID_COLS - 1)) / GRID_COLS
      const cellH = (stageRect.height - gapY * (GRID_ROWS - 1)) / GRID_ROWS
      if (cellW <= 0 || cellH <= 0) {
        return
      }
      event.preventDefault()
      dragState.value = {
        id,
        mode,
        startX: event.clientX,
        startY: event.clientY,
        startRect: {...rect},
        cellW,
        cellH,
        gapX,
        gapY,
        snapshot: JSON.parse(JSON.stringify(layout.value)) as LayoutSettings
      }
      window.addEventListener("pointermove", onPointerMove)
      window.addEventListener("pointerup", stopInteraction)
      window.addEventListener("pointercancel", stopInteraction)
    }

    onBeforeUnmount(() => {
      stopInteraction()
    })

    watch(() => current.value?.id, () => {
      videoError.value = false
    })

    const selectBackground = (id: string) => {
      select(id)
    }
    const nextBackground = () => {
      next()
    }
    const refreshFolder = () => {
      refresh()
    }
    const authorizeFolder = () => {
      authorize()
    }
    const formatSize = (size?: number) => {
      if (!size) {
        return ""
      }
      return `${(size / 1024 / 1024).toFixed(1)} MB`
    }

    const headerStyle: CSSProperties = {
      textAlign: 'center',
      color: '#fff',
      height: 64,
      paddingInline: 50,
      lineHeight: '64px',
      backgroundColor: "rgba(0,0,0,0)",
    };
    return {
      headerStyle,
      videos,
      currentVideo: current,
      currentId,
      loading,
      scanning,
      backgroundPanel,
      settingsPanel,
      backgroundError,
      videoError,
      folderName,
      permission,
      selectBackground,
      nextBackground,
      refreshFolder,
      authorizeFolder,
      clearFolder,
      chooseFolder,
      formatSize,
      layout,
      WIDGETS,
      anyVisible,
      gridStyle,
      gridStage,
      dragState,
      startInteraction,
      widgetComponents
    }
  }
});
</script>

<style>
#app {
  position: absolute;
  top:0;
  left:0;
  right: 0;
  bottom: 0;
  /*background-image: url("https://api.yimian.xyz/img?type=moe&size=1920x1080 ");*/
}
.glass{
  color: white;
  overflow: hidden;
  background-color: rgba(0,0,0,0.2);
  backdrop-filter: blur(10px);
  border-radius: 5px;
}
.wallpaper-fallback{
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, #1e3c72 0%, #2a5298 50%, #4b6cb7 100%);
}
.setting-right{
  position: absolute;
  right: 0;
  top: 0;
  bottom: 0;
  width: 40px;
  display: flex;
  justify-content: space-between;
  flex-direction: column;
  z-index: 20;
}
.setting-actions{
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 5px;
}
.grid-wrap{
  height: 100%;
  width: 100%;
  box-sizing: border-box;
  padding: 8px 40px 14px 40px;
}
.grid-stage{
  display: grid;
  grid-template-columns: repeat(24, minmax(0, 1fr));
  grid-template-rows: repeat(18, minmax(0, 1fr));
  gap: 8px;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
}
.grid-stage.is-dragging{
  user-select: none;
}
.grid-widget{
  position: relative;
  min-width: 0;
  min-height: 0;
  display: flex;
}
.grid-widget.dragging{
  z-index: 10;
}
.grid-widget.dragging .widget-content{
  outline: 2px dashed rgba(255, 255, 255, 0.65);
  outline-offset: 2px;
  border-radius: 6px;
}
.widget-content{
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  display: flex;
}
.widget-content > *{
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
}
.widget-handle{
  position: absolute;
  z-index: 12;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  opacity: 1;
  pointer-events: auto;
  touch-action: none;
  user-select: none;
}
.grid-stage.is-editing .grid-widget{
  outline: 1px dashed rgba(255, 255, 255, 0.22);
  outline-offset: 3px;
  border-radius: 6px;
}
.widget-handle:hover{
  background: rgba(22, 119, 255, 0.9);
}
.drag-handle{
  left: 6px;
  bottom: 6px;
  cursor: move;
}
.resize-handle{
  right: 6px;
  bottom: 6px;
  cursor: nwse-resize;
}
.resize-handle::before{
  content: "";
  width: 9px;
  height: 9px;
  border-right: 2px solid #fff;
  border-bottom: 2px solid #fff;
  transform: translate(-1px, -1px);
}
.edit-mode-tip{
  position: fixed;
  top: 70px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 30;
  padding: 4px 12px;
  border-radius: 7px;
  background: rgba(22, 119, 255, 0.85);
  color: #fff;
  font-size: 12px;
  pointer-events: none;
  white-space: nowrap;
}
.all-hidden{
  color: rgba(255, 255, 255, 0.75);
  text-align: center;
  padding-top: 120px;
  font-size: 14px;
}
.background-folder{
  padding: 10px 12px;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
  background: #fafafa;
}
.background-folder-line{
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.background-folder-name{
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.background-folder-actions{
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 10px;
}
.background-list{
  max-height: 300px;
  overflow-y: auto;
  padding-top: 8px;
}
.background-item{
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  border-radius: 8px;
  cursor: pointer;
}
.background-item + .background-item{
  margin-top: 4px;
}
.background-item:hover{
  background: rgba(0, 0, 0, 0.04);
}
.background-item.active{
  background: rgba(22, 119, 255, 0.08);
}
.background-item-name{
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.background-item-text{
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.background-tag{
  flex: none;
  font-size: 11px;
  color: #888;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
  padding: 0 4px;
  line-height: 18px;
}
.background-tag.active{
  color: #1677ff;
  border-color: #91caff;
}
.background-tag.warn{
  color: #d46b08;
  border-color: #ffd591;
}
.background-size{
  flex: none;
  color: #999;
  font-size: 12px;
}
.background-empty{
  color: #999;
  text-align: center;
  padding: 24px 0;
}
.background-error{
  color: #ff4d4f;
  font-size: 12px;
  padding-top: 8px;
}
.background-tip{
  color: #999;
  font-size: 12px;
  padding-top: 8px;
}
.ant-layout-content{
  position: absolute;
  top: 64px;
  bottom: 0;
  left: 0;
  right: 0;
  overflow-y: auto;
}
/*.wallpaper{*/
/*  background-image: url("https://api.yimian.xyz/img?type=wallpaper");*/
/*}*/
</style>
