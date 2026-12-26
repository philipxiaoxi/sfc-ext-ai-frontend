import type { IdType } from 'sfc-common/model'
import type { UsageUpdatePayload } from './core/ChatProtocol'

/** 归一化后的 Token 用量统计（前端展示与计算使用） */
export interface AiTokenUsage {
  /** 输入 token 总数（包含缓存命中部分） */
  inputTokens: number
  /** 缓存命中的输入 token 数（不大于 inputTokens） */
  cachedInputTokens: number
  /** 输出 token 数 */
  outputTokens: number
  /** 最近一次 LLM 调用后的上下文占用 token 数（promptTokens + completionTokens） */
  contextTokens: number
}

/** 一轮 AI 处理的生命周期状态。 */
export type ChatTurnStatus = 'running' | 'completed' | 'stopped' | 'failed' | 'interrupted' | 'unknown'

/** 工具调用生命周期状态。 */
export type ToolCallStatus = 'pending' | 'SUCCESS' | 'ERROR' | 'CANCELLED'

/** 可展示的媒体附件；previewUrl 仅用于当前页面尚未从服务端恢复的图片 */
export interface MediaAttachmentDisplay {
  /** 服务端附件 ID；网盘图片在本次发送尚未收到历史回执时可为空 */
  attachmentId?: string
  /** 媒体模态标识 */
  modality: string
  /** MIME 类型 */
  mimeType?: string
  /** 原始文件名 */
  name: string
  /** 原始字节数 */
  size?: number | string | null
  /** 本地预览地址（object URL 或网盘文件地址） */
  previewUrl?: string
}

/** 服务端返回的附件元数据 */
export interface MediaAttachmentVo extends MediaAttachmentDisplay {
  /** 服务端附件 ID */
  attachmentId: string
  /** 服务端识别出的 MIME 类型 */
  mimeType: string
}

/** CHAT 报文中的媒体附件引用 */
export interface MediaAttachmentRef {
  /** 媒体模态标识 */
  modality: string
  /** netdisk 或 attachment */
  source: 'netdisk' | 'attachment'
  /** 已上传附件 ID（source=attachment） */
  attachmentId?: string
  /** 网盘类型 public/private（source=netdisk） */
  disk?: 'public' | 'private'
  /** 网盘文件所在目录 */
  path?: string
  /** 网盘文件名 */
  name?: string
}

/** 输入区尚未发送的附件草稿 */
export interface ChatAttachmentDraft extends MediaAttachmentDisplay {
  /** 前端临时稳定 ID，用于移除与更新上传状态 */
  clientId: string
  /** 附件来源 */
  source: 'netdisk' | 'attachment'
  /** 网盘类型（source=netdisk） */
  disk?: 'public' | 'private'
  /** 网盘目录路径（source=netdisk） */
  path?: string
  /** 是否正在上传本地图片 */
  uploading?: boolean
}

/** 单段思考内容，属于一个 AI 处理轮次。 */
export interface ReasoningProcessItem {
  /** 处理项类型，用于和正文、工具调用区分 */
  kind: 'reasoning'
  /** 在当前轮次内稳定的处理项 ID */
  id: string
  /** 累积的 Markdown 思考文本 */
  content: string
  /** 客户端首次收到本段思考的毫秒时间戳，历史记录可能不存在 */
  createdAt?: number
}

/** 单段助手正文；每条正文消息独立展示，并作为前后折叠组的分割。 */
export interface TextProcessItem {
  /** 处理项类型，用于和思考、工具调用区分 */
  kind: 'text'
  /** 在当前轮次内稳定的处理项 ID */
  id: string
  /** 累积的 Markdown 正文 */
  content: string
  /** 客户端首次收到本段正文的毫秒时间戳，用于界定前一个折叠组的结束时间 */
  createdAt?: number
}

/** 一次工具调用及其执行状态。 */
export interface ToolProcessItem {
  /** 处理项类型，用于和思考、正文区分 */
  kind: 'tool'
  /** 工具调用唯一 ID，用于关联开始与结束事件 */
  id: string
  /** 工具名称 */
  name: string
  /** 工具入参，JSON 字符串，参数过大被省略时可能为空 */
  arguments: string
  /** 工具输入参数是否因体积过大而未通过 WebSocket 下发，需点击按需查询 */
  argumentsTooLarge?: boolean
  /** 工具执行结果，开始事件到达或结果过大被省略时不存在 */
  result?: string
  /** 工具执行结果是否因体积过大而未通过 WebSocket 下发，需点击按需查询 */
  resultTooLarge?: boolean
  /** 工具失败或中止时的错误信息 */
  errorMessage?: string
  /** 当前执行状态 */
  status: ToolCallStatus
  /** 客户端首次收到本次工具调用的毫秒时间戳，历史记录可能不存在 */
  createdAt?: number
  /** 本次工具读取并直接送入模型的媒体附件 */
  attachments?: MediaAttachmentVo[]
}

/** 处理块时间线中有序排列的一种内容。 */
export type ChatTurnItem = ReasoningProcessItem | TextProcessItem | ToolProcessItem

/** 可以进入连续折叠组的处理项：思考与工具调用。 */
export type FoldProcessItem = ReasoningProcessItem | ToolProcessItem

/**
 * 从一次用户发送开始，到本轮 AI 结束为止的完整处理轮次。
 *
 * 思考、成段正文和工具调用按发生顺序保存在 {@link items} 中；连续的正文增量
 * 会合并到同一个正文处理项。展示层按正文项切分轮次，只把正文之间相邻的思考和
 * 工具调用折叠成组，并在组内根据相邻工具调用计算工具分组。
 */
export interface ChatTurn {
  /** 当前聊天页面内稳定的轮次 ID */
  id: string
  /** 用户发送的消息正文；仅异常历史数据可能为空 */
  userContent: string
  /** 用户本轮显式发送的媒体附件 */
  userAttachments?: MediaAttachmentDisplay[]
  /** 按发生顺序排列的处理项 */
  items: ChatTurnItem[]
  /** 轮次生命周期状态 */
  status: ChatTurnStatus
  /** 客户端开始处理的毫秒时间戳，用于运行中计时 */
  startedAt?: number
  /** 结束时冻结的耗时（毫秒） */
  durationMs?: number
  /** 本轮在本客户端结束的毫秒时间戳，用于冻结末尾折叠组的实时计时 */
  finishedAt?: number
  /** 服务端返回的各外层折叠组耗时（毫秒），按发生顺序排列 */
  groupDurations?: number[]
  /** 服务端返回的模型标识 */
  modelId?: string
  /** 服务端返回的结束原因或本地错误提示 */
  reason?: string
}

/** 独立于处理轮次展示的系统提示，如授权模式切换确认。 */
export interface SystemNoticeEntry {
  /** 对话条目类型 */
  type: 'notice'
  /** 当前聊天页面内稳定的提示 ID */
  id: string
  /** 系统提示正文 */
  content: string
}

/** 对话列表中的一个处理轮次条目。 */
export interface ChatTurnEntry {
  /** 对话条目类型 */
  type: 'turn'
  /** 处理轮次数据 */
  turn: ChatTurn
}

/** 对话消息列表中的条目，系统提示与轮次保持原有相对顺序。 */
export type ConversationEntry = ChatTurnEntry | SystemNoticeEntry

/** 聊天请求体 */
export interface ChatRequest {
  message: string
}

/** LLM 适配器信息 */
export interface AdapterInfo {
  /** 适配器标识 */
  id: string
  /** 显示名称 */
  name: string
  /** 图标标识（Material Icon / URL / base64） */
  icon: string
  /** 适配器默认配置，供前端自动填充可扩展的默认项 */
  defaultConfig?: AdapterDefaultConfig
}

/** LLM 适配器默认配置 */
export interface AdapterDefaultConfig {
  /** 默认请求地址 */
  baseUrl?: string
}

/** LLM 提供商 */
export interface LlmProvider {
  /** 主键 ID */
  id?: number
  /** 数据所属人 */
  uid?: number
  /** 提供商名称 */
  name: string
  /** 适配器标识 */
  adapter: string
  /** 请求地址 */
  baseUrl: string
  /** API 密钥 */
  apiKey: string
  /** 模型列表请求地址（可选） */
  modelListUrl?: string
  /** 自定义请求头（JSON 格式 key: value） */
  customHeader?: string
  /** 创建时间 */
  createAt?: Date
  /** 更新时间 */
  updateAt?: Date
}

/** 提供商响应 VO（不含敏感信息） */
export interface ProviderVo {
  /** 主键 ID */
  id: number
  /** 所属用户 ID（0 表示公共提供商） */
  uid?: number
  /** 提供商名称 */
  name: string
  /** 适配器标识 */
  adapter: string
}

/** 提供商及其关联模型列表 */
export interface ProviderWithModelsVo {
  /** 提供商信息 */
  provider: ProviderVo
  /** 关联的模型列表 */
  models: LlmModel[]
}

/** AI 对话记录（对应后端 AiConversation PO） */
export interface AiConversation {
  /** 会话 ID（对应 WebSocket 协议的 sessionId） */
  conversationId: string
  /** 对话标题（由 LLM 自动生成） */
  title: string
  /** 创建时间 */
  createAt?: string
  /** 更新时间 */
  updateAt?: string
}

/** 对话历史响应 VO */
export interface ConversationHistoryVo {
  /** 会话 ID */
  conversationId: string
  /** 对话标题 */
  title: string
  /** 历史消息列表（按发生顺序排列） */
  messages: HistoryMessageVo[]
  /** 当前会话累计 Token 用量及最近一次上下文占用快照；无统计记录时不存在 */
  usage?: UsageUpdatePayload | null
  /** 仍留在活动上下文中的媒体模态（压缩淘汰后的旧图片不会返回） */
  activeModalities?: string[]
}

/** 单次工具调用的完整详情（对应后端 ToolCallDetailVo） */
export interface ToolCallDetailVo {
  /** 工具调用 ID */
  toolCallId: string
  /** 工具名称 */
  toolName?: string
  /** 工具输入参数（JSON 格式字符串） */
  arguments?: string | null
  /** 工具执行结果（JSON 序列化字符串） */
  result?: string | null
  /** 工具调用直接送入模型的媒体附件 */
  attachments?: MediaAttachmentVo[]
}

/** 历史消息 VO（对应后端 HistoryMessageVo，含新增的历史结束记录） */
export interface HistoryMessageVo {
  /** 角色：user / ai / tool；新后端额外返回用于结束一轮的 done */
  role: 'user' | 'ai' | 'tool' | 'done'
  /** 消息文本内容（user / ai） */
  content?: string
  /** 推理思考内容（ai） */
  reasoningContent?: string
  /** 工具调用 ID（tool） */
  id?: string
  /** 工具名称（tool） */
  name?: string
  /** 工具参数 JSON 字符串（tool） */
  arguments?: string
  /** 工具执行结果（tool） */
  result?: string
  /** 工具调用状态（tool）或轮次结束状态（done） */
  status?: string
  /** 错误信息（tool，ERROR 或 CANCELLED 时有值） */
  errorMessage?: string
  /** 轮次耗时（毫秒，done）；后端 Long 可能以字符串返回 */
  time?: number | string
  /** 模型标识（done） */
  modelId?: IdType
  /** 结束原因（done） */
  reason?: string
  /** 各连续思考/工具折叠组的耗时（毫秒，done），按发生顺序排列 */
  groupDurations?: Array<number | string>
  /** 本轮冻结的 Token 用量与最新上下文快照（done），缺失时不存在 */
  usage?: UsageUpdatePayload | null
  /** 用户消息或工具调用直接送入模型的媒体附件 */
  attachments?: MediaAttachmentVo[]
}

/** 权限审批请求（UI 显示用） */
export interface PermissionRequest {
  /** 工具调用 ID */
  toolCallId: string
  /** 工具名称 */
  toolName: string
  /** 用途说明 */
  purpose: string
  /** 工具参数 */
  arguments: Record<string, any>
}

/** LLM 模型 */
export interface LlmModel {
  /** 主键 ID */
  id?: number
  /** 数据所属人 */
  uid?: number
  /** 关联的提供商 ID */
  llmProviderId: number
  /** 模型标识 */
  modelId: string
  /** 最大上下文长度 */
  contextLength?: number
  /** 思考模式 */
  reasoningEffect?: string
  /** 支持的输入模态列表 */
  inputModalities?: string[]
  /** 创建时间 */
  createAt?: Date
  /** 更新时间 */
  updateAt?: Date
}

/** 获取 LLM 提供商模型列表的草稿请求参数 */
export interface LlmModelDiscoverParam {
  /** 提供商 API 请求地址 */
  baseUrl: string
  /** API 密钥 */
  apiKey: string
  /** 模型列表完整请求地址；为空时使用 baseUrl 拼接 /models */
  modelListUrl?: string
  /** 自定义请求头，JSON 对象字符串 */
  customHeader?: string
}

/** 模型发现结果中的单个模型条目 */
export interface LlmModelDiscoveryItem {
  /** 提供商返回的模型标识 */
  modelId: string
  /** 最大上下文长度（token），未知时为 null */
  contextLength: number | null
  /** 支持的输入模态，未知时为空数组 */
  inputModalities: string[]
  /** 是否匹配到 OpenRouter 模型元数据 */
  metadataMatched: boolean
}

/** 获取 LLM 提供商模型列表的响应结果 */
export interface LlmModelDiscoveryResult {
  /** 模型列表 */
  models: LlmModelDiscoveryItem[]
  /** 本次是否有可用的 OpenRouter 元数据 */
  openRouterAvailable: boolean
  /** OpenRouter 元数据不可用时的降级提示 */
  metadataWarning?: string | null
}

/** 敏感工具调用状态（对应后端 SensitiveToolCallStatus 枚举） */
export type SensitiveToolCallStatus = 'AUTO_EXECUTED' | 'APPROVED_EXECUTED' | 'REJECTED'

/** 敏感工具调用记录（对应后端 SensitiveToolCallRecord PO） */
export interface SensitiveToolCallRecord {
  /** 主键 ID */
  id?: number
  /** 发起调用的用户 ID */
  uid?: number
  /** 发起调用的用户名 */
  username?: string
  /** 发起调用的 AI 会话 ID */
  conversationId?: string
  /** 敏感工具名称 */
  toolName: string
  /** 工具用途说明 */
  purpose?: string
  /** 工具调用参数（JSON 字符串） */
  arguments?: string
  /** 调用状态：AUTO_EXECUTED 自动执行 / APPROVED_EXECUTED 批准执行 / REJECTED 已拒绝 */
  status: SensitiveToolCallStatus
  /** 是否执行成功（REJECTED 恒为 false） */
  success?: boolean
  /** 工具执行结果或错误信息 */
  result?: string
  /** 创建时间 */
  createAt?: string | number
  /** 更新时间 */
  updateAt?: string | number
}

/** 敏感工具调用记录分页查询参数 */
export interface SensitiveToolCallQueryParam {
  /** 页码，从 0 开始 */
  page?: number
  /** 每页大小 */
  size?: number
  /** 用户 ID 筛选（可选） */
  uid?: number
  /** 工具名称模糊筛选（可选） */
  toolName?: string
  /** 开始时间（毫秒时间戳，可选） */
  startTime?: number
  /** 结束时间（毫秒时间戳，可选） */
  endTime?: number
}

/** AI 助手授权模式：NORMAL 普通授权（敏感操作需审批），FULL 完全授权（自动执行） */
export type AiAuthMode = 'NORMAL' | 'FULL'

/** 模型选择下拉项（支持公共/个人分组标题与可选模型项） */
export type ModelSelectItem =
  | {
    /** 分组标题标记 */
    type: 'subheader'
    /** 分组名称 */
    label: string
  }
  | {
    /** 完整展示标签（提供商 / 模型 ID） */
    label: string
    /** 精简展示标签（模型 ID），用于底部胶囊按钮 */
    shortLabel: string
    /** 模型主键 ID */
    value: IdType
  }

// ────────────────────────── MCP 服务相关模型 ──────────────────────────

/** MCP 客户端传输协议类型 */
export type McpTransportType = 'STREAMABLE_HTTP' | 'SSE' | 'STDIO'

/** MCP 服务完整配置详情（仅返回给数据归属用户本人或管理员） */
export interface McpServerDetail {
  /** 主键 ID */
  id?: IdType
  /** 归属用户 ID（0 表示管理员公共 MCP） */
  uid?: IdType
  /** 服务显示名称 */
  name: string
  /** 简要说明（可选） */
  description?: string
  /** 传输协议类型 */
  transportType: McpTransportType
  /** 远程 MCP 地址（STREAMABLE_HTTP / SSE 使用） */
  url?: string
  /** 自定义请求头键值对（STREAMABLE_HTTP / SSE 使用） */
  headers?: Record<string, string>
  /** STDIO 启动命令（仅管理员 STDIO 使用） */
  command?: string
  /** STDIO 命令参数列表（仅管理员 STDIO 使用） */
  args?: string[]
  /** STDIO 环境变量键值对（仅管理员 STDIO 使用） */
  env?: Record<string, string>
  /** 请求超时时间（秒） */
  timeoutSeconds?: number | null
  /** 启用状态（公共 MCP 表示全局启用；个人 MCP 表示个人启用） */
  enabled?: boolean
  /** 是否默认对普通用户启用（仅公共 MCP 有效） */
  defaultEnabled?: boolean
  /** 创建时间 */
  createAt?: string | number
  /** 更新时间 */
  updateAt?: string | number
}

/** MCP 服务新增、编辑与测试连接请求参数 */
export interface McpServerSaveParam {
  /** 主键 ID（编辑时传入，新增与纯测试可省略） */
  id?: IdType
  /** 归属用户 ID（0 表示公共 MCP，仅管理员可传） */
  uid?: IdType
  /** 服务显示名称 */
  name: string
  /** 简要说明（可选） */
  description?: string
  /** 传输协议类型 */
  transportType: McpTransportType
  /** 远程 MCP 地址 */
  url?: string
  /** 自定义请求头键值对 */
  headers?: Record<string, string>
  /** STDIO 启动命令 */
  command?: string
  /** STDIO 命令参数列表 */
  args?: string[]
  /** STDIO 环境变量键值对 */
  env?: Record<string, string>
  /** 请求超时时间（秒） */
  timeoutSeconds?: number | null
  /** 启用状态 */
  enabled?: boolean
  /** 是否默认对普通用户启用（仅公共 MCP 有效） */
  defaultEnabled?: boolean
}

/** AI 对话框 MCP 菜单展示项（公共 MCP 仅暴露最小非敏感字段） */
export interface McpAvailableItem {
  /** MCP 服务主键 ID */
  id: IdType
  /** MCP 服务显示名称 */
  name: string
  /** MCP 服务简要说明（公共 MCP 不返回） */
  description?: string | null
  /** 是否为管理员公共 MCP（公共 MCP 在聊天框仅支持启停，不可编辑/删除） */
  isPublic: boolean
  /** 当前用户视角下是否已启用 */
  enabled: boolean
}

/** 切换 MCP 服务启用状态的请求参数 */
export interface McpToggleParam {
  /** 目标 MCP 服务主键 ID */
  mcpServerId: IdType
  /** 目标启用状态 */
  enabled: boolean
}

/** MCP 服务端暴露的单个工具摘要 */
export interface McpToolInfo {
  /** 工具原始名称 */
  name: string
  /** 工具功能描述 */
  description?: string
}

/** MCP 测试连接响应结果 */
export interface McpTestResult {
  /** 是否连接并握手成功 */
  success: boolean
  /** 成功或失败说明文案 */
  message: string
  /** 握手与拉取工具列表总耗时（毫秒） */
  durationMs: number
  /** 远端服务端声明名称 */
  serverName?: string
  /** 远端服务端声明版本 */
  serverVersion?: string
  /** 协商后的 MCP 协议版本 */
  protocolVersion?: string
  /** 从服务端发现的工具清单 */
  tools: McpToolInfo[]
}
