<template>
  <div class="ai-process-block">
    <button
      type="button"
      class="process-summary"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <VIcon
        :icon="expanded ? 'mdi-chevron-down' : 'mdi-chevron-right'"
        size="16"
        class="mr-1 flex-shrink-0"
      />
      <span>思考与工具调用</span>
      <span v-if="durationLabel" class="process-summary-time">· {{ durationLabel }}</span>
    </button>

    <div v-if="expanded" class="process-content">
      <template v-for="entry in timeline" :key="entry.key">
        <div v-if="entry.type === 'reasoning'" class="process-section">
          <button
            type="button"
            class="thinking-toggle"
            :aria-expanded="openReasoning.has(entry.item.id)"
            @click="toggleReasoning(entry.item.id)"
          >
            <VIcon
              :icon="openReasoning.has(entry.item.id) ? 'mdi-chevron-down' : 'mdi-chevron-right'"
              size="16"
            />
            <span class="font-weight-medium">Thinking</span>
          </button>
          <div v-if="openReasoning.has(entry.item.id)" class="thinking-bubble px-2 py-1 text-on-surface">
            <MarkdownView :content="entry.item.content" class="thinking-markdown" />
          </div>
        </div>

        <div v-else class="process-section">
          <AiToolCall
            v-if="entry.tools.length === 1"
            :tool="entry.tools[0]"
            :conversation-id="conversationId"
          />
          <template v-else>
            <button
              type="button"
              class="tool-group-toggle"
              :aria-expanded="openToolGroups.has(entry.key)"
              @click="toggleToolGroup(entry.key)"
            >
              <VIcon
                :icon="openToolGroups.has(entry.key) ? 'mdi-chevron-down' : 'mdi-chevron-right'"
                size="16"
              />
              <VIcon icon="mdi-wrench-outline" size="14" class="mx-1" />
              <span class="font-weight-medium">调用工具 {{ entry.tools.length }} 次</span>
            </button>
            <div v-if="openToolGroups.has(entry.key)" class="tool-group-list">
              <AiToolCall
                v-for="tool in entry.tools"
                :key="tool.id"
                :tool="tool"
                :conversation-id="conversationId"
              />
            </div>
          </template>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { MarkdownView } from 'sfc-common/components'
import type { FoldProcessItem, ReasoningProcessItem, ToolProcessItem } from '../model'
import { formatElapsedTime } from '../core/ChatTurnModel'
import AiToolCall from './AiToolCall.vue'

/**
 * 展开后的处理时间线条目。
 */
type TimelineEntry =
  | { type: 'reasoning'; key: string; item: ReasoningProcessItem }
  | { type: 'tools'; key: string; tools: ToolProcessItem[] }

/**
 * 处理块组件属性。
 */
interface Props {
  /** 同一连续折叠组内按发生顺序排列的思考与工具调用 */
  items: FoldProcessItem[]
  /** 当前最外层折叠组的耗时（毫秒） */
  durationMs?: number
  /** 当前组是否仍在运行计时 */
  running?: boolean
  /** 当前会话 ID，用于透传给工具调用组件按需查询大结果 */
  conversationId?: string | null
}

const props = defineProps<Props>()

/** 整个处理块是否展开；默认始终收起。 */
const expanded = ref(false)

/** 当前手动展开的思考项 ID 集合。 */
const openReasoning = reactive(new Set<string>())

/** 当前手动展开的工具组键集合。 */
const openToolGroups = reactive(new Set<string>())

/**
 * 把相邻工具调用合成为时间线分组；单次调用保持直接展示。
 */
const timeline = computed<TimelineEntry[]>(() => {
  const entries: TimelineEntry[] = []
  for (const item of props.items) {
    if (item.kind === 'tool') {
      const previous = entries[entries.length - 1]
      if (previous?.type === 'tools') {
        previous.tools.push(item)
      } else {
        entries.push({ type: 'tools', key: `tools:${item.id}`, tools: [item] })
      }
    } else {
      entries.push({ type: 'reasoning', key: `reasoning:${item.id}`, item })
    }
  }
  return entries
})

/**
 * 最外层折叠组标题上的耗时文案；历史数据没有耗时信息时不显示。
 */
const durationLabel = computed(() => {
  if (props.durationMs == null) {
    return ''
  }
  const elapsed = formatElapsedTime(props.durationMs)
  return props.running ? `已运行 ${elapsed}` : `耗时 ${elapsed}`
})

/**
 * 切换一段思考内容的展开状态。
 *
 * @param id 思考处理项 ID
 */
function toggleReasoning(id: string): void {
  if (openReasoning.has(id)) {
    openReasoning.delete(id)
  } else {
    openReasoning.add(id)
  }
}

/**
 * 切换一个连续工具调用组的展开状态。
 *
 * @param key 工具组键
 */
function toggleToolGroup(key: string): void {
  if (openToolGroups.has(key)) {
    openToolGroups.delete(key)
  } else {
    openToolGroups.add(key)
  }
}
</script>

<style scoped>
.ai-process-block {
  overflow: hidden;
}

.process-summary,
.thinking-toggle,
.tool-group-toggle {
  display: flex;
  align-items: center;
  width: 100%;
  border: 0;
  color: rgba(var(--v-theme-on-surface), 0.68);
  background: transparent;
  font: inherit;
  text-align: left;
  cursor: pointer;
  user-select: none;
  transition: background-color 0.15s ease;
}

.process-summary {
  padding: 6px 10px;
  font-size: 12px;
  line-height: 1.5;
}

.process-summary-time {
  margin-left: 4px;
  color: rgba(var(--v-theme-on-surface), 0.48);
  font-variant-numeric: tabular-nums;
}

.process-summary:hover,
.thinking-toggle:hover,
.tool-group-toggle:hover {
  background-color: rgba(var(--v-theme-on-surface), 0.05);
}

.process-content {
  padding: 2px 10px 8px 16px;
  border-top: 1px solid rgba(var(--v-theme-on-surface), 0.08);
}

.process-section {
  padding: 2px 0;
}

.thinking-toggle {
  width: auto;
  padding: 3px 6px 3px 2px;
  border-radius: 4px;
  font-size: 12px;
  line-height: 1.5;
}

.thinking-bubble {
  font-size: 12px;
  line-height: 1.6;
  word-break: break-word;
}

.thinking-markdown :deep(.markdown) {
  max-height: 120px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.6;
  padding: 0;
}

.thinking-markdown :deep(.markdown > *) {
  margin: 4px 0;
}

.tool-group-toggle {
  width: auto;
  padding: 3px 6px 3px 2px;
  border-radius: 4px;
  font-size: 12px;
  line-height: 1.5;
}

.tool-group-list {
  padding: 2px 0 2px 18px;
}
</style>
