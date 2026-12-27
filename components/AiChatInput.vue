<template>
  <div
    class="ai-chat-input rounded-lg bg-surface pa-2"
    :class="{ 'ai-chat-input--focused': isFocused }"
    @click="onContainerClick"
  >
    <!-- 已添加图片的待发送预览；移除只取消本次发送，不删除已上传的 AttachStorage 原件 -->
    <div v-if="attachments.length > 0" class="attachment-strip">
      <div
        v-for="attachment in attachments"
        :key="attachment.clientId"
        class="attachment-item"
        :title="attachment.name"
      >
        <img v-if="attachment.previewUrl" :src="attachment.previewUrl" :alt="attachment.name">
        <div v-else class="attachment-item__placeholder">
          <VIcon icon="mdi-image-outline" size="22" />
        </div>
        <div v-if="attachment.uploading" class="attachment-item__mask">
          <VProgressCircular indeterminate size="20" width="2" />
        </div>
        <button
          type="button"
          class="attachment-item__remove"
          :aria-label="`移除 ${attachment.name}`"
          :disabled="isWaitingForResponse"
          @click.stop="removeAttachment(attachment.clientId)"
        >
          <VIcon icon="mdi-close" size="12" />
        </button>
      </div>
    </div>

    <!-- 输入 @ 后显示在输入区域上方的网盘文件选择面板 -->
    <AiFilePicker
      v-if="pickerOpen"
      ref="filePickerRef"
      :is-logged-in="isLoggedIn"
      :uid="uid"
      @select="onFileReferenceSelected"
      @close="closePicker"
    />

    <!-- 富文本输入区域：普通文本与高亮的网盘文件引用标签混排 -->
    <div
      ref="editorRef"
      class="ai-chat-editor px-1"
      contenteditable="true"
      role="textbox"
      aria-multiline="true"
      aria-label="输入消息"
      :data-placeholder="editorPlaceholder"
      spellcheck="false"
      @input="onEditorInput"
      @keydown="onEditorKeydown"
      @focus="onEditorFocus"
      @blur="onEditorBlur"
      @click="onEditorClick"
      @compositionstart="onCompositionStart"
      @compositionend="onCompositionEnd"
      @paste="onEditorPaste"
    />

    <!-- 输入框内底部工具栏：左侧放置模型与授权模式选择，右侧放置发送/停止按钮 -->
    <div class="d-flex align-center justify-space-between ga-2 pt-2">
      <div class="d-flex align-center ga-1 min-w-0 flex-grow-1">
        <!-- 模型选择：轻量胶囊按钮 + 分组菜单 -->
        <VMenu
          v-model="modelMenuOpen"
          location="top start"
          :offset="8"
        >
          <template #activator="{ props: menuProps }">
            <VBtn
              v-bind="menuProps"
              size="small"
              variant="text"
              rounded="pill"
              class="toolbar-chip model-chip text-none px-2"
              :title="currentModelFullLabel"
            >
              <VIcon icon="mdi-robot-happy-outline" size="15" class="mr-1 flex-shrink-0" />
              <span class="chip-label text-truncate">{{ currentModelShortLabel }}</span>
              <VIcon icon="mdi-chevron-down" size="14" class="ml-1 flex-shrink-0 opacity-70" />
            </VBtn>
          </template>

          <VCard
            min-width="240"
            max-width="340"
            color="surface"
            class="text-on-surface"
            elevation="6"
          >
            <VList
              v-if="modelOptions.length > 0"
              density="compact"
              class="py-1 model-menu-list"
            >
              <template v-for="(item, index) in modelOptions" :key="'type' in item ? `group-${item.label}-${index}` : `model-${item.value}`">
                <VListSubheader v-if="'type' in item" class="text-caption font-weight-medium">
                  {{ item.label }}
                </VListSubheader>
                <VListItem
                  v-else
                  :active="item.value === selectedModelId"
                  color="primary"
                  rounded="md"
                  class="mx-1"
                  @click="selectModel(item.value)"
                >
                  <template #title>
                    <span class="text-body-2">{{ item.label }}</span>
                  </template>
                  <template #append>
                    <VIcon
                      v-if="item.value === selectedModelId"
                      icon="mdi-check"
                      size="16"
                      color="primary"
                    />
                  </template>
                </VListItem>
              </template>
            </VList>
            <div v-else class="pa-3 text-caption text-medium-emphasis">
              暂无可用模型，请先配置 LLM 提供商与模型
            </div>
          </VCard>
        </VMenu>

        <!-- 授权模式切换：轻量胶囊按钮 + 两项说明菜单 -->
        <VMenu
          v-model="authMenuOpen"
          location="top start"
          :offset="8"
        >
          <template #activator="{ props: menuProps }">
            <VBtn
              v-bind="menuProps"
              size="small"
              :variant="isFullAuth ? 'tonal' : 'text'"
              :color="isFullAuth ? 'warning' : undefined"
              rounded="pill"
              class="toolbar-chip text-none px-2 flex-shrink-0"
              :title="currentAuthOption.desc"
            >
              <VIcon :icon="currentAuthOption.icon" size="15" class="mr-1 flex-shrink-0" />
              <span class="chip-label">{{ currentAuthOption.label }}</span>
              <VIcon icon="mdi-chevron-down" size="14" class="ml-1 flex-shrink-0 opacity-70" />
            </VBtn>
          </template>

          <VCard
            min-width="240"
            max-width="300"
            color="surface"
            class="text-on-surface"
            elevation="6"
          >
            <VList density="compact" class="py-1">
              <VListItem
                v-for="option in authModeOptions"
                :key="option.value"
                :active="option.value === authMode"
                :color="option.value === 'FULL' ? 'warning' : 'primary'"
                rounded="md"
                class="mx-1 my-1"
                @click="selectAuthMode(option.value)"
              >
                <template #prepend>
                  <VIcon
                    :icon="option.icon"
                    size="18"
                    :color="option.value === 'FULL' ? 'warning' : undefined"
                  />
                </template>
                <template #title>
                  <span class="text-body-2 font-weight-medium">{{ option.label }}</span>
                </template>
                <template #subtitle>
                  <span class="text-caption auth-option-desc">{{ option.desc }}</span>
                </template>
                <template #append>
                  <VIcon
                    v-if="option.value === authMode"
                    icon="mdi-check"
                    size="16"
                    :color="option.value === 'FULL' ? 'warning' : 'primary'"
                  />
                </template>
              </VListItem>
            </VList>
          </VCard>
        </VMenu>

        <!-- MCP 服务配置与启停：齿轮图标按钮 + VMenu 菜单 -->
        <VMenu
          v-model="mcpMenuOpen"
          location="top start"
          :offset="8"
          :close-on-content-click="false"
        >
          <template #activator="{ props: menuProps }">
            <VBtn
              v-bind="menuProps"
              size="small"
              :variant="enabledMcpCount > 0 ? 'tonal' : 'text'"
              :color="enabledMcpCount > 0 ? 'primary' : undefined"
              rounded="pill"
              class="toolbar-chip text-none px-2 flex-shrink-0"
              :title="mcpButtonTitle"
            >
              <VIcon icon="mdi-cog-outline" size="16" class="flex-shrink-0" />
              <span v-if="enabledMcpCount > 0" class="chip-label ml-1">{{ enabledMcpCount }}</span>
            </VBtn>
          </template>

          <VCard
            min-width="300"
            max-width="360"
            color="surface"
            class="text-on-surface"
            elevation="6"
          >
            <!-- 菜单头部：标题 + 刷新 / 添加 MCP 图标按钮 -->
            <div class="d-flex align-center justify-space-between px-3 py-2">
              <div class="d-flex align-center ga-1">
                <VIcon icon="mdi-puzzle-outline" size="16" color="primary" />
                <span class="text-subtitle-2 font-weight-medium">MCP 服务</span>
              </div>
              <div class="d-flex align-center ga-1">
                <VBtn
                  icon="mdi-refresh"
                  size="x-small"
                  variant="text"
                  :loading="mcpLoading"
                  title="刷新 MCP 列表"
                  @click="emit('refreshMcp')"
                />
                <VBtn
                  icon="mdi-plus"
                  size="x-small"
                  color="primary"
                  variant="tonal"
                  title="添加个人 MCP 服务"
                  @click="onAddMcpClick"
                />
              </div>
            </div>
            <VDivider />

            <!-- MCP 服务分组列表 -->
            <div class="mcp-menu-list">
              <VList
                v-if="mcpServers.length > 0"
                density="compact"
                class="py-1"
              >
                <!-- 公共 MCP 分组（仅展示名称与开关，不可编辑/删除） -->
                <template v-if="publicMcpServers.length > 0">
                  <VListSubheader class="text-caption font-weight-medium">
                    公共 MCP
                  </VListSubheader>
                  <VListItem
                    v-for="item in publicMcpServers"
                    :key="`pub-${item.id}`"
                    rounded="md"
                    class="mx-1 mcp-menu-item"
                  >
                    <template #title>
                      <span class="text-body-2 text-truncate">{{ item.name }}</span>
                    </template>
                    <template #append>
                      <VSwitch
                        :model-value="item.enabled"
                        :loading="isMcpToggling(item.id)"
                        :disabled="isMcpToggling(item.id)"
                        color="primary"
                        density="compact"
                        hide-details
                        inset
                        class="mcp-switch"
                        @update:model-value="val => emit('toggleMcp', item, Boolean(val))"
                      />
                    </template>
                  </VListItem>
                </template>

                <!-- 个人 MCP 分组（支持启停 + 编辑/删除图标按钮） -->
                <template v-if="personalMcpServers.length > 0">
                  <VDivider v-if="publicMcpServers.length > 0" class="my-1" />
                  <VListSubheader class="text-caption font-weight-medium">
                    个人 MCP
                  </VListSubheader>
                  <VListItem
                    v-for="item in personalMcpServers"
                    :key="`user-${item.id}`"
                    rounded="md"
                    class="mx-1 mcp-menu-item"
                  >
                    <template #title>
                      <span class="text-body-2 text-truncate">{{ item.name }}</span>
                    </template>
                    <template v-if="item.description" #subtitle>
                      <span class="text-caption text-truncate d-block">{{ item.description }}</span>
                    </template>
                    <template #append>
                      <div class="d-flex align-center ga-1">
                        <VBtn
                          icon="mdi-pencil-outline"
                          size="x-small"
                          variant="text"
                          title="编辑 MCP 服务"
                          @click.stop="onEditMcpClick(item)"
                        />
                        <VBtn
                          icon="mdi-delete-outline"
                          size="x-small"
                          variant="text"
                          color="error"
                          title="删除 MCP 服务"
                          @click.stop="onDeleteMcpClick(item)"
                        />
                        <VSwitch
                          :model-value="item.enabled"
                          :loading="isMcpToggling(item.id)"
                          :disabled="isMcpToggling(item.id)"
                          color="primary"
                          density="compact"
                          hide-details
                          inset
                          class="mcp-switch ml-1"
                          @update:model-value="val => emit('toggleMcp', item, Boolean(val))"
                        />
                      </div>
                    </template>
                  </VListItem>
                </template>
              </VList>
              <div v-else class="pa-4 text-center text-caption text-medium-emphasis">
                暂无可用的 MCP 服务，点击右上角 "+" 添加
              </div>
            </div>
          </VCard>
        </VMenu>
      </div>

      <!-- 右侧：添加图片附件与发送 / 停止按钮 -->
      <div class="d-flex align-center ga-1 flex-shrink-0">
        <VMenu
          v-model="attachmentMenuOpen"
          location="top end"
          :offset="8"
        >
          <template #activator="{ props: menuProps }">
            <VBtn
              v-bind="menuProps"
              icon="mdi-image-plus-outline"
              size="32"
              variant="text"
              rounded="circle"
              class="flex-shrink-0"
              :disabled="!imageInputEnabled || isWaitingForResponse || atMaxAttachments"
              :title="attachmentButtonTitle"
            />
          </template>
          <VCard min-width="220" color="surface" class="text-on-surface" elevation="6">
            <VList density="compact" class="py-1">
              <VListItem
                :disabled="!imageInputEnabled || isWaitingForResponse"
                rounded="md"
                class="mx-1"
                @click="chooseNetdiskImage('private')"
              >
                <template #prepend>
                  <VIcon icon="mdi-folder-outline" size="18" />
                </template>
                <template #title>
                  <span class="text-body-2">从私人网盘选择</span>
                </template>
              </VListItem>
              <VListItem
                :disabled="!imageInputEnabled || isWaitingForResponse"
                rounded="md"
                class="mx-1"
                @click="chooseNetdiskImage('public')"
              >
                <template #prepend>
                  <VIcon icon="mdi-cloud-outline" size="18" />
                </template>
                <template #title>
                  <span class="text-body-2">从公共网盘选择</span>
                </template>
              </VListItem>
              <VListItem
                :disabled="!imageInputEnabled || isWaitingForResponse || !canUploadLocal"
                rounded="md"
                class="mx-1"
                @click="triggerLocalFileUpload"
              >
                <template #prepend>
                  <VIcon icon="mdi-upload-outline" size="18" />
                </template>
                <template #title>
                  <span class="text-body-2">上传本地图片</span>
                </template>
                <template v-if="!canUploadLocal" #subtitle>
                  <span class="text-caption">仅登录用户可用</span>
                </template>
              </VListItem>
            </VList>
          </VCard>
        </VMenu>
        <input
          ref="localFileInputRef"
          class="d-none"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          @change="onLocalFileChange"
        >

        <VBtn
          v-if="isWaitingForResponse"
          icon="mdi-stop"
          color="error"
          size="32"
          variant="tonal"
          class="flex-shrink-0"
          title="停止生成"
          @click="emit('stop')"
        />
        <VBtn
          v-else
          icon="mdi-arrow-up"
          color="primary"
          size="32"
          variant="flat"
          class="flex-shrink-0"
          :disabled="!canSend"
          :title="sendButtonTitle"
          @click="emit('send')"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch, type PropType } from 'vue'
import type { IdType } from 'sfc-common/model'
import type { AiAuthMode, ChatAttachmentDraft, McpAvailableItem, ModelSelectItem } from '../model'
import {
  formatFileReferenceTitle,
  formatFileReferenceToken,
  isDirectoryFileReference,
  splitFileReferences,
  type NetdiskFileReference
} from '../core/fileReference'
import AiFilePicker from './AiFilePicker.vue'

/** 单个用户轮次最多可添加的图片数，与后端默认策略保持一致。 */
const MAX_ATTACHMENTS = 4

/** 授权模式菜单项定义 */
interface AuthModeOption {
  /** 授权模式值 */
  value: AiAuthMode
  /** 短标题文案 */
  label: string
  /** 图标名称 */
  icon: string
  /** 防误触说明文案 */
  desc: string
}

/** 编辑器中触发文件选择面板的 `@` 字符位置 */
interface PickerTriggerPosition {
  /** `@` 字符所在的文本节点 */
  node: Text
  /** `@` 字符在文本节点内的下标 */
  offset: number
}

/** 光标旁可整体删除的网盘文件引用标签 */
interface AdjacentReferenceMatch {
  /** 光标相邻的引用标签元素 */
  element: HTMLElement
  /** 引用后由选择面板自动补入、需随引用一并删除的空格文本节点 */
  separatorNode?: Text
}

/** 授权模式可选列表 */
const authModeOptions: AuthModeOption[] = [
  {
    value: 'NORMAL',
    label: '普通授权',
    icon: 'mdi-shield-check-outline',
    desc: '敏感操作需经你审批确认后才执行'
  },
  {
    value: 'FULL',
    label: '完全授权',
    icon: 'mdi-shield-alert-outline',
    desc: '跳过敏感操作审批，自动执行工具调用'
  }
]

const props = defineProps({
  /** 输入框当前文本内容 */
  modelValue: {
    type: String,
    default: ''
  },
  /** 当前选中的模型 ID */
  selectedModelId: {
    type: [Number, String] as PropType<IdType | null>,
    default: null
  },
  /** 按公共/个人分组后的模型下拉项 */
  modelOptions: {
    type: Array as PropType<ModelSelectItem[]>,
    default: () => []
  },
  /** 当前授权模式 */
  authMode: {
    type: String as PropType<AiAuthMode>,
    default: 'NORMAL'
  },
  /** 是否正在等待 AI 响应 */
  isWaitingForResponse: {
    type: Boolean,
    default: false
  },
  /** 当前用户可见的 MCP 服务列表（公共 + 个人） */
  mcpServers: {
    type: Array as PropType<McpAvailableItem[]>,
    default: () => []
  },
  /** MCP 列表是否正在加载 */
  mcpLoading: {
    type: Boolean,
    default: false
  },
  /** 正在切换启停状态的 MCP 服务 ID 集合 */
  mcpTogglingIds: {
    type: Array as PropType<IdType[]>,
    default: () => []
  },
  /** 尚待发送的图片附件 */
  attachments: {
    type: Array as PropType<ChatAttachmentDraft[]>,
    default: () => []
  },
  /** 当前所选模型是否支持图片输入 */
  imageInputEnabled: {
    type: Boolean,
    default: false
  },
  /** 当前用户是否已登录，可上传本地图片 */
  canUploadLocal: {
    type: Boolean,
    default: false
  },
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
  /** 更新输入文本 */
  (e: 'update:modelValue', value: string): void
  /** 更新选中模型 ID */
  (e: 'update:selectedModelId', value: IdType): void
  /** 更新授权模式 */
  (e: 'update:authMode', value: AiAuthMode): void
  /** 触发发送消息 */
  (e: 'send'): void
  /** 触发停止响应 */
  (e: 'stop'): void
  /** 刷新 MCP 列表 */
  (e: 'refreshMcp'): void
  /** 切换指定 MCP 服务的启用状态 */
  (e: 'toggleMcp', item: McpAvailableItem, enabled: boolean): void
  /** 点击添加个人 MCP 服务 */
  (e: 'addMcp'): void
  /** 点击编辑指定个人 MCP 服务 */
  (e: 'editMcp', item: McpAvailableItem): void
  /** 点击删除指定个人 MCP 服务 */
  (e: 'deleteMcp', item: McpAvailableItem): void
  /** 从指定网盘区域选择图片 */
  (e: 'addNetdiskImage', disk: 'public' | 'private'): void
  /** 上传本地图片文件 */
  (e: 'addLocalFiles', files: File[]): void
  /** 移除一张待发送图片 */
  (e: 'removeAttachment', clientId: string): void
}>()

/** 富文本编辑器容器引用 */
const editorRef = ref<HTMLDivElement | null>(null)
/** 编辑器是否处于聚焦状态，用于高亮外框 */
const isFocused = ref(false)
/** 模型选择菜单开关状态 */
const modelMenuOpen = ref(false)
/** 授权模式菜单开关状态 */
const authMenuOpen = ref(false)
/** MCP 服务配置菜单开关状态 */
const mcpMenuOpen = ref(false)
/** 添加图片菜单开关状态 */
const attachmentMenuOpen = ref(false)
/** 本地图片文件选择器引用 */
const localFileInputRef = ref<HTMLInputElement | null>(null)
/** 是否显示网盘文件选择面板 */
const pickerOpen = ref(false)
/** 文件选择面板组件引用，用于转交编辑器中的键盘导航事件 */
const filePickerRef = ref<InstanceType<typeof AiFilePicker> | null>(null)
/** 触发选择面板时 @ 字符所在的文本节点 */
let pickerTriggerNode: Text | null = null
/** 触发选择面板时 @ 字符在文本节点内的下标 */
let pickerTriggerOffset = 0
/** 是否处于输入法组合输入期间 */
let isComposing = false

/** 输入区域的占位提示文案 */
const editorPlaceholder = '输入消息...（输入 @ 引用网盘文件/文件夹，Enter 发送，Shift+Enter 换行）'

/** 待发送图片是否达到本轮上限 */
const atMaxAttachments = computed(() => props.attachments.length >= MAX_ATTACHMENTS)

/** 添加图片按钮的悬浮提示 */
const attachmentButtonTitle = computed(() => {
  if (!props.imageInputEnabled) {
    return '当前模型不支持图片输入'
  }
  if (atMaxAttachments.value) {
    return `本轮最多添加 ${MAX_ATTACHMENTS} 张图片`
  }
  return '添加图片'
})

/** 是否还有图片正在上传 */
const hasUploadingAttachment = computed(() => props.attachments.some(item => item.uploading))

/** 公共 MCP 列表 */
const publicMcpServers = computed(() => props.mcpServers.filter(item => item.isPublic))

/** 个人 MCP 列表 */
const personalMcpServers = computed(() => props.mcpServers.filter(item => !item.isPublic))

/** 当前已启用的 MCP 服务总数 */
const enabledMcpCount = computed(() => props.mcpServers.filter(item => item.enabled).length)

/** 齿轮按钮悬浮提示文案 */
const mcpButtonTitle = computed(() => {
  if (enabledMcpCount.value > 0) {
    return `MCP 服务设置（已启用 ${enabledMcpCount.value} 个）`
  }
  return 'MCP 服务设置'
})

// 每次展开 MCP 菜单时触发一次列表刷新，确保与管理后台变更同步
watch(mcpMenuOpen, open => {
  if (open) {
    emit('refreshMcp')
  }
})

/**
 * 判断指定 MCP 服务是否正在执行启停请求。
 *
 * @param id MCP 服务 ID
 * @returns 正在切换返回 true
 */
function isMcpToggling(id: IdType): boolean {
  return props.mcpTogglingIds.includes(id)
}

/** 点击添加按钮：关闭菜单并通知父组件打开表单弹窗 */
function onAddMcpClick(): void {
  mcpMenuOpen.value = false
  emit('addMcp')
}

/**
 * 点击编辑按钮：关闭菜单并通知父组件打开编辑弹窗。
 *
 * @param item 目标个人 MCP 项
 */
function onEditMcpClick(item: McpAvailableItem): void {
  mcpMenuOpen.value = false
  emit('editMcp', item)
}

/**
 * 点击删除按钮：关闭菜单并通知父组件执行删除确认。
 *
 * @param item 目标个人 MCP 项
 */
function onDeleteMcpClick(item: McpAvailableItem): void {
  mcpMenuOpen.value = false
  emit('deleteMcp', item)
}

/** 当前选中的模型选项对象 */
const currentModelOption = computed(() => {
  if (props.selectedModelId == null) {
    return null
  }
  return props.modelOptions.find(
    (item): item is Extract<ModelSelectItem, { value: IdType }> =>
      'value' in item && item.value === props.selectedModelId
  ) ?? null
})

/** 胶囊按钮上展示的精简模型名（优先 modelId） */
const currentModelShortLabel = computed(() => {
  return currentModelOption.value?.shortLabel || currentModelOption.value?.label || '未选择模型'
})

/** 模型选择按钮悬浮提示的完整文案 */
const currentModelFullLabel = computed(() => {
  return currentModelOption.value?.label || '请选择模型'
})

/** 是否处于完全授权模式 */
const isFullAuth = computed(() => props.authMode === 'FULL')

/** 当前选中的授权模式配置 */
const currentAuthOption = computed<AuthModeOption>(() => {
  return authModeOptions.find(item => item.value === props.authMode) ?? authModeOptions[0]
})

/** 当前是否满足发送条件 */
const canSend = computed(() => {
  const hasReadyAttachments = props.attachments.length > 0 && props.attachments.every(
    item => !item.uploading && (item.source === 'netdisk' || Boolean(item.attachmentId))
  )
  return !props.isWaitingForResponse && props.selectedModelId != null
    && (props.modelValue.trim().length > 0 || hasReadyAttachments)
})

/** 发送按钮悬浮提示文案 */
const sendButtonTitle = computed(() => {
  if (props.selectedModelId == null) {
    return '请先选择模型'
  }
  if (hasUploadingAttachment.value) {
    return '图片上传中，请稍候'
  }
  if (props.attachments.length > 0 && props.modelValue.trim().length === 0) {
    return '发送图片（Enter）'
  }
  return '发送消息（Enter）'
})

/**
 * 将编辑器的 DOM 内容序列化为包含引用令牌的纯文本。
 *
 * 浏览器在 contenteditable 中可能生成 `<br>` 或 `<div>` 换行结构，这里统一转换为 `\n`，
 * 引用标签则直接还原为原始令牌文本。
 *
 * @param editor 编辑器容器
 * @returns 可写回消息模型的文本
 */
function serializeEditorContent(editor: HTMLElement): string {
  const hasReference = editor.querySelector('[data-ref-token]') !== null
  const textContent = editor.textContent || ''
  const lineBreakCount = editor.querySelectorAll('br').length
  // 删空后浏览器可能残留单个占位 <br>，无文本与引用时按空内容处理，保证占位符正常显示
  if (!hasReference && textContent.length === 0 && lineBreakCount <= 1) {
    return ''
  }
  const parts: string[] = []
  /**
   * 递归遍历节点并追加对应的纯文本片段。
   *
   * @param node 当前遍历的节点
   */
  const walk = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push((node as Text).data)
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return
    }
    const element = node as HTMLElement
    const token = element.dataset.refToken
    if (token) {
      parts.push(token)
      return
    }
    if (element.tagName === 'BR') {
      if (element.dataset.caretPlaceholder === 'true') {
        return
      }
      parts.push('\n')
      return
    }
    const isBlock = element.tagName === 'DIV' || element.tagName === 'P'
    if (isBlock && parts.length > 0 && !parts[parts.length - 1].endsWith('\n')) {
      parts.push('\n')
    }
    element.childNodes.forEach(walk)
  }
  editor.childNodes.forEach(walk)
  return parts.join('')
}

/**
 * 创建编辑器内的换行节点。
 *
 * @param placeholder 是否为用于承载光标的占位换行（序列化时忽略）
 * @returns 换行 `<br>` 元素
 */
function createLineBreakNode(placeholder = false): HTMLBRElement {
  const lineBreak = document.createElement('br')
  if (placeholder) {
    lineBreak.dataset.caretPlaceholder = 'true'
  }
  return lineBreak
}

/**
 * 将消息模型中的纯文本与引用令牌渲染为编辑器 DOM。
 *
 * @param value 消息文本
 */
function renderEditorContent(value: string): void {
  const editor = editorRef.value
  if (!editor) {
    return
  }
  const fragment = document.createDocumentFragment()
  let lastAppended: Node | null = null
  for (const segment of splitFileReferences(value)) {
    if (segment.type === 'text') {
      const lines = segment.text.split('\n')
      for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
        const line = lines[lineIndex]
        if (line) {
          const textNode = document.createTextNode(line)
          fragment.appendChild(textNode)
          lastAppended = textNode
        }
        if (lineIndex < lines.length - 1) {
          const lineBreak = createLineBreakNode()
          fragment.appendChild(lineBreak)
          lastAppended = lineBreak
        }
      }
    } else {
      const chip = createFileReferenceChipElement(segment.reference)
      fragment.appendChild(chip)
      lastAppended = chip
    }
  }
  // 内容以换行结尾时追加占位换行，为最后一行空白行提供可放置光标的位置
  if (
    lastAppended
    && lastAppended.nodeType === Node.ELEMENT_NODE
    && (lastAppended as HTMLElement).tagName === 'BR'
    && (lastAppended as HTMLElement).dataset.caretPlaceholder !== 'true'
  ) {
    fragment.appendChild(createLineBreakNode(true))
  }
  editor.replaceChildren(fragment)
  // 外部清空或恢复内容后，把光标放到末尾方便继续输入
  if (document.activeElement === editor) {
    const range = document.createRange()
    range.selectNodeContents(editor)
    range.collapse(false)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
  }
}

/**
 * 创建可在编辑器中内联展示的网盘文件引用标签节点。
 *
 * 动态创建的节点沿用 AiFileReferenceChip 的全局样式类，并通过 contenteditable=false
 * 保证标签作为整体被选择与删除。
 *
 * @param reference 网盘文件引用
 * @returns 引用标签 DOM 元素
 */
function createFileReferenceChipElement(reference: NetdiskFileReference): HTMLElement {
  const chip = document.createElement('span')
  chip.className = 'ai-file-ref'
  chip.contentEditable = 'false'
  chip.dataset.refToken = formatFileReferenceToken(reference)
  chip.dataset.fileRef = 'true'
  chip.dataset.fileDisk = reference.disk
  chip.dataset.filePath = reference.path
  const title = formatFileReferenceTitle(reference)
  chip.setAttribute('title', title)
  chip.setAttribute('aria-label', title)
  const isDirectory = isDirectoryFileReference(reference)
  if (isDirectory) {
    chip.classList.add('is-directory')
  }
  const icon = document.createElement('i')
  icon.className = `mdi ${isDirectory ? 'mdi-folder-outline' : 'mdi-file-document-outline'} ai-file-ref__icon`
  icon.setAttribute('aria-hidden', 'true')
  const name = document.createElement('span')
  name.className = 'ai-file-ref__name'
  name.textContent = reference.name
  chip.append(icon, name)
  return chip
}

/**
 * 获取编辑器内当前的选区范围。
 *
 * @param editor 编辑器容器
 * @returns 位于编辑器内的 Range；不存在时返回 null
 */
function getEditorSelectionRange(editor: HTMLElement): Range | null {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0) {
    return null
  }
  const range = selection.getRangeAt(0)
  return editor.contains(range.commonAncestorContainer) ? range : null
}

/**
 * 将选区折叠并放置到指定节点的指定偏移量处。
 *
 * @param node 目标节点
 * @param offset 目标偏移量
 */
function setSelectionCaret(node: Node, offset: number): void {
  const selection = window.getSelection()
  if (!selection) {
    return
  }
  const range = document.createRange()
  range.setStart(node, offset)
  range.collapse(true)
  selection.removeAllRanges()
  selection.addRange(range)
}

/**
 * 将选区折叠到指定节点之前。
 *
 * @param node 目标节点
 */
function setSelectionBefore(node: Node): void {
  const selection = window.getSelection()
  if (!selection) {
    return
  }
  const range = document.createRange()
  range.setStartBefore(node)
  range.collapse(true)
  selection.removeAllRanges()
  selection.addRange(range)
}

/**
 * 把编辑器 DOM 的当前内容同步到父组件的 v-model。
 */
function syncModelFromDom(): void {
  const editor = editorRef.value
  if (!editor) {
    return
  }
  let value = serializeEditorContent(editor)
  if (value === '' && editor.childNodes.length > 0) {
    // 清空浏览器残留的占位节点，使 :empty 占位样式重新生效
    editor.replaceChildren()
    if (document.activeElement === editor) {
      setSelectionCaret(editor, 0)
    }
    value = ''
  }
  if (props.modelValue !== value) {
    emit('update:modelValue', value)
  }
}

/**
 * 在当前光标位置插入纯文本（用于 Shift+Enter 换行与粘贴）。
 *
 * @param text 待插入的文本
 */
function insertTextAtCaret(text: string): void {
  const editor = editorRef.value
  if (!editor) {
    return
  }
  let range = getEditorSelectionRange(editor)
  if (!range) {
    range = document.createRange()
    range.selectNodeContents(editor)
    range.collapse(false)
  }
  // 光标若落在引用标签内部，先移动到标签之后，避免破坏标签结构
  const container = range.commonAncestorContainer
  const containerElement = container.nodeType === Node.ELEMENT_NODE
    ? container as HTMLElement
    : container.parentElement
  const enclosingReference = containerElement?.closest<HTMLElement>('[data-ref-token]')
  if (enclosingReference && editor.contains(enclosingReference)) {
    const afterReference = document.createRange()
    afterReference.setStartAfter(enclosingReference)
    afterReference.collapse(true)
    range = afterReference
  }
  range.deleteContents()
  // 将换行转换为 <br> 而不是文本节点中的 \n，避免 contenteditable 在行首插入文本时错位
  const fragment = document.createDocumentFragment()
  const lines = text.split('\n')
  let lastInserted: Node | null = null
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex]
    if (line) {
      const textNode = document.createTextNode(line)
      fragment.appendChild(textNode)
      lastInserted = textNode
    }
    if (lineIndex < lines.length - 1) {
      const lineBreak = createLineBreakNode()
      fragment.appendChild(lineBreak)
      lastInserted = lineBreak
    }
  }
  if (!lastInserted) {
    return
  }
  range.insertNode(fragment)
  if (lastInserted.nodeType === Node.TEXT_NODE) {
    setSelectionCaret(lastInserted, (lastInserted as Text).data.length)
    syncModelFromDom()
    return
  }
  // 最后插入的是换行：寻找其后的有效节点，以决定光标与占位换行的位置
  let nextNode: Node | null = lastInserted.nextSibling
  while (nextNode && nextNode.nodeType === Node.TEXT_NODE && (nextNode as Text).data.length === 0) {
    nextNode = nextNode.nextSibling
  }
  if (!nextNode) {
    // 位于内容末尾：追加占位换行，让光标可以停留在新的一行
    const placeholder = createLineBreakNode(true)
    lastInserted.parentNode?.insertBefore(placeholder, lastInserted.nextSibling)
    setSelectionBefore(placeholder)
  } else {
    const isPlaceholder = nextNode instanceof HTMLElement
      && nextNode.tagName === 'BR'
      && nextNode.dataset.caretPlaceholder === 'true'
    if (isPlaceholder || nextNode.nodeType !== Node.TEXT_NODE) {
      setSelectionBefore(nextNode)
    } else {
      setSelectionCaret(nextNode, 0)
    }
  }
  syncModelFromDom()
}

/**
 * 查找光标前紧邻的 `@` 字符位置。
 *
 * @returns `@` 所在文本节点及下标；不存在时返回 null
 */
function findAtTriggerBeforeCaret(): PickerTriggerPosition | null {
  const editor = editorRef.value
  if (!editor) {
    return null
  }
  const range = getEditorSelectionRange(editor)
  if (!range || !range.collapsed) {
    return null
  }
  const container = range.startContainer
  if (container.nodeType === Node.TEXT_NODE) {
    const text = container as Text
    const offset = range.startOffset
    if (offset > 0 && text.data[offset - 1] === '@') {
      return { node: text, offset: offset - 1 }
    }
    if (offset === 0) {
      // 兼容浏览器把光标前后的文本拆成相邻文本节点的情况
      let previous = text.previousSibling
      while (previous && previous.nodeType === Node.TEXT_NODE && (previous as Text).data.length === 0) {
        previous = previous.previousSibling
      }
      if (previous && previous.nodeType === Node.TEXT_NODE) {
        const previousText = previous as Text
        if (previousText.data.endsWith('@')) {
          return { node: previousText, offset: previousText.data.length - 1 }
        }
      }
    }
    return null
  }
  if (container.nodeType === Node.ELEMENT_NODE) {
    const elementContainer = container as HTMLElement
    let node = range.startOffset > 0 ? elementContainer.childNodes[range.startOffset - 1] : null
    while (node && node.nodeType === Node.TEXT_NODE && (node as Text).data.length === 0) {
      node = node.previousSibling
    }
    if (node && node.nodeType === Node.TEXT_NODE) {
      const text = node as Text
      if (text.data.endsWith('@')) {
        return { node: text, offset: text.data.length - 1 }
      }
    }
  }
  return null
}

/**
 * 在指定文本节点位置打开网盘文件选择面板。
 *
 * @param node 触发字符 `@` 所在的文本节点
 * @param offset `@` 在文本节点中的下标
 */
function openPickerAt(node: Text, offset: number): void {
  pickerTriggerNode = node
  pickerTriggerOffset = offset
  pickerOpen.value = true
}

/**
 * 关闭文件选择面板并清除触发位置记录。
 */
function closePicker(): void {
  pickerOpen.value = false
  pickerTriggerNode = null
  pickerTriggerOffset = 0
}

/**
 * 文件选择面板选中文件后，将引用插入编辑器并替换触发用的 `@`。
 *
 * @param reference 选中的网盘文件引用
 */
function onFileReferenceSelected(reference: NetdiskFileReference): void {
  applyFileReference(reference)
}

/**
 * 将选中的网盘文件引用插入编辑器，替换触发用的 `@` 字符。
 *
 * @param reference 选中的网盘文件引用
 */
function applyFileReference(reference: NetdiskFileReference): void {
  const editor = editorRef.value
  if (!editor) {
    return
  }
  editor.focus()
  const chip = createFileReferenceChipElement(reference)
  let caretNode: Node | null = null
  const triggerNode = pickerTriggerNode
  if (
    triggerNode
    && triggerNode.isConnected
    && editor.contains(triggerNode)
    && triggerNode.data[pickerTriggerOffset] === '@'
  ) {
    // 用“引用标签 + 空格”替换 @，并将光标放到空格之后
    const before = triggerNode.data.slice(0, pickerTriggerOffset)
    const after = triggerNode.data.slice(pickerTriggerOffset + 1)
    const fragment = document.createDocumentFragment()
    if (before) {
      fragment.appendChild(document.createTextNode(before))
    }
    fragment.appendChild(chip)
    const trailingNode = document.createTextNode(` ${after}`)
    fragment.appendChild(trailingNode)
    triggerNode.parentNode?.replaceChild(fragment, triggerNode)
    caretNode = trailingNode
  } else {
    // 触发位置失效时退化为在当前光标处插入引用
    const range = getEditorSelectionRange(editor)
    const trailingNode = document.createTextNode(' ')
    if (range) {
      range.deleteContents()
      range.insertNode(chip)
    } else {
      editor.appendChild(chip)
    }
    chip.after(trailingNode)
    caretNode = trailingNode
  }
  closePicker()
  if (caretNode) {
    setSelectionCaret(caretNode, 1)
  }
  syncModelFromDom()
}

/**
 * 在光标旁查找可删除的引用标签。
 *
 * @param editor 编辑器容器
 * @param range 当前折叠选区
 * @param direction backward 退格删除前一个引用；forward 删除后一个引用
 * @returns 匹配到的引用信息；不存在时返回 null
 */
function findAdjacentReference(
  editor: HTMLElement,
  range: Range,
  direction: 'backward' | 'forward'
): AdjacentReferenceMatch | null {
  const container = range.startContainer
  // 光标若落在引用标签内部，直接整体删除该标签
  const containerElement = container.nodeType === Node.ELEMENT_NODE
    ? container as HTMLElement
    : container.parentElement
  const enclosing = containerElement?.closest<HTMLElement>('[data-ref-token]')
  if (enclosing && editor.contains(enclosing)) {
    return { element: enclosing }
  }
  if (direction === 'backward') {
    if (container.nodeType === Node.TEXT_NODE) {
      const text = container as Text
      if (range.startOffset > 1) {
        return null
      }
      if (range.startOffset === 1) {
        // 光标位于引用后唯一的自动补入空格之后时，把空格和引用视为一个整体删除
        const previous = text.previousSibling
        if (text.data === ' ' && previous instanceof HTMLElement && previous.dataset.refToken) {
          return { element: previous, separatorNode: text }
        }
        return null
      }
      return findPreviousReference(text)
    }
    if (container.nodeType === Node.ELEMENT_NODE) {
      const elementContainer = container as HTMLElement
      let node = range.startOffset > 0 ? elementContainer.childNodes[range.startOffset - 1] : null
      while (node && node.nodeType === Node.TEXT_NODE && (node as Text).data.length === 0) {
        node = node.previousSibling
      }
      if (node instanceof HTMLElement && node.dataset.refToken) {
        return { element: node }
      }
    }
    return null
  }
  if (container.nodeType === Node.TEXT_NODE) {
    const text = container as Text
    if (range.startOffset < text.data.length) {
      return null
    }
    return findNextReference(text)
  }
  if (container.nodeType === Node.ELEMENT_NODE) {
    const elementContainer = container as HTMLElement
    let node: ChildNode | null = elementContainer.childNodes[range.startOffset] || null
    while (node && node.nodeType === Node.TEXT_NODE && (node as Text).data.length === 0) {
      node = node.nextSibling
    }
    if (node instanceof HTMLElement && node.dataset.refToken) {
      return { element: node }
    }
  }
  return null
}

/**
 * 向前查找相邻的引用标签（跳过空文本节点）。
 *
 * @param node 起始节点
 * @returns 找到的引用标签；不存在时返回 null
 */
function findPreviousReference(node: Node): AdjacentReferenceMatch | null {
  let sibling = node.previousSibling
  while (sibling && sibling.nodeType === Node.TEXT_NODE && (sibling as Text).data.length === 0) {
    sibling = sibling.previousSibling
  }
  return sibling instanceof HTMLElement && sibling.dataset.refToken
    ? { element: sibling }
    : null
}

/**
 * 向后查找相邻的引用标签（跳过空文本节点）。
 *
 * @param node 起始节点
 * @returns 找到的引用标签；不存在时返回 null
 */
function findNextReference(node: Node): AdjacentReferenceMatch | null {
  let sibling = node.nextSibling
  while (sibling && sibling.nodeType === Node.TEXT_NODE && (sibling as Text).data.length === 0) {
    sibling = sibling.nextSibling
  }
  return sibling instanceof HTMLElement && sibling.dataset.refToken
    ? { element: sibling }
    : null
}

/**
 * 处理退格或 Delete 键删除引用标签。
 *
 * @param direction backward 为退格，forward 为 Delete
 * @returns 已删除引用并阻止默认行为时返回 true
 */
function handleReferenceDeletion(direction: 'backward' | 'forward'): boolean {
  const editor = editorRef.value
  if (!editor) {
    return false
  }
  const range = getEditorSelectionRange(editor)
  if (!range) {
    return false
  }
  if (!range.collapsed) {
    // 选区中包含引用标签时手动删除，避免浏览器保留不可编辑节点
    const fragment = range.cloneContents()
    if (!fragment.querySelector('[data-ref-token]')) {
      return false
    }
    range.deleteContents()
    syncModelFromDom()
    return true
  }
  const adjacent = findAdjacentReference(editor, range, direction)
  if (!adjacent) {
    return false
  }
  const { element, separatorNode } = adjacent
  const nextSibling = separatorNode ? separatorNode.nextSibling : element.nextSibling
  const previousSibling = element.previousSibling
  separatorNode?.remove()
  element.remove()
  // 删除后把光标放到原引用位置，便于继续编辑相邻文本
  if (nextSibling && nextSibling.isConnected) {
    if (nextSibling.nodeType === Node.TEXT_NODE) {
      setSelectionCaret(nextSibling, 0)
    } else {
      const caret = document.createRange()
      caret.setStartBefore(nextSibling)
      caret.collapse(true)
      const selection = window.getSelection()
      selection?.removeAllRanges()
      selection?.addRange(caret)
    }
  } else if (previousSibling && previousSibling.isConnected) {
    if (previousSibling.nodeType === Node.TEXT_NODE) {
      setSelectionCaret(previousSibling, (previousSibling as Text).data.length)
    } else {
      const caret = document.createRange()
      caret.setStartAfter(previousSibling)
      caret.collapse(true)
      const selection = window.getSelection()
      selection?.removeAllRanges()
      selection?.addRange(caret)
    }
  } else {
    setSelectionCaret(editor, 0)
  }
  syncModelFromDom()
  return true
}

/**
 * 处理编辑器输入：同步模型、检测 @ 触发文件选择器，并在面板打开时关闭或重新锚定。
 *
 * @param event 输入事件
 */
function onEditorInput(event: Event): void {
  if (isComposing) {
    return
  }
  syncModelFromDom()
  const inputEvent = event as InputEvent
  const data = inputEvent.data
  if (pickerOpen.value) {
    if (inputEvent.inputType === 'insertText' && data === '@') {
      const trigger = findAtTriggerBeforeCaret()
      if (trigger) {
        pickerTriggerNode = trigger.node
        pickerTriggerOffset = trigger.offset
        filePickerRef.value?.resetToRoot()
        return
      }
    }
    // 面板打开期间继续输入其他文本时关闭面板，保留已经输入的 @
    closePicker()
    return
  }
  if (inputEvent.inputType === 'insertText' && data === '@') {
    const trigger = findAtTriggerBeforeCaret()
    if (trigger) {
      openPickerAt(trigger.node, trigger.offset)
    }
  }
}

/**
 * 处理编辑器键盘事件，统一接管面板导航、引用删除与消息发送快捷键。
 *
 * @param event 键盘事件
 */
function onEditorKeydown(event: KeyboardEvent): void {
  if (event.isComposing || isComposing) {
    return
  }
  if (pickerOpen.value) {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        filePickerRef.value?.moveActive(1)
        return
      case 'ArrowUp':
        event.preventDefault()
        filePickerRef.value?.moveActive(-1)
        return
      case 'Enter':
        event.preventDefault()
        filePickerRef.value?.confirmActive()
        return
      case 'Tab':
        event.preventDefault()
        filePickerRef.value?.enterActive()
        return
      case 'ArrowRight':
        event.preventDefault()
        filePickerRef.value?.enterDirectory()
        return
      case 'Backspace':
        event.preventDefault()
        filePickerRef.value?.goToParent()
        return
      case 'Escape':
        event.preventDefault()
        closePicker()
        return
      default:
        return
    }
  }
  if (event.key === 'Enter') {
    // 接管 Enter 默认换行：Shift+Enter 插入换行，其余发送消息
    event.preventDefault()
    if (event.shiftKey) {
      insertTextAtCaret('\n')
    } else if (canSend.value) {
      emit('send')
    }
    return
  }
  if (event.key === 'Backspace' && !event.shiftKey) {
    if (handleReferenceDeletion('backward')) {
      event.preventDefault()
    }
    return
  }
  if (event.key === 'Delete' && !event.shiftKey) {
    if (handleReferenceDeletion('forward')) {
      event.preventDefault()
    }
  }
}

/**
 * 编辑器获得焦点时高亮外框。
 */
function onEditorFocus(): void {
  isFocused.value = true
}

/**
 * 编辑器失去焦点时高亮外框并关闭文件选择面板。
 */
function onEditorBlur(): void {
  isFocused.value = false
  if (pickerOpen.value) {
    closePicker()
  }
}

/**
 * 点击编辑器时收起文件选择面板（触发用的 @ 仍保留在文本中）。
 */
function onEditorClick(): void {
  if (pickerOpen.value) {
    closePicker()
  }
}

/**
 * 记录输入法组合输入开始，期间不触发 @ 检测与模型同步。
 */
function onCompositionStart(): void {
  isComposing = true
}

/**
 * 输入法组合输入结束后同步模型，并在以 @ 结束时尝试打开文件选择面板。
 *
 * @param event 组合输入结束事件
 */
function onCompositionEnd(event: CompositionEvent): void {
  isComposing = false
  syncModelFromDom()
  if (!pickerOpen.value && event.data?.endsWith('@')) {
    const trigger = findAtTriggerBeforeCaret()
    if (trigger) {
      openPickerAt(trigger.node, trigger.offset)
    }
  }
}

/**
 * 粘贴时仅插入纯文本，避免外部富文本样式污染编辑器。
 *
 * @param event 剪贴板事件
 */
function onEditorPaste(event: ClipboardEvent): void {
  event.preventDefault()
  const text = event.clipboardData?.getData('text/plain') || ''
  if (text) {
    insertTextAtCaret(text)
  }
}

// 父组件清空或外部更新输入内容时重建编辑器 DOM；DOM 与模型一致时跳过以避免打字时丢失光标
watch(() => props.modelValue, value => {
  const editor = editorRef.value
  if (!editor) {
    return
  }
  if (serializeEditorContent(editor) === value) {
    return
  }
  renderEditorContent(value)
})

// 首次挂载时把初始模型内容渲染为可编辑的 DOM
onMounted(() => {
  renderEditorContent(props.modelValue)
})

/**
 * 选中模型后更新父组件并关闭菜单。
 *
 * @param modelId 模型 ID
 */
function selectModel(modelId: IdType): void {
  emit('update:selectedModelId', modelId)
  modelMenuOpen.value = false
}

/**
 * 选择从网盘添加图片，关闭添加菜单并通知父组件打开网盘选择器。
 *
 * @param disk 网盘区域
 */
function chooseNetdiskImage(disk: 'public' | 'private'): void {
  attachmentMenuOpen.value = false
  emit('addNetdiskImage', disk)
}

/**
 * 触发隐藏的本地文件选择器。
 */
function triggerLocalFileUpload(): void {
  attachmentMenuOpen.value = false
  if (!props.canUploadLocal) {
    return
  }
  localFileInputRef.value?.click()
}

/**
 * 将本地选择的文件交给父组件上传，并清空 input 以允许再次选择同一文件。
 *
 * @param event 文件输入变更事件
 */
function onLocalFileChange(event: Event): void {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files || [])
  input.value = ''
  attachmentMenuOpen.value = false
  if (files.length > 0) {
    emit('addLocalFiles', files)
  }
}

/**
 * 通知父组件移除指定待发送图片。
 *
 * @param clientId 图片草稿 ID
 */
function removeAttachment(clientId: string): void {
  emit('removeAttachment', clientId)
}

/**
 * 选中授权模式后更新父组件并关闭菜单。
 *
 * @param mode 目标授权模式
 */
function selectAuthMode(mode: AiAuthMode): void {
  emit('update:authMode', mode)
  authMenuOpen.value = false
}

/**
 * 点击复合输入容器空白区域时自动聚焦到文本域，但忽略工具栏按钮点击。
 *
 * @param e 鼠标点击事件
 */
function onContainerClick(e: MouseEvent): void {
  const target = e.target as HTMLElement | null
  if (!target) {
    return
  }
  // 点击按钮、菜单、编辑器自身或引用标签时不抢焦点
  if (target.closest('button, .v-overlay, [contenteditable="true"], .ai-file-ref')) {
    return
  }
  editorRef.value?.focus()
}
</script>

<script lang="ts">
import { defineComponent } from 'vue'

export default defineComponent({
  name: 'AiChatInput'
})
</script>

<style scoped lang="scss">
.ai-chat-input {
  position: relative;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.18);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;

  &:hover {
    border-color: rgba(var(--v-theme-on-surface), 0.32);
  }

  &--focused {
    border-color: rgb(var(--v-theme-primary));
    box-shadow: 0 0 0 1px rgba(var(--v-theme-primary), 0.25);

    &:hover {
      border-color: rgb(var(--v-theme-primary));
    }
  }
}

.attachment-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 0 4px 8px;
}

.attachment-item {
  position: relative;
  width: 64px;
  height: 64px;
  overflow: hidden;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.16);
  border-radius: 8px;
  background: rgba(var(--v-theme-on-surface), 0.04);
}

.attachment-item > img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.attachment-item__placeholder,
.attachment-item__mask {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
}

.attachment-item__mask {
  position: absolute;
  inset: 0;
  background: rgba(var(--v-theme-surface), 0.72);
}

.attachment-item__remove {
  position: absolute;
  top: 2px;
  right: 2px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  color: rgb(var(--v-theme-on-surface));
  background: rgba(var(--v-theme-surface), 0.9);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  cursor: pointer;
}

.attachment-item__remove:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.ai-chat-editor {
  min-height: 50px;
  max-height: 150px;
  padding-top: 4px;
  padding-bottom: 4px;
  overflow-y: auto;
  outline: none;
  cursor: text;
  font-size: 14px;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-word;

  &:empty::before {
    content: attr(data-placeholder);
    color: rgba(var(--v-theme-on-surface), 0.5);
    pointer-events: none;
  }
}

.toolbar-chip {
  height: 28px;
  min-width: 0;
  font-size: 12px;
  letter-spacing: normal;
}

.model-chip {
  max-width: 220px;

  :deep(.v-btn__content) {
    min-width: 0;
    max-width: 100%;
  }
}

.chip-label {
  line-height: 1.2;
}

.model-menu-list {
  max-height: 280px;
  overflow-y: auto;
}

.auth-option-desc {
  white-space: normal;
  line-height: 1.4;
}

.mcp-menu-list {
  max-height: 320px;
  overflow-y: auto;
}

.mcp-menu-item {
  min-height: 40px;
}

.mcp-switch {
  flex: none;

  :deep(.v-selection-control) {
    min-height: 28px;
  }
}
</style>
