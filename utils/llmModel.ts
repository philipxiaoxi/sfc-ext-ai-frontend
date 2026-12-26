/**
 * LLM 模型输入模态的展示选项。
 */
export interface LlmModelInputModalityOption {
  /** 模态原始值 */
  value: string
  /** 中文显示名称 */
  label: string
  /** Material Design 图标名称 */
  icon: string
}

/** 已知输入模态的展示选项 */
export const LLM_MODEL_INPUT_MODALITY_OPTIONS: LlmModelInputModalityOption[] = [
  { value: 'text', label: '文本', icon: 'mdi-text-box-outline' },
  { value: 'image', label: '图像', icon: 'mdi-image-outline' },
  { value: 'file', label: '文件', icon: 'mdi-file-outline' },
  { value: 'audio', label: '音频', icon: 'mdi-volume-high' },
  { value: 'video', label: '视频', icon: 'mdi-video-outline' }
]

/** 输入模态原始值到展示选项的映射 */
const INPUT_MODALITY_OPTION_MAP = new Map(
  LLM_MODEL_INPUT_MODALITY_OPTIONS.map(option => [option.value, option])
)

/**
 * 获取输入模态的图标名称。
 * @param value 输入模态原始值
 * @returns 已知模态返回图标名称，未知模态返回 undefined
 */
export function getInputModalityIcon(value: string): string | undefined {
  return INPUT_MODALITY_OPTION_MAP.get(value)?.icon
}

/**
 * 获取输入模态的显示名称。
 * @param value 输入模态原始值
 * @returns 已知模态返回中文名称，未知模态原样返回
 */
export function getInputModalityLabel(value: string): string {
  return INPUT_MODALITY_OPTION_MAP.get(value)?.label ?? value
}

/**
 * 将上下文长度格式化为 K/M 单位。
 * @param value 原始上下文长度（token），未知时为 null 或 undefined
 * @returns 可读上下文长度；未知时返回“未知”
 */
export function formatContextLength(value?: number | null): string {
  if (value == null) return '未知'
  if (value >= 1_000_000) {
    const m = value / 1_000_000
    return (m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)) + 'M'
  }
  if (value >= 1000) {
    const k = value / 1000
    return (k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)) + 'K'
  }
  return `${value} ctx`
}
