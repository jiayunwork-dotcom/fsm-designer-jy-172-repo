<template>
  <div
    ref="containerRef"
    class="w-full h-full relative overflow-hidden select-none"
    @dragover.prevent="handleDragOver"
    @drop.prevent="handleDrop"
    @mousedown="handleCanvasMouseDown"
    @mousemove="handleCanvasMouseMove"
    @mouseup="handleCanvasMouseUp"
    @wheel="handleWheel"
  >
    <svg
      class="w-full h-full"
      :style="{ transform: `translate(${fsmStore.pan.x}px, ${fsmStore.pan.y}px) scale(${fsmStore.zoom})` }"
    >
      <defs>
        <marker
          id="arrowhead"
          markerWidth="10"
          markerHeight="7"
          refX="9"
          refY="3.5"
          orient="auto"
        >
          <polygon points="0 0, 10 3.5, 0 7" fill="#6B7280" />
        </marker>
        <marker
          id="arrowhead-selected"
          markerWidth="10"
          markerHeight="7"
          refX="9"
          refY="3.5"
          orient="auto"
        >
          <polygon points="0 0, 10 3.5, 0 7" fill="#3B82F6" />
        </marker>
      </defs>

      <g v-if="fsmStore.gridEnabled">
        <pattern id="grid" :width="fsmStore.gridSize" :height="fsmStore.gridSize" patternUnits="userSpaceOnUse">
          <path :d="`M ${fsmStore.gridSize} 0 L 0 0 0 ${fsmStore.gridSize}`" fill="none" stroke="#E5E7EB" stroke-width="0.5" />
        </pattern>
        <rect fill="url(#grid)" x="-5000" y="-5000" width="10000" height="10000" />
      </g>

      <g class="edges">
        <g
          v-for="edge in fsmStore.edges"
          :key="edge.id"
          @mousedown.stop="handleEdgeMouseDown($event, edge)"
          class="cursor-pointer"
        >
          <path
            :d="getEdgePath(edge)"
            fill="none"
            :stroke="fsmStore.selectedEdgeId === edge.id ? '#3B82F6' : '#6B7280'"
            :stroke-width="fsmStore.selectedEdgeId === edge.id ? 3 : 2"
            :marker-end="fsmStore.selectedEdgeId === edge.id ? 'url(#arrowhead-selected)' : 'url(#arrowhead)'"
          />
          <path
            :d="getEdgePath(edge)"
            fill="none"
            stroke="transparent"
            stroke-width="20"
          />
          <foreignObject
            v-if="edge.data.event || edge.data.guard"
            :x="getLabelPosition(edge).x - 50"
            :y="getLabelPosition(edge).y - 12"
            width="100"
            height="24"
          >
            <div
              class="text-xs text-center bg-white px-2 py-0.5 rounded border shadow-sm truncate"
              :class="{ 'bg-blue-50 border-blue-300': fsmStore.selectedEdgeId === edge.id }"
            >
              <span class="font-medium">{{ edge.data.event }}</span>
              <span v-if="edge.data.guard" class="text-gray-500"> [{{ edge.data.guard }}]</span>
            </div>
          </foreignObject>
        </g>

        <path
          v-if="connectingFrom"
          :d="getTempEdgePath()"
          fill="none"
          stroke="#3B82F6"
          stroke-width="2"
          stroke-dasharray="5,5"
        />
      </g>

      <g class="nodes">
        <g
          v-for="node in fsmStore.nodes"
          :key="node.id"
          :transform="`translate(${node.position.x}, ${node.position.y})`"
          @mousedown.stop="handleNodeMouseDown($event, node)"
          class="cursor-move"
        >
          <g v-if="node.type === 'state' || node.type === 'compound' || node.type === 'parallel'">
            <rect
              :width="node.size.width"
              :height="node.size.height"
              rx="8"
              ry="8"
              :fill="getNodeColor(node)"
              :stroke="editLocks[node.id] ? editLocks[node.id].color : (fsmStore.selectedNodeId === node.id ? '#3B82F6' : '#D1D5DB')"
              :stroke-width="fsmStore.selectedNodeId === node.id || editLocks[node.id] ? 3 : 2"
              :class="{ 'animate-pulse': editLocks[node.id] }"
            />
            <text
              :x="node.size.width / 2"
              :y="node.size.height / 2"
              text-anchor="middle"
              dominant-baseline="middle"
              class="text-sm font-medium"
              :fill="fsmStore.selectedNodeId === node.id ? '#1D4ED8' : '#374151'"
            >
              {{ node.data.name }}
            </text>
            <circle
              v-if="node.type === 'state'"
              :cx="node.size.width - 10"
              :cy="10"
              r="8"
              fill="#E5E7EB"
              class="cursor-crosshair hover:fill-blue-400"
              @mousedown.stop="handleStartConnect($event, node)"
            />
            
            <g v-for="sel in remoteSelectionsByNode[node.id]" :key="sel.user_id">
              <foreignObject :x="-40" :y="-20" width="80" height="20">
                <div
                  class="text-xs text-white px-2 py-0.5 rounded-full text-center whitespace-nowrap"
                  :style="{ backgroundColor: sel.color }"
                >
                  {{ sel.username }}
                </div>
              </foreignObject>
            </g>
            
            <foreignObject v-if="editLocks[node.id]" :x="node.size.width - 80" :y="-20" width="80" height="20">
              <div
                class="text-xs text-white px-2 py-0.5 rounded-full text-center whitespace-nowrap animate-pulse"
                :style="{ backgroundColor: editLocks[node.id].color }"
              >
                {{ editLocks[node.id].username }} 编辑中
              </div>
            </foreignObject>
          </g>

          <g v-else-if="node.type === 'initial'">
            <circle
              :cx="node.size.width / 2"
              :cy="node.size.height / 2"
              :r="node.size.width / 2"
              fill="#10B981"
            />
          </g>

          <g v-else-if="node.type === 'final'">
            <circle
              :cx="node.size.width / 2"
              :cy="node.size.height / 2"
              :r="node.size.width / 2"
              fill="white"
              stroke="#EF4444"
              stroke-width="3"
            />
            <circle
              :cx="node.size.width / 2"
              :cy="node.size.height / 2"
              :r="node.size.width / 3"
              fill="#EF4444"
            />
          </g>

          <g v-else-if="node.type === 'choice'">
            <polygon
              :points="getDiamondPoints(node)"
              fill="#FEF3C7"
              :stroke="fsmStore.selectedNodeId === node.id ? '#3B82F6' : '#F59E0B'"
              :stroke-width="fsmStore.selectedNodeId === node.id ? 3 : 2"
            />
            <circle
              :cx="node.size.width"
              :cy="node.size.height / 2"
              r="8"
              fill="#E5E7EB"
              class="cursor-crosshair hover:fill-blue-400"
              @mousedown.stop="handleStartConnect($event, node)"
            />
          </g>

          <g v-else-if="node.type === 'fork' || node.type === 'join'">
            <rect
              :width="node.size.width"
              :height="node.size.height"
              rx="4"
              fill="#8B5CF6"
              :stroke="fsmStore.selectedNodeId === node.id ? '#3B82F6' : '#7C3AED'"
              :stroke-width="fsmStore.selectedNodeId === node.id ? 3 : 2"
            />
            <line
              x1="0"
              :y1="node.size.height / 2"
              :x2="node.size.width"
              :y2="node.size.height / 2"
              stroke="white"
              stroke-width="2"
            />
            <circle
              :cx="node.size.width"
              :cy="node.size.height / 2"
              r="8"
              fill="#E5E7EB"
              class="cursor-crosshair hover:fill-blue-400"
              @mousedown.stop="handleStartConnect($event, node)"
            />
          </g>

          <g v-else-if="node.type === 'history' || node.type === 'deepHistory'">
            <circle
              :cx="node.size.width / 2"
              :cy="node.size.height / 2"
              :r="node.size.width / 2"
              fill="white"
              :stroke="fsmStore.selectedNodeId === node.id ? '#3B82F6' : '#EC4899'"
              :stroke-width="fsmStore.selectedNodeId === node.id ? 3 : 2"
            />
            <text
              :x="node.size.width / 2"
              :y="node.size.height / 2"
              text-anchor="middle"
              dominant-baseline="middle"
              class="text-lg font-bold"
              fill="#EC4899"
            >
              {{ node.type === 'deepHistory' ? 'H*' : 'H' }}
            </text>
            <circle
              :cx="node.size.width"
              :cy="node.size.height / 2"
              r="8"
              fill="#E5E7EB"
              class="cursor-crosshair hover:fill-blue-400"
              @mousedown.stop="handleStartConnect($event, node)"
            />
          </g>
        </g>
      </g>
    </svg>

    <div
      v-for="cursor in remoteCursors"
      :key="cursor.user_id"
      class="absolute pointer-events-none"
      :style="{
        left: cursor.x * fsmStore.zoom + fsmStore.pan.x + 'px',
        top: cursor.y * fsmStore.zoom + fsmStore.pan.y + 'px',
        transform: `scale(${fsmStore.zoom})`,
        transformOrigin: 'top left'
      }"
    >
      <svg width="24" height="24" viewBox="0 0 24 24">
        <path d="M5.5 3.21V20.8c0 .45.54.67.85.35l4.86-4.86a.5.5 0 0 1 .35-.15h6.87c.48 0 .72-.58.38-.92L6.35 2.86a.5.5 0 0 0-.85.35z" :fill="cursor.color" />
      </svg>
      <div
        class="absolute left-4 top-4 px-2 py-0.5 text-xs text-white rounded whitespace-nowrap"
        :style="{ backgroundColor: cursor.color }"
      >
        {{ cursor.username }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue'
import { useFSMStore } from '@/stores/fsm'
import type { Node, Edge, NodeType, CursorPosition, SelectionInfo } from '@/types/fsm'

const fsmStore = useFSMStore()

const props = defineProps<{
  draggingNodeType: NodeType | null
  remoteCursors: CursorPosition[]
  remoteSelections: SelectionInfo[]
  editLocks: Record<string, { user_id: string; username: string; color: string }>
}>()

const emit = defineEmits<{
  'drop-node': [data: { type: NodeType; position: { x: number; y: number } }]
  connect: [data: { source: string; target: string }]
  'select-node': [id: string | null]
  'select-edge': [id: string | null]
  'clear-selection': []
  'update-node': [id: string, updates: Partial<Node>]
  'update-edge': [id: string, updates: Partial<Edge>]
  'delete-node': [id: string]
  'delete-edge': [id: string]
  'mouse-move': [x: number, y: number]
}>()

const containerRef = ref<HTMLDivElement | null>(null)
const draggingNode = ref<Node | null>(null)
const dragOffset = ref({ x: 0, y: 0 })
const isPanning = ref(false)
const panStart = ref({ x: 0, y: 0 })
const panOffsetStart = ref({ x: 0, y: 0 })
const connectingFrom = ref<Node | null>(null)
const mousePos = ref({ x: 0, y: 0 })

const remoteSelectionsByNode = computed(() => {
  const map: Record<string, SelectionInfo[]> = {}
  for (const sel of props.remoteSelections) {
    if (sel.node_id) {
      if (!map[sel.node_id]) map[sel.node_id] = []
      map[sel.node_id].push(sel)
    }
  }
  return map
})

const remoteSelectionsByEdge = computed(() => {
  const map: Record<string, SelectionInfo[]> = {}
  for (const sel of props.remoteSelections) {
    if (sel.edge_id) {
      if (!map[sel.edge_id]) map[sel.edge_id] = []
      map[sel.edge_id].push(sel)
    }
  }
  return map
})

const getNodeColor = (node: Node): string => {
  if (node.data.isInitial) return '#D1FAE5'
  if (node.data.isFinal) return '#FEE2E2'
  if (node.type === 'compound') return '#E0F2FE'
  if (node.type === 'parallel') return '#ECFCCB'
  return '#FFFFFF'
}

const getDiamondPoints = (node: Node): string => {
  const cx = node.size.width / 2
  const cy = node.size.height / 2
  const rx = node.size.width / 2
  const ry = node.size.height / 2
  return `${cx},${cy - ry} ${cx + rx},${cy} ${cx},${cy + ry} ${cx - rx},${cy}`
}

const getEdgePath = (edge: Edge): string => {
  const source = fsmStore.nodes.find(n => n.id === edge.source)
  const target = fsmStore.nodes.find(n => n.id === edge.target)
  
  if (!source || !target) return ''

  const sx = source.position.x + source.size.width / 2
  const sy = source.position.y + source.size.height / 2
  const tx = target.position.x + target.size.width / 2
  const ty = target.position.y + target.size.height / 2

  const dx = tx - sx
  const dy = ty - sy
  const dist = Math.sqrt(dx * dx + dy * dy)
  
  if (dist === 0) return ''

  const startX = sx + (dx / dist) * (source.size.width / 2)
  const startY = sy + (dy / dist) * (source.size.height / 2)
  const endX = tx - (dx / dist) * (target.size.width / 2 + 10)
  const endY = ty - (dy / dist) * (target.size.height / 2 + 10)

  const midX = (startX + endX) / 2
  const midY = (startY + endY) / 2
  const perpX = -dy / dist * 30
  const perpY = dx / dist * 30
  const ctrlX = midX + perpX
  const ctrlY = midY + perpY

  return `M ${startX} ${startY} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`
}

const getLabelPosition = (edge: Edge): { x: number; y: number } => {
  const source = fsmStore.nodes.find(n => n.id === edge.source)
  const target = fsmStore.nodes.find(n => n.id === edge.target)
  
  if (!source || !target) return { x: 0, y: 0 }

  const sx = source.position.x + source.size.width / 2
  const sy = source.position.y + source.size.height / 2
  const tx = target.position.x + target.size.width / 2
  const ty = target.position.y + target.size.height / 2

  const dx = tx - sx
  const dy = ty - sy
  const dist = Math.sqrt(dx * dx + dy * dy)
  
  if (dist === 0) return { x: 0, y: 0 }

  const midX = (sx + tx) / 2
  const midY = (sy + ty) / 2
  const perpX = -dy / dist * 30
  const perpY = dx / dist * 30

  return { x: midX + perpX, y: midY + perpY }
}

const getTempEdgePath = (): string => {
  if (!connectingFrom.value) return ''
  
  const source = connectingFrom.value
  const sx = source.position.x + source.size.width
  const sy = source.position.y + source.size.height / 2

  return `M ${sx} ${sy} L ${mousePos.value.x} ${mousePos.value.y}`
}

const handleDragOver = (e: DragEvent) => {
  e.dataTransfer!.dropEffect = 'copy'
}

const handleDrop = (e: DragEvent) => {
  const nodeType = e.dataTransfer?.getData('nodeType') as NodeType
  if (!nodeType || !containerRef.value) return

  const rect = containerRef.value.getBoundingClientRect()
  const x = (e.clientX - rect.left - fsmStore.pan.x) / fsmStore.zoom
  const y = (e.clientY - rect.top - fsmStore.pan.y) / fsmStore.zoom

  emit('drop-node', { type: nodeType, position: { x: snapToGrid(x), y: snapToGrid(y) } })
}

const snapToGrid = (value: number): number => {
  if (!fsmStore.gridEnabled) return value
  return Math.round(value / fsmStore.gridSize) * fsmStore.gridSize
}

const handleCanvasMouseDown = (e: MouseEvent) => {
  if (e.button === 0 && e.target === e.currentTarget) {
    isPanning.value = true
    panStart.value = { x: e.clientX, y: e.clientY }
    panOffsetStart.value = { ...fsmStore.pan }
    emit('select-node', null)
    emit('select-edge', null)
  }
}

const handleCanvasMouseMove = (e: MouseEvent) => {
  if (!containerRef.value) return
  
  const rect = containerRef.value.getBoundingClientRect()
  mousePos.value = {
    x: (e.clientX - rect.left - fsmStore.pan.x) / fsmStore.zoom,
    y: (e.clientY - rect.top - fsmStore.pan.y) / fsmStore.zoom
  }

  emit('mouse-move', mousePos.value.x, mousePos.value.y)

  if (isPanning.value) {
    fsmStore.pan = {
      x: panOffsetStart.value.x + (e.clientX - panStart.value.x),
      y: panOffsetStart.value.y + (e.clientY - panStart.value.y)
    }
  }

  if (draggingNode.value) {
    const newX = snapToGrid(mousePos.value.x - dragOffset.value.x)
    const newY = snapToGrid(mousePos.value.y - dragOffset.value.y)
    
    emit('update-node', draggingNode.value.id, {
      position: { x: newX, y: newY }
    })
  }
}

const handleCanvasMouseUp = (e: MouseEvent) => {
  if (connectingFrom.value && containerRef.value) {
    const target = fsmStore.nodes.find(n => {
      const x = n.position.x
      const y = n.position.y
      return mousePos.value.x >= x && mousePos.value.x <= x + n.size.width &&
             mousePos.value.y >= y && mousePos.value.y <= y + n.size.height
    })

    if (target && target.id !== connectingFrom.value.id) {
      emit('connect', { source: connectingFrom.value.id, target: target.id })
    }
  }

  isPanning.value = false
  draggingNode.value = null
  connectingFrom.value = null
}

const handleNodeMouseDown = (e: MouseEvent, node: Node) => {
  emit('select-node', node.id)
  draggingNode.value = node
  
  const rect = containerRef.value?.getBoundingClientRect()
  if (rect) {
    const x = (e.clientX - rect.left - fsmStore.pan.x) / fsmStore.zoom
    const y = (e.clientY - rect.top - fsmStore.pan.y) / fsmStore.zoom
    dragOffset.value = {
      x: x - node.position.x,
      y: y - node.position.y
    }
  }
}

const handleEdgeMouseDown = (e: MouseEvent, edge: Edge) => {
  emit('select-edge', edge.id)
}

const handleStartConnect = (e: MouseEvent, node: Node) => {
  e.stopPropagation()
  connectingFrom.value = node
}

const handleWheel = (e: WheelEvent) => {
  e.preventDefault()
  const delta = e.deltaY > 0 ? -0.1 : 0.1
  const newZoom = Math.max(0.25, Math.min(4, fsmStore.zoom + delta))
  fsmStore.zoom = newZoom
}

const handleKeyDown = (e: KeyboardEvent) => {
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (fsmStore.selectedNodeId) {
      emit('delete-node', fsmStore.selectedNodeId)
    } else if (fsmStore.selectedEdgeId) {
      emit('delete-edge', fsmStore.selectedEdgeId)
    }
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown)
})
</script>

<style scoped>
svg {
  user-select: none;
}
</style>
