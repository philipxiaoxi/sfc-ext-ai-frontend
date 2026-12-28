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
    <AiMediaGallery
      v-if="tool.attachments?.length"
      :attachments="tool.attachments"
      class="tool-media mt-1 mb-1"
    />
    <div v-if="expanded" class="tool-detail mt-1">
      <pre class="tool-args-pre tip pa-2 ma-0"><template v-if="showLargeArgumentsLink">IN: （参数较大，<button type="button" class="tool-result-link" :disabled="loadingDetail" @click="viewToolDetail">{{ loadingDetail ? '加载中...' : '点击查看' }}</button>）</template><template v-else>IN: {{ tool.arguments }}</template>
<template v-if="showLargeResultLink">OUT: （结果较大，<button type="button" class="tool-result-link" :disabled="loadingDetail" @click="viewToolDetail">{{ loadingDetail ? '加载中...' : '点击查看' }}</button>）</template><template v-else>OUT: {{ output }}</template></pre>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import SfcUtils from 'sfc-common/utils/SfcUtils'
import { ConversationApi } from '../api'
import type { ToolCallDetailVo, ToolProcessItem } from '../model'
import ToolResultPreviewDialog from './ToolResultPreviewDialog.vue'
import AiMediaGallery from './AiMediaGallery.vue'

/**
 * 单次工具调用的展示组件属性。
 */
interface Props {
  /** 要展示的工具调用 */
  tool: ToolProcessItem
  /** 当前会话 ID，用于按需查询大体积工具调用详情 */
  conversationId?: string | null
}

const props = defineProps<Props>()

/** 当前工具调用的入参与输出明细是否展开。 */
const expanded = ref(false)

/** 是否正在请求工具调用完整详情。 */
const loadingDetail = ref(false)

/** 已拉取并缓存的工具调用完整详情，避免重复请求。 */
const cachedDetail = ref<ToolCallDetailVo | null>(null)

/**
 * 是否在 IN 行展示“参数较大，点击查看”占位链接。
 */
const showLargeArgumentsLink = computed(() => {
  return Boolean(props.tool.argumentsTooLarge)
})

/**
 * 是否在 OUT 行展示“结果较大，点击查看”占位链接。
 */
const showLargeResultLink = computed(() => {
  return Boolean(props.tool.resultTooLarge && !props.tool.errorMessage)
})

/**
 * 工具的输出文本；没有输出时显示占位，失败时优先展示错误信息。
 */
const output = computed(() => props.tool.errorMessage || props.tool.result || '(无返回)')

/**
 * 将后端返回的未知值格式化为可展示文本。
 *
 * @param value 原始值
 * @returns 字符串形式的内容
 */
function formatDetailText(value: unknown): string {
  if (value == null) {
    return ''
  }
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2)
}

/**
 * 打开工具调用完整详情预览弹窗（同时展示参数与结果）。
 *
 * @param detail 工具调用详情
 */
function openPreviewDialog(detail: ToolCallDetailVo): void {
  const argumentsText = formatDetailText(detail.arguments ?? props.tool.arguments)
  const resultText = formatDetailText(detail.result ?? props.tool.errorMessage ?? props.tool.result)
  SfcUtils.openComponentDialog(ToolResultPreviewDialog, {
    title: `工具调用详情 - ${detail.toolName || props.tool.name}`,
    props: {
      argumentsText,
      resultText,
      toolName: detail.toolName || props.tool.name,
      toolCallId: props.tool.id
    },
    extraDialogOptions: {
      maxWidth: '760px'
    },
    showCancel: false
  })
}

/**
 * 按会话 ID 与工具调用 ID 拉取完整详情并弹窗展示；成功后缓存避免重复请求。
 */
async function viewToolDetail(): Promise<void> {
  if (cachedDetail.value != null) {
    openPreviewDialog(cachedDetail.value)
    return
  }
  if (!props.conversationId) {
    SfcUtils.snackbar('当前会话尚未就绪，暂无法查询详情')
    return
  }
  loadingDetail.value = true
  try {
    const res = await SfcUtils.request(
      ConversationApi.getToolDetail(props.conversationId, props.tool.id)
    )
    const detail: ToolCallDetailVo = res.data?.data ?? { toolCallId: props.tool.id }
    cachedDetail.value = detail
    openPreviewDialog(detail)
  } catch (e: any) {
    const message = e?.msg || e?.message || '查询工具调用详情失败，请稍后重试'
    SfcUtils.snackbar(message)
  } finally {
    loadingDetail.value = false
  }
}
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

.tool-media {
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

.tool-result-link {
  padding: 0;
  border: 0;
  background: transparent;
  color: rgb(var(--v-theme-primary));
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.tool-result-link:disabled {
  opacity: 0.6;
  cursor: wait;
}
</style>
