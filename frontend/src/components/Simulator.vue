<template>
  <div class="bg-white border-t h-64 flex flex-col">
    <div class="p-3 border-b flex items-center justify-between">
      <div class="flex items-center gap-4">
        <h3 class="font-semibold text-gray-700">状态机模拟器</h3>
        <span class="text-sm text-gray-500">{{ isRunning ? '运行中' : '已停止' }}</span>
      </div>
      <div class="flex items-center gap-2">
        <button
          v-if="!isRunning"
          @click="startSimulation"
          class="px-3 py-1 bg-green-500 text-white text-sm rounded hover:bg-green-600 transition"
        >
          ▶ 开始
        </button>
        <button
          v-else
          @click="stopSimulation"
          class="px-3 py-1 bg-red-500 text-white text-sm rounded hover:bg-red-600 transition"
        >
          ■ 停止
        </button>
        <button
          @click="$emit('close')"
          class="text-gray-400 hover:text-gray-600"
        >
          ✕
        </button>
      </div>
    </div>

    <div class="flex-1 flex overflow-hidden">
      <div class="w-64 border-r p-3 flex flex-col">
        <h4 class="text-sm font-medium text-gray-700 mb-2">可触发事件</h4>
        <div class="flex-1 overflow-auto space-y-1">
          <button
            v-for="event in availableEvents"
            :key="event"
            @click="triggerEvent(event)"
            :disabled="!isRunning"
            class="w-full text-left px-3 py-2 text-sm bg-gray-50 hover:bg-gray-100 rounded transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {{ event }}
          </button>
          <div v-if="availableEvents.length === 0" class="text-sm text-gray-400 text-center py-4">
            暂无可用事件
          </div>
        </div>
        
        <div class="mt-3 pt-3 border-t">
          <h4 class="text-sm font-medium text-gray-700 mb-2">当前状态</h4>
          <div class="flex flex-wrap gap-1">
            <span
              v-for="state in currentStates"
              :key="state.id"
              class="px-2 py-1 bg-green-100 text-green-700 text-xs rounded"
            >
              {{ state.data.name }}
            </span>
          </div>
        </div>
      </div>

      <div class="flex-1 flex flex-col">
        <div class="p-3 border-b">
          <h4 class="text-sm font-medium text-gray-700">执行历史</h4>
        </div>
        <div class="flex-1 overflow-auto p-3 space-y-2">
          <div
            v-for="step in history"
            :key="step.id"
            class="p-2 bg-gray-50 rounded text-sm"
          >
            <div class="flex items-center gap-2">
              <span class="text-gray-400 text-xs">{{ formatTime(step.timestamp) }}</span>
              <span class="font-medium">{{ step.event }}</span>
            </div>
            <div class="text-gray-600 text-xs mt-1">
              {{ getStateName(step.fromStates[0]) }} → {{ getStateName(step.toStates[0]) }}
            </div>
          </div>
          <div v-if="history.length === 0" class="text-center text-gray-400 py-8">
            暂无执行记录
          </div>
        </div>
      </div>
    </div>

    <div v-if="showVariableInput" class="absolute inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-white rounded-xl p-6 w-96">
        <h3 class="text-lg font-semibold mb-4">输入变量值</h3>
        <p class="text-sm text-gray-600 mb-4">守卫条件需要以下变量值:</p>
        <div class="space-y-3 mb-4">
          <div v-for="variable in requiredVariables" :key="variable">
            <label class="block text-sm font-medium text-gray-700 mb-1">{{ variable }}</label>
            <input
              v-model="variableInputs[variable]"
              type="text"
              class="w-full px-3 py-2 border rounded-lg"
            />
          </div>
        </div>
        <div class="flex justify-end gap-2">
          <button
            @click="showVariableInput = false"
            class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition"
          >
            取消
          </button>
          <button
            @click="confirmVariables"
            class="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
          >
            确认
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import type { Node, Edge, SimulationStep } from '@/types/fsm'

const props = defineProps<{
  nodes: Node[]
  edges: Edge[]
}>()

defineEmits<{
  close: []
}>()

const isRunning = ref(false)
const currentStateIds = ref<string[]>([])
const history = ref<SimulationStep[]>([])
const variables = ref<Record<string, any>>({})
const showVariableInput = ref(false)
const variableInputs = ref<Record<string, string>>({})
const pendingEvent = ref<string | null>(null)

const currentStates = computed(() => {
  return props.nodes.filter(n => currentStateIds.value.includes(n.id))
})

const availableEvents = computed(() => {
  const events = new Set<string>()
  currentStateIds.value.forEach(stateId => {
    props.edges
      .filter(e => e.source === stateId)
      .forEach(e => events.add(e.data.event))
  })
  return Array.from(events)
})

const startSimulation = () => {
  const initialNode = props.nodes.find(n => n.type === 'initial' || n.data.isInitial)
  if (initialNode) {
    const firstEdge = props.edges.find(e => e.source === initialNode.id)
    if (firstEdge) {
      currentStateIds.value = [firstEdge.target]
    } else {
      currentStateIds.value = [initialNode.id]
    }
  } else {
    currentStateIds.value = props.nodes.slice(0, 1).map(n => n.id)
  }
  history.value = []
  isRunning.value = true
}

const stopSimulation = () => {
  isRunning.value = false
  currentStateIds.value = []
  history.value = []
}

const triggerEvent = (event: string) => {
  const transitions = props.edges.filter(e => 
    currentStateIds.value.includes(e.source) && e.data.event === event
  )

  if (transitions.length === 0) return

  pendingEvent.value = event
  
  const variablesNeeded = new Set<string>()
  transitions.forEach(t => {
    if (t.data.guard) {
      const matches = t.data.guard.match(/[a-zA-Z_][a-zA-Z0-9_]*/g)
      matches?.forEach(v => variablesNeeded.add(v))
    }
  })

  if (variablesNeeded.size > 0) {
    requiredVariables.value = Array.from(variablesNeeded)
    variableInputs.value = {}
    requiredVariables.value.forEach(v => {
      variableInputs.value[v] = ''
    })
    showVariableInput.value = true
  } else {
    executeTransitions(transitions, {})
  }
}

const requiredVariables = ref<string[]>([])

const confirmVariables = () => {
  const values: Record<string, any> = {}
  Object.entries(variableInputs.value).forEach(([k, v]) => {
    const num = Number(v)
    values[k] = isNaN(num) ? v : num
  })
  variables.value = { ...variables.value, ...values }
  showVariableInput.value = false
  
  const transitions = props.edges.filter(e => 
    currentStateIds.value.includes(e.source) && e.data.event === pendingEvent.value
  )
  
  executeTransitions(transitions, values)
}

const executeTransitions = (transitions: Edge[], variableValues: Record<string, any>) => {
  const fromStates = [...currentStateIds.value]
  const toStates: string[] = []

  transitions.forEach(transition => {
    if (transition.data.guard) {
      try {
        const guardFn = new Function(...Object.keys(variableValues), `return ${transition.data.guard}`)
        const result = guardFn(...Object.values(variableValues))
        if (!result) return
      } catch (e) {
        console.error('Guard evaluation failed:', e)
      }
    }

    toStates.push(transition.target)

    if (transition.data.action) {
      console.log('Executing action:', transition.data.action)
    }
  })

  if (toStates.length > 0) {
    currentStateIds.value = toStates

    history.value.push({
      id: Date.now().toString(),
      timestamp: Date.now(),
      fromStates,
      toStates,
      event: pendingEvent.value || ''
    })
  }
}

const getStateName = (id: string): string => {
  return props.nodes.find(n => n.id === id)?.data.name || id
}

const formatTime = (timestamp: number): string => {
  return new Date(timestamp).toLocaleTimeString('zh-CN', { hour12: false })
}
</script>
