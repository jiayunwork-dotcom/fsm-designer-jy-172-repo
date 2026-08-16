import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import axios from '@/utils/axios'
import type { Node, Edge, StateMachine, StateMachineContent, ValidationIssue } from '@/types/fsm'
import { validateStateMachine } from '@/utils/validation'

function generateId(): string {
  return Math.random().toString(36).substring(2, 11)
}

export const useFSMStore = defineStore('fsm', () => {
  const nodes = ref<Node[]>([])
  const edges = ref<Edge[]>([])
  const selectedNodeId = ref<string | null>(null)
  const selectedEdgeId = ref<string | null>(null)
  const currentStateMachine = ref<StateMachine | null>(null)
  const validationIssues = ref<ValidationIssue[]>([])
  const zoom = ref(1)
  const pan = ref({ x: 0, y: 0 })
  const gridEnabled = ref(true)
  const gridSize = ref(20)
  const historyStack = ref<{ nodes: Node[]; edges: Edge[] }[]>([])
  const historyIndex = ref(-1)
  const maxHistory = 100

  const selectedNode = computed(() => nodes.value.find(n => n.id === selectedNodeId.value) || null)
  const selectedEdge = computed(() => edges.value.find(e => e.id === selectedEdgeId.value) || null)
  const canUndo = computed(() => historyIndex.value > 0)
  const canRedo = computed(() => historyIndex.value < historyStack.value.length - 1)

  const saveToHistory = () => {
    if (historyIndex.value < historyStack.value.length - 1) {
      historyStack.value = historyStack.value.slice(0, historyIndex.value + 1)
    }
    historyStack.value.push({
      nodes: JSON.parse(JSON.stringify(nodes.value)),
      edges: JSON.parse(JSON.stringify(edges.value))
    })
    if (historyStack.value.length > maxHistory) {
      historyStack.value.shift()
    } else {
      historyIndex.value++
    }
  }

  const undo = () => {
    if (canUndo.value) {
      historyIndex.value--
      const state = historyStack.value[historyIndex.value]
      nodes.value = state.nodes
      edges.value = state.edges
    }
  }

  const redo = () => {
    if (canRedo.value) {
      historyIndex.value++
      const state = historyStack.value[historyIndex.value]
      nodes.value = state.nodes
      edges.value = state.edges
    }
  }

  const addNode = (node: Omit<Node, 'id'>) => {
    saveToHistory()
    const newNode: Node = {
      ...node,
      id: generateId()
    }
    nodes.value.push(newNode)
    return newNode
  }

  const updateNode = (id: string, updates: Partial<Node>) => {
    saveToHistory()
    const index = nodes.value.findIndex(n => n.id === id)
    if (index !== -1) {
      nodes.value[index] = { ...nodes.value[index], ...updates }
    }
  }

  const deleteNode = (id: string) => {
    saveToHistory()
    nodes.value = nodes.value.filter(n => n.id !== id)
    edges.value = edges.value.filter(e => e.source !== id && e.target !== id)
    if (selectedNodeId.value === id) {
      selectedNodeId.value = null
    }
  }

  const addEdge = (edge: Omit<Edge, 'id'>) => {
    saveToHistory()
    const newEdge: Edge = {
      ...edge,
      id: generateId()
    }
    edges.value.push(newEdge)
    return newEdge
  }

  const updateEdge = (id: string, updates: Partial<Edge>) => {
    saveToHistory()
    const index = edges.value.findIndex(e => e.id === id)
    if (index !== -1) {
      edges.value[index] = { ...edges.value[index], ...updates }
    }
  }

  const deleteEdge = (id: string) => {
    saveToHistory()
    edges.value = edges.value.filter(e => e.id !== id)
    if (selectedEdgeId.value === id) {
      selectedEdgeId.value = null
    }
  }

  const loadStateMachine = (content: StateMachineContent) => {
    nodes.value = content.nodes || []
    edges.value = content.edges || []
    historyStack.value = []
    historyIndex.value = -1
    saveToHistory()
  }

  const getContent = (): StateMachineContent => {
    return {
      nodes: JSON.parse(JSON.stringify(nodes.value)),
      edges: JSON.parse(JSON.stringify(edges.value)),
      metadata: {}
    }
  }

  const validate = () => {
    validationIssues.value = validateStateMachine(nodes.value, edges.value)
    return validationIssues.value
  }

  const fetchStateMachine = async (id: string) => {
    const { data } = await axios.get<StateMachine>(`/api/state-machines/${id}`)
    currentStateMachine.value = data
    loadStateMachine(data.content)
    return data
  }

  const saveStateMachine = async () => {
    if (!currentStateMachine.value) return
    const { data } = await axios.put<StateMachine>(
      `/api/state-machines/${currentStateMachine.value.id}`,
      {
        content: getContent()
      }
    )
    currentStateMachine.value = data
    return data
  }

  const listStateMachines = async (folderId?: string, search?: string) => {
    const params: Record<string, string> = {}
    if (folderId) params.folder_id = folderId
    if (search) params.search = search
    const { data } = await axios.get<StateMachine[]>('/api/state-machines', { params })
    return data
  }

  const createStateMachine = async (name: string, folderId?: string) => {
    const { data } = await axios.post<StateMachine>('/api/state-machines', {
      name,
      folder_id: folderId,
      content: { nodes: [], edges: [], metadata: {} }
    })
    return data
  }

  const selectNode = (id: string | null) => {
    selectedNodeId.value = id
    selectedEdgeId.value = null
  }

  const selectEdge = (id: string | null) => {
    selectedEdgeId.value = id
    selectedNodeId.value = null
  }

  const clearSelection = () => {
    selectedNodeId.value = null
    selectedEdgeId.value = null
  }

  return {
    nodes,
    edges,
    selectedNodeId,
    selectedEdgeId,
    selectedNode,
    selectedEdge,
    currentStateMachine,
    validationIssues,
    zoom,
    pan,
    gridEnabled,
    gridSize,
    historyStack,
    historyIndex,
    canUndo,
    canRedo,
    addNode,
    updateNode,
    deleteNode,
    addEdge,
    updateEdge,
    deleteEdge,
    loadStateMachine,
    getContent,
    validate,
    undo,
    redo,
    saveToHistory,
    fetchStateMachine,
    saveStateMachine,
    listStateMachines,
    createStateMachine,
    selectNode,
    selectEdge,
    clearSelection
  }
})
