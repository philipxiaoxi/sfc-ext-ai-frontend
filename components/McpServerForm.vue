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
          label="服务名称"
          placeholder="例如：高德地图、GitHub、企业知识库"
          :rules="validators.name"
          density="comfortable"
        />
      </v-col>
      <v-col cols="12">
        <v-text-field
          v-model="formData.description"
          label="服务描述（可选）"
          placeholder="简要说明该 MCP 提供的能力"
          density="comfortable"
        />
      </v-col>
      <v-col cols="12" sm="8">
        <v-select
          v-model="formData.transportType"
          label="传输协议"
          :items="transportOptions"
          item-title="title"
          item-value="value"
          :rules="validators.transportType"
          density="comfortable"
        >
          <template #item="{ props: itemProps, item }">
            <v-list-item v-bind="itemProps" :title="item.title" :subtitle="item.desc" />
          </template>
        </v-select>
      </v-col>
      <v-col cols="12" sm="4">
        <v-text-field
          v-model.number="formData.timeoutSeconds"
          label="超时时间（秒）"
          type="number"
          placeholder="默认 30"
          :rules="validators.timeoutSeconds"
          density="comfortable"
        />
      </v-col>
    </v-row>

    <!-- 远程 HTTP 协议配置（Streamable HTTP / SSE） -->
    <template v-if="!isStdio">
      <v-row>
        <v-col cols="12">
          <v-text-field
            v-model="formData.url"
            label="服务端地址 (URL)"
            :placeholder="formData.transportType === 'SSE' ? 'https://example.com/sse' : 'https://example.com/mcp'"
            :rules="validators.url"
            density="comfortable"
          />
        </v-col>
      </v-row>

      <!-- 自定义请求头 Key-Value 编辑器 -->
      <div class="d-flex align-center mb-2 mt-1">
        <span class="text-subtitle-2 font-weight-medium">自定义请求头（可选）</span>
        <v-spacer />
        <v-btn
          size="x-small"
          color="primary"
          variant="tonal"
          prepend-icon="mdi-plus"
          @click="addHeaderRow"
        >
          添加请求头
        </v-btn>
      </div>
      <div v-if="headerRows.length > 0" class="mb-3">
        <div
          v-for="(row, idx) in headerRows"
          :key="idx"
          class="d-flex align-center ga-2 mb-2"
        >
          <v-text-field
            v-model="row.key"
            label="Header 名称"
            placeholder="例如 Authorization"
            density="compact"
            hide-details="auto"
            class="flex-grow-1"
          />
          <v-text-field
            v-model="row.value"
            label="Header 值"
            placeholder="例如 Bearer xxx"
            :type="row.visible ? 'text' : 'password'"
            :append-inner-icon="row.visible ? 'mdi-eye-off-outline' : 'mdi-eye-outline'"
            density="compact"
            hide-details="auto"
            class="flex-grow-1"
            @click:append-inner="row.visible = !row.visible"
          />
          <v-btn
            icon="mdi-delete-outline"
            size="small"
            variant="text"
            color="error"
            title="删除此项"
            @click="removeHeaderRow(idx)"
          />
        </div>
      </div>
      <div v-else class="text-caption text-medium-emphasis mb-3">
        若服务端需要认证（如 Authorization / X-API-Key），可点击上方按钮添加请求头
      </div>
    </template>

    <!-- STDIO 子进程配置（仅管理员可见） -->
    <template v-else>
      <v-row>
        <v-col cols="12">
          <v-text-field
            v-model="formData.command"
            label="启动命令 (Command)"
            placeholder="例如 npx、uvx、python、node"
            :rules="validators.command"
            density="comfortable"
          />
        </v-col>
      </v-row>

      <!-- 命令参数列表 -->
      <div class="d-flex align-center mb-2 mt-1">
        <span class="text-subtitle-2 font-weight-medium">命令参数 (Args)</span>
        <v-spacer />
        <v-btn
          size="x-small"
          color="primary"
          variant="tonal"
          prepend-icon="mdi-plus"
          @click="addArgRow"
        >
          添加参数
        </v-btn>
      </div>
      <div v-if="argRows.length > 0" class="mb-3">
        <div
          v-for="(row, idx) in argRows"
          :key="idx"
          class="d-flex align-center ga-2 mb-2"
        >
          <v-text-field
            v-model="row.value"
            :label="`参数 #${idx + 1}`"
            placeholder="例如 -y 或 @modelcontextprotocol/server-memory"
            density="compact"
            hide-details="auto"
            class="flex-grow-1"
          />
          <v-btn
            icon="mdi-delete-outline"
            size="small"
            variant="text"
            color="error"
            title="删除此参数"
            @click="removeArgRow(idx)"
          />
        </div>
      </div>
      <div v-else class="text-caption text-medium-emphasis mb-3">
        暂无命令参数，点击上方按钮逐项添加
      </div>

      <!-- 环境变量 Key-Value 编辑器 -->
      <div class="d-flex align-center mb-2 mt-1">
        <span class="text-subtitle-2 font-weight-medium">环境变量 (Env)</span>
        <v-spacer />
        <v-btn
          size="x-small"
          color="primary"
          variant="tonal"
          prepend-icon="mdi-plus"
          @click="addEnvRow"
        >
          添加环境变量
        </v-btn>
      </div>
      <div v-if="envRows.length > 0" class="mb-3">
        <div
          v-for="(row, idx) in envRows"
          :key="idx"
          class="d-flex align-center ga-2 mb-2"
        >
          <v-text-field
            v-model="row.key"
            label="变量名"
            placeholder="例如 API_TOKEN"
            density="compact"
            hide-details="auto"
            class="flex-grow-1"
          />
          <v-text-field
            v-model="row.value"
            label="变量值"
            :type="row.visible ? 'text' : 'password'"
            :append-inner-icon="row.visible ? 'mdi-eye-off-outline' : 'mdi-eye-outline'"
            density="compact"
            hide-details="auto"
            class="flex-grow-1"
            @click:append-inner="row.visible = !row.visible"
          />
          <v-btn
            icon="mdi-delete-outline"
            size="small"
            variant="text"
            color="error"
            title="删除此环境变量"
            @click="removeEnvRow(idx)"
          />
        </div>
      </div>
      <div v-else class="text-caption text-medium-emphasis mb-3">
        如需为子进程注入密钥或路径变量，可点击上方按钮添加
      </div>
    </template>

    <!-- 启用状态控制 -->
    <v-divider class="my-3" />
    <div class="d-flex flex-wrap align-center ga-4 mb-3">
      <v-switch
        v-model="formData.enabled"
        :label="isPublicMode ? '全局启用（关闭后所有用户不可用）' : '启用此 MCP 服务'"
        color="primary"
        density="compact"
        hide-details
      />
      <v-switch
        v-if="isPublicMode"
        v-model="formData.defaultEnabled"
        label="默认对普通用户启用"
        color="primary"
        density="compact"
        hide-details
      />
    </div>

    <!-- 测试连接区域 -->
    <v-divider class="my-3" />
    <div class="d-flex align-center justify-space-between mb-2">
      <div class="text-caption text-medium-emphasis">
        可直接使用当前表单参数测试连通性，无需先保存
      </div>
      <v-btn
        color="primary"
        variant="tonal"
        size="small"
        prepend-icon="mdi-connection"
        :loading="testing"
        @click="handleTestConnection"
      >
        测试连接
      </v-btn>
    </div>

    <!-- 测试连接结果面板 -->
    <v-alert
      v-if="testResult"
      :type="testResult.success ? 'success' : 'error'"
      variant="tonal"
      density="compact"
      class="mt-2"
    >
      <div class="d-flex align-center justify-space-between flex-wrap ga-2">
        <span class="font-weight-medium">{{ testResult.message }}</span>
        <span class="text-caption opacity-80">耗时 {{ testResult.durationMs }} ms</span>
      </div>
      <div v-if="testResult.success && (testResult.serverName || testResult.protocolVersion)" class="text-caption mt-1 opacity-80">
        <span v-if="testResult.serverName">
          服务端：{{ testResult.serverName }}<template v-if="testResult.serverVersion"> v{{ testResult.serverVersion }}</template>
        </span>
        <span v-if="testResult.protocolVersion" class="ml-3">
          协议版本：{{ testResult.protocolVersion }}
        </span>
      </div>

      <!-- 发现的工具清单 -->
      <div v-if="testResult.success && testResult.tools.length > 0" class="mcp-test-tools mt-2 pt-2">
        <div class="text-caption font-weight-medium mb-1">
          发现的工具（{{ testResult.tools.length }}）
        </div>
        <div class="mcp-test-tools-list">
          <div
            v-for="tool in testResult.tools"
            :key="tool.name"
            class="mcp-test-tool-item py-1"
          >
            <div class="text-caption font-weight-medium">
              <code>{{ tool.name }}</code>
            </div>
            <div v-if="tool.description" class="text-caption opacity-80">
              {{ tool.description }}
            </div>
          </div>
        </div>
      </div>
    </v-alert>
  </base-form>
</template>

<script setup lang="ts">
import { computed, ref, watch, type PropType, type Ref } from 'vue'
import { CommonForm, ConditionFunction, defineForm, getContext, Validators } from 'sfc-common'
import type { IdType } from 'sfc-common/model'
import type { McpServerDetail, McpServerSaveParam, McpTestResult, McpTransportType } from '../model'
import { McpServerApi } from '../api'

/** 键值对编辑行模型 */
interface KeyValueRow {
  /** 键名 */
  key: string
  /** 键值 */
  value: string
  /** 是否明文显示值 */
  visible: boolean
}

/** 命令参数编辑行模型 */
interface ArgRow {
  /** 参数文本值 */
  value: string
}

/** 传输协议下拉选项定义 */
interface TransportOption {
  /** 协议枚举值 */
  value: McpTransportType
  /** 显示标题 */
  title: string
  /** 简短说明 */
  desc: string
}

/** 底层表单组件引用 */
const formRef = ref() as Ref<CommonForm>

const props = defineProps({
  /** 编辑时传入的已有 MCP 完整配置，新增时传 null */
  initValue: {
    type: Object as PropType<McpServerDetail | null>,
    default: null
  },
  /** 目标归属用户 ID（0 表示管理后台公共 MCP，未传则默认当前登录用户） */
  uid: {
    type: [Number, String] as PropType<IdType>,
    default: undefined
  },
  /** 是否显式标记为公共 MCP 管理表单（用于展示「默认对普通用户启用」等公共专属选项） */
  isPublic: {
    type: Boolean,
    default: false
  }
})

const emits = defineEmits<{
  /** 保存提交成功事件 */
  (e: 'submit'): void
}>()

/** 是否处于公共 MCP 配置模式 */
const isPublicMode = computed(() =>
  props.isPublic
  || (props.uid != null && String(props.uid) === '0')
  || (props.initValue?.uid != null && String(props.initValue.uid) === '0')
)

/** 当前用户是否为管理员（仅管理员可选择 STDIO 传输协议） */
const canUseStdio = computed(() => ConditionFunction.isAdmin(getContext()))

/** 可选传输协议列表 */
const transportOptions = computed<TransportOption[]>(() => {
  const options: TransportOption[] = [
    {
      value: 'STREAMABLE_HTTP',
      title: 'Streamable HTTP',
      desc: 'MCP 新版标准 HTTP 传输协议（推荐）'
    },
    {
      value: 'SSE',
      title: 'SSE (Server-Sent Events)',
      desc: '兼容传统 HTTP + SSE 传输的 MCP 服务端'
    }
  ]
  if (canUseStdio.value) {
    options.push({
      value: 'STDIO',
      title: 'STDIO（仅管理员）',
      desc: '在服务端启动本地子进程并通过标准输入输出通信'
    })
  }
  return options
})

/** 动态请求头行列表 */
const headerRows = ref<KeyValueRow[]>([])
/** 动态命令参数行列表 */
const argRows = ref<ArgRow[]>([])
/** 动态环境变量行列表 */
const envRows = ref<KeyValueRow[]>([])

/** 是否正在执行测试连接 */
const testing = ref(false)
/** 最近一次测试连接结果 */
const testResult = ref<McpTestResult | null>(null)

/**
 * 将键值行数组转换为非空键的 Record 映射。
 *
 * @param rows 键值编辑行数组
 * @returns 清理后的键值对对象
 */
function rowsToRecord(rows: KeyValueRow[]): Record<string, string> {
  const record: Record<string, string> = {}
  for (const row of rows) {
    const k = row.key.trim()
    if (k) {
      record[k] = row.value ?? ''
    }
  }
  return record
}

/**
 * 将后端返回的 Record 映射转换为可编辑行数组。
 *
 * @param record 键值对象
 * @returns 键值行数组
 */
function recordToRows(record?: Record<string, string>): KeyValueRow[] {
  if (!record) {
    return []
  }
  return Object.entries(record).map(([key, value]) => ({
    key,
    value: value ?? '',
    visible: false
  }))
}

/** 新增一行自定义请求头 */
function addHeaderRow(): void {
  headerRows.value.push({ key: '', value: '', visible: true })
}

/**
 * 删除指定索引的自定义请求头行。
 *
 * @param idx 行索引
 */
function removeHeaderRow(idx: number): void {
  headerRows.value.splice(idx, 1)
}

/** 新增一行 STDIO 命令参数 */
function addArgRow(): void {
  argRows.value.push({ value: '' })
}

/**
 * 删除指定索引的 STDIO 命令参数行。
 *
 * @param idx 行索引
 */
function removeArgRow(idx: number): void {
  argRows.value.splice(idx, 1)
}

/** 新增一行 STDIO 环境变量 */
function addEnvRow(): void {
  envRows.value.push({ key: '', value: '', visible: true })
}

/**
 * 删除指定索引的 STDIO 环境变量行。
 *
 * @param idx 行索引
 */
function removeEnvRow(idx: number): void {
  envRows.value.splice(idx, 1)
}

/**
 * 组装当前表单参数为保存 / 测试连接请求体。
 *
 * @returns 归一化后的 MCP 配置参数
 */
function buildPayload(): McpServerSaveParam {
  const timeoutRaw = formData.timeoutSeconds
  const timeoutSeconds = timeoutRaw != null && String(timeoutRaw) !== '' && !Number.isNaN(Number(timeoutRaw))
    ? Number(timeoutRaw)
    : null

  const payload: McpServerSaveParam = {
    id: formData.id,
    uid: formData.uid,
    name: formData.name?.trim() || '',
    description: formData.description?.trim() || undefined,
    transportType: formData.transportType,
    timeoutSeconds,
    enabled: formData.enabled ?? true,
    defaultEnabled: isPublicMode.value ? Boolean(formData.defaultEnabled) : false
  }

  if (formData.transportType === 'STDIO') {
    payload.command = formData.command?.trim() || ''
    payload.args = argRows.value.map(r => r.value).filter(v => v.length > 0)
    payload.env = rowsToRecord(envRows.value)
  } else {
    payload.url = formData.url?.trim() || ''
    payload.headers = rowsToRecord(headerRows.value)
  }
  return payload
}

/**
 * 使用当前表单填写的参数发起临时连接测试。
 */
async function handleTestConnection(): Promise<void> {
  // 测试前先进行协议必填项本地快速校验，避免无意义请求
  if (isStdio.value) {
    if (!formData.command?.trim()) {
      window.SfcUtils.snackbar('请先填写 STDIO 启动命令')
      return
    }
  } else {
    const url = formData.url?.trim() || ''
    if (!url) {
      window.SfcUtils.snackbar('请先填写服务端地址 (URL)')
      return
    }
    if (!/^https?:\/\//i.test(url)) {
      window.SfcUtils.snackbar('服务端地址必须以 http:// 或 https:// 开头')
      return
    }
  }

  testing.value = true
  testResult.value = null
  try {
    const res = await window.SfcUtils.request(McpServerApi.test(buildPayload()))
    testResult.value = res.data.data
  } catch (err: any) {
    // 权限/SSRF 等业务校验拦截时以可读错误形式展示在测试面板中
    testResult.value = {
      success: false,
      message: err?.msg || err?.message || '测试连接请求失败',
      durationMs: 0,
      tools: []
    }
  } finally {
    testing.value = false
  }
}

/**
 * 提交保存 MCP 配置到后端。
 */
const submit = async() => {
  const res = await window.SfcUtils.request(McpServerApi.save(buildPayload()))
  emits('submit')
  return res.data
}

const formInst = defineForm({
  actions: {
    submit
  },
  formData: {
    id: undefined as IdType | undefined,
    uid: props.uid as IdType | undefined,
    name: '',
    description: '',
    transportType: 'STREAMABLE_HTTP' as McpTransportType,
    url: '',
    command: '',
    timeoutSeconds: null as number | null,
    enabled: true,
    defaultEnabled: false
  },
  formRef: formRef,
  validators: {
    name: [
      Validators.notNull('服务名称不能为空')
    ],
    transportType: [
      Validators.notNull('请选择传输协议')
    ],
    url: [
      (val: string) => {
        if (formData.transportType === 'STDIO') {
          return true
        }
        if (!val || !val.trim()) {
          return '服务端地址不能为空'
        }
        if (!/^https?:\/\//i.test(val.trim())) {
          return '服务端地址必须以 http:// 或 https:// 开头'
        }
        return true
      }
    ],
    command: [
      (val: string) => {
        if (formData.transportType !== 'STDIO') {
          return true
        }
        return (val && val.trim().length > 0) || 'STDIO 启动命令不能为空'
      }
    ],
    timeoutSeconds: [
      (val: number | string | null | undefined) => {
        if (val == null || val === '') {
          return true
        }
        const num = Number(val)
        if (Number.isNaN(num) || !Number.isInteger(num) || num < 1 || num > 120) {
          return '超时时间需为 1 ~ 120 之间的整数'
        }
        return true
      }
    ]
  },
  throwError: true
})

const { formData, validators } = formInst

/** 当前是否选中 STDIO 传输协议 */
const isStdio = computed(() => formData.transportType === 'STDIO')

// 切换传输协议时清空上一次测试结果，避免不同协议的测试结果残留误导用户
watch(() => formData.transportType, () => {
  testResult.value = null
})

// 编辑模式：回填初始配置及结构化列表
if (props.initValue) {
  formData.id = props.initValue.id
  formData.uid = props.initValue.uid
  formData.name = props.initValue.name || ''
  formData.description = props.initValue.description || ''
  formData.transportType = props.initValue.transportType || 'STREAMABLE_HTTP'
  formData.url = props.initValue.url || ''
  formData.command = props.initValue.command || ''
  formData.timeoutSeconds = props.initValue.timeoutSeconds ?? null
  formData.enabled = props.initValue.enabled ?? true
  formData.defaultEnabled = props.initValue.defaultEnabled ?? false
  headerRows.value = recordToRows(props.initValue.headers)
  argRows.value = (props.initValue.args || []).map(v => ({ value: v }))
  envRows.value = recordToRows(props.initValue.env)
}

defineExpose(formInst)
</script>

<script lang="ts">
import { defineComponent } from 'vue'

export default defineComponent({
  name: 'McpServerForm'
})
</script>

<style scoped lang="scss">
.mcp-test-tools {
  border-top: 1px solid rgba(var(--v-theme-on-surface), 0.12);
}

.mcp-test-tools-list {
  max-height: 180px;
  overflow-y: auto;
}

.mcp-test-tool-item + .mcp-test-tool-item {
  border-top: 1px dashed rgba(var(--v-theme-on-surface), 0.1);
}
</style>
