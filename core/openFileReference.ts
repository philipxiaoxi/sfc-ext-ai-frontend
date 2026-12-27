/**
 * 聊天消息中的网盘引用打开动作。
 *
 * 文件引用交给宿主的文件打开动作处理，自动匹配编辑器、图片查看器、视频播放器等打开方式；
 * 目录引用则导航到对应网盘目录。
 */

import { ref } from 'vue'
import type { FileInfo, FileListContext, IdType } from 'sfc-common/model'
import { ConditionFunction, DefaultFileSystemHandler, getContext } from 'sfc-common'
import SfcUtils from 'sfc-common/utils/SfcUtils'
import {
  getFileNameFromPath,
  normalizeNetdiskPath,
  type FileReferenceDisk,
  type NetdiskFileReference
} from './fileReference'

/** 是否正在准备打开引用，用于避免连续点击同一标签时重复触发 */
let isOpeningReference = false

/**
 * 计算网盘文件的父目录路径。
 *
 * @param path 文件或目录的完整路径
 * @returns 父目录路径；位于根目录时返回 `/`
 */
function getParentDirectoryPath(path: string): string {
  const segments = normalizeNetdiskPath(path).split('/').filter(Boolean)
  segments.pop()
  return segments.length > 0 ? `/${segments.join('/')}` : '/'
}

/**
 * 读取指定目录下的全部条目，并为每个条目补全所在路径。
 *
 * @param uid 网盘归属用户 ID
 * @param path 目录路径
 * @returns 目录与文件的合并列表
 */
async function loadDirectoryFiles(uid: IdType, path: string): Promise<FileInfo[]> {
  const res = await SfcUtils.request(window.API.file.getFileList(uid, path))
  const groups = res.data?.data
  const directories: FileInfo[] = groups && Array.isArray(groups[0]) ? groups[0] : []
  const files: FileInfo[] = groups && Array.isArray(groups[1]) ? groups[1] : []
  const list = [...directories, ...files]
  list.forEach(item => {
    item.path = path
  })
  return list
}

/**
 * 构造网盘区域的页面路由路径。
 *
 * @param disk 网盘区域
 * @param path 网盘内的完整路径
 * @returns 宿主路由路径，例如 `/public/文档`
 */
function getDiskRoutePath(disk: FileReferenceDisk, path: string): string {
  const normalized = normalizeNetdiskPath(path)
  return normalized === '/' ? `/${disk}` : `/${disk}${normalized}`
}

/**
 * 从请求异常中提取适合展示的错误文案。
 *
 * @param error 原始异常
 * @param fallback 缺省文案
 * @returns 用户可读的错误提示
 */
function getOpenErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'string' && error) {
    return error
  }
  if (error && typeof error === 'object') {
    const value = error as { msg?: string; message?: string }
    if (value.msg || value.message) {
      return value.msg || value.message || fallback
    }
  }
  return fallback
}

/**
 * 打开网盘引用：文件按宿主打开方式打开，目录导航到对应网盘路径。
 *
 * @param reference 消息中解析出的网盘文件或目录引用
 */
export async function openNetdiskFileReference(reference: NetdiskFileReference): Promise<void> {
  if (isOpeningReference) {
    return
  }
  const context = getContext()
  const session = context.session.value
  if (reference.disk === 'private' && !ConditionFunction.hasLogin(context)) {
    SfcUtils.snackbar('请先登录后打开私人网盘文件')
    return
  }

  const uid: IdType = reference.disk === 'public' ? 0 : session.user.id
  const parentPath = getParentDirectoryPath(reference.path)
  const targetName = reference.name || getFileNameFromPath(reference.path)
  isOpeningReference = true
  SfcUtils.beginLoading()
  try {
    let entries: FileInfo[]
    try {
      entries = await loadDirectoryFiles(uid, parentPath)
    } catch (error) {
      SfcUtils.snackbar(getOpenErrorMessage(error, '读取网盘文件信息失败'))
      return
    }
    const target = entries.find(item => item.name === targetName)
    if (!target) {
      SfcUtils.snackbar('引用的文件或目录不存在或已被删除')
      return
    }
    if (target.dir || target.type === 1) {
      const router = context.routeInfo.value.router
      if (!router) {
        SfcUtils.snackbar('路由实例不可用，无法打开目录')
        return
      }
      const targetPath = normalizeNetdiskPath(`${parentPath}/${target.name}`)
      await router.push(getDiskRoutePath(reference.disk, targetPath))
      return
    }

    const fileSystemHandler = new DefaultFileSystemHandler(ref(uid))
    const fileList = entries.filter(item => !item.dir && item.type !== 1)
    const readonly = !(session.user.role === 'admin' || (Number(uid) !== 0 && Number(uid) === session.user.id))
    const modelHandler: FileListContext['modelHandler'] = {
      async mkdir(name: string): Promise<string> {
        await fileSystemHandler.mkdir(parentPath, name)
        return name
      },
      async upload(): Promise<void> {
        throw new Error('当前引用上下文不支持上传文件')
      },
      async uploadDir(): Promise<void> {
        throw new Error('当前引用上下文不支持上传文件夹')
      },
      refresh(): Promise<FileInfo[]> {
        return loadDirectoryFiles(uid, parentPath)
      },
      async rename(): Promise<string> {
        throw new Error('当前引用上下文不支持重命名')
      },
      delete(names: string[]): Promise<number> {
        return fileSystemHandler.deleteFile(parentPath, names)
      },
      list(path: string): Promise<FileInfo[]> {
        return loadDirectoryFiles(uid, path)
      }
    }
    const fileListContext: FileListContext = {
      fileList,
      selectFileList: [target],
      enableFeature: 'all',
      uid,
      readonly,
      path: parentPath,
      protocol: 'main',
      modelHandler,
      getFileUrl(file: FileInfo) {
        return fileSystemHandler.getFileUrl(parentPath, file)
      },
      getThumbnailUrl(file: FileInfo) {
        return fileSystemHandler.getCustomThumbnailUrl(parentPath, file)
      },
      getProtocolParams() {
        return {
          name: '',
          path: parentPath,
          protocol: 'main',
          targetId: uid
        }
      }
    }
    SfcUtils.openFile(fileListContext, target)
  } catch (error) {
    SfcUtils.snackbar(getOpenErrorMessage(error, '打开文件失败'))
  } finally {
    SfcUtils.closeLoading()
    isOpeningReference = false
  }
}
