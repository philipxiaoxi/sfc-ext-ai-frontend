import type { CommonPageInfo, CommonRequest, IdType } from 'sfc-common/model'
import type {
  AdapterInfo,
  AiConversation,
  ConversationHistoryVo,
  LlmModel,
  LlmModelDiscoverParam,
  LlmModelDiscoveryResult,
  LlmProvider,
  McpAvailableItem,
  McpServerDetail,
  McpServerSaveParam,
  McpTestResult,
  McpToggleParam,
  MediaAttachmentVo,
  ProviderWithModelsVo,
  SensitiveToolCallQueryParam,
  SensitiveToolCallRecord,
  ToolCallDetailVo
} from './model'

// ────────────────────────── AI 附件 API ──────────────────────────

/** AI 附件 API 前缀 */
const attachmentPrefix = '/service/sfc-ai-service/ai/attachment'

/** AI 对话附件相关 API */
export namespace AttachmentApi {
  /**
   * 上传一张本地图片作为待发送附件
   * @param file 图片文件
   */
  export function upload(file: File): CommonRequest<MediaAttachmentVo> {
    const formData = new FormData()
    formData.set('file', file)
    return {
      url: `${attachmentPrefix}/upload`,
      method: 'post',
      data: formData
    }
  }
}

// ────────────────────────── LLM 适配器 API ──────────────────────────

/** 适配器 API 前缀 */
const adapterPrefix = '/service/sfc-ai-service/ai/adapter'

/** LLM 适配器相关 API */
export namespace AdapterApi {
  /**
   * 获取系统当前支持的所有 LLM 提供商适配器列表
   */
  export function getList(): CommonRequest<AdapterInfo[]> {
    return {
      url: `${adapterPrefix}/list`,
      method: 'get'
    }
  }
}

// ────────────────────────── LLM 提供商 API ──────────────────────────

/** 提供商 API 前缀 */
const providerPrefix = '/service/sfc-ai-service/ai/provider'

/** LLM 提供商相关 API */
export namespace ProviderApi {
  /**
   * 获取指定用户的 LLM 提供商列表，未传时默认获取当前登录用户的提供商列表
   * @param uid 可选，目标用户 ID（0 表示公共提供商，仅管理员可传）
   */
  export function getList(uid?: number): Promise<any> {
    return window.SfcUtils.request({
      url: `${providerPrefix}/list`,
      method: 'get',
      params: uid != null ? { uid } : {}
    }).then(res => res.data)
  }

  /**
   * 根据 ID 获取提供商
   * @param id 提供商 ID
   */
  export function get(id: number): Promise<any> {
    return window.SfcUtils.request({
      url: `${providerPrefix}/get`,
      method: 'get',
      params: { id }
    }).then(res => res.data)
  }

  /**
   * 新增或修改提供商
   * @param provider 提供商数据
   */
  export function save(provider: LlmProvider): Promise<any> {
    return window.SfcUtils.request({
      url: `${providerPrefix}/save`,
      method: 'post',
      data: provider,
      headers: { 'Content-Type': 'application/json' }
    }).then(res => res.data)
  }

  /**
   * 删除提供商
   * @param id 提供商 ID
   */
  export function remove(id: number): Promise<any> {
    return window.SfcUtils.request({
      url: `${providerPrefix}/delete`,
      method: 'post',
      params: { id }
    }).then(res => res.data)
  }

  /**
   * 使用当前表单中的提供商连接草稿获取模型列表及 OpenRouter 元数据
   * @param param 模型发现请求参数
   */
  export function discoverModels(param: LlmModelDiscoverParam): CommonRequest<LlmModelDiscoveryResult> {
    return {
      url: `${providerPrefix}/discoverModels`,
      method: 'post',
      data: param,
      headers: { 'Content-Type': 'application/json' }
    }
  }
}

// ────────────────────────── LLM 模型 API ──────────────────────────

/** 模型 API 前缀 */
const modelPrefix = '/service/sfc-ai-service/ai/model'

/** LLM 模型相关 API */
export namespace ModelApi {
  /**
   * 获取模型列表，可按提供商 ID 或用户 ID 过滤
   * @param providerId 可选，提供商 ID
   * @param uid 可选，目标用户 ID（0 表示公共模型，仅管理员可传）
   */
  export function getList(providerId?: number, uid?: number): Promise<any> {
    const params: Record<string, number> = {}
    if (providerId != null) {
      params.providerId = providerId
    }
    if (uid != null) {
      params.uid = uid
    }
    return window.SfcUtils.request({
      url: `${modelPrefix}/list`,
      method: 'get',
      params
    }).then(res => res.data)
  }

  /**
   * 根据 ID 获取模型
   * @param id 模型 ID
   */
  export function get(id: number): Promise<any> {
    return window.SfcUtils.request({
      url: `${modelPrefix}/get`,
      method: 'get',
      params: { id }
    }).then(res => res.data)
  }

  /**
   * 新增或修改模型
   * @param model 模型数据
   */
  export function save(model: LlmModel): Promise<any> {
    return window.SfcUtils.request({
      url: `${modelPrefix}/save`,
      method: 'post',
      data: model,
      headers: { 'Content-Type': 'application/json' }
    }).then(res => res.data)
  }

  /**
   * 删除模型
   * @param id 模型 ID
   */
  export function remove(id: number): Promise<any> {
    return window.SfcUtils.request({
      url: `${modelPrefix}/delete`,
      method: 'post',
      params: { id }
    }).then(res => res.data)
  }

  /**
   * 根据提供商 ID 删除所有关联模型
   * @param providerId 提供商 ID
   */
  export function removeByProviderId(providerId: number): Promise<any> {
    return window.SfcUtils.request({
      url: `${modelPrefix}/deleteByProviderId`,
      method: 'post',
      params: { providerId }
    }).then(res => res.data)
  }
}

// ────────────────────────── AI 对话管理 API ──────────────────────────

/** 对话 API 前缀 */
const conversationPrefix = '/service/sfc-ai-service/ai/conversation'

/** AI 对话管理相关 API */
export namespace ConversationApi {
  /**
   * 获取当前用户的对话列表，按更新时间降序排列
   */
  export function getList(): CommonRequest<AiConversation[]> {
    return {
      url: `${conversationPrefix}/list`,
      method: 'get'
    }
  }

  /**
   * 获取指定会话的完整历史消息记录
   * @param conversationId 会话 ID（对应 WebSocket 协议的 sessionId）
   */
  export function getMessages(conversationId: string): CommonRequest<ConversationHistoryVo> {
    return {
      url: `${conversationPrefix}/messages`,
      method: 'get',
      params: { conversationId }
    }
  }

  /**
   * 按会话 ID 与工具调用 ID 查询单次工具调用的完整详情（输入参数与执行结果）
   * @param conversationId 会话 ID（对应 WebSocket 协议的 sessionId）
   * @param toolCallId 工具调用 ID
   */
  export function getToolDetail(conversationId: string, toolCallId: string): CommonRequest<ToolCallDetailVo> {
    return {
      url: `${conversationPrefix}/toolDetail`,
      method: 'get',
      params: { conversationId, toolCallId }
    }
  }
}

// ────────────────────────── 组合查询 API ──────────────────────────

/** 查询 API 前缀 */
const queryPrefix = '/service/sfc-ai-service/ai/query'

/** 组合查询相关 API */
export namespace QueryApi {
  /**
   * 查询所有公共和当前用户的模型提供商及其关联模型列表
   */
  export function getProvidersWithModels(): CommonRequest<ProviderWithModelsVo[]> {
    return {
      url: `${queryPrefix}/providersWithModels`,
      method: 'get'
    }
  }
}

// ────────────────────────── 敏感工具调用记录 API ──────────────────────────

/** 敏感工具调用记录 API 前缀 */
const sensitiveToolCallPrefix = '/service/sfc-ai-service/ai/sensitiveToolCall'

/** 敏感工具调用记录相关 API（管理员） */
export namespace SensitiveToolCallRecordApi {
  /**
   * 分页查询敏感工具调用记录
   * @param param 查询参数（支持按 uid、工具名称、时间范围筛选）
   */
  export function getRecords(param: SensitiveToolCallQueryParam): CommonRequest<CommonPageInfo<SensitiveToolCallRecord>> {
    return {
      url: `${sensitiveToolCallPrefix}/records`,
      method: 'get',
      params: param
    }
  }
}

// ────────────────────────── MCP 服务管理 API ──────────────────────────

/** MCP 服务管理 API 前缀 */
const mcpPrefix = '/service/sfc-ai-service/ai/mcp'

/** MCP 服务管理与偏好配置相关 API */
export namespace McpServerApi {
  /**
   * 获取指定用户的 MCP 服务完整配置列表（管理后台传 uid=0，仅管理员可传公共或他人 uid）
   * @param uid 可选，目标用户 ID
   */
  export function getList(uid?: IdType): CommonRequest<McpServerDetail[]> {
    return {
      url: `${mcpPrefix}/list`,
      method: 'get',
      params: uid != null ? { uid } : {}
    }
  }

  /**
   * 根据 ID 获取单个 MCP 服务完整配置（用于编辑回显）
   * @param id MCP 服务 ID
   */
  export function get(id: IdType): CommonRequest<McpServerDetail> {
    return {
      url: `${mcpPrefix}/get`,
      method: 'get',
      params: { id }
    }
  }

  /**
   * 获取当前登录用户在 AI 对话框中可用的 MCP 服务摘要列表（公共 + 个人）
   */
  export function getAvailable(): CommonRequest<McpAvailableItem[]> {
    return {
      url: `${mcpPrefix}/available`,
      method: 'get'
    }
  }

  /**
   * 新增或修改 MCP 服务配置
   * @param param MCP 配置参数
   */
  export function save(param: McpServerSaveParam): CommonRequest<McpServerDetail> {
    return {
      url: `${mcpPrefix}/save`,
      method: 'post',
      data: param,
      headers: { 'Content-Type': 'application/json' }
    }
  }

  /**
   * 删除指定 MCP 服务
   * @param id MCP 服务 ID
   */
  export function remove(id: IdType): CommonRequest<void> {
    return {
      url: `${mcpPrefix}/delete`,
      method: 'post',
      params: { id }
    }
  }

  /**
   * 切换当前用户对指定 MCP 服务的启用/停用状态
   * @param param 切换参数
   */
  export function toggle(param: McpToggleParam): CommonRequest<McpAvailableItem> {
    return {
      url: `${mcpPrefix}/toggle`,
      method: 'post',
      data: param,
      headers: { 'Content-Type': 'application/json' }
    }
  }

  /**
   * 直接使用表单填写参数临时测试 MCP 连接并发现工具列表
   * @param param 表单参数
   */
  export function test(param: McpServerSaveParam): CommonRequest<McpTestResult> {
    return {
      url: `${mcpPrefix}/test`,
      method: 'post',
      data: param,
      headers: { 'Content-Type': 'application/json' }
    }
  }
}
