<template>
  <div
    v-if="hasUsage"
    class="ai-usage-status-bar d-flex align-center justify-space-between ga-2 mt-2"
  >
    <!-- 左侧：会话累计用量与缓存命中率，点击弹出明细气泡 -->
    <VMenu
      location="top start"
      :offset="8"
      :close-on-content-click="false"
    >
      <template #activator="{ props: menuProps }">
        <button
          v-bind="menuProps"
          type="button"
          class="usage-trigger d-inline-flex align-center ga-1 rounded px-1"
          title="点击查看 Token 用量明细"
        >
          <VIcon icon="mdi-database" size="12" class="trigger-icon flex-shrink-0" />
          <span class="trigger-text usage-num">{{ compactTotalTokens }}</span>
          <span class="trigger-text usage-dot">·</span>
          <span class="trigger-text">缓存命中 <span class="usage-num">{{ cacheHitRateText }}</span></span>
        </button>
      </template>

      <VCard
        min-width="230"
        max-width="280"
        color="surface"
        class="text-on-surface"
        elevation="4"
      >
        <VCardText class="pa-3">
          <div class="text-subtitle-2 font-weight-medium mb-2 d-flex align-center ga-1">
            <VIcon icon="mdi-database" size="15" color="primary" />
            <span>Token 用量</span>
          </div>
          <div class="d-flex flex-column ga-1 text-caption">
            <div class="d-flex justify-space-between ga-4">
              <span class="text-medium-emphasis">总计</span>
              <span class="font-weight-medium usage-num">{{ formatExact(totalTokens) }}</span>
            </div>
            <VDivider class="my-1" />
            <div class="d-flex justify-space-between ga-4">
              <span class="text-medium-emphasis">输入</span>
              <span class="usage-num">{{ formatExact(usage!.inputTokens) }}</span>
            </div>
            <div class="d-flex justify-space-between ga-4">
              <span class="text-medium-emphasis">缓存输入</span>
              <span class="usage-num">{{ formatExact(usage!.cachedInputTokens) }}</span>
            </div>
            <div class="d-flex justify-space-between ga-4">
              <span class="text-medium-emphasis">输出</span>
              <span class="usage-num">{{ formatExact(usage!.outputTokens) }}</span>
            </div>
            <VDivider class="my-1" />
            <div class="d-flex justify-space-between ga-4">
              <span class="text-medium-emphasis">缓存命中率</span>
              <span class="font-weight-medium usage-num">{{ cacheHitRateText }}</span>
            </div>
          </div>
        </VCardText>
      </VCard>
    </VMenu>

    <!-- 右侧：当前上下文占用比例，点击弹出上下文详情气泡 -->
    <VMenu
      location="top end"
      :offset="8"
      :close-on-content-click="false"
    >
      <template #activator="{ props: menuProps }">
        <button
          v-bind="menuProps"
          type="button"
          class="usage-trigger d-inline-flex align-center ga-1 rounded px-1"
          :class="contextTextClass"
          title="点击查看上下文占用详情"
        >
          <VProgressCircular
            :model-value="hasContextLimit ? contextProgressValue : 0"
            :size="12"
            :width="2"
            :color="contextRingColor"
            class="trigger-ring flex-shrink-0"
          />
          <span v-if="hasContextLimit" class="trigger-text">上下文 <span class="usage-num">{{ contextRatioText }}</span></span>
          <span v-else class="trigger-text">上下文 <span class="usage-num">{{ compactContextTokens }}</span></span>
        </button>
      </template>

      <VCard
        min-width="240"
        max-width="300"
        color="surface"
        class="text-on-surface"
        elevation="4"
      >
        <VCardText class="pa-3">
          <div class="text-subtitle-2 font-weight-medium mb-2 d-flex align-center ga-1">
            <VProgressCircular
              :model-value="hasContextLimit ? contextProgressValue : 0"
              :size="15"
              :width="2"
              :color="contextProgressColor"
              class="flex-shrink-0"
            />
            <span>上下文占用</span>
          </div>

          <div class="d-flex justify-space-between align-center ga-3 text-caption mb-2">
            <span class="text-medium-emphasis flex-shrink-0">当前模型</span>
            <span class="font-weight-medium text-truncate">{{ currentModelName }}</span>
          </div>

          <template v-if="hasContextLimit">
            <VProgressLinear
              :model-value="contextProgressValue"
              :color="contextProgressColor"
              height="6"
              rounded
              class="mb-2"
            />
            <div class="d-flex justify-space-between align-center ga-3 text-caption">
              <span class="text-medium-emphasis">已用 / 上限</span>
              <span class="font-weight-medium usage-num">
                {{ formatExact(contextTokens) }} / {{ formatExact(contextLimit!) }} ({{ contextRatioText }})
              </span>
            </div>
          </template>

          <template v-else>
            <div class="d-flex justify-space-between align-center ga-3 text-caption mb-2">
              <span class="text-medium-emphasis">当前已用</span>
              <span class="font-weight-medium usage-num">{{ formatExact(contextTokens) }} tokens</span>
            </div>
            <div class="text-caption text-medium-emphasis">
              当前模型未配置上下文长度上限
            </div>
          </template>
        </VCardText>
      </VCard>
    </VMenu>
  </div>
</template>

<script setup lang="ts">
import { computed, type PropType } from 'vue'
import type { AiTokenUsage, LlmModel } from '../model'
import { formatCompactTokenCount, formatPercent } from '../core/ChatTurnModel'

const props = defineProps({
  /** 当前会话的 Token 用量统计，无数据时为 null */
  usage: {
    type: Object as PropType<AiTokenUsage | null>,
    default: null
  },
  /** 当前下拉框选中的模型配置，用于获取上下文上限和模型名称 */
  model: {
    type: Object as PropType<LlmModel | null>,
    default: null
  }
})

/** 是否存在可展示的有效用量数据。 */
const hasUsage = computed(() => {
  const u = props.usage
  return u != null && (u.inputTokens > 0 || u.outputTokens > 0 || u.contextTokens > 0)
})

/** 会话累计总消耗 token（输入 + 输出）。 */
const totalTokens = computed(() => {
  const u = props.usage
  return u ? u.inputTokens + u.outputTokens : 0
})

/** 紧凑格式的总消耗 token 文本。 */
const compactTotalTokens = computed(() => formatCompactTokenCount(totalTokens.value))

/** 缓存命中率文本（缓存输入 / 总输入）。 */
const cacheHitRateText = computed(() => {
  const u = props.usage
  if (!u || u.inputTokens <= 0) {
    return '0%'
  }
  return formatPercent(u.cachedInputTokens / u.inputTokens, 1)
})

/** 当前最近一次请求的上下文占用 token 数。 */
const contextTokens = computed(() => props.usage?.contextTokens ?? 0)

/** 紧凑格式的当前上下文占用 token 文本。 */
const compactContextTokens = computed(() => formatCompactTokenCount(contextTokens.value))

/** 当前选中模型配置的上下文长度上限；未配置或非法时为 null。 */
const contextLimit = computed<number | null>(() => {
  const limit = props.model?.contextLength
  return limit != null && Number.isFinite(limit) && limit > 0 ? limit : null
})

/** 当前模型是否配置了有效的上下文长度上限。 */
const hasContextLimit = computed(() => contextLimit.value != null)

/** 上下文占用比例（0~1+）；未配置上限时为 null。 */
const contextRatio = computed<number | null>(() => {
  if (contextLimit.value == null) {
    return null
  }
  return contextTokens.value / contextLimit.value
})

/** 上下文占用百分比文本。 */
const contextRatioText = computed(() => {
  if (contextRatio.value == null) {
    return '--'
  }
  return formatPercent(contextRatio.value, 1)
})

/** 进度条绑定值（0~100）。 */
const contextProgressValue = computed(() => {
  if (contextRatio.value == null) {
    return 0
  }
  return Math.min(100, Math.max(0, contextRatio.value * 100))
})

/** 上下文高水位语义色：≥90% error，≥70% warning，其余为 primary。 */
const contextProgressColor = computed(() => {
  const ratio = contextRatio.value
  if (ratio == null) {
    return 'primary'
  }
  if (ratio >= 0.9) {
    return 'error'
  }
  if (ratio >= 0.7) {
    return 'warning'
  }
  return 'primary'
})

/** 底部触发器环形进度条颜色：常态柔和跟随文字色，高水位切换警告/危险色。 */
const contextRingColor = computed(() => {
  const ratio = contextRatio.value
  if (ratio != null && ratio >= 0.9) {
    return 'error'
  }
  if (ratio != null && ratio >= 0.7) {
    return 'warning'
  }
  return undefined
})

/** 底部右侧上下文按钮的文字颜色类名，高水位时自动高亮提示。 */
const contextTextClass = computed(() => {
  const ratio = contextRatio.value
  if (ratio == null) {
    return ''
  }
  if (ratio >= 0.9) {
    return 'text-error'
  }
  if (ratio >= 0.7) {
    return 'text-warning'
  }
  return ''
})

/** 当前选中模型的展示名称。 */
const currentModelName = computed(() => props.model?.modelId || '未选择模型')

/**
 * 将整数格式化为带千分位分隔符的精确数字字符串。
 *
 * @param count token 数值
 * @returns 千分位格式文本
 */
function formatExact(count: number): string {
  return Math.max(0, Math.floor(count)).toLocaleString('en-US')
}
</script>

<script lang="ts">
import { defineComponent } from 'vue'

export default defineComponent({
  name: 'AiUsageStatusBar'
})
</script>

<style scoped lang="scss">
.ai-usage-status-bar {
  font-size: 11px;
  line-height: 1;
}

.usage-trigger {
  height: 20px;
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: inherit;
  line-height: 1;
  color: rgba(var(--v-theme-on-surface), 0.45);
  transition: color 0.15s ease, background-color 0.15s ease;

  &:hover {
    color: rgba(var(--v-theme-on-surface), 0.75);
    background-color: rgba(var(--v-theme-on-surface), 0.05);
  }
}

.trigger-icon,
.trigger-ring {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}

.trigger-text {
  display: inline-flex;
  align-items: center;
  line-height: 1;
  gap: 2px;
}

.usage-num {
  font-variant-numeric: tabular-nums;
}

.usage-dot {
  opacity: 0.6;
}
</style>
