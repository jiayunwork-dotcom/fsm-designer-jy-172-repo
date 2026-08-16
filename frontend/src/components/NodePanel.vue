<template>
  <div class="w-56 bg-white border-r flex flex-col">
    <div class="p-3 border-b">
      <h3 class="font-semibold text-gray-700">元件</h3>
    </div>
    
    <div class="flex-1 overflow-auto p-3 space-y-2">
      <div
        v-for="item in nodeTypes"
        :key="item.type"
        class="p-3 border rounded-lg cursor-move hover:border-blue-400 hover:bg-blue-50 transition flex items-center gap-3"
        draggable="true"
        @dragstart="handleDragStart($event, item.type)"
      >
        <div
          class="w-10 h-10 rounded flex items-center justify-center text-white text-lg font-bold"
          :style="{ backgroundColor: item.color }"
        >
          {{ item.icon }}
        </div>
        <div>
          <div class="text-sm font-medium text-gray-800">{{ item.name }}</div>
          <div class="text-xs text-gray-500">{{ item.description }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { NodeType } from '@/types/fsm'

const emit = defineEmits<{
  'drag-start': [type: NodeType]
}>()

const nodeTypes = [
  { type: 'state' as NodeType, name: '状态', description: '普通状态节点', icon: 'S', color: '#3B82F6' },
  { type: 'initial' as NodeType, name: '初始状态', description: '状态机入口', icon: '●', color: '#10B981' },
  { type: 'final' as NodeType, name: '终止状态', description: '状态机终点', icon: '◉', color: '#EF4444' },
  { type: 'choice' as NodeType, name: '选择', description: '条件分支', icon: '◆', color: '#F59E0B' },
  { type: 'fork' as NodeType, name: '分叉', description: '并行分支开始', icon: '⊢', color: '#8B5CF6' },
  { type: 'join' as NodeType, name: '汇合', description: '并行分支汇合', icon: '⊣', color: '#8B5CF6' },
  { type: 'history' as NodeType, name: '浅历史', description: '记住直接子状态', icon: 'H', color: '#EC4899' },
  { type: 'deepHistory' as NodeType, name: '深历史', description: '递归记住所有层级', icon: 'D', color: '#EC4899' },
  { type: 'compound' as NodeType, name: '复合状态', description: '包含子状态', icon: 'C', color: '#06B6D4' },
  { type: 'parallel' as NodeType, name: '并行状态', description: '多区域并行', icon: 'P', color: '#84CC16' }
]

const handleDragStart = (event: DragEvent, type: NodeType) => {
  event.dataTransfer?.setData('nodeType', type)
  emit('drag-start', type)
}
</script>
