export type NodeType = 'state' | 'initial' | 'final' | 'choice' | 'join' | 'fork' | 'history' | 'deepHistory' | 'compound' | 'parallel'

export interface Position {
  x: number
  y: number
}

export interface Size {
  width: number
  height: number
}

export interface NodeData {
  name: string
  entryAction?: string
  exitAction?: string
  isInitial?: boolean
  isFinal?: boolean
  historyType?: 'shallow' | 'deep'
  defaultSubState?: string
  regions?: Region[]
  subStates?: string[]
  parentId?: string
}

export interface Region {
  id: string
  name: string
  initial: string
  states: string[]
}

export interface Node {
  id: string
  type: NodeType
  position: Position
  size: Size
  data: NodeData
  parentId?: string
  regionId?: string
}

export interface Edge {
  id: string
  source: string
  target: string
  sourceHandle?: string
  targetHandle?: string
  data: {
    event: string
    guard?: string
    action?: string
  }
}

export interface ValidationIssue {
  id: string
  level: 'error' | 'warning' | 'info'
  type: string
  message: string
  nodeIds?: string[]
  edgeIds?: string[]
}

export interface StateMachineContent {
  nodes: Node[]
  edges: Edge[]
  metadata: {
    name?: string
    description?: string
    createdAt?: string
    updatedAt?: string
    version?: string
  }
}

export interface StateMachine {
  id: string
  user_id: string
  folder_id?: string
  name: string
  description?: string
  content: StateMachineContent
  thumbnail?: string
  is_public: boolean
  created_at: string
  updated_at: string
  permission?: string
}

export interface UserInfo {
  id: string
  username: string
  email: string
}

export interface AuthResponse {
  token: string
  expires_at: string
  user: UserInfo
}

export interface SimulationState {
  isActive: boolean
  currentStates: string[]
  history: SimulationStep[]
  variables: Record<string, any>
}

export interface SimulationStep {
  id: string
  timestamp: number
  fromStates: string[]
  toStates: string[]
  event: string
  guardResult?: boolean
  action?: string
}

export interface Collaborator {
  user_id: string
  username: string
  color: string
}

export interface CursorPosition {
  x: number
  y: number
  user_id: string
  username: string
  color: string
}

export interface SelectionInfo {
  node_id?: string
  edge_id?: string
  user_id: string
  username: string
  color: string
}

export interface Operation {
  op_id: string
  op_type: string
  user_id: string
  username: string
  timestamp: number
  data: any
}
