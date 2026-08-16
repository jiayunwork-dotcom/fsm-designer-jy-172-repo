import type { Node, Edge, ValidationIssue } from '@/types/fsm'

export function validateStateMachine(nodes: Node[], edges: Edge[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  
  issues.push(...checkReachability(nodes, edges))
  issues.push(...checkDeadlocks(nodes, edges))
  issues.push(...checkTransitionCompleteness(nodes, edges))
  issues.push(...checkCyclicDependencies(nodes, edges))
  issues.push(...checkParallelSync(nodes, edges))
  
  return issues
}

function checkReachability(nodes: Node[], edges: Edge[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const initialNodes = nodes.filter(n => n.type === 'initial' || n.data.isInitial)
  
  if (initialNodes.length === 0) {
    issues.push({
      id: 'no-initial',
      level: 'error',
      type: 'reachability',
      message: '状态机没有初始状态'
    })
    return issues
  }

  const reachable = new Set<string>()
  const queue: string[] = initialNodes.map(n => n.id)
  
  while (queue.length > 0) {
    const current = queue.shift()!
    if (reachable.has(current)) continue
    reachable.add(current)
    
    edges
      .filter(e => e.source === current)
      .forEach(e => {
        if (!reachable.has(e.target)) {
          queue.push(e.target)
        }
      })
  }

  const unreachable = nodes.filter(n => !reachable.has(n.id) && n.type !== 'initial')
  if (unreachable.length > 0) {
    issues.push({
      id: 'unreachable-states',
      level: 'warning',
      type: 'reachability',
      message: `发现 ${unreachable.length} 个不可达状态`,
      nodeIds: unreachable.map(n => n.id)
    })
  }

  return issues
}

function checkDeadlocks(nodes: Node[], edges: Edge[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  
  const deadStates = nodes.filter(n => {
    if (n.type === 'final' || n.data.isFinal) return false
    const outgoingEdges = edges.filter(e => e.source === n.id)
    return outgoingEdges.length === 0
  })

  if (deadStates.length > 0) {
    issues.push({
      id: 'dead-states',
      level: 'warning',
      type: 'deadlock',
      message: `发现 ${deadStates.length} 个可能的死锁状态（无出射转换且非终止状态）`,
      nodeIds: deadStates.map(n => n.id)
    })
  }

  return issues
}

function checkTransitionCompleteness(nodes: Node[], edges: Edge[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  
  nodes.forEach(node => {
    const outgoingEdges = edges.filter(e => e.source === node.id)
    const eventGroups = new Map<string, Edge[]>()
    
    outgoingEdges.forEach(e => {
      const event = e.data.event
      if (!eventGroups.has(event)) {
        eventGroups.set(event, [])
      }
      eventGroups.get(event)!.push(e)
    })

    eventGroups.forEach((eventEdges, event) => {
      const guardedEdges = eventEdges.filter(e => e.data.guard && e.data.guard.trim())
      const unguardedEdges = eventEdges.filter(e => !e.data.guard || !e.data.guard.trim())
      
      if (guardedEdges.length > 1 && unguardedEdges.length === 0) {
        issues.push({
          id: `incomplete-guards-${node.id}-${event}`,
          level: 'warning',
          type: 'completeness',
          message: `状态 "${node.data.name}" 对事件 "${event}" 的守卫条件可能不完整，存在事件值落空的风险`,
          nodeIds: [node.id],
          edgeIds: eventEdges.map(e => e.id)
        })
      }

      if (unguardedEdges.length > 1) {
        issues.push({
          id: `multiple-unguarded-${node.id}-${event}`,
          level: 'error',
          type: 'completeness',
          message: `状态 "${node.data.name}" 对事件 "${event}" 存在多条无守卫的转换`,
          nodeIds: [node.id],
          edgeIds: eventEdges.map(e => e.id)
        })
      }
    })
  })

  return issues
}

function checkCyclicDependencies(nodes: Node[], edges: Edge[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const visited = new Set<string>()
  const recursionStack = new Set<string>()

  function dfs(nodeId: string, path: string[]): boolean {
    visited.add(nodeId)
    recursionStack.add(nodeId)
    path.push(nodeId)

    const outgoing = edges.filter(e => e.source === nodeId)
    for (const edge of outgoing) {
      if (!visited.has(edge.target)) {
        if (dfs(edge.target, path)) {
          return true
        }
      } else if (recursionStack.has(edge.target)) {
        const cycleStart = path.indexOf(edge.target)
        const cycle = path.slice(cycleStart)
        issues.push({
          id: `cycle-${cycle.join('-')}`,
          level: 'info',
          type: 'cyclic',
          message: `检测到循环依赖: ${cycle.map(id => nodes.find(n => n.id === id)?.data.name || id).join(' → ')}`,
          nodeIds: cycle
        })
      }
    }

    recursionStack.delete(nodeId)
    path.pop()
    return false
  }

  nodes.forEach(node => {
    if (!visited.has(node.id)) {
      dfs(node.id, [])
    }
  })

  return issues
}

function checkParallelSync(nodes: Node[], edges: Edge[]): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  
  const parallelNodes = nodes.filter(n => n.type === 'parallel' || n.data.regions && n.data.regions.length > 1)
  
  parallelNodes.forEach(parallelNode => {
    if (!parallelNode.data.regions) return
    
    const regions = parallelNode.data.regions
    const regionStates = new Map<string, Set<string>>()
    
    regions.forEach(region => {
      regionStates.set(region.id, new Set(region.states))
    })

    const joinNodes = nodes.filter(n => n.type === 'join')
    joinNodes.forEach(joinNode => {
      const incomingEdges = edges.filter(e => e.target === joinNode.id)
      const sourceRegions = new Set<string>()
      
      incomingEdges.forEach(edge => {
        const sourceNode = nodes.find(n => n.id === edge.source)
        if (sourceNode) {
          for (const [regionId, states] of regionStates) {
            if (states.has(sourceNode.id)) {
              sourceRegions.add(regionId)
              break
            }
          }
        }
      })

      if (sourceRegions.size < regions.length) {
        issues.push({
          id: `sync-point-${joinNode.id}`,
          level: 'warning',
          type: 'parallel-sync',
          message: `同步点 "${joinNode.data.name || 'Join'}" 可能无法同步所有并行区域（仅${sourceRegions.size}/${regions.length}个区域可达）`,
          nodeIds: [parallelNode.id, joinNode.id]
        })
      }
    })
  })

  return issues
}
