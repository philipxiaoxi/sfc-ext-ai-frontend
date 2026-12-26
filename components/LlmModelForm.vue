<template>
  <base-form
    ref="formRef"
    :model-value="formData"
    :submit-action="submit"
    :auto-loading="true"
  >
    <v-row>
      <v-col cols="12">
        <v-text-field
          v-model="formData.modelId"
          label="模型标识"
          :rules="validators.modelId"
          placeholder="例如: deepseek-v4-flash"
        />
      </v-col>
    </v-row>
    <v-row>
      <v-col cols="12">
        <v-text-field
          v-model="contextLengthK"
          label="最大上下文长度(单位: k)"
          type="number"
          :rules="validators.contextLength"
        />
      </v-col>
    </v-row>
    <v-row>
      <v-col cols="12">
        <v-text-field
          v-model="formData.reasoningEffect"
          label="思考模式"
          placeholder="例如: max、low、none"
        />
      </v-col>
    </v-row>
    <v-row>
      <v-col cols="12">
        <div class="text-subtitle-2 font-weight-medium mb-1">支持的输入模态</div>
        <div class="d-flex flex-wrap ga-2">
          <v-checkbox
            v-for="option in LLM_MODEL_INPUT_MODALITY_OPTIONS"
            :key="option.value"
            v-model="selectedKnownModalities"
            :label="option.label"
            :value="option.value"
            color="primary"
            hide-details
            density="compact"
          />
        </div>
      </v-col>
    </v-row>
  </base-form>
</template>

<script setup lang="ts">
import { CommonForm, defineForm } from 'sfc-common'
import { Validators } from 'sfc-common'
import { computed } from 'vue'
import type { LlmModel } from '../model'
import { LLM_MODEL_INPUT_MODALITY_OPTIONS } from '../utils/llmModel'

const formRef = ref() as Ref<CommonForm>

const props = defineProps({
  /** 编辑时传入的初始模型数据，新增时传 null */
  initValue: {
    type: Object as PropType<LlmModel | null>,
    default: null
  },
  /** 所属提供商 ID */
  providerId: {
    type: Number,
    required: true
  },
  /** 用户 ID */
  uid: {
    type: Number,
    default: undefined
  }
})

const emits = defineEmits<{
  (e: 'submit'): void
}>()

/**
 * 提交表单并返回模型配置数据。
 * 由调用方（提供商表单）根据提供商是否已持久化决定立即保存还是暂存到本地列表。
 */
const submit = async() => {
  emits('submit')
  return { ...formData } as LlmModel
}

const formInst = defineForm({
  actions: {
    submit
  },
  formData: {
    modelId: '',
    contextLength: null as number | null,
    reasoningEffect: '',
    inputModalities: [] as string[],
    llmProviderId: props.providerId,
    uid: props.uid
  } as LlmModel,
  formRef: formRef,
  validators: {
    modelId: [
      Validators.notNull('模型标识不能为空')
    ],
    contextLength: [
      Validators.minNum(0)
    ]
  },
  throwError: true
})

const { formData, actions, validators, loadingRef, loadingManager } = formInst

/**
 * 已知输入模态的复选绑定值，写入时保留 OpenRouter 等来源的未知模态值
 */
const selectedKnownModalities = computed({
  get(): string[] {
    const current = formData.inputModalities || []
    return LLM_MODEL_INPUT_MODALITY_OPTIONS
      .map(option => option.value)
      .filter(value => current.includes(value))
  },
  set(values: string[]) {
    const knownValues = new Set(LLM_MODEL_INPUT_MODALITY_OPTIONS.map(option => option.value))
    const unknownValues = (formData.inputModalities || []).filter(value => !knownValues.has(value))
    formData.inputModalities = [...values, ...unknownValues]
  }
})

/**
 * 以 k 为单位的上下文长度双向绑定。
 * 显示时除以 1000，输入时乘以 1000 映射到 formData.contextLength。
 */
const contextLengthK = computed({
  get(): number | null {
    if (formData.contextLength == null) return null
    return Math.round(formData.contextLength / 1000)
  },
  set(val: any) {
    const num = Number(val)
    formData.contextLength = isNaN(num) ? undefined : num * 1000
  }
})

// 编辑模式：回填初始值
if (props.initValue) {
  Object.assign(formData, props.initValue)
  // 复制输入模态数组，避免直接修改传入的初始对象
  formData.inputModalities = [...(props.initValue.inputModalities || [])]
}

defineExpose(formInst)
</script>

<script lang="ts">
import { defineComponent, Ref, ref, PropType } from 'vue'

export default defineComponent({
  name: 'LlmModelForm'
})
</script>
