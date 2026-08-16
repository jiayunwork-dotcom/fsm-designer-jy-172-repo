import type { Node, Edge } from '@/types/fsm'

export function autoLayout(nodes: Node[], edges: Edge[]): { nodes: Node[]; edges: Edge[] } {
  if (nodes.length === 0) return { nodes: [], edges: [] }

  const nodeMap = new Map<string, Node>()
  nodes.forEach(n => nodeMap.set(n.id, { ...n }))

  const initialNode = nodes.find(n => n.type === 'initial')
  if (!initialNode) {
    return simpleGridLayout(nodes, edges)
  }

  const layers: string[][] = []
  const visited = new Set<string>()
  const queue: { id: string; layer: number }[] = [{ id: initialNode.id, layer: 0 }]

  while (queue.length > 0) {
    const { id, layer } = queue.shift()!
    if (visited.has(id)) continue
    visited.add(id)

    if (!layers[layer]) layers[layer] = []
    layers[layer].push(id)

    edges
      .filter(e => e.source === id)
      .forEach(e => {
        if (!visited.has(e.target)) {
          queue.push({ id: e.target, layer: layer + 1 })
        }
      })
  }

  nodes.forEach(n => {
    if (!visited.has(n.id)) {
      if (!layers[layers.length]) layers[layers.length] = []
      layers[layers.length - 1].push(n.id)
    }
  })

  const layerWidth = 200
  const nodeHeight = 80
  const startX = 100
  const startY = 100

  layers.forEach((layer, layerIdx) => {
    const totalHeight = layer.length * nodeHeight
    const startYForLayer = startY + (layerIdx * 0)

    layer.forEach((nodeId, nodeIdx) => {
      const node = nodeMap.get(nodeId)
      if (node) {
        node.position = {
          x: startX + layerIdx * layerWidth,
          y: startYForLayer + nodeIdx * nodeHeight
        }
      }
    })
  })

  return {
    nodes: Array.from(nodeMap.values()),
    edges: edges.map(e => ({ ...e }))
  }
}

function simpleGridLayout(nodes: Node[], edges: Edge[]): { nodes: Node[]; edges: Edge[] } {
  const cols = Math.ceil(Math.sqrt(nodes.length))
  const spacingX = 200
  const spacingY = 100
  const startX = 100
  const startY = 100

  const newNodes = nodes.map((node, idx) => {
    const col = idx % cols
    const row = Math.floor(idx / cols)
    return {
      ...node,
      position: {
        x: startX + col * spacingX,
        y: startY + row * spacingY
      }
    }
  })

  return {
    nodes: newNodes,
    edges: edges.map(e => ({ ...e }))
  }
}
