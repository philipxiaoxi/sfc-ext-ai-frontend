<template>
  <div
    class="file-picker"
    role="dialog"
    aria-label="选择网盘文件"
    @mousedown.prevent
  >
    <div class="file-picker__header d-flex align-center ga-2 px-3 py-2">
      <VBtn
        v-if="pickerDisk !== null"
        icon="mdi-arrow-left"
        size="x-small"
        variant="text"
        title="返回上一级"
        @click="goToParent"
      />
      <VIcon v-else icon="mdi-cloud-search-outline" size="16" color="primary" />
      <div class="file-picker__heading min-w-0 flex-grow-1">
        <div class="file-picker__title text-truncate">{{ pickerTitle }}</div>
        <div class="file-picker__subtitle text-truncate">{{ pickerSubtitle }}</div>
      </div>
      <VBtn
        icon="mdi-close"
        size="x-small"
        variant="text"
        title="关闭（Esc）"
        @click="emit('close')"
      />
    </div>
    <VDivider />
    <div
      ref="pickerListRef"
      class="file-picker__list"
      role="listbox"
      :aria-label="pickerTitle"
    >
      <div v-if="pickerLoading" class="file-picker__status">
        <VProgressCircular :size="16" :width="2" indeterminate />
        <span>正在加载...</span>
      </div>
      <div v-else-if="pickerError" class="file-picker__status file-picker__status--error">
        <span class="file-picker__error">{{ pickerError }}</span>
        <VBtn size="small" variant="text" color="primary" @click="reloadPickerDirectory">重试</VBtn>
      </div>
      <div v-else-if="pickerItemsView.length === 0" class="file-picker__status">
        该目录为空
      </div>
      <template v-else>
        <div
          v-for="(item, index) in pickerItemsView"
          :key="item.key"
          class="file-picker__item d-flex align-center ga-2 px-3"
          :class="{
            'is-active': index === pickerActiveIndex,
            'is-disabled': item.disabled
          }"
          role="option"
          :aria-selected="index === pickerActiveIndex"
          :aria-disabled="item.disabled"
          @mouseenter="onPickerItemHover(index)"
          @click="onPickerItemClick(item)"
        >
          <VIcon
            :icon="getPickerItemIcon(item)"
            size="16"
            :color="index === pickerActiveIndex && !item.disabled ? 'primary' : undefined"
            class="flex-shrink-0"
          />
          <span class="file-picker__item-name text-truncate flex-grow-1">{{ item.name }}</span>
          <span v-if="item.disabledHint" class="file-picker__item-hint flex-shrink-0">
            {{ item.disabledHint }}
          </span>
          <VIcon
            v-if="item.dir && !item.disabled"
            icon="mdi-chevron-right"
            size="14"
            class="flex-shrink-0 opacity-60"
          />
        </div>
      </template>
    </div>
    <div class="file-picker__footer">
      <span>↑↓ 选择</span>
      <span>Enter 引用</span>
      <span>Tab / → 进入目录</span>
      <span>Backspace 返回上级</span>
      <span>Esc 关闭</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch, type PropType } from 'vue'
import type { FileInfo, IdType } from 'sfc-common/model'
import SfcUtils from 'sfc-common/utils/SfcUtils'
import {
  createNetdiskDirectoryReference,
  createNetdiskFileReference,
  getFileReferenceDiskLabel,
  normalizeNetdiskPath,
  type FileReferenceDisk,
  type NetdiskFileReference
} from '../core/fileReference'

/** 文件选择面板中的单个条目 */
interface FilePickerItem {
  /** 条目的稳定唯一标识 */
  key: string
  /** 条目类型：网盘入口、目录或文件 */
  kind: 'disk' | 'dir' | 'file'
  /** 条目显示名称 */
  name: string
  /** 是否为可进入的目录（磁盘入口在键盘确认时同样进入下一级） */
  dir: boolean
  /** 网盘区域（kind 为 disk 时有值） */
  disk?: FileReferenceDisk
  /** 条目是否不可选择（如未登录时的私人网盘） */
  disabled?: boolean
  /** 条目不可选择时展示的补充说明 */
  disabledHint?: string
}

const props = defineProps({
  /** 当前用户是否已登录，登录后才能浏览私人网盘 */
  isLoggedIn: {
    type: Boolean,
    default: false
  },
  /** 当前登录用户的 UID，用于访问私人网盘目录 */
  uid: {
    type: [Number, String] as PropType<IdType | null>,
    default: null
  }
})

const emit = defineEmits<{
  /** 选中文件并请求插入引用 */
  (e: 'select', reference: NetdiskFileReference): void
  /** 请求关闭文件选择面板 */
  (e: 'close'): void
}>()

/** 文件选择列表容器引用，用于保持当前项滚动可见 */
const pickerListRef = ref<HTMLDivElement | null>(null)
/** 当前浏览的网盘区域；null 表示位于公共/私人网盘选择根级 */
const pickerDisk = ref<FileReferenceDisk | null>(null)
/** 当前浏览的网盘目录路径 */
const pickerPath = ref('/')
/** 当前目录的文件与目录条目列表 */
const pickerItems = ref<FilePickerItem[]>([])
/** 当前键盘高亮选中的条目下标 */
const pickerActiveIndex = ref(0)
/** 目录列表是否正在加载 */
const pickerLoading = ref(false)
/** 目录列表加载失败时的错误提示 */
const pickerError = ref('')
/** 目录请求代次，用于丢弃快速切换目录时迟到的旧响应 */
let pickerRequestSeq = 0

/** 私人网盘归属用户 ID；未登录或没有有效 UID 时为 null */
const privateDiskUid = computed<IdType | null>(() => {
  if (!props.isLoggedIn || props.uid == null || Number(props.uid) <= 0) {
    return null
  }
  return props.uid
})

/** 当前用户是否可以浏览私人网盘 */
const canBrowsePrivateDisk = computed(() => privateDiskUid.value != null)

/** 选择面板根级条目：公共网盘与私人网盘 */
const rootPickerItems = computed<FilePickerItem[]>(() => [
  {
    key: 'disk-public',
    kind: 'disk',
    name: '公共网盘',
    dir: true,
    disk: 'public'
  },
  {
    key: 'disk-private',
    kind: 'disk',
    name: '私人网盘',
    dir: true,
    disk: 'private',
    disabled: !canBrowsePrivateDisk.value,
    disabledHint: canBrowsePrivateDisk.value ? undefined : '登录后可用'
  }
])

/** 当前面板展示的条目：根级显示网盘入口，进入网盘后显示目录列表 */
const pickerItemsView = computed<FilePickerItem[]>(() => {
  return pickerDisk.value === null ? rootPickerItems.value : pickerItems.value
})

/** 文件选择面板标题 */
const pickerTitle = computed(() => {
  return pickerDisk.value === null ? '选择网盘' : getFileReferenceDiskLabel(pickerDisk.value)
})

/** 文件选择面板副标题：根级显示操作提示，目录内显示当前完整路径 */
const pickerSubtitle = computed(() => {
  return pickerDisk.value === null ? '选择要浏览的网盘区域' : pickerPath.value
})

/**
 * 获取文件选择条目的展示图标。
 *
 * @param item 条目
 * @returns Material Design 图标名
 */
function getPickerItemIcon(item: FilePickerItem): string {
  if (item.kind === 'disk') {
    return item.disk === 'public' ? 'mdi-earth' : 'mdi-account-circle-outline'
  }
  return item.dir ? 'mdi-folder-outline' : 'mdi-file-document-outline'
}

/**
 * 从请求异常中提取文件列表加载失败的提示文案。
 *
 * @param error 原始异常
 * @returns 用户可读的错误文案
 */
function getPickerErrorMessage(error: unknown): string {
  if (typeof error === 'string' && error) {
    return error
  }
  if (error && typeof error === 'object') {
    const value = error as { msg?: string; message?: string }
    if (value.msg || value.message) {
      return value.msg || value.message || '加载文件列表失败'
    }
  }
  return '加载文件列表失败'
}

/**
 * 拼接网盘目录与新条目名称。
 *
 * @param directory 当前目录路径
 * @param name 子目录或文件名
 * @returns 以 `/` 开头的完整路径
 */
function joinNetdiskPath(directory: string, name: string): string {
  const base = directory === '/' ? '' : directory
  return normalizeNetdiskPath(`${base}/${name}`)
}

/**
 * 计算网盘目录的上一级路径。
 *
 * @param path 当前目录路径
 * @returns 上一级路径；已在根目录时返回 `/`
 */
function getParentNetdiskPath(path: string): string {
  const segments = normalizeNetdiskPath(path).split('/').filter(Boolean)
  segments.pop()
  return segments.length > 0 ? `/${segments.join('/')}` : '/'
}

/**
 * 将当前高亮条目滚动到列表可视区域内。
 */
async function scrollActivePickerItemIntoView(): Promise<void> {
  await nextTick()
  const active = pickerListRef.value?.querySelector<HTMLElement>('.file-picker__item.is-active')
  active?.scrollIntoView({ block: 'nearest' })
}

/**
 * 把选择面板重置回“公共网盘 / 私人网盘”的根级，并取消未完成的目录请求。
 */
function resetPickerToRoot(): void {
  pickerRequestSeq += 1
  pickerDisk.value = null
  pickerPath.value = '/'
  pickerItems.value = []
  pickerLoading.value = false
  pickerError.value = ''
  pickerActiveIndex.value = 0
}

/**
 * 进入指定网盘区域并加载其根目录列表。
 *
 * @param disk 目标网盘区域
 */
function enterPickerDisk(disk: FileReferenceDisk): void {
  if (disk === 'private' && !canBrowsePrivateDisk.value) {
    return
  }
  pickerDisk.value = disk
  pickerPath.value = '/'
  pickerActiveIndex.value = 0
  void loadPickerDirectory()
}

/**
 * 进入当前网盘下的子目录。
 *
 * @param name 子目录名称
 */
function enterPickerDirectory(name: string): void {
  pickerPath.value = joinNetdiskPath(pickerPath.value, name)
  pickerActiveIndex.value = 0
  void loadPickerDirectory()
}

/**
 * 加载当前浏览目录的文件与子目录列表。
 */
async function loadPickerDirectory(): Promise<void> {
  const disk = pickerDisk.value
  if (disk === null) {
    return
  }
  const path = pickerPath.value
  const uid = disk === 'public' ? 0 : privateDiskUid.value
  if (uid == null) {
    pickerError.value = '请先登录后浏览私人网盘'
    return
  }
  const sequence = ++pickerRequestSeq
  pickerLoading.value = true
  pickerError.value = ''
  pickerItems.value = []
  pickerActiveIndex.value = 0
  try {
    const res = await SfcUtils.request(window.API.file.getFileList(uid, path))
    // 目录可能已快速切换，丢弃过期响应
    if (sequence !== pickerRequestSeq) {
      return
    }
    const groups = res.data?.data
    const directories = groups && Array.isArray(groups[0]) ? groups[0] : []
    const files = groups && Array.isArray(groups[1]) ? groups[1] : []
    // 后端按“目录分组 + 文件分组”返回，保持目录在前便于键盘浏览
    pickerItems.value = [...directories, ...files].map((file: FileInfo, index: number): FilePickerItem => {
      const dir = Boolean(file.dir) || file.type === 1
      return {
        key: `${dir ? 'dir' : 'file'}-${index}-${file.name}`,
        kind: dir ? 'dir' : 'file',
        name: file.name,
        dir
      }
    })
    pickerActiveIndex.value = 0
  } catch (error) {
    if (sequence !== pickerRequestSeq) {
      return
    }
    pickerItems.value = []
    pickerError.value = getPickerErrorMessage(error)
  } finally {
    if (sequence === pickerRequestSeq) {
      pickerLoading.value = false
    }
  }
}

/**
 * 重新加载当前目录（错误提示中的重试操作）。
 */
function reloadPickerDirectory(): void {
  if (pickerDisk.value === null) {
    return
  }
  void loadPickerDirectory()
}

/**
 * 返回上一级：根目录时回到网盘选择根级，位于根级时请求关闭面板。
 */
function goToParent(): void {
  if (pickerDisk.value === null) {
    emit('close')
    return
  }
  if (pickerPath.value === '/') {
    resetPickerToRoot()
    return
  }
  pickerRequestSeq += 1
  pickerPath.value = getParentNetdiskPath(pickerPath.value)
  pickerActiveIndex.value = 0
  void loadPickerDirectory()
}

/**
 * 上下移动选择面板的当前高亮条目，自动跳过禁用项并循环滚动。
 *
 * @param delta 移动步数：1 向下，-1 向上
 */
function movePickerActive(delta: number): void {
  const items = pickerItemsView.value
  if (items.length === 0) {
    return
  }
  let index = pickerActiveIndex.value
  for (let step = 0; step < items.length; step += 1) {
    index = (index + delta + items.length) % items.length
    if (!items[index].disabled) {
      pickerActiveIndex.value = index
      return
    }
  }
}

/**
 * 将当前高亮条目作为引用交给父组件。
 *
 * 高亮目录时引用目录本身；根级网盘入口没有可引用的路径，仍进入对应网盘。
 */
function selectActiveItem(): void {
  if (pickerLoading.value || pickerError.value) {
    return
  }
  const item = pickerItemsView.value[pickerActiveIndex.value]
  if (!item || item.disabled) {
    return
  }
  selectPickerItem(item)
}

/**
 * 按 Tab 前进：进入高亮的网盘或目录，高亮文件时直接引用文件本身。
 */
function enterActiveItem(): void {
  if (pickerLoading.value || pickerError.value) {
    return
  }
  const item = pickerItemsView.value[pickerActiveIndex.value]
  if (!item || item.disabled) {
    return
  }
  enterPickerItem(item)
}

/**
 * 按右方向键进入高亮的网盘或目录；高亮文件时不做处理。
 */
function enterActiveDirectory(): void {
  if (pickerLoading.value || pickerError.value) {
    return
  }
  const item = pickerItemsView.value[pickerActiveIndex.value]
  if (!item || item.disabled || item.kind === 'file') {
    return
  }
  enterPickerItem(item)
}

/**
 * 把当前高亮条目插入为引用。
 *
 * 高亮目录时引用目录本身（路径以 `/` 结尾），高亮文件时引用文件；
 * 根级网盘入口没有可引用的路径，仍进入对应网盘。
 *
 * @param item 目标条目
 */
function selectPickerItem(item: FilePickerItem): void {
  if (item.disabled) {
    return
  }
  if (item.kind === 'disk') {
    if (item.disk) {
      enterPickerDisk(item.disk)
    }
    return
  }
  const disk = pickerDisk.value
  if (disk === null) {
    return
  }
  const path = joinNetdiskPath(pickerPath.value, item.name)
  if (item.kind === 'dir') {
    emit('select', createNetdiskDirectoryReference(disk, path, item.name))
    return
  }
  emit('select', createNetdiskFileReference(disk, path, item.name))
}

/**
 * 进入高亮的网盘或目录；高亮文件时引用文件本身。
 *
 * @param item 目标条目
 */
function enterPickerItem(item: FilePickerItem): void {
  if (item.disabled) {
    return
  }
  if (item.kind === 'disk') {
    if (item.disk) {
      enterPickerDisk(item.disk)
    }
    return
  }
  if (item.kind === 'dir') {
    enterPickerDirectory(item.name)
    return
  }
  selectPickerItem(item)
}

/**
 * 鼠标点击条目时进入网盘/目录，或引用文件。
 *
 * @param item 被点击的条目
 */
function onPickerItemClick(item: FilePickerItem): void {
  enterPickerItem(item)
}

/**
 * 鼠标悬停到可用条目时同步键盘高亮位置。
 *
 * @param index 条目下标
 */
function onPickerItemHover(index: number): void {
  const item = pickerItemsView.value[index]
  if (item && !item.disabled) {
    pickerActiveIndex.value = index
  }
}

// 键盘切换高亮项、目录内容刷新或路径变化后，保证当前项始终位于可视区域
watch([pickerActiveIndex, () => pickerItemsView.value.length, pickerPath], () => {
  void scrollActivePickerItemIntoView()
})

// 组件销毁时让尚未返回的目录请求失效
onBeforeUnmount(() => {
  pickerRequestSeq += 1
})

// 向父组件暴露由编辑器键盘事件驱动的导航方法，焦点仍保持在输入框中
defineExpose({
  /** 上下移动高亮条目 */
  moveActive: movePickerActive,
  /** 将当前高亮条目作为引用（Enter） */
  confirmActive: selectActiveItem,
  /** 进入高亮网盘/目录，高亮文件时引用文件（Tab） */
  enterActive: enterActiveItem,
  /** 进入高亮网盘/目录（右方向键） */
  enterDirectory: enterActiveDirectory,
  /** 返回上一级 */
  goToParent,
  /** 重置到网盘选择根级 */
  resetToRoot: resetPickerToRoot
})
</script>

<script lang="ts">
import { defineComponent } from 'vue'

export default defineComponent({
  name: 'AiFilePicker'
})
</script>

<style scoped lang="scss">
.file-picker {
  position: absolute;
  right: 0;
  bottom: calc(100% + 8px);
  left: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  max-height: 340px;
  overflow: hidden;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.14);
  border-radius: 8px;
  background-color: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-on-surface));
  box-shadow: 0 8px 24px rgba(var(--v-theme-on-surface), 0.16);
}

.file-picker__header {
  flex: none;
}

.file-picker__title {
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
}

.file-picker__subtitle {
  margin-top: 1px;
  color: rgba(var(--v-theme-on-surface), 0.6);
  font-size: 11px;
  line-height: 1.4;
}

.file-picker__list {
  flex: 1 1 auto;
  min-height: 0;
  max-height: 260px;
  padding: 4px 0;
  overflow-y: auto;
}

.file-picker__status {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 80px;
  padding: 12px;
  color: rgba(var(--v-theme-on-surface), 0.65);
  font-size: 12px;
  text-align: center;
}

.file-picker__status--error {
  flex-direction: column;
  gap: 2px;
}

.file-picker__error {
  color: rgb(var(--v-theme-error));
}

.file-picker__item {
  min-height: 32px;
  color: rgb(var(--v-theme-on-surface));
  cursor: pointer;
  user-select: none;

  &.is-active {
    background-color: rgba(var(--v-theme-primary), 0.1);
  }

  &:hover:not(.is-disabled) {
    background-color: rgba(var(--v-theme-primary), 0.06);
  }

  &.is-active:hover:not(.is-disabled) {
    background-color: rgba(var(--v-theme-primary), 0.1);
  }

  &.is-disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.file-picker__item-name {
  font-size: 13px;
  line-height: 1.4;
}

.file-picker__item-hint {
  color: rgba(var(--v-theme-on-surface), 0.55);
  font-size: 11px;
  line-height: 1.4;
}

.file-picker__footer {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  gap: 2px 10px;
  padding: 5px 12px;
  border-top: 1px solid rgba(var(--v-theme-on-surface), 0.08);
  color: rgba(var(--v-theme-on-surface), 0.55);
  font-size: 11px;
  line-height: 1.4;
}
</style>
