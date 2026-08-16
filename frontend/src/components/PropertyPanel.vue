<template>
  <div class="w-72 bg-white border-l flex flex-col">
    <div class="p-3 border-b flex items-center justify-between">
      <h3 class="font-semibold text-gray-700">属性</h3>
      <button @click="$emit('close')" class="text-gray-400 hover:text-gray-600">✕</button>
    </div>
    
    <div class="flex-1 overflow-auto p-4 space-y-4">
      <template v-if="node">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">名称</label>
          <input
            :value="node.data.name"
            @input="updateName($event)"
            type="text"
            class="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
        
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">类型</label>
          <div class="px-3 py-2 bg-gray-50 rounded-lg text-sm text-gray-600">
            {{ getNodeTypeName(node.type) }}
          </div>
        </div>
        
        <div v-if="node.type === 'state' || node.type === 'compound'">
          <label class="block text-sm font-medium text-gray-700 mb-1">进入动作</label>
          <input
            :value="node.data.entryAction || ''"
            @input="updateEntryAction($event)"
            type="text"
            class="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="entryAction()"
          />
        </div>
        
        <div v-if="node.type === 'state' || node.type === 'compound'">
          <label class="block text-sm font-medium text-gray-700 mb-1">退出动作</label>
          <input
            :value="node.data.exitAction || ''"
            @input="updateExitAction($event)"
            type="text"
            class="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="exitAction()"
          />
        </div>
        
        <div v-if="node.type === 'compound'">
          <label class="block text-sm font-medium text-gray-700 mb-1">默认子状态</label>
          <select
            :value="node.data.defaultSubState || ''"
            @change="updateDefaultSubState($event)"
            class="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="">无</option>
            <option v-for="sub in subStates" :key="sub.id" :value="sub.id">
              {{ sub.data.name }}
            </option>
          </select>
        </div>
        
        <div v-if="node.type === 'parallel'">
          <label class="block text-sm font-medium text-gray-700 mb-2">并行区域</label>
          <div class="space-y-2">
            <div
              v-for="(region, idx) in node.data.regions || []"
              :key="region.id"
              class="flex items-center gap-2"
            >
              <input
                :value="region.name"
                @input="updateRegionName(idx, $event)"
                type="text"
                class="flex-1 px-2 py-1 border rounded text-sm"
              />
              <button @click="removeRegion(idx)" class="text-red-500 hover:text-red-700">✕</button>
            </div>
            <button
              @click="addRegion"
              class="w-full py-2 border border-dashed rounded text-sm text-gray-500 hover:border-blue-500 hover:text-blue-500 transition"
            >
              + 添加区域
            </button>
          </div>
        </div>
        
        <div class="pt-4 border-t">
          <button
            @click="$emit('delete-node', node.id)"
            class="w-full py-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition text-sm"
          >
            删除节点
          </button>
        </div>
      </template>
      
      <template v-if="edge">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">触发事件</label>
          <input
            :value="edge.data.event"
            @input="updateEvent($event)"
            type="text"
            class="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="EVENT_NAME"
          />
        </div>
        
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">守卫条件</label>
          <input
            :value="edge.data.guard || ''"
            @input="updateGuard($event)"
            type="text"
            class="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="count > 0 && valid"
          />
          <p class="text-xs text-gray-500 mt-1">条件表达式，返回 true/false</p>
        </div>
        
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">转换动作</label>
          <input
            :value="edge.data.action || ''"
            @input="updateAction($event)"
            type="text"
            class="w-full px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="doSomething()"
          />
          <p class="text-xs text-gray-500 mt-1">转换时执行的副作用</p>
        </div>
        
        <div class="pt-4 border-t">
          <button
            @click="$emit('delete-edge', edge.id)"
            class="w-full py-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition text-sm"
          >
            删除连线
          </button>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useFSMStore } from '@/stores/fsm'
import type { Node, Edge, NodeType } from '@/types/fsm'

const fsmStore = useFSMStore()

const props = defineProps<{
  node: Node | null
  edge: Edge | null
}>()

const emit = defineEmits<{
  'update-node': [id: string, updates: Partial<Node>]
  'update-edge': [id: string, updates: Partial<Edge>]
  'delete-node': [id: string]
  'delete-edge': [id: string]
  close: []
}>()

const subStates = computed(() => {
  if (!props.node) return []
  return fsmStore.nodes.filter(n => n.parentId === props.node!.id)
})

const getNodeTypeName = (type: NodeType): string => {
  const names: Record<NodeType, string> = {
    state: '普通状态',
    initial: '初始状态',
    final: '终止状态',
    choice: '选择伪状态',
    join: '汇合点',
    fork: '分叉点',
    history: '浅历史',
    deepHistory: '深历史',
    compound: '复合状态',
    parallel: '并行状态'
  }
  return names[type]
}

const updateName = (e: Event) => {
  if (!props.node) return
  emit('update-node', props.node.id, {
    data: { ...props.node.data, name: (e.target as HTMLInputElement).value }
  })
}

const updateEntryAction = (e: Event) => {
  if (!props.node) return
  emit('update-node', props.node.id, {
    data: { ...props.node.data, entryAction: (e.target as HTMLInputElement).value }
  })
}

const updateExitAction = (e: Event) => {
  if (!props.node) return
  emit('update-node', props.node.id, {
    data: { ...props.node.data, exitAction: (e.target as HTMLInputElement).value }
  })
}

const updateDefaultSubState = (e: Event) => {
  if (!props.node) return
  emit('update-node', props.node.id, {
    data: { ...props.node.data, defaultSubState: (e.target as HTMLSelectElement).value }
  })
}

const addRegion = () => {
  if (!props.node || !props.node.data.regions) return
  const regions = [...props.node.data.regions]
  regions.push({
    id: Math.random().toString(36).substring(2, 9),
    name: `区域 ${regions.length + 1}`,
    initial: '',
    states: []
  })
  emit('update-node', props.node.id, {
    data: { ...props.node.data, regions }
  })
}

const updateRegionName = (idx: number, e: Event) => {
  if (!props.node || !props.node.data.regions) return
  const regions = [...props.node.data.regions]
  regions[idx] = { ...regions[idx], name: (e.target as HTMLInputElement).value }
  emit('update-node', props.node.id, {
    data: { ...props.node.data, regions }
  })
}

const removeRegion = (idx: number) => {
  if (!props.node || !props.node.data.regions) return
  const regions = props.node.data.regions.filter((_, i) => i !== idx)
  emit('update-node', props.node.id, {
    data: { ...props.node.data, regions }
  })
}

const updateEvent = (e: Event) => {
  if (!props.edge) return
  emit('update-edge', props.edge.id, {
    data: { ...props.edge.data, event: (e.target as HTMLInputElement).value }
  })
}

const updateGuard = (e: Event) => {
  if (!props.edge) return
  emit('update-edge', props.edge.id, {
    data: { ...props.edge.data, guard: (e.target as HTMLInputElement).value }
  })
}

const updateAction = (e: Event) => {
  if (!props.edge) return
  emit('update-edge', props.edge.id, {
    data: { ...props.edge.data, action: (e.target as HTMLInputElement).value }
  })
}
</script>
