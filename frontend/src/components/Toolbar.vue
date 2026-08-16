<template>
  <div class="bg-white border-b px-4 py-2 flex items-center justify-between shadow-sm">
    <div class="flex items-center gap-4">
      <button
        @click="$router.push('/')"
        class="text-gray-600 hover:text-gray-800"
      >
        ←
      </button>
      <h1 class="text-lg font-semibold text-gray-800">{{ name }}</h1>
    </div>

    <div class="flex items-center gap-2">
      <button
        @click="$emit('toggle-grid')"
        class="px-3 py-1.5 text-sm rounded hover:bg-gray-100 transition flex items-center gap-1"
        :class="{ 'bg-gray-100': gridEnabled }"
        title="对齐网格"
      >
        <span>▦</span>
        网格
      </button>
      
      <button
        @click="$emit('auto-layout')"
        class="px-3 py-1.5 text-sm rounded hover:bg-gray-100 transition flex items-center gap-1"
        title="自动布局"
      >
        <span>⚡</span>
        自动布局
      </button>
      
      <div class="w-px h-6 bg-gray-300 mx-1"></div>
      
      <button
        @click="undo"
        :disabled="!fsmStore.canUndo"
        class="p-1.5 rounded hover:bg-gray-100 transition disabled:opacity-30 disabled:cursor-not-allowed"
        title="撤销"
      >
        ↶
      </button>
      
      <button
        @click="redo"
        :disabled="!fsmStore.canRedo"
        class="p-1.5 rounded hover:bg-gray-100 transition disabled:opacity-30 disabled:cursor-not-allowed"
        title="重做"
      >
        ↷
      </button>
      
      <div class="w-px h-6 bg-gray-300 mx-1"></div>
      
      <button
        @click="$emit('validate')"
        class="px-3 py-1.5 text-sm rounded hover:bg-gray-100 transition flex items-center gap-1"
        title="校验"
      >
        <span>✓</span>
        校验
      </button>
      
      <button
        @click="$emit('generate-code')"
        class="px-3 py-1.5 text-sm rounded hover:bg-gray-100 transition flex items-center gap-1"
        title="生成代码"
      >
        <span>⟨/⟩</span>
        代码
      </button>
      
      <button
        @click="$emit('export')"
        class="px-3 py-1.5 text-sm rounded hover:bg-gray-100 transition flex items-center gap-1"
        title="导出 JSON"
      >
        <span>⬇</span>
        导出
      </button>
      
      <button
        @click="$emit('import')"
        class="px-3 py-1.5 text-sm rounded hover:bg-gray-100 transition flex items-center gap-1"
        title="导入 JSON"
      >
        <span>⬆</span>
        导入
      </button>
      
      <div class="w-px h-6 bg-gray-300 mx-1"></div>
      
      <button
        @click="$emit('simulate')"
        class="px-3 py-1.5 text-sm rounded hover:bg-gray-100 transition flex items-center gap-1"
        title="模拟执行"
      >
        <span>▶</span>
        模拟
      </button>
      
      <button
        @click="$emit('save')"
        class="px-4 py-1.5 text-sm bg-blue-500 text-white rounded hover:bg-blue-600 transition"
      >
        保存
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useFSMStore } from '@/stores/fsm'

const fsmStore = useFSMStore()

defineProps<{
  smId: string
  name: string
  gridEnabled: boolean
}>()

defineEmits<{
  save: []
  validate: []
  'generate-code': []
  export: []
  import: []
  'auto-layout': []
  'toggle-grid': []
  simulate: []
}>()

const undo = () => {
  fsmStore.undo()
}

const redo = () => {
  fsmStore.redo()
}
</script>
