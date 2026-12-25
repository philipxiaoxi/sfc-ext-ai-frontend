<template>
  <div class="mcp-server-manager">
    <!-- 工具栏 -->
    <div class="mb-6">
      <v-btn
        color="primary"
        class="mr-2"
        prepend-icon="mdi-plus"
        @click="openServerForm(null)"
      >
        新增 MCP 服务
      </v-btn>
      <v-btn
        prepend-icon="mdi-refresh"
        :loading="loading"
        @click="loadServers"
      >
        刷新
      </v-btn>
    </div>

    <!-- MCP 服务列表 -->
    <v-card v-if="servers.length > 0">
      <v-list lines="two" class="pa-0">
        <template v-for="(server, idx) in servers" :key="server.id">
          <v-divider v-if="idx > 0" />
          <v-list-item>
            <template #prepend>
              <v-avatar :color="server.enabled ? 'primary' : 'grey'" variant="tonal" size="40">
                <v-icon icon="mdi-puzzle-outline" />
              </v-avatar>
            </template>
            <v-list-item-title class="font-weight-medium d-flex align-center flex-wrap ga-2">
              <span>{{ server.name }}</span>
              <v-chip
                size="x-small"
                variant="outlined"
                color="primary"
              >
                {{ formatTransportLabel(server.transportType) }}
              </v-chip>
              <v-chip
                size="x-small"
                :color="server.enabled ? 'success' : 'grey'"
                variant="tonal"
              >
                {{ server.enabled ? '已启用' : '已停用' }}
              </v-chip>
              <v-chip
                v-if="isPublicUid && server.defaultEnabled"
                size="x-small"
                color="info"
                variant="tonal"
              >
                默认对用户启用
              </v-chip>
            </v-list-item-title>
            <v-list-item-subtitle class="text-caption mt-1">
              <div v-if="server.transportType === 'STDIO'">
                命令: <code>{{ formatStdioCommand(server) }}</code>
              </div>
              <div v-else>
                地址: {{ server.url }}
              </div>
              <div v-if="server.description" class="mt-1">
                {{ server.description }}
              </div>
            </v-list-item-subtitle>
            <template #append>
              <v-btn
                icon="mdi-pencil"
                density="comfortable"
                variant="text"
                title="编辑"
                @click="openServerForm(server)"
              />
              <v-btn
                icon="mdi-delete"
                density="comfortable"
                variant="text"
                color="error"
                title="删除"
                @click="deleteServer(server)"
              />
            </template>
          </v-list-item>
        </template>
      </v-list>
    </v-card>

    <!-- 空状态 -->
    <v-card v-else class="pa-6">
      <div class="text-center text-grey">
        <v-icon icon="mdi-puzzle-outline" size="48" class="mb-2" />
        <div class="text-body-1">
          暂无 MCP 服务
        </div>
        <div class="text-caption mt-1">
          点击"新增 MCP 服务"按钮配置公共 MCP 服务，所有普通用户均可按需启用
        </div>
      </div>
    </v-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, type PropType } from 'vue'
import type { IdType } from 'sfc-common/model'
import type { McpServerDetail, McpTransportType } from '../model'
import { McpServerApi } from '../api'
import McpServerFormVue from './McpServerForm.vue'

const props = defineProps({
  /** 目标归属用户 ID（0 表示管理后台的公共 MCP 配置） */
  uid: {
    type: [Number, String] as PropType<IdType>,
    default: undefined
  }
})

/** 归一化后的用户 ID，保持 IdType 避免大雪花主键转 Number 时精度丢失 */
const normalizedUid = computed<IdType | undefined>(() => {
  if (props.uid == null || props.uid === '') {
    return undefined
  }
  return props.uid
})

/** 是否为管理后台公共 MCP 管理视图 */
const isPublicUid = computed(() => normalizedUid.value != null && String(normalizedUid.value) === '0')

/** 列表加载状态 */
const loading = ref(false)
/** MCP 服务完整配置列表 */
const servers = ref<McpServerDetail[]>([])

/**
 * 将传输协议枚举格式化为可读标签。
 *
 * @param type 传输协议类型
 * @returns 可读文本
 */
function formatTransportLabel(type: McpTransportType): string {
  switch (type) {
    case 'STREAMABLE_HTTP':
      return 'Streamable HTTP'
    case 'SSE':
      return 'SSE'
    case 'STDIO':
      return 'STDIO'
    default:
      return type
  }
}

/**
 * 格式化 STDIO 命令与参数摘要供列表展示。
 *
 * @param server MCP 服务详情
 * @returns 拼接后的命令行文本
 */
function formatStdioCommand(server: McpServerDetail): string {
  const parts = [server.command || '']
  if (server.args && server.args.length > 0) {
    parts.push(...server.args)
  }
  return parts.join(' ').trim()
}

/**
 * 加载 MCP 服务列表。
 */
async function loadServers(): Promise<void> {
  loading.value = true
  try {
    const res = await window.SfcUtils.request(McpServerApi.getList(normalizedUid.value))
    servers.value = res.data.data || []
  } catch (err: any) {
    window.SfcUtils.snackbar(err?.msg || err?.message || '加载 MCP 服务列表失败')
  } finally {
    loading.value = false
  }
}

/**
 * 通过弹窗打开 MCP 服务新增/编辑表单。
 *
 * @param server 编辑时传入已有配置，新增传 null
 */
function openServerForm(server: McpServerDetail | null): void {
  const dialog = window.SfcUtils.openComponentDialog(McpServerFormVue, {
    title: server ? '编辑 MCP 服务' : '新增 MCP 服务',
    props: {
      initValue: server,
      uid: normalizedUid.value,
      isPublic: isPublicUid.value
    },
    extraDialogOptions: {
      maxWidth: '640px'
    },
    async onConfirm() {
      const form = dialog.getInstAsForm()
      const res = await form.submit({ showError: false })
      if (!res.success) {
        const err = res.err as { msg?: string; message?: string } | undefined
        window.SfcUtils.snackbar(err?.msg || err?.message || '保存 MCP 服务失败')
        return false
      }
      window.SfcUtils.snackbar(server ? 'MCP 服务已更新' : 'MCP 服务已添加')
      await loadServers()
      return true
    }
  })
}

/**
 * 删除指定 MCP 服务。
 *
 * @param server 待删除的 MCP 服务
 */
async function deleteServer(server: McpServerDetail): Promise<void> {
  if (!server.id) {
    return
  }
  await window.SfcUtils.confirm(`确定要删除 MCP 服务"${server.name}"吗？`, '删除确认')
  try {
    await window.SfcUtils.request(McpServerApi.remove(server.id))
    window.SfcUtils.snackbar('MCP 服务已删除')
    await loadServers()
  } catch (err: any) {
    window.SfcUtils.snackbar(err?.msg || err?.message || '删除 MCP 服务失败')
  }
}

onMounted(() => {
  loadServers()
})
</script>

<script lang="ts">
import { defineComponent } from 'vue'

export default defineComponent({
  name: 'McpServerManager'
})
</script>
