<template>
  <span
    class="ai-file-ref is-interactive"
    :class="{ 'is-directory': isDirectory }"
    :title="title"
    :aria-label="title"
    role="button"
    tabindex="0"
    data-file-ref="true"
    :data-file-disk="reference.disk"
    :data-file-path="reference.path"
    @click="emit('open', reference)"
    @keydown="onKeydown"
  >
    <i
      class="mdi ai-file-ref__icon"
      :class="isDirectory ? 'mdi-folder-outline' : 'mdi-file-document-outline'"
      aria-hidden="true"
    />
    <span class="ai-file-ref__name">{{ reference.name }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed, type PropType } from 'vue'
import {
  formatFileReferenceTitle,
  isDirectoryFileReference,
  type NetdiskFileReference
} from '../core/fileReference'

const props = defineProps({
  /** 要展示的网盘文件引用 */
  reference: {
    type: Object as PropType<NetdiskFileReference>,
    required: true
  }
})

const emit = defineEmits<{
  /** 用户点击引用标签或使用键盘激活时请求打开对应文件或目录 */
  (e: 'open', reference: NetdiskFileReference): void
}>()

/** 悬浮时展示的网盘类型与完整路径 */
const title = computed(() => formatFileReferenceTitle(props.reference))

/** 当前引用是否指向目录 */
const isDirectory = computed(() => isDirectoryFileReference(props.reference))

/**
 * 处理键盘激活，使引用标签可通过 Enter 或空格打开。
 *
 * @param event 键盘事件
 */
function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Enter' && event.key !== ' ') {
    return
  }
  event.preventDefault()
  emit('open', props.reference)
}
</script>

<script lang="ts">
import { defineComponent } from 'vue'

export default defineComponent({
  name: 'AiFileReferenceChip'
})
</script>

<style lang="scss">
.ai-file-ref {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  max-width: 100%;
  margin: 0 1px;
  padding: 0 6px;
  border: 1px solid rgba(var(--v-theme-primary), 0.24);
  border-radius: 4px;
  background-color: rgba(var(--v-theme-primary), 0.12);
  color: rgb(var(--v-theme-primary));
  font-size: 0.95em;
  font-weight: 500;
  line-height: 1.5;
  vertical-align: baseline;
  white-space: nowrap;
}

.ai-file-ref.is-interactive {
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.ai-file-ref.is-interactive:hover {
  border-color: rgba(var(--v-theme-primary), 0.6);
  background-color: rgba(var(--v-theme-primary), 0.22);
  box-shadow: 0 1px 4px rgba(var(--v-theme-primary), 0.22);
}

.ai-file-ref.is-interactive:focus-visible {
  outline: 2px solid rgba(var(--v-theme-primary), 0.65);
  outline-offset: 1px;
}

.ai-file-ref__icon {
  flex: none;
  font-size: 1.05em;
  line-height: 1;
  opacity: 0.85;
}

.ai-file-ref__name {
  min-width: 0;
  max-width: 280px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 用户消息气泡位于主色背景上，引用标签改用反色以保证可读性 */
.user-message-bubble .ai-file-ref {
  border-color: rgba(var(--v-theme-on-primary), 0.35);
  background-color: rgba(var(--v-theme-on-primary), 0.22);
  color: rgb(var(--v-theme-on-primary));
}

.user-message-bubble .ai-file-ref.is-interactive:hover {
  border-color: rgba(var(--v-theme-on-primary), 0.7);
  background-color: rgba(var(--v-theme-on-primary), 0.34);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.16);
}

.user-message-bubble .ai-file-ref.is-interactive:focus-visible {
  outline-color: rgba(var(--v-theme-on-primary), 0.85);
}

/* 输入框中的引用标签由脚本动态创建，关闭文本选择避免退格时只删掉标签内部文字 */
.ai-chat-editor .ai-file-ref {
  cursor: default;
  user-select: none;
}
</style>
