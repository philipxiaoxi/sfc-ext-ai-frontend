<template>
  <div
    class="ai-chat-input rounded-lg bg-surface pa-2"
    :class="{ 'ai-chat-input--focused': isFocused }"
    @click="onContainerClick"
  >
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
              <VIcon icon="mdi-creation-outline" size="15" class="mr-1 flex-shrink-0" />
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
      </div>

      <!-- 右侧：发送 / 停止按钮 -->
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
</template>

<script setup lang="ts">
import { computed, ref, type PropType } from 'vue'
import type { AiAuthMode, ModelSelectItem } from '../model'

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
    type: Number as PropType<number | null>,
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
  }
})

const emit = defineEmits<{
  /** 更新输入文本 */
  (e: 'update:modelValue', value: string): void
  /** 更新选中模型 ID */
  (e: 'update:selectedModelId', value: number): void
  /** 更新授权模式 */
  (e: 'update:authMode', value: AiAuthMode): void
  /** 触发发送消息 */
  (e: 'send'): void
  /** 触发停止响应 */
  (e: 'stop'): void
}>()

/** VTextarea 组件实例引用 */
const textareaRef = ref<{ focus?: () => void } | null>(null)
/** 文本域是否处于聚焦状态，用于高亮外框 */
const isFocused = ref(false)
/** 模型选择菜单开关状态 */
const modelMenuOpen = ref(false)
/** 授权模式菜单开关状态 */
const authMenuOpen = ref(false)

/** 当前选中的模型选项对象 */
const currentModelOption = computed(() => {
  if (props.selectedModelId == null) {
    return null
  }
  return props.modelOptions.find(
    (item): item is Extract<ModelSelectItem, { value: number }> =>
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
  return !props.isWaitingForResponse && props.modelValue.trim().length > 0 && props.selectedModelId != null
})

/** 发送按钮悬浮提示文案 */
const sendButtonTitle = computed(() => {
  if (props.selectedModelId == null) {
    return '请先选择模型'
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
function selectModel(modelId: number): void {
  emit('update:selectedModelId', modelId)
  modelMenuOpen.value = false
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
</style>
