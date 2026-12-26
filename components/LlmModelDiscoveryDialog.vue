<template>
  <div class="llm-model-discovery">
    <v-alert
      v-if="!props.openRouterAvailable"
      type="warning"
      variant="tonal"
      density="compact"
      class="mb-3"
      :text="warningText"
    />

    <v-list v-if="candidates.length > 0" density="compact" class="border rounded pa-0">
      <v-list-item
        v-for="item in candidates"
        :key="item.modelId"
        density="comfortable"
      >
        <template #prepend>
          <v-icon icon="mdi-brain" class="mr-2" />
        </template>
        <v-list-item-title class="text-body-2 font-weight-medium text-break">
          {{ item.modelId }}
        </v-list-item-title>
        <v-list-item-subtitle class="discovery-meta mt-1">
          <span>上下文：{{ formatContextLength(item.contextLength) }}</span>
          <span
            v-for="(modality, index) in item.inputModalities || []"
            :key="modality + '-' + index"
            class="d-inline-flex align-center"
            :title="getInputModalityLabel(modality)"
          >
            <template v-if="getInputModalityIcon(modality)">
              <v-icon :icon="getInputModalityIcon(modality)" size="small" class="mr-1" />
              <span>{{ getInputModalityLabel(modality) }}</span>
            </template>
            <v-chip v-else size="x-small">{{ modality }}</v-chip>
          </span>
          <span v-if="!item.metadataMatched" class="text-medium-emphasis">元数据未获取</span>
        </v-list-item-subtitle>
        <template #append>
          <v-btn
            color="primary"
            variant="tonal"
            size="small"
            prepend-icon="mdi-plus"
            :loading="addingModelId === item.modelId"
            :disabled="addingModelId !== null && addingModelId !== item.modelId"
            @click="handleAdd(item)"
          >
            添加
          </v-btn>
        </template>
      </v-list-item>
    </v-list>
    <v-alert
      v-else
      type="info"
      variant="tonal"
      density="compact"
      text="暂无可添加的模型，可能该提供商返回的模型均已配置或未返回任何模型"
    />

    <div v-if="candidates.length > 0" class="text-caption text-medium-emphasis mt-2">
      已配置的模型已自动排除，添加成功后会从待选列表移除。
    </div>
  </div>
</template>

<script setup lang="ts">
import type { LlmModelDiscoveryItem } from '../model'
import {
  formatContextLength,
  getInputModalityIcon,
  getInputModalityLabel
} from '../utils/llmModel'

const props = defineProps({
  /** 待展示的未配置模型候选列表 */
  candidates: {
    type: Array as PropType<LlmModelDiscoveryItem[]>,
    required: true
  },
  /** 本次是否有可用的 OpenRouter 模型元数据 */
  openRouterAvailable: {
    type: Boolean,
    required: true
  },
  /** OpenRouter 元数据不可用时的降级提示 */
  metadataWarning: {
    type: String as PropType<string | null | undefined>,
    default: null
  },
  /**
   * 添加候选模型的回调，由父组件负责本地暂存或立即持久化
   * @param item 待添加的模型条目
   * @returns 添加成功返回 true，失败返回 false
   */
  addCandidate: {
    type: Function as PropType<(item: LlmModelDiscoveryItem) => Promise<boolean>>,
    required: true
  }
})

/** 当前待选模型列表（打开对话框时从父组件传入的候选快照复制） */
const candidates = ref<LlmModelDiscoveryItem[]>(
  props.candidates.map(item => ({
    ...item,
    inputModalities: [...(item.inputModalities || [])]
  }))
)

/** 正在添加中的模型 ID，用于行内 Loading 和防止重复点击 */
const addingModelId = ref<string | null>(null)

/** 元数据不可用时的提示文案 */
const warningText = computed(
  () => props.metadataWarning || 'OpenRouter 模型元数据暂时不可用，以下仍为提供商返回的全部模型，可正常添加'
)

/**
 * 将单个模型加入提供商模型列表，成功后从待选列表移除。
 * @param item 待添加的模型条目
 */
async function handleAdd(item: LlmModelDiscoveryItem) {
  if (addingModelId.value !== null) return
  addingModelId.value = item.modelId
  try {
    const added = await props.addCandidate(item)
    if (added) {
      candidates.value = candidates.value.filter(candidate => candidate.modelId !== item.modelId)
    }
  } catch (err: any) {
    window.SfcUtils.snackbar(typeof err === 'string' ? err : err?.msg || err?.message || '添加模型失败')
  } finally {
    addingModelId.value = null
  }
}
</script>

<style scoped>
.discovery-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  white-space: normal;
}
</style>

<script lang="ts">
import { defineComponent, PropType, ref, computed } from 'vue'

export default defineComponent({
  name: 'LlmModelDiscoveryDialog'
})
</script>
