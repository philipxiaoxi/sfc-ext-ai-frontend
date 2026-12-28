/**
 * AI 聊天中的网盘文件引用令牌工具。
 *
 * 令牌格式为 `<sfcfile://{public|private}{完整路径}>`，例如
 * `<sfcfile://private/文档/报告.pdf>`。令牌以纯文本形式嵌入消息正文，
 * 因此用户输入、发送后的消息、历史记录与 AI 回复均可使用同一套规则解析并恢复高亮。
 */

/** 网盘文件引用所属的网盘区域 */
export type FileReferenceDisk = 'public' | 'private'

/** 解析得到的网盘文件引用 */
export interface NetdiskFileReference {
  /** 文件所在网盘：public 公共网盘，private 当前用户的私人网盘 */
  disk: FileReferenceDisk
  /** 文件完整路径，以 / 开头并包含文件名 */
  path: string
  /** 文件名，用于高亮标签展示 */
  name: string
}

/** 消息正文中的普通文本片段 */
export interface FileReferenceTextSegment {
  /** 片段类型 */
  type: 'text'
  /** 普通文本内容 */
  text: string
}

/** 消息正文中的网盘文件引用片段 */
export interface FileReferenceTokenSegment {
  /** 片段类型 */
  type: 'reference'
  /** 解析后的文件引用 */
  reference: NetdiskFileReference
  /** 原始令牌文本 */
  token: string
}

/** 按网盘文件引用拆分后的正文片段 */
export type FileReferenceSegment = FileReferenceTextSegment | FileReferenceTokenSegment

/** 网盘文件引用令牌匹配表达式源码；路径中 `<`、`>` 和换行已由编码函数转义 */
const FILE_REFERENCE_PATTERN_SOURCE = '<sfcfile:\\/\\/(public|private)(\\/[^<>\\r\\n]*)>'

/**
 * 创建一个新的网盘文件引用令牌匹配正则。
 *
 * 每次创建新实例可以避免全局正则复用时的 lastIndex 状态影响连续解析。
 *
 * @returns 忽略大小写的全局匹配正则
 */
function createFileReferenceRegex(): RegExp {
  return new RegExp(FILE_REFERENCE_PATTERN_SOURCE, 'gi')
}

/**
 * 规范化网盘路径：统一使用 `/` 分隔、补全起始 `/` 并合并重复斜杠。
 *
 * @param path 原始路径
 * @returns 以 `/` 开头的规范路径
 */
export function normalizeNetdiskPath(path: string): string {
  const normalized = (path || '').replace(/\\/g, '/')
  const withLeadingSlash = normalized.startsWith('/') ? normalized : `/${normalized}`
  return withLeadingSlash.replace(/\/{2,}/g, '/') || '/'
}

/**
 * 从完整路径中提取文件名（最后一段非空路径）。
 *
 * @param path 网盘完整路径
 * @returns 文件名；根路径返回 `/`
 */
export function getFileNameFromPath(path: string): string {
  const segments = normalizeNetdiskPath(path).split('/').filter(Boolean)
  return segments.length > 0 ? segments[segments.length - 1] : '/'
}

/**
 * 判断网盘引用路径是否指向目录。
 *
 * 目录引用使用以 `/` 结尾的完整路径标识，例如 `/文档/报告/`。
 *
 * @param path 网盘引用路径
 * @returns 指向目录时返回 true
 */
export function isDirectoryReferencePath(path: string): boolean {
  const normalized = normalizeNetdiskPath(path)
  return normalized !== '/' && normalized.endsWith('/')
}

/**
 * 判断网盘引用是否指向目录。
 *
 * @param reference 网盘引用
 * @returns 目录引用返回 true，文件引用返回 false
 */
export function isDirectoryFileReference(reference: NetdiskFileReference): boolean {
  return isDirectoryReferencePath(reference.path)
}

/**
 * 创建用于高亮展示的网盘文件引用对象。
 *
 * @param disk 网盘区域
 * @param path 文件完整路径
 * @param name 文件名；缺省时从路径末尾提取
 * @returns 规范化的文件引用
 */
export function createNetdiskFileReference(
  disk: FileReferenceDisk,
  path: string,
  name?: string
): NetdiskFileReference {
  const normalizedPath = normalizeNetdiskPath(path)
  return {
    disk,
    path: normalizedPath,
    name: name || getFileNameFromPath(normalizedPath)
  }
}

/**
 * 创建用于高亮展示的网盘目录引用对象。
 *
 * @param disk 网盘区域
 * @param path 目录完整路径
 * @param name 目录名称；缺省时从路径末尾提取
 * @returns 路径以 `/` 结尾的目录引用
 */
export function createNetdiskDirectoryReference(
  disk: FileReferenceDisk,
  path: string,
  name?: string
): NetdiskFileReference {
  const normalizedPath = normalizeNetdiskPath(path)
  const directoryPath = normalizedPath.endsWith('/') ? normalizedPath : `${normalizedPath}/`
  return createNetdiskFileReference(disk, directoryPath, name)
}

/**
 * 编码令牌中的路径文本。
 *
 * 仅转义会破坏令牌边界的字符，保留中文、空格等原始字符，便于模型理解与复用；
 * `%` 必须最先转义，以便解码时可无损还原包含百分号的路径。
 *
 * @param path 原始路径
 * @returns 可安全写入 `<sfcfile://...>` 的路径文本
 */
export function encodeFileReferencePath(path: string): string {
  return path
    .replace(/%/g, '%25')
    .replace(/</g, '%3C')
    .replace(/>/g, '%3E')
    .replace(/\r/g, '%0D')
    .replace(/\n/g, '%0A')
    .replace(/\t/g, '%09')
}

/**
 * 解码令牌中的路径文本，与 {@link encodeFileReferencePath} 互为逆操作。
 *
 * @param path 令牌中的路径文本
 * @returns 解码后的原始路径
 */
export function decodeFileReferencePath(path: string): string {
  return path
    .replace(/%3C/gi, '<')
    .replace(/%3E/gi, '>')
    .replace(/%0D/gi, '\r')
    .replace(/%0A/gi, '\n')
    .replace(/%09/gi, '\t')
    .replace(/%25/gi, '%')
}

/**
 * 将文件引用序列化为标准令牌文本。
 *
 * @param reference 网盘文件引用
 * @returns 形如 `<sfcfile://public/文档/report.pdf>` 的令牌
 */
export function formatFileReferenceToken(reference: NetdiskFileReference): string {
  return `<sfcfile://${reference.disk}${encodeFileReferencePath(normalizeNetdiskPath(reference.path))}>`
}

/**
 * 将单个令牌解析为网盘文件引用。
 *
 * @param token 令牌文本
 * @returns 解析后的文件引用；格式不合法时返回 null
 */
export function parseFileReferenceToken(token: string): NetdiskFileReference | null {
  const matcher = new RegExp(`^${FILE_REFERENCE_PATTERN_SOURCE}$`, 'i')
  const match = matcher.exec(token)
  if (!match) {
    return null
  }
  const disk = match[1].toLowerCase() as FileReferenceDisk
  return createNetdiskFileReference(disk, decodeFileReferencePath(match[2]))
}

/**
 * 将可能包含文件引用令牌的文本拆分为文本片段和引用片段。
 *
 * @param text 待拆分的消息正文
 * @returns 按原始顺序排列的片段列表
 */
export function splitFileReferences(text: string): FileReferenceSegment[] {
  if (!text) {
    return []
  }
  const segments: FileReferenceSegment[] = []
  const regex = createFileReferenceRegex()
  let lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', text: text.slice(lastIndex, match.index) })
    }
    const disk = match[1].toLowerCase() as FileReferenceDisk
    const reference = createNetdiskFileReference(disk, decodeFileReferencePath(match[2]))
    segments.push({ type: 'reference', reference, token: match[0] })
    lastIndex = match.index + match[0].length
  }
  if (lastIndex < text.length) {
    segments.push({ type: 'text', text: text.slice(lastIndex) })
  }
  return segments
}

/**
 * 获取网盘区域的中文展示名。
 *
 * @param disk 网盘区域
 * @returns 公共网盘或私人网盘
 */
export function getFileReferenceDiskLabel(disk: FileReferenceDisk): string {
  return disk === 'public' ? '公共网盘' : '私人网盘'
}

/**
 * 生成文件引用高亮标签的悬浮提示文本（网盘类型 + 完整路径）。
 *
 * @param reference 网盘文件引用
 * @returns 悬浮展示的完整路径说明
 */
export function formatFileReferenceTitle(reference: NetdiskFileReference): string {
  return `${getFileReferenceDiskLabel(reference.disk)}：${normalizeNetdiskPath(reference.path)}`
}

/**
 * 转义 HTML 文本与属性值，避免文件名和路径破坏生成的标签结构。
 *
 * @param value 原始文本
 * @returns 已转义的 HTML 安全文本
 */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * 将一段普通文本中的引用令牌替换为高亮 HTML 标签。
 *
 * @param text 已与代码区块隔离的 Markdown 文本
 * @returns 替换后的文本
 */
function replaceFileReferencesWithHtml(text: string): string {
  const regex = createFileReferenceRegex()
  return text.replace(regex, (_token, disk: string, encodedPath: string) => {
    const reference = createNetdiskFileReference(
      disk.toLowerCase() as FileReferenceDisk,
      decodeFileReferencePath(encodedPath)
    )
    const title = escapeHtml(formatFileReferenceTitle(reference))
    const name = escapeHtml(reference.name)
    const path = escapeHtml(reference.path)
    const isDirectory = isDirectoryFileReference(reference)
    const icon = isDirectory ? 'mdi-folder-outline' : 'mdi-file-document-outline'
    const directoryClass = isDirectory ? ' is-directory' : ''
    return `<span class="ai-file-ref is-interactive${directoryClass}" role="button" tabindex="0" title="${title}" aria-label="${title}" data-file-ref="true" data-file-disk="${reference.disk}" data-file-path="${path}"><i class="mdi ${icon} ai-file-ref__icon" aria-hidden="true"></i><span class="ai-file-ref__name">${name}</span></span>`
  })
}

/**
 * 将 AI Markdown 回复中的文件引用令牌转换为高亮 HTML 标签。
 *
 * 围栏代码块与行内代码中的内容保持原样，避免将示例代码错误渲染为标签。
 *
 * @param content 原始 Markdown 正文
 * @returns 可直接交给 MarkdownView 渲染的正文
 */
export function renderFileReferencesInMarkdown(content: string): string {
  if (!content) {
    return ''
  }
  let result = ''
  let lastIndex = 0
  // 依次跳过围栏代码块与行内代码，仅转换普通正文里的引用令牌
  const codeSegmentPattern = /```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\r\n]*`/g
  let match: RegExpExecArray | null
  while ((match = codeSegmentPattern.exec(content)) !== null) {
    result += replaceFileReferencesWithHtml(content.slice(lastIndex, match.index))
    result += match[0]
    lastIndex = match.index + match[0].length
  }
  result += replaceFileReferencesWithHtml(content.slice(lastIndex))
  return result
}
