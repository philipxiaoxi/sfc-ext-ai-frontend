<template>
  <span
    class="ai-file-ref"
    :title="title"
    :aria-label="title"
    data-file-ref="true"
    :data-file-disk="reference.disk"
    :data-file-path="reference.path"
  >
    <i class="mdi mdi-file-document-outline ai-file-ref__icon" aria-hidden="true" />
    <span class="ai-file-ref__name">{{ reference.name }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed, type PropType } from 'vue'
import { formatFileReferenceTitle, type NetdiskFileReference } from '../core/fileReference'

const props = defineProps({
  /** 要展示的网盘文件引用 */
  reference: {
    type: Object as PropType<NetdiskFileReference>,
    required: true
  }
})

/** 悬浮时展示的网盘类型与完整路径 */
const title = computed(() => formatFileReferenceTitle(props.reference))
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

/* 输入框中的引用标签由脚本动态创建，关闭文本选择避免退格时只删掉标签内部文字 */
.ai-chat-editor .ai-file-ref {
  cursor: default;
  user-select: none;
}
</style>
