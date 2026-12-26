<template>
  <base-form
    ref="formRef"
    :model-value="formData"
    :submit-action="submit"
    :auto-loading="true"
  >
    <!-- 基本信息 -->
    <v-row>
      <v-col cols="12">
        <v-text-field
          v-model="formData.name"
          label="提供商名称"
          :rules="validators.name"
        />
      </v-col>
    </v-row>
    <v-row>
      <v-col cols="12">
        <v-select
          :model-value="formData.adapter"
          label="适配器"
          :items="adapterOptions"
          item-title="name"
          item-value="id"
          :rules="validators.adapter"
          :loading="adapterLoading"
          @update:model-value="onAdapterChange"
        >
          <template #item="{ props: itemProps, item }">
            <v-list-item v-bind="itemProps" :title="item.name">
              <template #prepend>
                <CommonIcon :icon="item.icon" size="20" class="mr-2 d-flex" />
              </template>
            </v-list-item>
          </template>
          <template #selection="{ item }">
            <div class="d-flex align-center">
              <CommonIcon :icon="item.icon" size="20" class="mr-2" />
              <span>{{ item.name }}</span>
            </div>
          </template>
        </v-select>
      </v-col>
    </v-row>
    <v-row>
      <v-col cols="12">
        <v-text-field
          v-model="formData.baseUrl"
          label="请求地址"
          :rules="validators.baseUrl"
        />
      </v-col>
    </v-row>
    <v-row>
      <v-col cols="12">
        <v-text-field
          v-model="formData.apiKey"
          label="API 密钥"
          type="password"
          :rules="validators.apiKey"
        />
      </v-col>
    </v-row>
    <v-row>
      <v-col cols="12">
        <v-text-field
          v-model="formData.modelListUrl"
          label="模型列表请求地址"
          placeholder="可选，默认使用请求地址"
        />
      </v-col>
    </v-row>
    <v-row>
      <v-col cols="12">
        <v-text-field
          v-model="formData.customHeader"
          label="自定义请求头"
          placeholder="可选，JSON 格式，如 {&quot;Authorization&quot;:&quot;Bearer xxx&quot;}"
        />
      </v-col>
    </v-row>

    <!-- 模型管理 -->
    <v-divider class="my-3" />
    <div class="d-flex align-center flex-wrap ga-2 mb-2">
      <span class="text-subtitle-1 font-weight-medium">模型</span>
      <v-spacer />
      <v-btn
        color="primary"
        variant="text"
        size="small"
        :loading="discoveringModels"
        @click="discoverModels"
      >
        获取模型列表
      </v-btn>
      <v-btn
        color="primary"
        size="small"
        icon="mdi-plus"
        @click="openModelForm(null)"
      />
    </div>
    <v-list v-if="models.length > 0" density="compact" class="border rounded pa-0">
      <v-list-item
        v-for="(model, idx) in models"
        :key="idx"
        density="compact"
      >
        <template #prepend>
          <v-icon icon="mdi-brain" class="mr-2" />
        </template>
        <v-list-item-title>
          {{ model.modelId }}
          <template v-if="model.contextLength">
            <v-chip size="x-small" class="ml-1">
              {{ formatContextLength(model.contextLength) }}
            </v-chip>
          </template>
          <template v-if="model.reasoningEffect">
            <v-chip
              size="x-small"
              class="ml-1"
              color="primary"
            >
              {{ model.reasoningEffect }}
            </v-chip>
          </template>
          <template
            v-for="(modality, modalityIndex) in model.inputModalities || []"
            :key="modality + '-' + modalityIndex"
          >
            <span
              v-if="getInputModalityIcon(modality)"
              class="d-inline-flex align-center ml-1"
              :title="getInputModalityLabel(modality)"
              :aria-label="getInputModalityLabel(modality)"
            >
              <v-icon :icon="getInputModalityIcon(modality)" size="small" />
            </span>
            <v-chip v-else size="x-small" class="ml-1">
              {{ modality }}
            </v-chip>
          </template>
        </v-list-item-title>
        <template #append>
          <v-btn
            class="mr-2"
            icon="mdi-pencil"
            density="comfortable"
            variant="text"
            style="font-size: .8rem"
            @click="openModelForm(model)"
          />
          <v-btn
            icon="mdi-delete"
            density="comfortable"
            variant="text"
            color="error"
            style="font-size: .8rem"
            @click="removeModel(idx)"
          />
        </template>
      </v-list-item>
    </v-list>
    <v-alert
      v-else
      type="info"
      variant="tonal"
      density="compact"
      text="暂无关联模型，请点击'+'添加"
      class="mt-1"
    />
  </base-form>
</template>

<script setup lang="ts">
import { CommonForm, defineForm } from 'sfc-common'
import { Validators } from 'sfc-common'
import { nextTick } from 'vue'
import type {
  AdapterInfo,
  LlmModel,
  LlmModelDiscoveryItem,
  LlmModelDiscoveryResult,
  LlmProvider
} from '../model'
import { AdapterApi, ProviderApi, ModelApi } from '../api'
import LlmModelFormVue from './LlmModelForm.vue'
import LlmModelDiscoveryDialogVue from './LlmModelDiscoveryDialog.vue'
import {
  formatContextLength,
  getInputModalityIcon,
  getInputModalityLabel
} from '../utils/llmModel'

const formRef = ref() as Ref<CommonForm>

const props = defineProps({
  /** 编辑时传入的初始提供商数据，新增时传 null */
  initValue: {
    type: Object as PropType<LlmProvider | null>,
    default: null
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

/** 适配器选项列表（从 /api/ai/adapter/list 加载） */
const adapterOptions = ref<AdapterInfo[]>([])

/** 适配器列表加载中 */
const adapterLoading = ref(false)

/** 是否正在获取提供商模型列表 */
const discoveringModels = ref(false)

/**
 * 加载适配器列表
 */
async function loadAdapters() {
  adapterLoading.value = true
  try {
    const res = await window.SfcUtils.request(AdapterApi.getList())
    adapterOptions.value = res.data.data
  } catch {
    adapterOptions.value = []
  } finally {
    adapterLoading.value = false
  }
}

/**
 * 用户主动切换适配器时同步表单值，并使用新适配器的默认请求地址覆盖当前 baseUrl。
 * 编辑回显和适配器列表加载不会调用该方法，不会重置已有地址。
 * @param adapterId 新选中的适配器 ID
 */
function onAdapterChange(adapterId: string | null) {
  const selectedAdapter = adapterId || ''
  formData.adapter = selectedAdapter
  const defaultBaseUrl = adapterOptions.value
    .find(adapter => adapter.id === selectedAdapter)
    ?.defaultConfig?.baseUrl
  if (defaultBaseUrl) {
    formData.baseUrl = defaultBaseUrl
  }
}

/** 当前已添加的模型列表（未持久化，随提供商一起保存） */
const models = ref<LlmModel[]>([])

/**
 * 从字符串或请求错误对象中提取用户可读的错误消息
 * @param error 原始错误
 * @param fallback 兜底提示
 */
function getErrorMessage(error: any, fallback: string): string {
  if (typeof error === 'string' && error) return error
  return error?.msg || error?.message || fallback
}

/**
 * 打开模型新增/编辑对话框
 * @param model 编辑时传入已有模型，新增传 null
 */
function openModelForm(model: LlmModel | null) {
  // 提供商已持久化时模型可直接保存；新增提供商时模型先暂存本地，随提供商一起提交
  const canPersistImmediately = !!props.initValue?.id
  const dialog = window.SfcUtils.openComponentDialog(LlmModelFormVue, {
    title: model ? '编辑模型' : '添加模型',
    props: {
      initValue: model,
      providerId: props.initValue?.id ?? 0,
      uid: props.uid
    },
    extraDialogOptions: {
      maxWidth: '500px'
    },
    async onConfirm() {
      const form = dialog.getInstAsForm()
      const res = await form.submit({ showError: false })
      if (!res.success) {
        window.SfcUtils.snackbar(res.err?.message || '保存模型失败')
        return false
      }
      const modelData = form.getFormData() as LlmModel
      if (!canPersistImmediately) {
        // 新增提供商尚未保存，先把模型加入本地列表，保存提供商时再统一关联并持久化
        if (model) {
          Object.assign(model, modelData)
        } else {
          models.value.push({ ...modelData, llmProviderId: 0 })
        }
        return true
      }
      // 提供商已存在，直接保存模型后重新加载模型列表
      try {
        await ModelApi.save(modelData)
      } catch (err: any) {
        window.SfcUtils.snackbar(err?.msg || err?.message || '保存模型失败')
        return false
      }
      await loadModels()
      return true
    }
  })
}

/**
 * 从列表中移除模型（同时调用后端删除）
 * @param idx 模型在列表中的索引
 */
async function removeModel(idx: number) {
  const model = models.value[idx]
  await window.SfcUtils.confirm(`确定要删除模型"${model.modelId}"吗？`, '删除确认')
  if (!model.id) {
    models.value.splice(idx, 1)
    return
  }
  try {
    await ModelApi.remove(model.id)
    models.value.splice(idx, 1)
    window.SfcUtils.snackbar('模型已删除')
  } catch (err: any) {
    window.SfcUtils.snackbar(err || '删除模型失败')
  }
}

/**
 * 加载当前提供商的模型列表
 * @returns 加载成功返回 true，失败返回 false
 */
async function loadModels(): Promise<boolean> {
  if (props.initValue?.id == null) {
    // 新增模式下，模型尚未持久化，由本地列表管理
    return true
  }
  try {
    const res = await ModelApi.getList(props.initValue.id)
    models.value = (res as any).data || []
    return true
  } catch {
    return false
  }
}

/**
 * 将一个发现到的模型加入当前提供商：已保存时立即持久化，未保存时暂存本地。
 * @param item 待添加的模型条目
 * @returns 是否添加成功或该模型已存在
 */
async function addDiscoveredModel(item: LlmModelDiscoveryItem): Promise<boolean> {
  if (models.value.some(model => model.modelId === item.modelId)) {
    window.SfcUtils.snackbar(`模型 ${item.modelId} 已存在`)
    return true
  }
  const providerId = props.initValue?.id
  const modelData: LlmModel = {
    llmProviderId: providerId ?? 0,
    modelId: item.modelId,
    contextLength: item.contextLength ?? undefined,
    inputModalities: [...(item.inputModalities || [])],
    uid: props.uid
  }
  if (providerId == null) {
    models.value.push(modelData)
    window.SfcUtils.snackbar(`已添加模型 ${item.modelId}`)
    return true
  }
  try {
    const saveRes = await ModelApi.save(modelData)
    const saved = (saveRes as any)?.data || saveRes
    if (!saved) {
      throw new Error('保存模型失败')
    }
    models.value.push(saved as LlmModel)
    window.SfcUtils.snackbar(`已添加模型 ${item.modelId}`)
    return true
  } catch (err: any) {
    window.SfcUtils.snackbar(getErrorMessage(err, '添加模型失败'))
    return false
  }
}

/**
 * 过滤当前提供商已配置模型后打开模型列表对话框
 * @param result 后端模型发现结果
 */
function openDiscoveryDialog(result: LlmModelDiscoveryResult) {
  const configuredIds = new Set(models.value.map(model => model.modelId))
  const candidates = (result.models || [])
    .filter(item => !configuredIds.has(item.modelId))
    .map(item => ({
      ...item,
      inputModalities: [...(item.inputModalities || [])]
    }))
  window.SfcUtils.openComponentDialog(LlmModelDiscoveryDialogVue, {
    title: '获取模型列表',
    props: {
      candidates,
      openRouterAvailable: result.openRouterAvailable,
      metadataWarning: result.metadataWarning,
      addCandidate: addDiscoveredModel
    },
    showConfirm: false,
    showCancel: true,
    contentMaxHeight: '70vh',
    extraDialogOptions: {
      cancelText: '关闭',
      maxWidth: '760px'
    }
  })
}

/**
 * 使用当前表单草稿获取模型列表，加载成功后打开候选模型对话框
 */
async function discoverModels() {
  if (discoveringModels.value) return
  if (!(formData.baseUrl || '').trim() && !(formData.modelListUrl || '').trim()) {
    window.SfcUtils.snackbar('请先填写请求地址或模型列表请求地址')
    return
  }
  discoveringModels.value = true
  const loading = window.SfcUtils.loadingDialog({ msg: '正在获取模型列表和元数据…' })
  let result: LlmModelDiscoveryResult | undefined
  try {
    if (props.initValue?.id != null) {
      const modelsLoaded = await loadModels()
      if (!modelsLoaded) {
        window.SfcUtils.snackbar('加载已配置模型失败，无法进行去重')
        return
      }
    }
    const res = await window.SfcUtils.request(ProviderApi.discoverModels({
      baseUrl: formData.baseUrl,
      apiKey: formData.apiKey,
      modelListUrl: formData.modelListUrl,
      customHeader: formData.customHeader
    }))
    result = (res as any).data?.data as LlmModelDiscoveryResult | undefined
    if (!result) {
      throw new Error('获取模型列表返回数据为空')
    }
  } catch (err: any) {
    window.SfcUtils.snackbar(getErrorMessage(err, '获取模型列表失败'))
  } finally {
    loading.close()
    discoveringModels.value = false
  }
  if (!result) return
  await nextTick()
  openDiscoveryDialog(result)
}

/**
 * 提交保存提供商
 */
const submit = async() => {
  const provider = { ...formData } as LlmProvider
  const isCreate = !provider.id
  let res: any
  // 新增模式：先保存提供商获得 ID
  if (isCreate) {
    res = await ProviderApi.save(provider)
    const saved = (res as any).data || res
    provider.id = saved.id
    // 同步回表单数据，避免后续模型保存失败重试时重复新增提供商
    formData.id = provider.id
  }
  // 保存本地未持久化的模型
  for (const model of models.value) {
    if (!model.id) {
      model.llmProviderId = provider.id!
      const modelRes = await ModelApi.save(model)
      const savedModel = (modelRes as any).data || modelRes
      if (savedModel?.id) {
        model.id = savedModel.id
      }
    }
  }
  // 新增时提供商已保存过，仅编辑模式需要保存提供商本身的修改
  if (!isCreate) {
    res = await ProviderApi.save(provider)
  }
  emits('submit')
  return res
}

const formInst = defineForm({
  actions: {
    submit
  },
  formData: {
    name: '',
    adapter: '',
    baseUrl: '',
    apiKey: '',
    modelListUrl: '',
    customHeader: '',
    uid: props.uid
  } as LlmProvider,
  formRef: formRef,
  validators: {
    name: [
      Validators.notNull('提供商名称不能为空')
    ],
    adapter: [
      Validators.notNull('请选择适配器')
    ],
    baseUrl: [
      Validators.notNull('请求地址不能为空')
    ],
    apiKey: [
      Validators.notNull('API 密钥不能为空')
    ]
  },
  throwError: true
})

const { formData, actions, validators, loadingRef, loadingManager } = formInst

// 加载适配器列表
loadAdapters()

// 编辑模式：回填初始值
if (props.initValue) {
  Object.assign(formData, props.initValue)
  // 加载已有模型
  loadModels()
}

defineExpose(formInst)
</script>

<script lang="ts">
import { defineComponent, Ref, ref, PropType } from 'vue'

export default defineComponent({
  name: 'LlmProviderForm'
})
</script>
