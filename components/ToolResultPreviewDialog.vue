<template>
  <div class="tool-result-preview">
    <div class="text-caption text-medium-emphasis text-truncate mb-3">
      <span v-if="toolName" class="font-weight-medium mr-2">{{ toolName }}</span>
      <span v-if="toolCallId">ID: {{ toolCallId }}</span>
    </div>

    <div class="detail-section mb-3">
      <div class="d-flex align-center justify-space-between mb-1">
        <span class="text-caption font-weight-medium">IN（参数）</span>
        <VBtn
          size="x-small"
          variant="tonal"
          prepend-icon="mdi-content-copy"
          :disabled="!argumentsText"
          @click="copyText(argumentsText, '参数')"
        >
          复制参数
        </VBtn>
      </div>
      <pre class="tool-result-pre pa-3 ma-0">{{ argumentsText || '(无参数)' }}</pre>
    </div>

    <div class="detail-section">
      <div class="d-flex align-center justify-space-between mb-1">
        <span class="text-caption font-weight-medium">OUT（结果）</span>
        <VBtn
          size="x-small"
          variant="tonal"
          prepend-icon="mdi-content-copy"
          :disabled="!resultText"
          @click="copyText(resultText, '结果')"
        >
          复制结果
        </VBtn>
      </div>
      <pre class="tool-result-pre pa-3 ma-0">{{ resultText || '(无返回)' }}</pre>
    </div>
  </div>
</template>

<script setup lang="ts">
import SfcUtils from 'sfc-common/utils/SfcUtils'

/**
 * 大体积工具调用详情预览弹窗组件属性（同时展示输入参数与执行结果）。
 */
interface Props {
  /** 完整的工具输入参数文本 */
  argumentsText: string
  /** 完整的工具执行结果文本 */
  resultText: string
  /** 工具名称 */
  toolName?: string
  /** 工具调用 ID */
  toolCallId?: string
}

defineProps<Props>()

/**
 * 将指定文本复制到系统剪贴板。
 *
 * @param text 待复制文本
 * @param label 字段显示名称，用于提示文案
 */
async function copyText(text: string, label: string): Promise<void> {
  if (!text) {
    return
  }
  try {
    // 优先使用现代 Clipboard API
    await navigator.clipboard.writeText(text)
    SfcUtils.snackbar(`${label}已复制到剪贴板`)
  } catch {
    // 降级：通过临时 textarea 执行复制命令
    try {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
      SfcUtils.snackbar(`${label}已复制到剪贴板`)
    } catch {
      SfcUtils.snackbar('复制失败，请手动选择内容复制')
    }
  }
}
</script>

<style scoped>
.tool-result-preview {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.detail-section {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.tool-result-pre {
  background-color: rgba(var(--v-theme-on-surface), 0.04);
  border-radius: 6px;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 32vh;
  overflow: auto;
  font-size: 12px;
  line-height: 1.5;
}
</style>
