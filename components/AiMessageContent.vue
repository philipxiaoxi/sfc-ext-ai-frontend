<template>
  <template v-for="(segment, index) in segments" :key="index">
    <template v-if="segment.type === 'text'">{{ segment.text }}</template>
    <AiFileReferenceChip v-else :reference="segment.reference" @open="onOpenReference" />
  </template>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { splitFileReferences, type NetdiskFileReference } from '../core/fileReference'
import { openNetdiskFileReference } from '../core/openFileReference'
import AiFileReferenceChip from './AiFileReferenceChip.vue'

const props = defineProps({
  /** 消息正文，可包含网盘文件引用令牌 */
  content: {
    type: String,
    default: ''
  }
})

/** 按网盘文件引用拆分后的正文片段，引用片段渲染为高亮文件名标签 */
const segments = computed(() => splitFileReferences(props.content))

/**
 * 打开用户消息中的网盘文件或目录引用。
 *
 * @param reference 被点击的网盘引用
 */
function onOpenReference(reference: NetdiskFileReference): void {
  void openNetdiskFileReference(reference)
}
</script>

<script lang="ts">
import { defineComponent } from 'vue'

export default defineComponent({
  name: 'AiMessageContent'
})
</script>
