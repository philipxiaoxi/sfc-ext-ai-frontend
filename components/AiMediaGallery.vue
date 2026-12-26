<template>
  <div v-if="attachments.length > 0" class="ai-media-gallery">
    <button
      v-for="(attachment, index) in attachments"
      :key="attachment.attachmentId || `${attachment.name}-${index}`"
      type="button"
      class="ai-media-thumb"
      :title="attachment.name"
      @click="openPreview(index)"
    >
      <img
        v-if="getMediaAttachmentUrl(attachment)"
        :src="getMediaAttachmentUrl(attachment)"
        :alt="attachment.name"
        loading="lazy"
      >
      <VIcon v-else icon="mdi-image-outline" size="24" />
    </button>

    <VDialog v-model="previewOpen" max-width="90vw">
      <VCard color="surface" class="media-preview-dialog">
        <div class="d-flex align-center justify-space-between pa-3">
          <span class="text-body-2 text-truncate">{{ activeAttachment?.name || '图片预览' }}</span>
          <VBtn icon="mdi-close" size="small" variant="text" title="关闭" @click="previewOpen = false" />
        </div>
        <div class="media-preview-body">
          <img
            v-if="activeAttachment && getMediaAttachmentUrl(activeAttachment)"
            :src="getMediaAttachmentUrl(activeAttachment)"
            :alt="activeAttachment.name"
          >
        </div>
      </VCard>
    </VDialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { MediaAttachmentDisplay } from '../model'
import { getMediaAttachmentUrl } from '../core/media'

/** 媒体缩略图画廊属性 */
interface Props {
  /** 要展示的媒体附件 */
  attachments: MediaAttachmentDisplay[]
}

const props = defineProps<Props>()

/** 大图预览弹窗开关 */
const previewOpen = ref(false)

/** 当前预览的图片索引 */
const previewIndex = ref(0)

/** 当前预览的图片 */
const activeAttachment = computed(() => props.attachments[previewIndex.value] || null)

/**
 * 打开指定图片的大图预览。
 *
 * @param index 图片下标
 */
function openPreview(index: number): void {
  previewIndex.value = index
  previewOpen.value = true
}
</script>

<style scoped>
.ai-media-gallery {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.ai-media-thumb {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  padding: 0;
  overflow: hidden;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.16);
  border-radius: 6px;
  background: rgba(var(--v-theme-on-surface), 0.04);
  cursor: zoom-in;
}

.ai-media-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.media-preview-dialog {
  overflow: hidden;
}

.media-preview-body {
  display: flex;
  align-items: center;
  justify-content: center;
  max-height: 80vh;
  padding: 0 12px 12px;
  overflow: auto;
}

.media-preview-body img {
  max-width: 100%;
  max-height: calc(80vh - 60px);
  object-fit: contain;
}
</style>
