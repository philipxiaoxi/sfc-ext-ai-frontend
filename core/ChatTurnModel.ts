import type {
  AiTokenUsage,
  ChatTurn,
  ChatTurnItem,
  ChatTurnStatus,
  ConversationEntry,
  ConversationHistoryVo,
  HistoryMessageVo,
  MediaAttachmentDisplay,
  SystemNoticeEntry,
  ToolCallStatus
} from '../model'
import type {
  DonePayload,
  TextPayload,
  ToolCallEndPayload,
  ToolCallStartPayload,
  UsageUpdatePayload
} from './ChatProtocol'

/** 模块内单调递增的序号，用于在页面中使用稳定的临时 ID。 */
let sequence = 0

/**
 * 生成当前聊天页面内唯一的临时 ID。
 *
 * @param prefix ID 前缀，用于区分轮次、提示和不同类型的内容
 * @returns 带前缀的唯一字符串
 */
export function createChatId(prefix: string): string {
  sequence += 1
  return `${prefix}-${Date.now()}-${sequence}`
}

/**
 * 创建一条可以展开查看的系统提示。
 *
 * @param content 提示正文
 * @returns 系统提示条目
 */
export function createSystemNotice(content: string): SystemNoticeEntry {
  return {
    type: 'notice',
    id: createChatId('notice'),
    content
  }
}

/**
 * 创建一次新的 AI 处理轮次。
 *
 * @param userContent 用户本次发送的正文
 * @param startedAt 开始计时的毫秒时间戳；历史轮次没有实时起点时省略
 * @param userAttachments 本轮显式发送的媒体附件
 * @returns 初始为处理中的轮次
 */
export function createChatTurn(
  userContent: string,
  startedAt?: number,
  userAttachments: MediaAttachmentDisplay[] = []
): ChatTurn {
  return {
    id: createChatId('turn'),
    userContent,
    ...(userAttachments.length > 0 ? { userAttachments } : {}),
    items: [],
    status: 'running',
    ...(startedAt == null ? {} : { startedAt })
  }
}

/**
 * 将一段正文或思考增量追加到当前轮次。
 *
 * 相同类型的相邻增量合并为一个处理项；类型变化或工具调用之后创建新处理项，
 * 从而保留服务端流式返回的真实先后顺序。
 *
 * @param turn 待更新的处理轮次
 * @param kind 增量类型：思考或助手正文
 * @param delta 新增的文本片段
 * @param now 首次创建处理项时记录的本地毫秒时间戳
 */
export function appendAssistantDelta(
  turn: ChatTurn,
  kind: 'reasoning' | 'text',
  delta?: string | null,
  now = Date.now()
): void {
  if (!delta) {
    return
  }
  const last = turn.items[turn.items.length - 1]
  if (last?.kind === kind) {
    last.content += delta
    return
  }
  turn.items.push({
    kind,
    id: createChatId(kind),
    content: delta,
    createdAt: now
  })
}

/**
 * 将一条 TEXT 流响应按内容种类写入轮次。
 *
 * @param turn 接收响应的当前轮次
 * @param payload 服务端 TEXT 载荷
 * @param now 接收到该载荷的本地毫秒时间戳
 */
export function applyTextPayload(turn: ChatTurn, payload: TextPayload, now = Date.now()): void {
  // 同一响应可能同时携带思考与正文，按界面约定的先思考后正文写入。
  appendAssistantDelta(turn, 'reasoning', payload.reasoningContent, now)
  appendAssistantDelta(turn, 'text', payload.content, now)
}

/**
 * 记录一次刚开始的工具调用。
 *
 * @param turn 发起调用的当前轮次
 * @param payload 工具开始事件
 * @param now 接收到工具开始事件的本地毫秒时间戳
 */
export function appendToolCallStart(turn: ChatTurn, payload: ToolCallStartPayload, now = Date.now()): void {
  turn.items.push({
    kind: 'tool',
    id: payload.id,
    name: payload.name,
    arguments: payload.arguments,
    argumentsTooLarge: payload.argumentsTooLarge,
    status: 'pending',
    createdAt: now
  })
}

/**
 * 用结束事件更新当前轮次中对应的工具调用。
 *
 * @param turn 包含该工具调用的当前轮次
 * @param payload 工具结束事件
 * @returns 找到并更新了工具调用时为 true
 */
export function applyToolCallEnd(turn: ChatTurn, payload: ToolCallEndPayload): boolean {
  // 工具只允许关联到本轮次，避免不同轮次复用了 ID 时串改历史记录。
  for (let index = turn.items.length - 1; index >= 0; index -= 1) {
    const item = turn.items[index]
    if (item.kind === 'tool' && item.id === payload.id) {
      item.result = payload.result
      item.resultTooLarge = payload.resultTooLarge
      item.errorMessage = payload.errorMessage
      item.status = payload.status
      if (payload.attachments && payload.attachments.length > 0) {
        item.attachments = payload.attachments
      }
      return true
    }
  }
  return false
}

/**
 * 将服务端返回的终态字符串转换为前端状态。
 *
 * @param status 服务端终态，旧后端可能未提供
 * @returns 对应的前端状态；无法识别时返回 null
 */
export function parseDoneStatus(status?: string | null): ChatTurnStatus | null {
  const normalized = status?.trim().toUpperCase()
  const mapping: Record<string, ChatTurnStatus> = {
    COMPLETED: 'completed',
    STOPPED: 'stopped',
    FAILED: 'failed',
    INTERRUPTED: 'interrupted'
  }
  return normalized ? (mapping[normalized] ?? null) : null
}

/**
 * 根据结束原因推断状态，兼容没有 status 字段的旧后端。
 *
 * @param reason 服务端结束原因
 * @returns 可识别的终态；无法判断时按正常完成处理
 */
function inferDoneStatus(reason?: string | null): ChatTurnStatus {
  if (reason?.includes('停止')) {
    return 'stopped'
  }
  if (reason?.includes('失败') || reason?.includes('错误')) {
    return 'failed'
  }
  if (reason?.includes('断开') || reason?.includes('中断')) {
    return 'interrupted'
  }
  return 'completed'
}

/**
 * 用服务端 DONE 载荷结束一个轮次。
 *
 * 服务端终态与耗时优先于本地估算；旧后端没有 status 时根据原因兼容推断。
 *
 * @param turn 待结束的轮次
 * @param payload DONE 载荷
 * @param now 当前毫秒时间戳，用于缺少服务端耗时时兜底
 */
export function applyDonePayload(turn: ChatTurn, payload: DonePayload, now = Date.now()): void {
  turn.status = parseDoneStatus(payload.status) ?? inferDoneStatus(payload.reason)
  turn.finishedAt = now
  if (payload.time != null) {
    const serverTime = Number(payload.time)
    if (Number.isFinite(serverTime)) {
      turn.durationMs = Math.max(0, serverTime)
    }
  } else if (turn.durationMs == null && turn.startedAt != null) {
    turn.durationMs = Math.max(0, now - turn.startedAt)
  }
  if (payload.modelId != null) {
    turn.modelId = String(payload.modelId)
  }
  if (payload.reason != null) {
    turn.reason = payload.reason
  }
  const groupDurations = normalizeGroupDurations(payload.groupDurations)
  if (groupDurations) {
    turn.groupDurations = groupDurations
  }
}

/**
 * 在本地区域流结束、失败、停止或连接断开时立即冻结轮次。
 *
 * 只处理仍在运行的轮次；已经结束的轮次不会被迟到的回调改写。
 *
 * @param turn 待结束的轮次
 * @param status 本地确认的终态
 * @param now 当前毫秒时间戳
 * @param reason 可选的用户可见原因
 * @returns 本次调用确实结束了轮次时为 true
 */
export function finishTurnLocally(
  turn: ChatTurn,
  status: Exclude<ChatTurnStatus, 'running' | 'unknown'>,
  now = Date.now(),
  reason?: string
): boolean {
  if (turn.status !== 'running') {
    return false
  }
  turn.status = status
  turn.finishedAt = now
  if (turn.durationMs == null && turn.startedAt != null) {
    turn.durationMs = Math.max(0, now - turn.startedAt)
  }
  if (reason != null) {
    turn.reason = reason
  }
  return true
}

/**
 * 将服务端返回的分组耗时列表统一为非负毫秒数字数组。
 *
 * 后端 Long 序列化配置可能把数值写成字符串；只要任一项损坏就整体忽略，
 * 避免错位后把其他分组的耗时展示到当前分组。
 *
 * @param values 原始耗时列表
 * @returns 可用的数字数组；字段缺失或格式错误时返回 undefined
 */
function normalizeGroupDurations(values?: Array<number | string>): number[] | undefined {
  if (!Array.isArray(values)) {
    return undefined
  }
  const durations = values.map(value => Number(value))
  if (durations.some(duration => !Number.isFinite(duration))) {
    return undefined
  }
  return durations.map(duration => Math.max(0, duration))
}

/**
 * 将历史工具状态统一为前端使用的状态。
 *
 * 兼容旧后端把已完成的工具状态写成 `done` 的情况。
 *
 * @param status 历史接口返回的工具状态
 * @returns 标准工具状态
 */
function normalizeHistoryToolStatus(status?: string): ToolCallStatus {
  if (status === 'pending') {
    return 'pending'
  }
  if (status === 'SUCCESS' || status === 'done') {
    return 'SUCCESS'
  }
  if (status === 'ERROR') {
    return 'ERROR'
  }
  return 'CANCELLED'
}

/**
 * 创建历史记录中的内容处理项。
 *
 * @param item 处理项内容
 * @returns 带有新临时 ID 的处理项
 */
function createHistoryItem(item: { kind: 'reasoning' | 'text'; content: string }): ChatTurnItem {
  return {
    ...item,
    id: createChatId(item.kind)
  }
}

/**
 * 将一条历史 AI 消息拆成思考项和正文项并追加到轮次。
 *
 * @param turn 历史轮次
 * @param message 历史接口中的 AI 条目
 */
function appendHistoryAiMessage(turn: ChatTurn, message: HistoryMessageVo): void {
  // 历史记录只保留思考与正文，不再保留 token 级顺序；按同一响应的先思考后正文还原。
  if (message.reasoningContent) {
    turn.items.push(createHistoryItem({ kind: 'reasoning', content: message.reasoningContent }))
  }
  if (message.content) {
    turn.items.push(createHistoryItem({ kind: 'text', content: message.content }))
  }
}

/**
 * 将历史工具条目还原为本轮次中的工具处理项。
 *
 * @param message 历史接口中的工具条目
 * @returns 工具处理项
 */
function createHistoryToolItem(message: HistoryMessageVo): ChatTurnItem {
  return {
    kind: 'tool',
    id: message.id || createChatId('tool'),
    name: message.name || '未知工具',
    arguments: message.arguments || '',
    result: message.result,
    errorMessage: message.errorMessage,
    ...(message.attachments && message.attachments.length > 0 ? { attachments: message.attachments } : {}),
    status: normalizeHistoryToolStatus(message.status)
  }
}

/**
 * 将后端历史消息列表还原为按轮次分组、可直接渲染的对话条目。
 *
 * 新后端在每轮末尾提供 `done` 记录，用于恢复耗时和终态；没有该记录的旧历史
 * 仍会正确分组和处理，但状态保持为未知，且不显示耗时，避免编造数据。
 *
 * @param history 历史会话响应
 * @returns 按发生顺序排列的轮次与系统提示条目
 */
export function buildConversationFromHistory(history?: ConversationHistoryVo | null): ConversationEntry[] {
  const result: ConversationEntry[] = []
  let currentTurn: ChatTurn | null = null

  /**
   * 获取当前轮次；旧数据若以孤立 AI 或工具消息开头，则创建无用户正文的兜底轮次。
   */
  const ensureCurrentTurn = (): ChatTurn => {
    if (currentTurn) {
      return currentTurn
    }
    currentTurn = createChatTurn('')
    currentTurn.status = 'unknown'
    result.push({ type: 'turn', turn: currentTurn })
    return currentTurn
  }

  for (const message of history?.messages ?? []) {
    if (message.role === 'user') {
      currentTurn = createChatTurn(message.content || '', undefined, message.attachments || [])
      currentTurn.status = 'unknown'
      result.push({ type: 'turn', turn: currentTurn })
      continue
    }
    if (message.role === 'ai') {
      appendHistoryAiMessage(ensureCurrentTurn(), message)
      continue
    }
    if (message.role === 'tool') {
      ensureCurrentTurn().items.push(createHistoryToolItem(message))
      continue
    }
    if (message.role === 'done' && currentTurn) {
      const doneTurn: ChatTurn = currentTurn
      doneTurn.status =
        parseDoneStatus(message.status) ?? inferDoneStatus(message.reason)
      if (message.time != null) {
        const serverTime = Number(message.time)
        if (Number.isFinite(serverTime)) {
          doneTurn.durationMs = Math.max(0, serverTime)
        }
      }
      if (message.modelId != null) {
        doneTurn.modelId = String(message.modelId)
      }
      if (message.reason != null) {
        doneTurn.reason = message.reason
      }
      const groupDurations = normalizeGroupDurations(message.groupDurations)
      if (groupDurations) {
        doneTurn.groupDurations = groupDurations
      }
      currentTurn = null
    }
  }
  return result
}

/**
 * 将毫秒耗时格式化为界面使用的短文本。
 *
 * - `< 60s` → `14.5s`
 * - `>= 60s` 且 `< 1h` → `32m12s`
 * - `>= 1h` → `1h6m`
 *
 * @param ms 毫秒耗时
 * @returns 适合摘要行显示的耗时文本
 */
export function formatElapsedTime(ms: number): string {
  const totalSec = Math.max(0, ms) / 1000
  if (totalSec < 60) {
    return `${parseFloat(totalSec.toFixed(1))}s`
  }
  const hours = Math.floor(totalSec / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  const secs = Math.floor(totalSec % 60)
  if (hours > 0) {
    return `${hours}h${mins}m`
  }
  return `${mins}m${secs}s`
}

/**
 * 将后端可能返回的数字或字符串安全转换为非负整数。
 *
 * @param value 原始字段值
 * @returns 非负整数；缺失或非法时返回 0
 */
function parseNonNegativeToken(value?: number | string | null): number {
  if (value == null) {
    return 0
  }
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) {
    return 0
  }
  return Math.floor(num)
}

/**
 * 将协议或历史接口中的原始 Token 用量载荷归一化为前端使用的 {@link AiTokenUsage}。
 *
 * @param raw 原始用量载荷
 * @returns 归一化后的有效用量；全部字段为 0 或载荷缺失时返回 null
 */
export function normalizeTokenUsage(raw?: UsageUpdatePayload | null): AiTokenUsage | null {
  if (!raw) {
    return null
  }
  const inputTokens = parseNonNegativeToken(raw.inputTokens)
  const cachedInputTokens = Math.min(inputTokens, parseNonNegativeToken(raw.cachedInputTokens))
  const outputTokens = parseNonNegativeToken(raw.outputTokens)
  const contextTokens = parseNonNegativeToken(raw.contextTokens)
  if (inputTokens === 0 && cachedInputTokens === 0 && outputTokens === 0 && contextTokens === 0) {
    return null
  }
  return {
    inputTokens,
    cachedInputTokens,
    outputTokens,
    contextTokens
  }
}

/**
 * 合并两份 Token 用量：输入、缓存输入与输出累加，上下文占用优先取较新一份中的有效值。
 *
 * @param base 已累计的基础用量
 * @param next 新增的一轮或一次用量快照
 * @returns 合并后的用量；两者均为空时返回 null
 */
export function mergeTokenUsage(
  base: AiTokenUsage | null,
  next: AiTokenUsage | null
): AiTokenUsage | null {
  if (!base && !next) {
    return null
  }
  if (!base) {
    return { ...next! }
  }
  if (!next) {
    return { ...base }
  }
  const inputTokens = base.inputTokens + next.inputTokens
  const cachedInputTokens = Math.min(inputTokens, base.cachedInputTokens + next.cachedInputTokens)
  const outputTokens = base.outputTokens + next.outputTokens
  const contextTokens = next.contextTokens > 0 ? next.contextTokens : base.contextTokens
  return {
    inputTokens,
    cachedInputTokens,
    outputTokens,
    contextTokens
  }
}

/**
 * 将 token 数量格式化为适合底部状态栏显示的紧凑文本（如 `856`、`12.4k`、`1.23M`）。
 *
 * @param count token 数量
 * @returns 紧凑格式字符串
 */
export function formatCompactTokenCount(count: number): string {
  const safe = Math.max(0, Math.floor(count))
  if (safe < 1000) {
    return String(safe)
  }
  if (safe < 1_000_000) {
    return `${parseFloat((safe / 1000).toFixed(1))}k`
  }
  return `${parseFloat((safe / 1_000_000).toFixed(2))}M`
}

/**
 * 将比例（0~1+）格式化为百分比字符串（自动去掉多余小数尾零）。
 *
 * @param ratio 比例值（如 0.68 表示 68%）
 * @param fractionDigits 最多保留的小数位数，默认 1
 * @returns 百分比文本（如 `68%`、`14.2%`）
 */
export function formatPercent(ratio: number, fractionDigits = 1): string {
  if (!Number.isFinite(ratio) || ratio <= 0) {
    return '0%'
  }
  const percent = ratio * 100
  return `${parseFloat(percent.toFixed(fractionDigits))}%`
}
