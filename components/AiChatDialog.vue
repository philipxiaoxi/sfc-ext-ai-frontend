<template>
  <div class="ai-chat-dialog">
    <!-- AI 助手悬浮球统一挂载到主应用的全局悬浮操作区容器，由容器负责右下角排布，避免 fixed 定位遮挡页面级操作按钮 -->
    <FloatingAction :order="FLOATING_ACTION_ORDER.GLOBAL">
      <VFab
        color="primary"
        icon="mdi-robot-outline"
        size="large"
        @click="drawerOpen = !drawerOpen"
      />
    </FloatingAction>

    <Teleport :to="`#${APP_OVERLAY_ROOT_ID}`">
      <v-navigation-drawer
        v-model="drawerOpen"
        location="right"
        :width="DRAWER_WIDTH"
        class="chat-drawer"
      >
        <div class="d-flex flex-column h-100">
          <div class="d-flex align-center pa-3 ga-2">
            <!-- 标题区域，点击可收起侧边栏 -->
            <div
              class="d-flex align-center ga-2 chat-header-collapse"
            >
              <VIcon icon="mdi-robot" color="primary" size="24" />
              <span class="text-subtitle-1 font-weight-bold">{{ conversationTitle }}</span>
            </div>
            <VSpacer />
            <!-- Chat 模式下的操作按钮 -->
            <template v-if="viewMode === 'chat'">
              <VBtn
                icon="mdi-plus"
                density="comfortable"
                variant="text"
                title="开启新会话"
                @click.stop="startNewSession"
              />
              <VBtn
                icon="mdi-history"
                density="comfortable"
                variant="text"
                title="查看历史会话"
                @click.stop="openHistoryPanel"
              />
            </template>
            <VBtn
              icon="mdi-chevron-right"
              density="comfortable"
              variant="text"
              title="收起"
              @click="drawerOpen = false"
            />
          </div>
          <div ref="messagesContainer" class="ai-messages flex-grow-1 overflow-y-auto px-4 d-flex flex-column">
            <div
              v-if="entries.length === 0"
              class="flex-grow-1 d-flex flex-column text-medium-emphasis"
            >
              <!-- 列表模式：顶部显示最近对话列表 -->
              <template v-if="viewMode === 'list'">
                <ConversationList
                  :conversations="conversations"
                  :loading="conversationsLoading"
                  @select="enterConversation"
                />
              </template>
              <!-- 空状态占位 -->
              <div class="flex-grow-1 d-flex flex-column align-center justify-center">
                <VIcon icon="mdi-robot-outline" size="48" class="mb-3" />
                <span class="text-body-2">有什么可以帮助你的吗？</span>
              </div>
            </div>

            <!-- 对话消息列表：系统提示独立展示，其余内容按用户轮次分组 -->
            <template v-for="entry in entries" :key="entry.type === 'turn' ? entry.turn.id : entry.id">
              <div v-if="entry.type === 'notice'" class="d-flex justify-center mb-4">
                <span class="system-message-tip">
                  <VIcon icon="mdi-shield-account-outline" size="12" />
                  {{ entry.content }}
                </span>
              </div>

              <div v-else class="conversation-turn mb-4">
                <!-- 用户消息保留头像并靠右显示 -->
                <div
                  v-if="entry.turn.userContent || entry.turn.userAttachments?.length"
                  class="user-message-row d-flex ga-3 mb-3 flex-row-reverse"
                >
                  <div class="message-avatar flex-shrink-0">
                    <UserAvatar :size="32" :uid="uid" />
                  </div>
                  <div
                    class="user-message-bubble bg-primary text-on-primary rounded-lg rounded-br-0"
                    :class="entry.turn.userAttachments?.length ? 'pa-2' : 'px-4 py-2'"
                  >
                    <AiMediaGallery
                      v-if="entry.turn.userAttachments?.length"
                      :attachments="entry.turn.userAttachments"
                      :class="{ 'mb-2': entry.turn.userContent?.trim() }"
                    />
                    <div v-if="entry.turn.userContent?.trim()" class="user-message-text">
                      <AiMessageContent :content="entry.turn.userContent.trim()" />
                    </div>
                  </div>
                </div>

                <!-- AI 助手不再使用消息头像，思考与工具调用收在轮次内的处理块中 -->
                <AiAssistantTurn
                  :turn="entry.turn"
                  :now="clockNow"
                  :conversation-id="activeConversationId"
                />
              </div>
            </template>

            <!-- 待审批权限卡片 -->
            <div v-if="pendingPermissions.length > 0" class="px-2 pb-2">
              <div class="text-caption font-weight-medium text-medium-emphasis mb-2">
                <VIcon icon="mdi-shield-alert" size="14" class="mr-1" />
                待审批操作
              </div>
              <div
                v-for="req in pendingPermissions"
                :key="req.toolCallId"
                class="permission-request-card pa-3 mb-2"
              >
                <div class="d-flex align-center mb-1">
                  <VIcon icon="mdi-wrench-outline" size="16" class="mr-1" />
                  <span class="text-body-2 font-weight-medium">{{ req.toolName }}</span>
                </div>
                <div class="text-caption text-medium-emphasis mb-2">
                  {{ req.purpose }}
                </div>
                <div class="d-flex ga-2">
                  <VBtn
                    size="small"
                    color="success"
                    variant="tonal"
                    prepend-icon="mdi-check"
                    @click="approvePermission(req.toolCallId)"
                  >
                    批准
                  </VBtn>
                  <VBtn
                    size="small"
                    color="error"
                    variant="tonal"
                    prepend-icon="mdi-close"
                    @click="rejectPermission(req.toolCallId)"
                  >
                    拒绝
                  </VBtn>
                </div>
              </div>
            </div>

            <!-- 历史会话面板浮层（chat 模式下覆盖显示） -->
            <div
              v-if="viewMode === 'chat' && showHistoryPanel"
              class="history-panel d-flex flex-column"
            >
              <div class="d-flex align-center pa-3 ga-2 history-panel-header">
                <VBtn
                  variant="text"
                  size="small"
                  @click="closeHistoryPanel"
                >
                  <VIcon icon="mdi-arrow-left" class="mr-1" size="18" />
                  返回当前会话
                </VBtn>
                <VSpacer />
                <span class="text-subtitle-2 font-weight-medium">历史会话</span>
              </div>
              <div class="flex-grow-1 overflow-y-auto px-2 pb-2">
                <ConversationList
                  :conversations="conversations"
                  :loading="conversationsLoading"
                  @select="enterConversation"
                />
              </div>
            </div>
          </div>
          <VDivider />
          <div class="pa-3">
            <AiChatInput
              v-model="inputText"
              :selected-model-id="selectedModelId"
              v-model:auth-mode="authMode"
              :model-options="modelOptions"
              :attachments="pendingAttachments"
              :image-input-enabled="selectedModelSupportsImage"
              :can-upload-local="isLoggedIn"
              :is-logged-in="isLoggedIn"
              :uid="uid"
              :is-waiting-for-response="isWaitingForResponse"
              :mcp-servers="mcpServers"
              :mcp-loading="mcpLoading"
              :mcp-toggling-ids="mcpTogglingIds"
              @send="sendMessage"
              @stop="stopResponse"
              @refresh-mcp="loadMcpServers"
              @toggle-mcp="toggleMcpServer"
              @add-mcp="openAddMcpDialog"
              @edit-mcp="openEditMcpDialog"
              @delete-mcp="deleteMcpServer"
              @update:selected-model-id="changeSelectedModel"
              @add-netdisk-image="addNetdiskImage"
              @add-local-files="addLocalFiles"
              @remove-attachment="removePendingAttachment"
            />
            <!-- 底部 Token 用量与上下文占用状态栏，无用量数据时自动隐藏 -->
            <AiUsageStatusBar :usage="conversationUsage" :model="selectedModel" />
          </div>
        </div>
      </v-navigation-drawer>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, Teleport, nextTick } from 'vue'
import type { FileInfo, IdType } from 'sfc-common/model'
import type { AiAuthMode, AiTokenUsage, ChatAttachmentDraft, ChatTurn, ConversationEntry, ConversationHistoryVo, LlmModel, McpAvailableItem, McpServerDetail, MediaAttachmentDisplay, MediaAttachmentRef, MediaAttachmentVo, ModelSelectItem, PermissionRequest, ProviderWithModelsVo, AiConversation } from '../model'
// FloatingAction（全局悬浮操作项容器）、FLOATING_ACTION_ORDER（排序权重）、APP_OVERLAY_ROOT_ID（常驻覆盖层容器 id）均来自白名单路径 sfc-common/components
import { UserAvatar, FloatingAction, FLOATING_ACTION_ORDER, APP_OVERLAY_ROOT_ID } from 'sfc-common/components'
import ConversationList from './ConversationList.vue'
import AiAssistantTurn from './AiAssistantTurn.vue'
import AiChatInput from './AiChatInput.vue'
import AiMediaGallery from './AiMediaGallery.vue'
import AiMessageContent from './AiMessageContent.vue'
import AiUsageStatusBar from './AiUsageStatusBar.vue'
import McpServerFormVue from './McpServerForm.vue'
import { aiChatService, AiChatSession } from '../core/AiChatService'
import { askUserTool, getCurrentUserBrowserUrl, getCurrentUserPath, gotoDiskPath, openLinkForUser, refreshFileList, requireUserUpload } from '../core/CommonTools'
import {
  appendToolCallStart,
  applyDonePayload,
  applyTextPayload,
  applyToolCallEnd,
  buildConversationFromHistory,
  createChatId,
  createChatTurn,
  createSystemNotice,
  finishTurnLocally,
  mergeTokenUsage,
  normalizeTokenUsage
} from '../core/ChatTurnModel'
import { AttachmentApi, QueryApi, ConversationApi, McpServerApi } from '../api'
import SfcUtils from 'sfc-common/utils/SfcUtils'
import { useAutoScroll } from '../composables/useAutoScroll'
import { isSupportedImageFileName } from '../core/media'

/** AI 助手抽屉宽度（px）：抽屉本体宽度与打开时 main 的右侧留白共用该值，避免两处硬编码不一致 */
const DRAWER_WIDTH = 480

const drawerOpen = ref(false)
const inputText = ref('')
/** 等待发送的图片附件草稿 */
const pendingAttachments = ref<ChatAttachmentDraft[]>([])
/** 当前会话活动上下文是否仍含图片；用于前端模型切换门禁，最终以后端校验为准 */
const activeConversationHasImages = ref(false)
/** 按用户发送轮次分组后的对话内容，系统提示保持原有先后顺序。 */
const entries = ref<ConversationEntry[]>([])
const providersWithModels = ref<ProviderWithModelsVo[]>([])
const selectedModelId = ref<IdType | null>(null)
const conversationTitle = ref('AI 助手')
const isWaitingForResponse = ref(false)

/** 当前时间戳，仅在存在运行中轮次时按秒刷新，用于摘要中的实时耗时。 */
const clockNow = ref(Date.now())
/** 共享计时器句柄。 */
let clockTimer: ReturnType<typeof setInterval> | null = null
/** 当前正在接收服务端事件的轮次 ID；用于把同一轮次的增量、工具和终态关联起来。 */
let activeTurnId: string | null = null
/** WebSocket 连接代次；断开后让旧连接的回调立即失效。 */
let connectionGeneration = 0

/** 当前视图模式：list（对话列表） | chat（聊天界面） */
const viewMode = ref<'list' | 'chat'>('list')
/** chat 模式下是否打开历史会话浮层面板 */
const showHistoryPanel = ref(false)
/** 当前活跃的对话 ID（null 表示无活跃对话） */
const activeConversationId = ref<string | null>(null)
/** 对话列表数据 */
const conversations = ref<AiConversation[]>([])
/** 对话列表是否正在加载 */
const conversationsLoading = ref(false)

/** 待审批的权限请求列表 */
const pendingPermissions = ref<PermissionRequest[]>([])

/** 当前授权模式 */
const authMode = ref<AiAuthMode>('NORMAL')

/** 当前用户可用的 MCP 服务列表（公共 + 个人） */
const mcpServers = ref<McpAvailableItem[]>([])
/** MCP 列表加载状态 */
const mcpLoading = ref(false)
/** 正在切换启停状态的 MCP 服务 ID 列表 */
const mcpTogglingIds = ref<IdType[]>([])

/** 当前会话已完成轮次累计的 Token 用量（含历史恢复值） */
const committedUsage = ref<AiTokenUsage | null>(null)
/** 当前进行中轮次收到的实时 Token 用量快照 */
const activeTurnUsage = ref<AiTokenUsage | null>(null)

/** 当前会话实时展示用的汇总 Token 用量 */
const conversationUsage = computed<AiTokenUsage | null>(() => {
  return mergeTokenUsage(committedUsage.value, activeTurnUsage.value)
})

/**
 * 重置当前会话的 Token 用量状态。
 */
function resetConversationUsage(): void {
  committedUsage.value = null
  activeTurnUsage.value = null
}

/**
 * 将当前进行中轮次的 Token 用量合入会话已完成累计，并清空进行中快照。
 *
 * @param finalUsage 服务端 DONE 报文冻结的最终用量；未提供时回退使用已收到的实时快照
 */
function commitActiveTurnUsage(finalUsage?: AiTokenUsage | null): void {
  const turnUsage = finalUsage ?? activeTurnUsage.value
  if (turnUsage) {
    committedUsage.value = mergeTokenUsage(committedUsage.value, turnUsage)
  }
  activeTurnUsage.value = null
}

/**
 * 查找当前仍在接收事件的轮次；返回响应式代理以便后续增量能触发界面更新。
 *
 * @returns 当前轮次；没有活动轮次时返回 null
 */
function getActiveTurn(): ChatTurn | null {
  if (!activeTurnId) {
    return null
  }
  return findTurnById(activeTurnId)
}

/**
 * 按 ID 查找当前对话中的轮次。
 *
 * @param id 轮次 ID
 * @returns 响应式轮次对象；已随会话切换移除时返回 null
 */
function findTurnById(id: string): ChatTurn | null {
  for (const entry of entries.value) {
    if (entry.type === 'turn' && entry.turn.id === id) {
      return entry.turn
    }
  }
  return null
}

/**
 * 将轮次加入对话列表，并设为当前接收事件的目标。
 *
 * @param turn 新创建的轮次
 */
function addTurn(turn: ChatTurn): void {
  entries.value.push({ type: 'turn', turn })
  activeTurnId = turn.id
}

/** 当前对话中是否存在仍在运行的轮次，决定是否需要启动实时计时器。 */
const hasRunningTurn = computed(() => entries.value.some(
  entry => entry.type === 'turn' && entry.turn.status === 'running'
))

/**
 * 停止共享计时器。
 */
function stopClock(): void {
  if (clockTimer != null) {
    clearInterval(clockTimer)
    clockTimer = null
  }
}

// 只有运行中轮次需要刷新时间；完成、切换会话或卸载后及时释放计时器。
watch(hasRunningTurn, running => {
  if (running) {
    clockNow.value = Date.now()
    if (clockTimer == null) {
      clockTimer = setInterval(() => {
        clockNow.value = Date.now()
      }, 1000)
    }
  } else {
    stopClock()
  }
}, { immediate: true })

const modelOptions = computed<ModelSelectItem[]>(() => {
  const publicItems: Extract<ModelSelectItem, { value: IdType }>[] = []
  const personalItems: Extract<ModelSelectItem, { value: IdType }>[] = []

  // 按公共（uid=0）和个人拆分模型，兼容后端可能将 Long 序列化为字符串的情况
  for (const pm of providersWithModels.value) {
    const isPublic = pm.provider.uid != null && Number(pm.provider.uid) === 0
    const target = isPublic ? publicItems : personalItems
    for (const model of pm.models) {
      target.push({
        label: `${pm.provider.name} / ${model.modelId}`,
        shortLabel: model.modelId,
        value: model.id!
      })
    }
  }

  // 公共分组在前，个人分组在后
  const options: ModelSelectItem[] = []
  if (publicItems.length > 0) {
    options.push({ type: 'subheader', label: '公共' }, ...publicItems)
  }
  if (personalItems.length > 0) {
    options.push({ type: 'subheader', label: '个人' }, ...personalItems)
  }
  return options
})

/**
 * 按模型 ID 查找当前用户可见的模型配置。
 *
 * @param modelId 模型 ID
 * @returns 模型配置；未找到时为 null
 */
function findModelById(modelId: IdType | null | undefined): LlmModel | null {
  if (modelId == null) {
    return null
  }
  for (const pm of providersWithModels.value) {
    for (const model of pm.models) {
      if (model.id === modelId) {
        return model
      }
    }
  }
  return null
}

/**
 * 判断模型配置是否声明支持图片输入。
 *
 * @param model 模型配置
 * @returns 声明包含 image 模态时为 true
 */
function modelSupportsImage(model: LlmModel | null | undefined): boolean {
  return Boolean(model?.inputModalities?.some(value => value?.toLowerCase() === 'image'))
}

/**
 * 查找第一个声明支持图片输入的可用模型 ID。
 *
 * @returns 可用模型 ID；没有时返回 null
 */
function findFirstImageModelId(): IdType | null {
  for (const pm of providersWithModels.value) {
    for (const model of pm.models) {
      if (modelSupportsImage(model) && model.id != null) {
        return model.id
      }
    }
  }
  return null
}

/** 当前下拉框选中的完整模型配置，供上下文上限计算与气泡展示使用。 */
const selectedModel = computed<LlmModel | null>(() => findModelById(selectedModelId.value))

/** 当前所选模型是否支持图片输入 */
const selectedModelSupportsImage = computed(() => modelSupportsImage(selectedModel.value))

const uid = computed(() => getContext().session.value.user.id)

/** 当前用户是否已登录（本地上传仅登录用户可用） */
const isLoggedIn = computed(() => ConditionFunction.hasLogin(getContext()))

onMounted(() => {
  loadModels()
  loadMcpServers()
})

/**
 * 加载当前登录用户可见的全部 MCP 服务摘要（公共 + 个人）。
 */
async function loadMcpServers(): Promise<void> {
  if (!ConditionFunction.hasLogin(getContext())) {
    mcpServers.value = []
    return
  }
  mcpLoading.value = true
  try {
    const res = await SfcUtils.request(McpServerApi.getAvailable())
    mcpServers.value = (res.data as any).data || []
  } catch (e) {
    console.error('加载 MCP 服务列表失败', e)
  } finally {
    mcpLoading.value = false
  }
}

/**
 * 切换指定 MCP 服务对当前用户的启用/停用状态。
 *
 * @param item    目标 MCP 项
 * @param enabled 目标启用状态
 */
async function toggleMcpServer(item: McpAvailableItem, enabled: boolean): Promise<void> {
  if (mcpTogglingIds.value.includes(item.id)) {
    return
  }
  mcpTogglingIds.value = [...mcpTogglingIds.value, item.id]
  try {
    const res = await SfcUtils.request(McpServerApi.toggle({
      mcpServerId: item.id,
      enabled
    }))
    const updated: McpAvailableItem | undefined = (res.data as any).data
    // 同步更新本地状态，避免整表抖动
    const target = mcpServers.value.find(s => s.id === item.id)
    if (target) {
      target.enabled = updated ? updated.enabled : enabled
    }
  } catch (err: any) {
    SfcUtils.snackbar(err?.msg || err?.message || '切换 MCP 服务状态失败')
  } finally {
    mcpTogglingIds.value = mcpTogglingIds.value.filter(id => id !== item.id)
  }
}

/**
 * 打开新增个人 MCP 服务的配置对话框。
 */
function openAddMcpDialog(): void {
  if (!ConditionFunction.hasLogin(getContext())) {
    SfcUtils.snackbar('请先登录后再添加 MCP 服务')
    return
  }
  openMcpFormDialog(null)
}

/**
 * 加载完整配置后打开编辑个人 MCP 服务的配置对话框。
 *
 * @param item 待编辑的个人 MCP 摘要项
 */
async function openEditMcpDialog(item: McpAvailableItem): Promise<void> {
  if (item.isPublic) {
    SfcUtils.snackbar('公共 MCP 服务仅支持管理员在管理后台编辑')
    return
  }
  try {
    const res = await SfcUtils.request(McpServerApi.get(item.id))
    const detail: McpServerDetail = (res.data as any).data
    openMcpFormDialog(detail)
  } catch (err: any) {
    SfcUtils.snackbar(err?.msg || err?.message || '获取 MCP 服务配置失败')
  }
}

/**
 * 通过统一组件对话框打开 MCP 服务配置表单。
 *
 * @param detail 编辑时传入已有完整配置，新增传 null
 */
function openMcpFormDialog(detail: McpServerDetail | null): void {
  const dialog = SfcUtils.openComponentDialog(McpServerFormVue, {
    title: detail ? '编辑 MCP 服务' : '添加 MCP 服务',
    props: {
      initValue: detail,
      uid: detail?.uid ?? uid.value,
      isPublic: false
    },
    extraDialogOptions: {
      maxWidth: '640px'
    },
    async onConfirm() {
      const form = dialog.getInstAsForm()
      const res = await form.submit({ showError: false })
      if (!res.success) {
        const err = res.err as { msg?: string; message?: string } | undefined
        SfcUtils.snackbar(err?.msg || err?.message || '保存 MCP 服务失败')
        return false
      }
      SfcUtils.snackbar(detail ? 'MCP 服务已更新' : 'MCP 服务已添加')
      await loadMcpServers()
      return true
    }
  })
}

/**
 * 确认并删除指定的个人 MCP 服务。
 *
 * @param item 待删除的个人 MCP 摘要项
 */
async function deleteMcpServer(item: McpAvailableItem): Promise<void> {
  if (item.isPublic) {
    SfcUtils.snackbar('公共 MCP 服务不可删除')
    return
  }
  await SfcUtils.confirm(`确定要删除 MCP 服务"${item.name}"吗？`, '删除确认')
  try {
    await SfcUtils.request(McpServerApi.remove(item.id))
    SfcUtils.snackbar('MCP 服务已删除')
    await loadMcpServers()
  } catch (err: any) {
    SfcUtils.snackbar(err?.msg || err?.message || '删除 MCP 服务失败')
  }
}

async function loadModels() {
  try {
    const data = (await SfcUtils.request(QueryApi.getProvidersWithModels())).data.data
    providersWithModels.value = data
    // 默认选中分组后的第一个实际模型（优先公共模型，跳过分组标题项）
    const firstModel = modelOptions.value.find(
      (item): item is Extract<ModelSelectItem, { value: IdType }> => 'value' in item
    )
    selectedModelId.value = firstModel ? firstModel.value : null
  } catch (e) {
    console.error('加载模型列表失败', e)
  }
  // 同时加载最近的对话列表
  loadConversations()
}

/**
 * 从后端加载当前用户的对话列表。
 */
async function loadConversations() {
  conversationsLoading.value = true
  try {
    const res = await SfcUtils.request(ConversationApi.getList())
    conversations.value = (res.data as any).data || []
  } catch (e) {
    console.error('加载对话列表失败', e)
  } finally {
    conversationsLoading.value = false
  }
}

/** 单个用户轮次最多可添加的图片数量（与后端默认策略一致） */
const MAX_TURN_IMAGE_COUNT = 4
/** 单个用户轮次可添加图片的合计字节上限（20 MiB） */
const MAX_TURN_IMAGE_BYTES = 20 * 1024 * 1024
/** 单张图片的字节上限（10 MiB） */
const MAX_SINGLE_IMAGE_BYTES = 10 * 1024 * 1024

/**
 * 从请求异常或业务错误值中提取适合展示的提示信息。
 *
 * @param err 原始错误
 * @param fallback 缺省提示
 * @returns 用户可读的错误文本
 */
function getAttachmentErrorMessage(err: unknown, fallback: string): string {
  if (typeof err === 'string') {
    return err
  }
  if (err && typeof err === 'object') {
    const value = err as { msg?: string; message?: string }
    return value.msg || value.message || fallback
  }
  return fallback
}

/**
 * 清空待发送图片并释放仅用于本地预览的 object URL。
 */
function clearPendingAttachments(): void {
  for (const attachment of pendingAttachments.value) {
    if (attachment.previewUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(attachment.previewUrl)
    }
  }
  pendingAttachments.value = []
}

/**
 * 释放当前消息列表中仅用于本地预览的 object URL。
 */
function releaseConversationPreviewUrls(): void {
  for (const entry of entries.value) {
    if (entry.type !== 'turn') {
      continue
    }
    for (const attachment of entry.turn.userAttachments || []) {
      if (attachment.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(attachment.previewUrl)
      }
    }
  }
}

/**
 * 移除待发送列表中指定的一张图片，不删除服务端已经上传的原件。
 *
 * @param clientId 图片草稿 ID
 */
function removePendingAttachment(clientId: string): void {
  const target = pendingAttachments.value.find(item => item.clientId === clientId)
  if (!target) {
    return
  }
  if (target.previewUrl?.startsWith('blob:')) {
    URL.revokeObjectURL(target.previewUrl)
  }
  pendingAttachments.value = pendingAttachments.value.filter(item => item.clientId !== clientId)
}

/**
 * 校验新增图片是否超过本轮数量、单图大小与合计大小上限。
 *
 * @param name 文件名（用于提示）
 * @param size 文件字节数
 * @returns 超限时的提示；可添加时返回 null
 */
function validateNewImage(name: string, size: number): string | null {
  if (pendingAttachments.value.length >= MAX_TURN_IMAGE_COUNT) {
    return `每个用户轮次最多添加 ${MAX_TURN_IMAGE_COUNT} 张图片`
  }
  if (size > MAX_SINGLE_IMAGE_BYTES) {
    return `图片「${name}」超过单图 10 MiB 上限`
  }
  const currentTotal = pendingAttachments.value.reduce(
    (total, item) => total + (Number(item.size) || 0), 0
  )
  if (currentTotal + size > MAX_TURN_IMAGE_BYTES) {
    return '本轮图片合计不能超过 20 MiB'
  }
  return null
}

/**
 * 上传用户从本机选择的图片，并在全部完成后进入待发送列表。
 *
 * @param files 用户选择的本地文件
 */
async function addLocalFiles(files: File[]): Promise<void> {
  if (!isLoggedIn.value) {
    SfcUtils.snackbar('请先登录后上传附件')
    return
  }
  if (!selectedModelSupportsImage.value) {
    SfcUtils.snackbar('当前模型不支持图片输入')
    return
  }
  for (const file of files) {
    const limitError = validateNewImage(file.name, file.size)
    if (limitError) {
      SfcUtils.snackbar(limitError)
      continue
    }
    const clientId = createChatId('attachment')
    const draft: ChatAttachmentDraft = {
      clientId,
      source: 'attachment',
      modality: 'image',
      name: file.name,
      mimeType: file.type || undefined,
      size: file.size,
      previewUrl: URL.createObjectURL(file),
      uploading: true
    }
    pendingAttachments.value.push(draft)
    try {
      const res = await SfcUtils.request(AttachmentApi.upload(file))
      const uploaded = (res.data as any).data as MediaAttachmentVo
      const target = pendingAttachments.value.find(item => item.clientId === clientId)
      if (!target) {
        continue
      }
      target.attachmentId = uploaded.attachmentId
      target.name = uploaded.name || target.name
      target.mimeType = uploaded.mimeType
      target.size = uploaded.size
      target.uploading = false
    } catch (err) {
      const target = pendingAttachments.value.find(item => item.clientId === clientId)
      if (target?.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl)
      }
      pendingAttachments.value = pendingAttachments.value.filter(item => item.clientId !== clientId)
      SfcUtils.snackbar(getAttachmentErrorMessage(err, '上传图片失败'))
    }
  }
}

/**
 * 从指定网盘区域选择一张图片并加入待发送列表。
 *
 * @param disk 网盘区域 public/private
 */
async function addNetdiskImage(disk: 'public' | 'private'): Promise<void> {
  if (!selectedModelSupportsImage.value) {
    SfcUtils.snackbar('当前模型不支持图片输入')
    return
  }
  if (pendingAttachments.value.length >= MAX_TURN_IMAGE_COUNT) {
    SfcUtils.snackbar(`每个用户轮次最多添加 ${MAX_TURN_IMAGE_COUNT} 张图片`)
    return
  }
  if (disk === 'private' && !isLoggedIn.value) {
    SfcUtils.snackbar('请先登录后选择私人网盘图片')
    return
  }
  const routePath = getContext().routeInfo.value.curr?.path || ''
  const areaBase = disk === 'public' ? '/public' : '/private'
  const initialPath = routePath === areaBase
    ? '/'
    : routePath.startsWith(`${areaBase}/`) ? routePath.substring(areaBase.length) : '/'
  try {
    const result = await SfcUtils.selectFile({
      uid: disk === 'public' ? 0 : uid.value,
      path: initialPath || '/',
      title: disk === 'public' ? '选择公共网盘图片' : '选择私人网盘图片',
      filter: (file: FileInfo) => file.dir || isSupportedImageFileName(file.name),
      selectType: 'file',
      requireFile: true,
      readOnly: true
    })
    const selected = result.file?.[0]
    if (!selected || selected.dir) {
      return
    }
    const size = Number(selected.size) || 0
    const limitError = validateNewImage(selected.name, size)
    if (limitError) {
      SfcUtils.snackbar(limitError)
      return
    }
    let previewUrl: string | undefined
    try {
      previewUrl = result.fileListContext.getFileUrl(selected)
        || result.fileListContext.getThumbnailUrl(selected)
    } catch (previewError) {
      console.warn('获取网盘图片预览地址失败', previewError)
    }
    pendingAttachments.value.push({
      clientId: createChatId('attachment'),
      source: 'netdisk',
      modality: 'image',
      name: selected.name,
      size,
      disk,
      path: result.path,
      previewUrl
    })
  } catch (err) {
    if (err !== 'cancel') {
      console.error('选择网盘图片失败', err)
      SfcUtils.snackbar(getAttachmentErrorMessage(err, '选择网盘图片失败'))
    }
  }
}

/**
 * 切换当前模型；若本轮已有图片或会话活动上下文含图，阻止切到不支持图片的模型。
 *
 * @param modelId 目标模型 ID
 */
function changeSelectedModel(modelId: IdType): void {
  const nextModel = findModelById(modelId)
  if (!modelSupportsImage(nextModel)) {
    if (pendingAttachments.value.length > 0) {
      SfcUtils.snackbar('当前有已选图片，请先移除图片或继续选择支持图片的模型')
      return
    }
    if (activeConversationHasImages.value) {
      SfcUtils.snackbar('当前会话的上下文包含图片，请新开会话后再使用不支持图片的模型')
      return
    }
  }
  selectedModelId.value = modelId
}

/**
 * 恢复含图片会话时，如果当前模型不支持图片则切到第一个可用的图片模型。
 */
function ensureImageCapableModelForConversation(): void {
  if (!activeConversationHasImages.value || selectedModelSupportsImage.value) {
    return
  }
  const firstImageModelId = findFirstImageModelId()
  if (firstImageModelId != null) {
    selectedModelId.value = firstImageModelId
    SfcUtils.snackbar('当前会话上下文包含图片，已切换为支持图片的模型')
  }
}

/**
 * 断开当前 WebSocket 连接并重置会话状态。
 */
function disconnectSession() {
  // 先让旧连接的回调失效，再主动关闭，避免关闭事件被误判为当前轮次异常中断。
  connectionGeneration += 1
  isWaitingForResponse.value = false
  pendingPermissions.value = []
  if (chatSession) {
    const session = chatSession
    chatSession = null
    session.close()
  }
  sessionReadyReject?.(new Error('会话连接已取消'))
  sessionReadyResolve = null
  sessionReadyReject = null
}

/**
 * 进入指定对话：断开旧 WS → 加载历史消息 → 切换到 chat 模式。
 * WS 连接将在用户发送消息时按需建立。
 */
async function enterConversation(conv: AiConversation) {
  // 如果已经在当前对话中，仅关闭历史面板
  if (conv.conversationId === activeConversationId.value) {
    showHistoryPanel.value = false
    return
  }

  // 断开当前 WS 连接
  disconnectSession()
  clearPendingAttachments()
  activeConversationHasImages.value = false

  // 清空消息并设置当前对话 ID；历史加载完成前不保留旧会话的本地轮次与用量。
  releaseConversationPreviewUrls()
  entries.value = []
  activeTurnId = null
  resetConversationUsage()
  activeConversationId.value = conv.conversationId
  conversationTitle.value = conv.title || 'AI 助手'

  // 加载历史消息
  try {
    const res = await SfcUtils.request(ConversationApi.getMessages(conv.conversationId))
    const data: ConversationHistoryVo = (res.data as any).data
    entries.value = buildConversationFromHistory(data)
    // 恢复历史会话累计 Token 用量与最新上下文占用
    committedUsage.value = normalizeTokenUsage(data.usage)
    activeConversationHasImages.value = (data.activeModalities || [])
      .some(modality => modality.toLowerCase() === 'image')
    ensureImageCapableModelForConversation()
  } catch (e) {
    console.error('加载历史消息失败', e)
    SfcUtils.snackbar('加载历史消息失败')
  }

  // 切换到 chat 模式并关闭历史面板
  viewMode.value = 'chat'
  showHistoryPanel.value = false

  // 等待 DOM 更新后滚动到消息列表底部
  nextTick(scrollToBottom)
}

/**
 * 开启新会话：断开 WS → 清空消息 → 重置状态 → 切换到 chat 模式。
 */
function startNewSession() {
  resetConversationState(true)
}

/**
 * 重置会话运行态；发送首条消息时可保留尚未清空的待发送图片。
 *
 * @param clearAttachments 是否同时清空待发送图片
 */
function resetConversationState(clearAttachments: boolean): void {
  disconnectSession()
  if (clearAttachments) {
    clearPendingAttachments()
  }
  releaseConversationPreviewUrls()
  activeConversationHasImages.value = false
  entries.value = []
  activeTurnId = null
  resetConversationUsage()
  activeConversationId.value = null
  chatSessionId = ''
  conversationTitle.value = '新会话'
  viewMode.value = 'list'
  showHistoryPanel.value = false
}

/**
 * 打开历史会话浮层面板（不断开当前 WS）。
 */
function openHistoryPanel() {
  showHistoryPanel.value = true
  loadConversations()
}

/**
 * 关闭历史会话浮层面板，返回当前对话。
 */
function closeHistoryPanel() {
  showHistoryPanel.value = false
}

/** 消息列表容器的模板引用 */
const messagesContainer = ref<HTMLElement | null>(null)
const { scrollToBottom, isNearBottom, autoScrollIfNearBottom } = useAutoScroll(messagesContainer)

/**
 * 将当前 AI 消息的思维链内容区域滚动到底部，使用户能实时看到最新的思考内容。
 */
function scrollThinkingToBottom() {
  const container = messagesContainer.value
  if (!container) return
  // 找到最后一个思维链容器（当前正在流式输出的 AI 消息）
  const thinkingEls = container.querySelectorAll('.thinking-markdown')
  if (thinkingEls.length === 0) return
  const lastThinking = thinkingEls[thinkingEls.length - 1] as HTMLElement
  // 思维链内容区域（.markdown）设置了 max-height + overflow，是实际可滚动的元素
  const markdownEl = lastThinking.querySelector('.markdown') as HTMLElement | null
  if (markdownEl) {
    markdownEl.scrollTop = markdownEl.scrollHeight
  }
}

let chatSession: AiChatSession | null = null
let chatSessionId = ''
let sessionReadyResolve: (() => void) | null = null
let sessionReadyReject: ((reason?: unknown) => void) | null = null

/**
 * 建立并初始化 WebSocket 会话。
 *
 * 每条连接持有自己的捕获变量和代次；断开、切换会话后，旧连接的迟到消息与关闭
 * 事件都不会影响新会话。工具注册完成后才返回，供调用方发送 CHAT。
 *
 * @param sessionId 可选的已有会话 ID
 * @returns 已就绪的聊天会话
 */
async function ensureSession(sessionId?: string): Promise<AiChatSession> {
  if (chatSession) {
    return chatSession
  }
  const generation = ++connectionGeneration
  const session = await aiChatService.connect()

  // 握手期间用户可能已切换会话或关闭连接，此时新连接应立即释放。
  if (generation !== connectionGeneration) {
    session.close()
    throw new Error('会话连接已取消')
  }
  chatSession = session

  /** 当前回调是否仍属于这条有效连接。 */
  const isCurrent = (): boolean => generation === connectionGeneration && chatSession === session

  // 工具注册成功或失败都通过该 Promise 通知等待中的发送流程。
  const sessionReady = new Promise<void>((resolve, reject) => {
    sessionReadyResolve = resolve
    sessionReadyReject = reject
  })

  session.onMessage(async resp => {
    if (!isCurrent()) {
      return
    }
    const turn = getActiveTurn()
    if (resp.type == 'TEXT') {
      // 思考与正文各自累积到当前轮次末尾的处理项，不再混在一条扁平消息中。
      if (turn) {
        applyTextPayload(turn, resp.data)
      }
      // DOM 更新后，跟随外层滚动，同时将已展开的思考区域滚到底部。
      await nextTick()
      if (!isCurrent()) return
      autoScrollIfNearBottom()
      scrollThinkingToBottom()
    } else if (resp.type == 'TOOL_CALL_START') {
      // 工具开始事件只追加到当前轮次；连续的多次调用由展示层计算为折叠组。
      if (turn) {
        appendToolCallStart(turn, resp.data)
      }
      await nextTick()
      if (!isCurrent()) return
      autoScrollIfNearBottom()
    } else if (resp.type == 'TOOL_CALL_END') {
      // 工具结束只更新本轮内的同 ID 调用，保留成功、失败和中止状态。
      if (turn) {
        applyToolCallEnd(turn, resp.data)
        if (resp.data.attachments && resp.data.attachments.length > 0) {
          activeConversationHasImages.value = true
        }
      }
    } else if (resp.type == 'PERMISSION_REQUEST') {
      // 收到权限审批请求
      pendingPermissions.value.push({
        toolCallId: resp.data.toolCallId,
        toolName: resp.data.toolName,
        purpose: resp.data.purpose,
        arguments: resp.data.arguments
      })
    } else if (resp.type == 'USAGE_UPDATE') {
      // 单轮内每次 LLM 子请求结束后覆盖本轮实时累计快照，避免重复累加。
      activeTurnUsage.value = normalizeTokenUsage(resp.data)
    } else if (resp.type == 'ERROR') {
      // 错误立即结束当前轮次，避免摘要一直停留在“处理中”；后续 DONE 仍可补齐服务端信息。
      if (turn) {
        finishTurnLocally(turn, 'failed', Date.now(), resp.data.message)
      }
      commitActiveTurnUsage()
      isWaitingForResponse.value = false
      SfcUtils.snackbar(resp.data.message)
    } else if (resp.type == 'DONE') {
      // 结束信息写入轮次本身，不再在消息列表末尾追加一行页脚。
      if (turn) {
        applyDonePayload(turn, resp.data)
      }
      commitActiveTurnUsage(normalizeTokenUsage(resp.data.usage))
      isWaitingForResponse.value = false
      await nextTick()
      if (isCurrent()) {
        autoScrollIfNearBottom()
      }
    } else if (resp.type == 'SESSION_ACK') {
      // 会话建立确认后注册通用工具，让 LLM 可通过前端工具与用户交互。
      chatSessionId = resp.data.sessionId
      if (!activeConversationId.value) {
        // 新建会话确认后同步当前会话 ID，供工具调用大结果按需查询使用
        activeConversationId.value = resp.data.sessionId
      }
      try {
        await session.registerTool(askUserTool)
        await session.registerTool(requireUserUpload)
        await session.registerTool(openLinkForUser)
        await session.registerTool(getCurrentUserPath)
        await session.registerTool(getCurrentUserBrowserUrl)
        await session.registerTool(gotoDiskPath)
        await session.registerTool(refreshFileList)
      } catch (e) {
        if (isCurrent()) {
          sessionReadyReject?.(e)
          chatSession = null
          session.close()
        }
        return
      }
      if (!isCurrent()) {
        return
      }
      // 所有工具注册完成，通知 ensureSession 继续。
      sessionReadyResolve?.()
      // 若用户选择了完全授权模式，连接建立后立即切换。
      if (authMode.value === 'FULL') {
        session.send({ type: 'SWITCH_MODE', data: { mode: 'FULL' } })
      }
    } else if (resp.type == 'TITLE_UPDATE') {
      // 收到标题更新消息，匹配当前会话则更新显示的标题。
      if (resp.data.conversationId === chatSessionId) {
        conversationTitle.value = resp.data.title
      }
    } else if (resp.type == 'MODE_SWITCHED') {
      // 收到授权模式切换确认：将本地授权模式与服务端同步，并在对话框中展示切换提示。
      const content = resp.data.content
      if (content == null) return
      isSyncingAuthMode = true
      authMode.value = content.includes('完全授权') ? 'FULL' : 'NORMAL'
      isSyncingAuthMode = false
      entries.value.push(createSystemNotice(content))
      nextTick(scrollToBottom)
    } else if (resp.type == 'SYSTEM_NOTICE') {
      // 收到通用系统提示（如单个 MCP 服务连接异常已自动降级跳过）
      const content = resp.data.content
      if (!content) return
      entries.value.push(createSystemNotice(content))
      nextTick(scrollToBottom)
    }
  })
  session.onClose(() => {
    if (!isCurrent()) {
      return
    }
    // 先置空会话，避免下方 authMode 重置触发 watcher 向已关闭的连接发送 SWITCH_MODE。
    chatSession = null
    const wasWaiting = isWaitingForResponse.value
    const currentTurn = getActiveTurn()
    const interrupted = currentTurn
      ? finishTurnLocally(currentTurn, 'interrupted', Date.now())
      : false
    commitActiveTurnUsage()
    isWaitingForResponse.value = false
    pendingPermissions.value = []
    authMode.value = 'NORMAL'
    sessionReadyReject?.(new Error('WebSocket 连接已关闭'))
    if (interrupted || wasWaiting) {
      SfcUtils.alert('AI 聊天连接已断开')
    }
  })

  // 发送 START_SESSION 开启会话，若提供了 sessionId 则恢复已有会话。
  session.start(sessionId)

  // 等待工具注册完成后再返回，确保后续 CHAT 消息发送时工具已就绪。
  await sessionReady
  sessionReadyResolve = null
  sessionReadyReject = null
  if (!isCurrent()) {
    throw new Error('会话连接已取消')
  }
  return session
}

/**
 * 同步主内容区（main）右侧留白，避免 AI 抽屉打开时遮挡页面内容。
 *
 * 先清除所有 main 上已设置的 padding-right（路由切换后旧 main 可能残留），
 * 抽屉打开时再给当前页面的 main 应用 DRAWER_WIDTH 宽度的右侧留白。
 */
function syncMainPadding() {
  // 先清除所有 main 上的右侧留白，避免旧路由残留或重复设置
  document.querySelectorAll('main').forEach((el) => {
    el.style.removeProperty('padding-right')
  })
  // 抽屉未打开时无需为内容区留白
  if (!drawerOpen.value) {
    return
  }
  // 抽屉打开时给当前页面的 main 设置右侧留白，防止内容被抽屉遮挡
  const mainEl = document.querySelector('main')
  if (mainEl) {
    mainEl.style.setProperty('padding-right', `${DRAWER_WIDTH}px`)
  }
}

// 抽屉开合或客户端路由切换时同步 main 的右侧留白：
// 路由切换时 v-main 会被销毁重建，仅监听 drawerOpen 会丢失 padding，因此需同时监听当前路由 path
watch([drawerOpen, () => getContext().routeInfo.value.curr?.path], async() => {
  // 路由切换后 v-main 会被销毁重建，需等待新 DOM 渲染完成后再重新应用 padding
  await nextTick()
  syncMainPadding()
})

// 标记位：正在同步服务端确认的授权模式，避免 watcher 向服务端重复发送 SWITCH_MODE
let isSyncingAuthMode = false

// 用户切换授权模式时，若会话已建立则立即发送 SWITCH_MODE 报文
// （会话未建立时，由 SESSION_ACK 处理逻辑在建立后按当前模式发送）
watch(authMode, (mode) => {
  if (isSyncingAuthMode) return
  if (chatSession) {
    chatSession.send({ type: 'SWITCH_MODE', data: { mode } })
  }
})

onUnmounted(() => {
  // 组件卸载后不再需要摘要计时。
  stopClock()
  // 组件卸载时清理所有 main 上的右侧留白，避免 padding 残留影响其他页面
  document.querySelectorAll('main').forEach((el) => {
    el.style.removeProperty('padding-right')
  })
})

async function sendMessage() {
  const text = inputText.value.trim()
  const drafts = pendingAttachments.value.slice()
  if (selectedModelId.value == null || isWaitingForResponse.value) return
  if (!text && drafts.length === 0) return
  if (drafts.some(item => item.uploading || (item.source === 'attachment' && !item.attachmentId))) {
    SfcUtils.snackbar('图片仍在上传，请稍候')
    return
  }
  if (drafts.length > 0 && !selectedModelSupportsImage.value) {
    SfcUtils.snackbar('当前模型不支持图片输入，请移除图片或切换模型')
    return
  }
  if (!selectedModelSupportsImage.value && activeConversationHasImages.value) {
    SfcUtils.snackbar('当前会话的上下文包含图片，请新开会话或选择支持图片的模型')
    return
  }
  const attachmentRefs: MediaAttachmentRef[] = drafts.map(item => item.source === 'attachment'
    ? {
        modality: item.modality,
        source: 'attachment',
        attachmentId: item.attachmentId
      }
    : {
        modality: item.modality,
        source: 'netdisk',
        disk: item.disk,
        path: item.path,
        name: item.name
      })
  const displayAttachments: MediaAttachmentDisplay[] = drafts.map(item => ({
    attachmentId: item.attachmentId,
    modality: item.modality,
    mimeType: item.mimeType,
    name: item.name,
    size: item.size,
    previewUrl: item.previewUrl
  }))

  // 如果在列表模式，自动开启新会话，并切换到 chat 模式防止后续消息再次触发
  if (viewMode.value === 'list') {
    resetConversationState(false)
    viewMode.value = 'chat'
  }
  // 如果历史面板打开，关闭它
  if (showHistoryPanel.value) {
    closeHistoryPanel()
  }

  inputText.value = ''
  pendingAttachments.value = []

  // 发送即创建处理轮次：用户正文、后续思考/工具和终态都会归入这一轮。
  activeTurnUsage.value = null
  const turn = createChatTurn(text, Date.now(), displayAttachments)
  addTurn(turn)
  isWaitingForResponse.value = true
  nextTick(scrollToBottom)

  try {
    // 传入当前对话 ID（如有），让 WS 恢复已有会话。
    const s = await ensureSession(activeConversationId.value ?? undefined)
    // 建立连接期间用户可能已经停止，此时不再向服务端提交本轮消息。
    if (findTurnById(turn.id)?.status !== 'running') {
      return
    }
    s.send({
      type: 'CHAT',
      data: {
        content: text,
        modelId: selectedModelId.value!,
        ...(attachmentRefs.length > 0 ? { attachments: attachmentRefs } : {})
      }
    })
    if (displayAttachments.length > 0) {
      activeConversationHasImages.value = true
    }
  } catch (e) {
    console.error('发送 AI 消息失败', e)
    const failedTurn = findTurnById(turn.id)
    if (failedTurn) {
      finishTurnLocally(failedTurn, 'failed', Date.now(), '消息发送失败')
      isWaitingForResponse.value = false
      SfcUtils.snackbar(e instanceof Error ? e.message : '发送消息失败')
    }
  }
}

/**
 * 停止当前 AI 响应：发送 STOP 消息并重置等待状态。
 */
function stopResponse() {
  const turn = getActiveTurn()
  if (turn) {
    finishTurnLocally(turn, 'stopped', Date.now())
  }
  isWaitingForResponse.value = false
  chatSession?.stop()
}

/**
 * 批准工具调用权限。
 * 发送 APPROVE 消息并立即从待审批列表中移除该请求。
 */
function approvePermission(toolCallId: string) {
  chatSession?.send({ type: 'APPROVE', data: { toolCallId, approved: true } })
  pendingPermissions.value = pendingPermissions.value.filter(p => p.toolCallId !== toolCallId)
}

/**
 * 拒绝工具调用权限。
 * 发送 APPROVE（approved: false）消息并立即从待审批列表中移除该请求。
 */
function rejectPermission(toolCallId: string) {
  chatSession?.send({ type: 'APPROVE', data: { toolCallId, approved: false } })
  pendingPermissions.value = pendingPermissions.value.filter(p => p.toolCallId !== toolCallId)
}
</script>

<script lang="ts">
import { defineComponent } from 'vue'
import { ConditionFunction, getContext } from 'sfc-common'

export default defineComponent({
  name: 'AiChatDialog'
})
</script>

<style scoped>
.chat-drawer {
  top: 56px !important;
  height: calc(100% - 56px) !important;
}

.chat-header-collapse {
  transition: background-color 0.2s ease;
}

.message-avatar {
  display: flex;
  align-items: flex-start;
}

.user-message-bubble {
  max-width: 75%;
  font-size: 14px;
  line-height: 1.6;
  word-break: break-word;
  white-space: pre-wrap;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.1);
}

/* ────────── 系统提示消息（如授权模式切换确认） ────────── */

.system-message-tip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  line-height: 1.6;
  color: rgba(var(--v-theme-on-surface), 0.6);
  background-color: rgba(var(--v-theme-on-surface), 0.05);
  border: 1px solid rgba(var(--v-theme-on-surface), 0.08);
  border-radius: 12px;
  padding: 2px 10px;
}

/* ────────── 权限审批卡片 ────────── */

.permission-request-card {
  background-color: rgba(var(--v-theme-warning), 0.08);
  border: 1px solid rgba(var(--v-theme-warning), 0.25);
  border-radius: 8px;
}

/* ────────── 历史会话面板浮层 ────────── */

.history-panel {
  position: absolute;
  inset: 0;
  z-index: 10;
  background-color: rgb(var(--v-theme-surface));
  border-radius: inherit;
}

.history-panel-header {
  border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.08);
}
</style>
