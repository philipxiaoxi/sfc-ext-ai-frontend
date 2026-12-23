<template>
  <div class="ai-tool-call">
    <button
      type="button"
      class="tool-call-toggle"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <VIcon
        :icon="expanded ? 'mdi-chevron-down' : 'mdi-chevron-right'"
        size="14"
        class="mr-1"
      />
      <VIcon icon="mdi-wrench-outline" size="14" class="mr-1" />
      <span class="text-truncate">{{ tool.name }}</span>
      <VIcon
        v-if="tool.status === 'pending'"
        icon="mdi-loading mdi-spin"
        color="primary"
        size="14"
        class="ml-2"
      />
      <VIcon
        v-else-if="tool.status === 'SUCCESS'"
        icon="mdi-check-circle"
        color="success"
        size="14"
        class="ml-2"
      />
      <VIcon
        v-else-if="tool.status === 'ERROR'"
        icon="mdi-alert-circle"
        color="error"
        size="14"
        class="ml-2"
      />
      <VIcon
        v-else
        icon="mdi-cancel"
        color="disabled"
        size="14"
        class="ml-2"
      />
    </button>
    <div v-if="expanded" class="tool-detail mt-1">
      <pre class="tool-args-pre tip pa-2 ma-0">IN: {{ tool.arguments }}
OUT: {{ output }}</pre>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ToolProcessItem } from '../model'

/**
 * 单次工具调用的展示组件属性。
 */
interface Props {
  /** 要展示的工具调用 */
  tool: ToolProcessItem
}

const props = defineProps<Props>()

/** 当前工具调用的入参与输出明细是否展开。 */
const expanded = ref(false)

/**
 * 工具的输出文本；没有输出时显示占位，失败时优先展示错误信息。
 */
const output = computed(() => props.tool.errorMessage || props.tool.result || '(无返回)')
</script>

<style scoped>
.tool-call-toggle {
  display: flex;
  align-items: center;
  width: 100%;
  min-width: 0;
  padding: 4px 6px;
  border: 0;
  border-radius: 4px;
  color: rgba(var(--v-theme-on-surface), 0.82);
  background: transparent;
  font: inherit;
  font-size: 12px;
  line-height: 1.5;
  text-align: left;
  cursor: pointer;
  user-select: none;
  transition: background-color 0.15s ease;
}

.tool-call-toggle:hover {
  background-color: rgba(var(--v-theme-on-surface), 0.05);
}

.tool-detail {
  padding-left: 20px;
}

.tool-args-pre {
  background-color: rgba(var(--v-theme-on-surface), 0.04);
  border-radius: 4px;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 160px;
  overflow: auto;
  font-size: 10px;
}
</style>
