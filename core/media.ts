import SfcUtils from 'sfc-common/utils/SfcUtils'
import type { MediaAttachmentDisplay } from '../model'

/**
 * 生成经网关访问的附件原文地址。
 *
 * 登录 Cookie 由浏览器自动携带，供图片标签直接加载。
 *
 * @param attachmentId 服务端附件 ID
 * @returns 附件内容 URL
 */
export function getAttachmentContentUrl(attachmentId: string): string {
  return SfcUtils.getApiUrl({
    url: '/service/sfc-ai-service/ai/attachment/content',
    params: { attachmentId }
  })
}

/**
 * 获取附件展示地址：优先使用本次页面内的本地预览地址，历史消息则按附件 ID 读取。
 *
 * @param attachment 附件展示数据
 * @returns 可直接用于 img 的 URL；无法展示时返回空串
 */
export function getMediaAttachmentUrl(attachment: MediaAttachmentDisplay): string {
  if (attachment.previewUrl) {
    return attachment.previewUrl
  }
  return attachment.attachmentId ? getAttachmentContentUrl(attachment.attachmentId) : ''
}

/**
 * 判断文件名是否具有本期允许的图片扩展名，仅用于前端选文件过滤，最终以服务端内容识别为准。
 *
 * @param name 文件名
 * @returns 可作为图片候选时返回 true
 */
export function isSupportedImageFileName(name: string): boolean {
  return /\.(jpe?g|png|webp|gif)$/i.test(name)
}
