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

    <!-- 多行消息输入区域：无边框融入复合容器，默认 2 行起，最多自动长高至 6 行 -->
    <VTextarea
      ref="textareaRef"
      :model-value="modelValue"
      placeholder="输入消息...（Enter 发送，Shift+Enter 换行）"
      variant="plain"
      auto-grow
      :rows="2"
      :max-rows="6"
      no-resize
      hide-details
      class="ai-chat-textarea px-1"
      @update:model-value="onTextUpdate"
      @keydown="onKeydown"
      @focus="isFocused = true"
      @blur="isFocused = false"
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
import { computed, ref, watch, type PropType } from 'vue'
import type { IdType } from 'sfc-common/model'
import type { AiAuthMode, ChatAttachmentDraft, McpAvailableItem, ModelSelectItem } from '../model'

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

/** VTextarea 组件实例引用 */
const textareaRef = ref<{ focus?: () => void } | null>(null)
/** 文本域是否处于聚焦状态，用于高亮外框 */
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
 * 同步文本域输入内容到父组件。
 *
 * @param value 最新文本值
 */
function onTextUpdate(value: string): void {
  emit('update:modelValue', value)
}

/**
 * 处理键盘按下事件：Enter 发送消息，Shift+Enter 换行，输入法合成期间忽略。
 *
 * @param e 键盘事件
 */
function onKeydown(e: KeyboardEvent): void {
  if (e.key !== 'Enter' || e.shiftKey || e.isComposing) {
    return
  }
  // 阻止 Enter 在文本域内产生多余换行符
  e.preventDefault()
  if (canSend.value) {
    emit('send')
  }
}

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
  // 点击按钮、菜单或输入框自身时不抢焦点
  if (target.closest('button, textarea, .v-overlay')) {
    return
  }
  textareaRef.value?.focus?.()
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

.ai-chat-textarea {
  :deep(.v-field) {
    // 清除 plain 变体为浮动 label 预留的顶部偏移变量，避免影响布局计算
    --v-input-padding-top: 0px;
    --v-field-padding-top: 4px;
    --v-field-padding-bottom: 4px;
  }

  :deep(.v-field__input) {
    padding-top: 4px;
    padding-bottom: 4px;
    font-size: 14px;
    line-height: 1.5;
    min-height: 50px;
    overflow-y: auto;
    // 移除 Vuetify VTextarea 默认的顶部渐变遮罩，避免首行文字和光标被裁切
    -webkit-mask-image: none;
    mask-image: none;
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
