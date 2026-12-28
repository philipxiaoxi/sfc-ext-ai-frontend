<template>
  <div class="ai-assistant-turn">
    <template v-for="segment in segments" :key="segment.key">
      <AiProcessBlock
        v-if="segment.type === 'process'"
        :items="segment.items"
        :duration-ms="segment.durationMs"
        :running="segment.running"
        :conversation-id="conversationId"
      />
      <div
        v-else
        class="assistant-answer message-bubble px-4"
        @click="onAssistantContentClick"
        @keydown="onAssistantContentKeydown"
      >
        <MarkdownView :content="renderAssistantContent(segment.item.content)" class="ai-markdown" />
      </div>
    </template>

    <div v-if="showTurnStatus" class="turn-status">
      <div class="turn-status-summary">
        <VIcon :icon="statusIcon" :color="statusColor" size="14" class="turn-status-icon" />
        <span class="turn-status-text">{{ statusText }}</span>
        <template v-if="statusModelName">
          <span class="turn-status-separator">·</span>
          <span class="turn-status-model">{{ statusModelName }}</span>
        </template>
      </div>
      <div v-if="statusReason" class="turn-status-reason">{{ statusReason }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { MarkdownView } from 'sfc-common/components'
import type { ChatTurn, FoldProcessItem, TextProcessItem } from '../model'
import { formatElapsedTime } from '../core/ChatTurnModel'
import {
  createNetdiskFileReference,
  renderFileReferencesInMarkdown,
  type NetdiskFileReference
} from '../core/fileReference'
import { openNetdiskFileReference } from '../core/openFileReference'
import AiProcessBlock from './AiProcessBlock.vue'

/**
 * AI 助手轮次中的一个展示片段。
 */
type TurnSegment =
  | {
      type: 'process'
      key: string
      items: FoldProcessItem[]
      durationMs?: number
      running: boolean
    }
  | { type: 'text'; key: string; item: TextProcessItem }

/**
 * AI 助手轮次组件属性。
 */
interface Props {
  /** 要渲染的完整处理轮次 */
  turn: ChatTurn
  /** 父级每秒更新的当前时间戳，用于运行中耗时 */
  now: number
  /** 当前会话 ID，用于透传给工具调用组件按需查询大结果 */
  conversationId?: string | null
}

const props = defineProps<Props>()

/**
 * 按正文消息切分轮次：相邻思考和工具调用组成一个折叠组，正文独立展示并分隔前后组。
 */
const segments = computed<TurnSegment[]>(() => {
  const result: TurnSegment[] = []
  let processItems: FoldProcessItem[] = []
  let groupIndex = 0

  /**
   * 结束当前连续折叠组并放入展示序列。
   *
   * @param boundary 紧跟在折叠组后的正文；末尾分组没有该边界
   */
  const flushProcess = (boundary?: TextProcessItem): void => {
    if (processItems.length === 0) {
      return
    }
    let durationMs = props.turn.groupDurations?.[groupIndex]
    const startedAt = processItems[0].createdAt
    if (durationMs == null && startedAt != null) {
      let endedAt: number | undefined
      if (boundary?.createdAt != null) {
        endedAt = boundary.createdAt
      } else if (props.turn.finishedAt != null) {
        endedAt = props.turn.finishedAt
      } else if (props.turn.status === 'running') {
        endedAt = props.now
      }
      if (endedAt != null) {
        durationMs = Math.max(0, endedAt - startedAt)
      }
    }
    result.push({
      type: 'process',
      key: `process:${processItems[0].id}`,
      items: processItems,
      durationMs,
      running: props.turn.status === 'running' && boundary == null
    })
    processItems = []
    groupIndex += 1
  }

  for (const item of props.turn.items) {
    if (item.kind === 'text') {
      flushProcess(item)
      result.push({ type: 'text', key: `text:${item.id}`, item })
    } else {
      processItems.push(item)
    }
  }
  flushProcess()
  return result
})

/**
 * 将助手回复中的网盘文件引用令牌转换为高亮标签，再交给 MarkdownView 渲染。
 *
 * @param content 助手回复的原始 Markdown 正文
 * @returns 引用令牌已转换的 Markdown 正文
 */
function renderAssistantContent(content: string): string {
  return renderFileReferencesInMarkdown(content)
}

/**
 * 从事件目标向上查找网盘引用标签并解析为文件引用。
 *
 * @param target 事件目标
 * @returns 命中的引用标签元素与网盘引用；未命中时返回 null
 */
function findReferenceFromEvent(target: EventTarget | null): {
  element: HTMLElement
  reference: NetdiskFileReference
} | null {
  if (!(target instanceof Element)) {
    return null
  }
  const element = target.closest<HTMLElement>('.ai-file-ref[data-file-disk][data-file-path]')
  if (!element) {
    return null
  }
  const { fileDisk, filePath } = element.dataset
  if ((fileDisk !== 'public' && fileDisk !== 'private') || !filePath) {
    return null
  }
  return {
    element,
    reference: createNetdiskFileReference(fileDisk, filePath)
  }
}

/**
 * 点击助手回复中的网盘引用标签时触发打开动作。
 *
 * @param event 鼠标事件
 */
function onAssistantContentClick(event: MouseEvent): void {
  const hit = findReferenceFromEvent(event.target)
  if (!hit) {
    return
  }
  event.preventDefault()
  void openNetdiskFileReference(hit.reference)
}

/**
 * 使用键盘 Enter 或空格激活助手回复中的网盘引用标签。
 *
 * @param event 键盘事件
 */
function onAssistantContentKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Enter' && event.key !== ' ') {
    return
  }
  const hit = findReferenceFromEvent(event.target)
  if (!hit) {
    return
  }
  event.preventDefault()
  void openNetdiskFileReference(hit.reference)
}

/** 当前轮次是否包含至少一个思考/工具折叠组。 */
const hasProcessSegment = computed(() => {
  return segments.value.some(segment => segment.type === 'process')
})

/**
 * 当前轮次用于展示的耗时：运行中实时计算，结束后使用冻结值。
 */
const elapsedMs = computed<number | undefined>(() => {
  if (props.turn.status === 'running') {
    return props.turn.startedAt == null ? undefined : Math.max(0, props.now - props.turn.startedAt)
  }
  return props.turn.durationMs
})

/**
 * 是否显示整轮处理状态。
 *
 * 普通直接回答完成后不保留额外状态行；等待响应、包含思考/工具处理或异常结束时显示。
 */
const showTurnStatus = computed(() => {
  const status = props.turn.status
  if (status === 'running') {
    return true
  }
  if (status === 'completed') {
    return hasProcessSegment.value
  }
  return status === 'stopped' || status === 'failed' || status === 'interrupted'
})

/**
 * 状态行图标：运行中旋转，其余状态使用对应语义图标。
 */
const statusIcon = computed(() => {
  switch (props.turn.status) {
  case 'running':
    return 'mdi-loading mdi-spin'
  case 'completed':
    return 'mdi-check-circle'
  case 'failed':
    return 'mdi-alert-circle'
  case 'stopped':
  case 'interrupted':
    return 'mdi-cancel'
  default:
    return 'mdi-information-outline'
  }
})

/**
 * 状态行图标颜色，使用 Vuetify 语义色。
 */
const statusColor = computed<string | undefined>(() => {
  switch (props.turn.status) {
  case 'running':
    return 'primary'
  case 'completed':
    return 'success'
  case 'failed':
    return 'error'
  case 'interrupted':
    return 'warning'
  default:
    return undefined
  }
})

/**
 * 整轮状态与耗时文案。
 */
const statusText = computed(() => {
  const time = elapsedMs.value
  if (props.turn.status === 'running') {
    return time == null ? 'AI助手处理中' : `AI助手处理中，已运行 ${formatElapsedTime(time)}`
  }
  const labelMap = {
    completed: '已完成',
    stopped: '已停止',
    failed: '回复失败',
    interrupted: '连接已断开',
    unknown: '处理已结束'
  } as const
  const label = labelMap[props.turn.status]
  return time == null ? label : `${label}，耗时 ${formatElapsedTime(time)}`
})

/**
 * 状态摘要行附带的模型名称，与状态文案同行展示。
 */
const statusModelName = computed(() => props.turn.modelId || '')

/**
 * 状态行附带的非默认结束原因或错误提示，独立换行展示，避免挤压状态摘要。
 */
const statusReason = computed(() => {
  const genericReasons = ['已完成', '已停止', '连接已断开']
  if (props.turn.reason && !genericReasons.includes(props.turn.reason)) {
    return props.turn.reason
  }
  return ''
})
</script>

<style scoped>
.ai-assistant-turn {
  min-width: 0;
}

.assistant-answer {
  color: rgb(var(--v-theme-on-surface));
  border-radius: 8px;
  border-bottom-left-radius: 0;
  font-size: 14px;
  line-height: 1.6;
  word-break: break-word;
}

.ai-markdown :deep(.markdown) {
  padding: 4px 0;
  font-size: 14px;
}

.ai-markdown :deep(.markdown > *) {
  margin: 4px 0;
}

.ai-markdown :deep(.markdown-code) {
  margin: 4px 0;
}

.turn-status {
  padding: 0 4px;
  color: rgba(var(--v-theme-on-surface), 0.58);
  font-size: 12px;
  line-height: 1.5;
  word-break: break-word;
}

.turn-status-summary {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.turn-status-icon {
  flex-shrink: 0;
}

.turn-status-text {
  flex-shrink: 0;
  white-space: nowrap;
}

.turn-status-separator {
  flex-shrink: 0;
}

.turn-status-model {
  min-width: 0;
  overflow-wrap: anywhere;
}

.turn-status-reason {
  margin-top: 2px;
  padding-left: 18px;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
</style>
