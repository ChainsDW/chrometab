<template>
  <Modal v-model:open="visible" title="设置" :footer="null" width="660px">
    <div class="settings-body">
      <div class="settings-tabs">
        <button
            v-for="tab in TABS"
            :key="tab.key"
            class="settings-tab"
            :class="{active: activeTab === tab.key}"
            @click="activeTab = tab.key"
        >{{ tab.label }}</button>
      </div>

      <div v-if="activeTab === 'layout'" class="settings-panel">
        <div class="settings-row edit-mode-row">
          <span>布局编辑模式（显示拖拽 / 缩放手柄）</span>
          <Switch :checked="layout.editing" @change="(checked) => onEditMode(checked)" />
        </div>
        <div class="settings-hint">
          屏幕网格：{{ GRID_COLS }} 列 × {{ GRID_ROWS }} 行。开启编辑模式后，组件左下角显示移动手柄、右下角显示缩放手柄，可直接拖动；关闭编辑模式后手柄隐藏、不可拖动。也可以在这里直接输入列/行/宽/高微调。
        </div>
        <div class="layout-table">
          <div class="layout-table-head">
            <span>组件</span>
            <span>列(X)</span>
            <span>行(Y)</span>
            <span>宽(W)</span>
            <span>高(H)</span>
          </div>
          <div v-for="item in WIDGETS" :key="item.id" class="layout-table-row">
            <span class="layout-table-label">{{ item.label }}</span>
            <InputNumber size="small" :min="0" :max="GRID_COLS - 1" :value="layout.widgets[item.id].x"
                         @change="(value) => onRectChange(item.id, 'x', value)" />
            <InputNumber size="small" :min="0" :max="GRID_ROWS - 1" :value="layout.widgets[item.id].y"
                         @change="(value) => onRectChange(item.id, 'y', value)" />
            <InputNumber size="small" :min="1" :max="GRID_COLS" :value="layout.widgets[item.id].w"
                         @change="(value) => onRectChange(item.id, 'w', value)" />
            <InputNumber size="small" :min="1" :max="GRID_ROWS" :value="layout.widgets[item.id].h"
                         @change="(value) => onRectChange(item.id, 'h', value)" />
          </div>
        </div>
        <div v-if="layoutError" class="settings-warn">{{ layoutError }}</div>
      </div>

      <div v-if="activeTab === 'widgets'" class="settings-panel">
        <div class="settings-hint">勾选要在页面上显示的组件。</div>
        <div v-for="widget in WIDGETS" :key="widget.id" class="settings-row">
          <span>{{ widget.label }}</span>
          <Switch :checked="layout.visible[widget.id]" @change="(checked) => toggleWidget(widget.id, checked)" />
        </div>
      </div>

      <div v-if="activeTab === 'news'" class="settings-panel">
        <div class="settings-hint">拖动右侧手柄或使用上下按钮调整热榜来源顺序；勾选控制右侧显示哪些来源。</div>
        <div
            v-for="(key, index) in newsSourceOrder"
            :key="key"
            class="news-order-row"
            :class="{dragging: newsDragIndex === index}"
            draggable="true"
            @dragstart="onNewsDragStart(index, $event)"
            @dragover.prevent
            @drop="onNewsDrop(index)"
            @dragend="newsDragIndex = -1"
        >
          <span class="layout-handle">⋮⋮</span>
          <Checkbox :checked="enabledNewsSources.includes(key)" @change="(e) => toggleNewsSource(key, e.target.checked)" />
          <span class="news-order-label">{{ newsSourceName(key) }}</span>
          <Button size="small" :disabled="index === 0" @click="moveNews(index, -1)">上移</Button>
          <Button size="small" :disabled="index === newsSourceOrder.length - 1" @click="moveNews(index, 1)">下移</Button>
        </div>
        <div v-if="enabledNewsSources.length === 0" class="settings-warn">当前没有勾选任何来源，右侧热榜会显示提示文字。</div>
      </div>

      <div v-if="activeTab === 'engines'" class="settings-panel">
        <div class="settings-hint">勾选会在搜索框的引擎下拉中显示；至少保留一个。</div>
        <div v-for="engine in allEngines" :key="engine.id" class="settings-row">
          <span class="engine-name">
            <Avatar v-if="engine.icon" :src="engine.icon" :size="20" />
            <Avatar v-else :size="20" :style="{backgroundColor: engine.color || '#1677ff', fontSize: '11px'}">{{ engine.letter || engine.name[0] }}</Avatar>
            <span>{{ engine.name }}</span>
            <span v-if="!engine.builtin" class="engine-tag">自定义</span>
          </span>
          <span class="engine-actions">
            <Button v-if="!engine.builtin" type="text" size="small" danger @click="removeCustomEngine(engine.id)">删除</Button>
            <Checkbox :checked="enabledEngineIds.includes(engine.id)" @change="(e) => onToggleEngine(engine.id, e.target.checked)" />
          </span>
        </div>
        <div v-if="engineToggleError" class="settings-warn">{{ engineToggleError }}</div>
        <div class="settings-row engine-default">
          <span>当前引擎</span>
          <Select :value="currentEngineId" size="small" style="width: 180px" @change="onSelectEngine">
            <SelectOption v-for="engine in allEngines" :key="engine.id" :value="engine.id">{{ engine.name }}</SelectOption>
          </Select>
        </div>
        <div class="custom-engine">
          <div class="group-title">添加自定义引擎</div>
          <div class="custom-engine-form">
            <Input v-model:value="customName" placeholder="名称（如：知乎搜索）" style="width: 150px" />
            <Input v-model:value="customUrl" placeholder="搜索地址，如 https://example.com/search?q={q}" style="flex: 1" />
            <Button type="primary" @click="addEngine">添加</Button>
          </div>
          <div class="settings-hint">地址里的 {q} 或 %s 会被替换为搜索关键词。</div>
          <div v-if="customEngineError" class="settings-warn">{{ customEngineError }}</div>
        </div>
      </div>

      <div class="settings-footer">
        <a class="feedback-link" href="mailto:wuyidi1992@gmail.com?subject=Suk%20Tab%20需求与反馈">需求与反馈：wuyidi1992@gmail.com</a>
        <Button size="small" @click="resetAll">恢复默认设置</Button>
      </div>
    </div>
  </Modal>
</template>

<script lang="ts" setup>
import {computed, ref} from "vue"
import {Avatar, Button, Checkbox, Input, InputNumber, Modal, Select, SelectOption, Switch} from "ant-design-vue"
import {NEWS_SOURCES, type NewsSourceKey} from "@/composables/news"
import {
  GRID_COLS,
  GRID_ROWS,
  WIDGETS,
  useLayoutSettings,
  useNewsSettings,
  useSearchSettings,
  type WidgetId,
  type WidgetRect
} from "@/composables/settings"

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{(e: "update:open", value: boolean): void}>()

const visible = computed({
  get: () => props.open,
  set: (value: boolean) => emit("update:open", value)
})

const {layout, toggleWidget, setWidgetRect, setEditing, resetLayout} = useLayoutSettings()
const {
  enabledNewsSources,
  newsSourceOrder,
  toggleNewsSource,
  moveNewsSource,
  resetNewsSources
} = useNewsSettings()
const {
  allEngines,
  enabledEngineIds,
  currentEngineId,
  toggleEngine,
  addCustomEngine,
  removeCustomEngine,
  setCurrentEngine,
  resetSearchSettings
} = useSearchSettings()

const TABS = [
  {key: "layout", label: "布局"},
  {key: "widgets", label: "组件"},
  {key: "news", label: "新闻来源"},
  {key: "engines", label: "搜索引擎"}
]

const activeTab = ref("layout")
const layoutError = ref("")
const newsDragIndex = ref(-1)

const onEditMode = (checked: boolean) => {
  setEditing(!!checked)
}

const onRectChange = (id: WidgetId, field: keyof WidgetRect, value: any) => {
  if (value === null || value === undefined) {
    return
  }
  const current = layout.value.widgets[id]
  const next: WidgetRect = {...current, [field]: Number(value)}
  const ok = setWidgetRect(id, next)
  layoutError.value = ok ? "" : "该位置与其他组件重叠，或超出网格范围"
}

const newsSourceName = (key: NewsSourceKey) => {
  const item = NEWS_SOURCES.find(source => source.key === key)
  return item ? item.name : key
}

const moveNews = (index: number, delta: number) => {
  moveNewsSource(index, index + delta)
}

const onNewsDragStart = (index: number, event: DragEvent) => {
  newsDragIndex.value = index
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move"
    event.dataTransfer.setData("text/plain", String(index))
  }
}

const onNewsDrop = (index: number) => {
  if (newsDragIndex.value === -1 || newsDragIndex.value === index) {
    newsDragIndex.value = -1
    return
  }
  moveNewsSource(newsDragIndex.value, index)
  newsDragIndex.value = -1
}

const customName = ref("")
const customUrl = ref("")
const customEngineError = ref("")
const engineToggleError = ref("")

const addEngine = () => {
  const error = addCustomEngine(customName.value, customUrl.value)
  customEngineError.value = error
  if (!error) {
    customName.value = ""
    customUrl.value = ""
  }
}

const onToggleEngine = (id: string, checked: boolean) => {
  const ok = toggleEngine(id, checked)
  engineToggleError.value = ok ? "" : "至少保留一个启用的搜索引擎"
}

const onSelectEngine = (value: any) => {
  engineToggleError.value = ""
  setCurrentEngine(String(value))
}

const resetAll = () => {
  resetLayout()
  resetNewsSources()
  resetSearchSettings()
  layoutError.value = ""
  customEngineError.value = ""
  engineToggleError.value = ""
}
</script>

<style scoped>
.settings-tabs{
  display: flex;
  gap: 8px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}
.settings-tab{
  cursor: pointer;
  border: none;
  background: #f5f5f5;
  color: #333;
  border-radius: 6px;
  padding: 6px 14px;
  font-size: 13px;
}
.settings-tab.active{
  background: #1677ff;
  color: #fff;
}
.settings-hint{
  color: #999;
  font-size: 12px;
  margin-bottom: 10px;
  line-height: 1.6;
}
.settings-row{
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 4px;
  border-bottom: 1px solid #f0f0f0;
  font-size: 13px;
}
.edit-mode-row{
  border-bottom: none;
  padding-bottom: 4px;
}
.layout-table{
  font-size: 12px;
}
.layout-table-head, .layout-table-row{
  display: grid;
  grid-template-columns: minmax(90px, 1fr) 78px 78px 78px 78px;
  align-items: center;
  gap: 8px;
}
.layout-table-head{
  color: #888;
  padding: 4px 2px 6px;
}
.layout-table-row{
  padding: 5px 2px;
  border-top: 1px solid #f0f0f0;
}
.layout-table-label{
  font-size: 13px;
}
.layout-table-row :deep(.ant-input-number){
  width: 100%;
}
.news-order-row{
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  margin-top: 6px;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
  background: #fafafa;
  cursor: grab;
  font-size: 13px;
}
.news-order-row.dragging{
  opacity: .6;
  border-style: dashed;
}
.layout-handle{
  color: #bbb;
  user-select: none;
}
.news-order-label{
  flex: 1;
}
.group-title{
  font-size: 12px;
  color: #888;
  margin: 10px 0 4px;
}
.engine-name{
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.engine-tag{
  font-size: 11px;
  color: #1677ff;
  border: 1px solid #91caff;
  border-radius: 4px;
  padding: 0 4px;
}
.engine-actions{
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}
.engine-default{
  border-bottom: none;
}
.custom-engine{
  margin-top: 14px;
  padding-top: 6px;
  border-top: 1px solid #f0f0f0;
}
.custom-engine-form{
  display: flex;
  gap: 8px;
  align-items: center;
}
.settings-warn{
  color: #ff4d4f;
  font-size: 12px;
  padding: 6px 0;
}
.settings-footer{
  margin-top: 16px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.feedback-link{
  font-size: 12px;
  color: #888;
  text-decoration: none;
}
.feedback-link:hover{
  color: #1677ff;
  text-decoration: underline;
}
</style>
