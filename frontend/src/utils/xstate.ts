import type { Node, Edge, NodeType } from '@/types/fsm'

interface XStateStateNode {
  id?: string
  type?: 'atomic' | 'compound' | 'parallel' | 'final' | 'history'
  initial?: string
  history?: 'shallow' | 'deep'
  on?: Record<string, string | { target: string; cond?: string; actions?: string }>
  entry?: string
  exit?: string
  states?: Record<string, XStateStateNode>
}

interface XStateConfig {
  id: string
  initial: string
  states: Record<string, XStateStateNode>
}

function generateId(): string {
  return Math.random().toString(36).substring(2, 11)
}

export function exportXState(nodes: Node[], edges: Edge[]): XStateConfig {
  const initialNode = nodes.find(n => n.type === 'initial')
  const initialState = initialNode 
    ? edges.find(e => e.source === initialNode.id)?.target || nodes[0]?.id
    : nodes[0]?.id

  const states: Record<string, XStateStateNode> = {}

  nodes.forEach(node => {
    if (node.type === 'initial') return

    const stateNode: XStateStateNode = {
      id: node.id
    }

    switch (node.type) {
      case 'final':
        stateNode.type = 'final'
        break
      case 'compound':
        stateNode.type = 'compound'
        if (node.data.defaultSubState) {
          stateNode.initial = node.data.defaultSubState
        }
        break
      case 'parallel':
        stateNode.type = 'parallel'
        break
      case 'history':
      case 'deepHistory':
        stateNode.type = 'history'
        stateNode.history = node.type === 'deepHistory' ? 'deep' : 'shallow'
        break
      default:
        stateNode.type = 'atomic'
    }

    if (node.data.entryAction) {
      stateNode.entry = node.data.entryAction
    }
    if (node.data.exitAction) {
      stateNode.exit = node.data.exitAction
    }

    const outgoingEdges = edges.filter(e => e.source === node.id)
    if (outgoingEdges.length > 0) {
      stateNode.on = {}
      outgoingEdges.forEach(edge => {
        const targetNode = nodes.find(n => n.id === edge.target)
        if (!targetNode) return

        if (edge.data.guard || edge.data.action) {
          stateNode.on![edge.data.event] = {
            target: edge.target,
            ...(edge.data.guard && { cond: edge.data.guard }),
            ...(edge.data.action && { actions: edge.data.action })
          }
        } else {
          stateNode.on![edge.data.event] = edge.target
        }
      })
    }

    states[node.data.name || node.id] = stateNode
  })

  return {
    id: 'fsm',
    initial: initialState || Object.keys(states)[0],
    states
  }
}

export function importXState(config: XStateConfig): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = []
  const edges: Edge[] = []
  let position = { x: 100, y: 100 }

  const createNode = (name: string, type: NodeType, stateNode: XStateStateNode): Node => {
    const node: Node = {
      id: generateId(),
      type,
      position: { ...position },
      size: type === 'initial' || type === 'final' ? { width: 40, height: 40 } : { width: 140, height: 60 },
      data: {
        name,
        entryAction: stateNode.entry as string,
        exitAction: stateNode.exit as string,
        isInitial: false,
        isFinal: type === 'final',
        historyType: stateNode.history as 'shallow' | 'deep' | undefined
      }
    }
    position.x += 200
    if (position.x > 800) {
      position.x = 100
      position.y += 120
    }
    return node
  }

  const initialNode: Node = {
    id: generateId(),
    type: 'initial',
    position: { x: 50, y: 130 },
    size: { width: 40, height: 40 },
    data: { name: 'Initial', isInitial: true }
  }
  nodes.push(initialNode)

  const nodeMap = new Map<string, Node>()

  Object.entries(config.states).forEach(([name, stateNode]) => {
    let nodeType: NodeType = 'state'
    switch (stateNode.type) {
      case 'final':
        nodeType = 'final'
        break
      case 'compound':
        nodeType = 'compound'
        break
      case 'parallel':
        nodeType = 'parallel'
        break
      case 'history':
        nodeType = stateNode.history === 'deep' ? 'deepHistory' : 'history'
        break
    }

    const node = createNode(name, nodeType, stateNode)
    nodes.push(node)
    nodeMap.set(name, node)

    if (name === config.initial) {
      edges.push({
        id: generateId(),
        source: initialNode.id,
        target: node.id,
        data: { event: '' }
      })
    }
  })

  Object.entries(config.states).forEach(([name, stateNode]) => {
    const sourceNode = nodeMap.get(name)
    if (!sourceNode || !stateNode.on) return

    Object.entries(stateNode.on).forEach(([event, transition]) => {
      let target: string
      let guard: string | undefined
      let action: string | undefined

      if (typeof transition === 'string') {
        target = transition
      } else {
        target = transition.target
        guard = transition.cond
        action = transition.actions
      }

      const targetNode = nodeMap.get(target)
      if (targetNode) {
        edges.push({
          id: generateId(),
          source: sourceNode.id,
          target: targetNode.id,
          data: {
            event,
            guard,
            action
          }
        })
      }
    })
  })

  return { nodes, edges }
}
