<template>
  <div class="h-screen flex flex-col bg-gray-100">
    <Toolbar
      :sm-id="smId"
      :name="stateMachine?.name || ''"
      @save="handleSave"
      @validate="handleValidate"
      @generate-code="handleGenerateCode"
      @export="handleExport"
      @import="handleImport"
      @auto-layout="handleAutoLayout"
      @toggle-grid="fsmStore.gridEnabled = !fsmStore.gridEnabled"
      @simulate="showSimulator = true"
      :grid-enabled="fsmStore.gridEnabled"
    />

    <div class="flex-1 flex overflow-hidden">
      <NodePanel @drag-start="handleDragStart" />

      <div class="flex-1 relative overflow-hidden bg-gray-50">
        <Canvas
          ref="canvasRef"
          :dragging-node-type="draggingNodeType"
          :remote-cursors="remoteCursors"
          :remote-selections="remoteSelections"
          :edit-locks="editLocks"
          @drop-node="handleDropNode"
          @connect="handleConnect"
          @select-node="handleSelectNode"
          @select-edge="handleSelectEdge"
          @clear-selection="handleClearSelection"
          @update-node="handleUpdateNode"
          @update-edge="handleUpdateEdge"
          @delete-node="handleDeleteNode"
          @delete-edge="handleDeleteEdge"
          @mouse-move="sendCursorPosition"
        />

        <div class="absolute bottom-4 left-4 flex gap-2 bg-white rounded-lg shadow-lg p-2">
          <button
            @click="handleZoomOut"
            class="w-8 h-8 flex items-center justify-center hover:bg-gray-100 rounded text-lg"
          >
            −
          </button>
          <span class="w-16 text-center text-sm flex items-center justify-center">
            {{ Math.round(fsmStore.zoom * 100) }}%
          </span>
          <button
            @click="handleZoomIn"
            class="w-8 h-8 flex items-center justify-center hover:bg-gray-100 rounded text-lg"
          >
            +
          </button>
          <button
            @click="handleResetView"
            class="w-8 h-8 flex items-center justify-center hover:bg-gray-100 rounded text-sm"
          >
            ⟲
          </button>
        </div>

        <div v-if="collaborators.length > 1" class="absolute top-4 right-4 flex gap-1">
          <div
            v-for="collab in collaborators"
            :key="collab.user_id"
            class="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold"
            :style="{ backgroundColor: collab.color }"
            :title="collab.username"
          >
            {{ collab.username.charAt(0).toUpperCase() }}
          </div>
        </div>
      </div>

      <PropertyPanel
        v-if="fsmStore.selectedNode || fsmStore.selectedEdge"
        :node="fsmStore.selectedNode"
        :edge="fsmStore.selectedEdge"
        @update-node="handleUpdateNode"
        @update-edge="handleUpdateEdge"
        @delete-node="handleDeleteNode"
        @delete-edge="handleDeleteEdge"
        @close="fsmStore.clearSelection()"
      />
    </div>

    <Simulator
      :nodes="fsmStore.nodes"
      :edges="fsmStore.edges"
      @close="showSimulator = false"
      v-if="showSimulator"
    />

    <div v-if="showCodeGenerator" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-white rounded-xl w-4/5 h-4/5 flex flex-col">
        <div class="flex items-center justify-between p-4 border-b">
          <h3 class="text-lg font-semibold">代码生成</h3>
          <button @click="showCodeGenerator = false" class="text-gray-500 hover:text-gray-700">✕</button>
        </div>
        <div class="flex-1 flex overflow-hidden">
          <div class="w-48 border-r p-4 space-y-2">
            <button
              v-for="lang in languages"
              :key="lang.id"
              @click="selectedLanguage = lang.id"
              class="w-full text-left px-3 py-2 rounded-lg transition"
              :class="selectedLanguage === lang.id ? 'bg-blue-50 text-blue-600' : 'hover:bg-gray-50'"
            >
              {{ lang.name }}
            </button>
          </div>
          <div class="flex-1 flex flex-col overflow-hidden">
            <div class="flex border-b">
              <button
                v-for="tab in ['code', 'tests']"
                :key="tab"
                @click="selectedTab = tab"
                class="px-4 py-2 border-b-2 transition"
                :class="selectedTab === tab ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500'"
              >
                {{ tab === 'code' ? '源代码' : '单元测试' }}
              </button>
            </div>
            <div class="flex-1 overflow-auto p-4">
              <pre class="text-sm"><code v-html="highlightedCode"></code></pre>
            </div>
          </div>
        </div>
        <div class="p-4 border-t flex justify-end gap-2">
          <button
            @click="handleDownload"
            class="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
          >
            下载 ZIP
          </button>
        </div>
      </div>
    </div>

    <div v-if="validationIssues.length > 0" class="fixed bottom-0 left-0 right-0 bg-white border-t shadow-lg z-40">
      <div class="flex items-center justify-between px-4 py-2 border-b">
        <h4 class="font-semibold">校验结果</h4>
        <button @click="validationIssues = []" class="text-gray-500 hover:text-gray-700 text-sm">关闭</button>
      </div>
      <div class="max-h-48 overflow-auto p-2 space-y-1">
        <div
          v-for="issue in validationIssues"
          :key="issue.id"
          class="px-3 py-2 rounded-lg flex items-start gap-2"
          :class="{
            'bg-red-50 text-red-700': issue.level === 'error',
            'bg-yellow-50 text-yellow-700': issue.level === 'warning',
            'bg-blue-50 text-blue-700': issue.level === 'info'
          }"
        >
          <span>{{ issue.level === 'error' ? '🔴' : issue.level === 'warning' ? '🟡' : '🔵' }}</span>
          <span>{{ issue.message }}</span>
        </div>
      </div>
    </div>

    <input ref="fileInput" type="file" accept=".json" class="hidden" @change="handleFileImport" />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useFSMStore } from '@/stores/fsm'
import Toolbar from '@/components/Toolbar.vue'
import NodePanel from '@/components/NodePanel.vue'
import Canvas from '@/components/Canvas.vue'
import PropertyPanel from '@/components/PropertyPanel.vue'
import Simulator from '@/components/Simulator.vue'
import { generateCode, type GeneratedCode } from '@/utils/codeGenerator'
import { importXState, exportXState } from '@/utils/xstate'
import { autoLayout } from '@/utils/layout'
import axios from '@/utils/axios'
import type { NodeType, Collaborator, Node, Edge, CursorPosition, SelectionInfo } from '@/types/fsm'
import hljs from 'highlight.js'
import JSZip from 'jszip'
import { saveAs } from 'file-saver'

const route = useRoute()
const router = useRouter()
const fsmStore = useFSMStore()

const smId = route.params.id as string
const stateMachine = ref<any>(null)
const draggingNodeType = ref<NodeType | null>(null)
const showCodeGenerator = ref(false)
const showSimulator = ref(false)
const validationIssues = ref<any[]>([])
const collaborators = ref<Collaborator[]>([])
const remoteCursors = ref<CursorPosition[]>([])
const remoteSelections = ref<SelectionInfo[]>([])
const editLocks = ref<Record<string, { user_id: string; username: string; color: string }>>({})
let currentUserId = ref('')
let lastMouseMoveTime = 0
const selectedLanguage = ref('typescript')
const selectedTab = ref('code')
const fileInput = ref<HTMLInputElement | null>(null)
const canvasRef = ref()

let ws: WebSocket | null = null
let autoSaveTimer: number | null = null

const languages = [
  { id: 'typescript', name: 'TypeScript' },
  { id: 'python', name: 'Python' },
  { id: 'go', name: 'Go' }
]

const generatedCode = ref<GeneratedCode | null>(null)

const highlightedCode = computed(() => {
  if (!generatedCode.value) return ''
  
  let code = ''
  if (selectedTab.value === 'code') {
    code = generatedCode.value[selectedLanguage.value as keyof GeneratedCode] as string
  } else {
    code = generatedCode.value.tests[selectedLanguage.value as keyof typeof generatedCode.value.tests]
  }
  
  const lang = selectedLanguage.value === 'typescript' ? 'typescript' : 
               selectedLanguage.value === 'python' ? 'python' : 'go'
  
  return hljs.highlight(code, { language: lang }).value
})

const handleDragStart = (type: NodeType) => {
  draggingNodeType.value = type
}

const handleDropNode = (data: { type: NodeType; position: { x: number; y: number } }) => {
  const nodeData: any = {
    name: getDefaultNodeName(data.type)
  }
  
  if (data.type === 'initial') {
    nodeData.isInitial = true
  } else if (data.type === 'final') {
    nodeData.isFinal = true
  } else if (data.type === 'history') {
    nodeData.historyType = 'shallow'
  } else if (data.type === 'deepHistory') {
    nodeData.historyType = 'deep'
  } else if (data.type === 'parallel') {
    nodeData.regions = []
  }
  
  fsmStore.addNode({
    type: data.type,
    position: data.position,
    size: getDefaultNodeSize(data.type),
    data: nodeData
  })
  
  draggingNodeType.value = null
  handleAutoSave()
}

const getDefaultNodeName = (type: NodeType): string => {
  const names: Record<NodeType, string> = {
    state: 'State',
    initial: 'Initial',
    final: 'Final',
    choice: 'Choice',
    join: 'Join',
    fork: 'Fork',
    history: 'History',
    deepHistory: 'Deep History',
    compound: 'Compound',
    parallel: 'Parallel'
  }
  return names[type]
}

const getDefaultNodeSize = (type: NodeType) => {
  switch (type) {
    case 'initial':
    case 'final':
    case 'history':
    case 'deepHistory':
      return { width: 40, height: 40 }
    case 'choice':
    case 'join':
    case 'fork':
      return { width: 50, height: 50 }
    case 'parallel':
    case 'compound':
      return { width: 400, height: 300 }
    default:
      return { width: 140, height: 60 }
  }
}

const handleConnect = (data: { source: string; target: string }) => {
  fsmStore.addEdge({
    source: data.source,
    target: data.target,
    data: {
      event: 'EVENT',
      guard: '',
      action: ''
    }
  })
  handleAutoSave()
}

const handleSelectNode = (id: string | null) => {
  fsmStore.selectNode(id)
  sendSelection(id, null)
  if (id) {
    acquireEditLock(id)
  }
}

const handleSelectEdge = (id: string | null) => {
  fsmStore.selectEdge(id)
  sendSelection(null, id)
}

const handleClearSelection = () => {
  const prevNode = fsmStore.selectedNodeId
  fsmStore.clearSelection()
  sendSelection(null, null)
  if (prevNode) {
    releaseEditLock(prevNode)
  }
}

const handleUpdateNode = (id: string, updates: Partial<Node>) => {
  fsmStore.updateNode(id, updates)
  handleAutoSave()
}

const handleUpdateEdge = (id: string, updates: Partial<Edge>) => {
  fsmStore.updateEdge(id, updates)
  handleAutoSave()
}

const handleDeleteNode = (id: string) => {
  fsmStore.deleteNode(id)
  handleAutoSave()
}

const handleDeleteEdge = (id: string) => {
  fsmStore.deleteEdge(id)
  handleAutoSave()
}

const handleSave = async () => {
  try {
    await fsmStore.saveStateMachine()
    alert('保存成功')
  } catch (e) {
    alert('保存失败')
  }
}

const handleAutoSave = () => {
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer)
  }
  autoSaveTimer = window.setTimeout(() => {
    fsmStore.saveStateMachine().catch(console.error)
  }, 30000)
}

const handleValidate = () => {
  validationIssues.value = fsmStore.validate()
}

const handleGenerateCode = () => {
  if (!stateMachine.value) return
  generatedCode.value = generateCode(fsmStore.getContent(), stateMachine.value.name)
  showCodeGenerator.value = true
}

const handleDownload = async () => {
  if (!generatedCode.value || !stateMachine.value) return
  
  const zip = new JSZip()
  const name = stateMachine.value.name.toLowerCase().replace(/\s+/g, '-')
  
  zip.file(`${name}.ts`, generatedCode.value.typescript)
  zip.file(`${name}.py`, generatedCode.value.python)
  zip.file(`${name}.go`, generatedCode.value.go)
  zip.file(`tests/${name}.test.ts`, generatedCode.value.tests.typescript)
  zip.file(`tests/test_${name}.py`, generatedCode.value.tests.python)
  zip.file(`tests/${name}_test.go`, generatedCode.value.tests.go)
  
  const blob = await zip.generateAsync({ type: 'blob' })
  saveAs(blob, `${name}-state-machine.zip`)
}

const handleExport = () => {
  const xstateConfig = exportXState(fsmStore.nodes, fsmStore.edges)
  const blob = new Blob([JSON.stringify(xstateConfig, null, 2)], { type: 'application/json' })
  saveAs(blob, `${stateMachine.value?.name || 'state-machine'}.json`)
}

const handleImport = () => {
  fileInput.value?.click()
}

const handleFileImport = (e: Event) => {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  
  const reader = new FileReader()
  reader.onload = (event) => {
    try {
      const config = JSON.parse(event.target?.result as string)
      const { nodes, edges } = importXState(config)
      fsmStore.loadStateMachine({ nodes, edges, metadata: {} })
      handleAutoSave()
    } catch (err) {
      alert('导入失败：无效的 XState 配置文件')
    }
  }
  reader.readAsText(file)
  input.value = ''
}

const handleAutoLayout = () => {
  const { nodes, edges } = autoLayout(fsmStore.nodes, fsmStore.edges)
  fsmStore.loadStateMachine({ nodes, edges, metadata: {} })
  handleAutoSave()
}

const handleZoomIn = () => {
  fsmStore.zoom = Math.min(4, fsmStore.zoom + 0.25)
}

const handleZoomOut = () => {
  fsmStore.zoom = Math.max(0.25, fsmStore.zoom - 0.25)
}

const handleResetView = () => {
  fsmStore.zoom = 1
  fsmStore.pan = { x: 0, y: 0 }
}

const connectWebSocket = () => {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  const wsUrl = `${protocol}//${window.location.host}/ws/${smId}?token=${localStorage.getItem('fsm_token')}`
  ws = new WebSocket(wsUrl)
  
  ws.onopen = () => {
    console.log('WebSocket connected')
  }
  
  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data)
      handleWebSocketMessage(data)
    } catch (e) {
      console.error('WebSocket message error:', e)
    }
  }
  
  ws.onclose = () => {
    console.log('WebSocket disconnected, reconnecting...')
    setTimeout(connectWebSocket, 3000)
  }
  
  ws.onerror = (error) => {
    console.error('WebSocket error:', error)
  }
}

const handleWebSocketMessage = (data: any) => {
  switch (data.type) {
    case 'init':
      currentUserId.value = data.payload.user_id
      break
    case 'user_list':
      collaborators.value = data.payload
      break
    case 'cursor':
      const cursorIndex = remoteCursors.value.findIndex((c: CursorPosition) => c.user_id === data.payload.user_id)
      if (cursorIndex >= 0) {
        remoteCursors.value[cursorIndex] = data.payload
      } else {
        remoteCursors.value.push(data.payload)
      }
      break
    case 'selection':
      const selIndex = remoteSelections.value.findIndex((s: SelectionInfo) => s.user_id === data.payload.user_id)
      if (data.payload.node_id || data.payload.edge_id) {
        if (selIndex >= 0) {
          remoteSelections.value[selIndex] = data.payload
        } else {
          remoteSelections.value.push(data.payload)
        }
      } else {
        if (selIndex >= 0) {
          remoteSelections.value.splice(selIndex, 1)
        }
      }
      break
    case 'operation':
      handleRemoteOperation(data.payload)
      break
    case 'edit_lock':
      if (data.payload.action === 'acquire') {
        editLocks.value[data.payload.node_id] = {
          user_id: data.payload.user_id,
          username: data.payload.username,
          color: data.payload.color
        }
      } else if (data.payload.action === 'release') {
        delete editLocks.value[data.payload.node_id]
      }
      break
    case 'edit_lock_denied':
      alert(`节点正在被 ${editLocks.value[data.payload.node_id]?.username || '其他用户'} 编辑`)
      break
  }
}

const handleRemoteOperation = (op: any) => {
  if (op.user_id === currentUserId.value) return
  
  if (op.data && op.data.nodes && op.data.edges) {
    fsmStore.nodes = op.data.nodes
    fsmStore.edges = op.data.edges
  }
}

const sendCursorPosition = (x: number, y: number) => {
  const now = Date.now()
  if (now - lastMouseMoveTime < 50) return
  lastMouseMoveTime = now
  
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: 'cursor',
      payload: { x, y }
    }))
  }
}

const sendSelection = (nodeId: string | null, edgeId: string | null) => {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: 'selection',
      payload: { node_id: nodeId, edge_id: edgeId }
    }))
  }
}

const acquireEditLock = (nodeId: string) => {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: 'edit_lock',
      payload: { node_id: nodeId, action: 'acquire' }
    }))
  }
}

const releaseEditLock = (nodeId: string) => {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: 'edit_lock',
      payload: { node_id: nodeId, action: 'release' }
    }))
  }
}

watch(() => [fsmStore.nodes, fsmStore.edges], () => {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      type: 'operation',
      payload: {
        op_id: Date.now().toString(),
        op_type: 'update',
        data: {
          nodes: fsmStore.nodes,
          edges: fsmStore.edges
        }
      }
    }))
  }
}, { deep: true })

onMounted(async () => {
  try {
    const { data } = await axios.get(`/api/state-machines/${smId}`)
    stateMachine.value = data
    fsmStore.loadStateMachine(data.content)
    connectWebSocket()
  } catch (e) {
    console.error('Failed to load state machine:', e)
    router.push('/')
  }
})

onUnmounted(() => {
  if (ws) {
    ws.close()
  }
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer)
  }
})
</script>
