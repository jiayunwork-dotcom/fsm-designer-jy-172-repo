import type { StateMachineContent } from '@/types/fsm'

export interface FSMTemplate {
  id: string
  name: string
  description: string
  icon: string
  content: StateMachineContent
}

export const fsmTemplates: FSMTemplate[] = [
  {
    id: 'order-lifecycle',
    name: '订单生命周期',
    description: '包含待支付、已支付、发货中、已完成、已取消五个状态的完整订单流程',
    icon: '📦',
    content: {
      nodes: [
        {
          id: 'node-initial',
          type: 'initial',
          position: { x: 50, y: 180 },
          size: { width: 40, height: 40 },
          data: { name: 'Initial', isInitial: true }
        },
        {
          id: 'node-pending',
          type: 'state',
          position: { x: 150, y: 150 },
          size: { width: 140, height: 60 },
          data: { name: '待支付' }
        },
        {
          id: 'node-paid',
          type: 'state',
          position: { x: 350, y: 150 },
          size: { width: 140, height: 60 },
          data: { name: '已支付' }
        },
        {
          id: 'node-shipping',
          type: 'state',
          position: { x: 550, y: 150 },
          size: { width: 140, height: 60 },
          data: { name: '发货中' }
        },
        {
          id: 'node-completed',
          type: 'state',
          position: { x: 750, y: 150 },
          size: { width: 140, height: 60 },
          data: { name: '已完成', isFinal: true }
        },
        {
          id: 'node-cancelled',
          type: 'state',
          position: { x: 350, y: 300 },
          size: { width: 140, height: 60 },
          data: { name: '已取消', isFinal: true }
        }
      ],
      edges: [
        {
          id: 'edge-1',
          source: 'node-initial',
          target: 'node-pending',
          data: { event: 'CREATE' }
        },
        {
          id: 'edge-2',
          source: 'node-pending',
          target: 'node-paid',
          data: { event: 'PAY' }
        },
        {
          id: 'edge-3',
          source: 'node-paid',
          target: 'node-shipping',
          data: { event: 'SHIP' }
        },
        {
          id: 'edge-4',
          source: 'node-shipping',
          target: 'node-completed',
          data: { event: 'DELIVER' }
        },
        {
          id: 'edge-5',
          source: 'node-pending',
          target: 'node-cancelled',
          data: { event: 'CANCEL' }
        },
        {
          id: 'edge-6',
          source: 'node-paid',
          target: 'node-cancelled',
          data: { event: 'REFUND' }
        }
      ],
      metadata: {}
    }
  },
  {
    id: 'traffic-light',
    name: '交通灯控制',
    description: '红、黄、绿三个状态循环切换，带有定时器事件的经典状态机示例',
    icon: '🚦',
    content: {
      nodes: [
        {
          id: 'node-initial',
          type: 'initial',
          position: { x: 50, y: 180 },
          size: { width: 40, height: 40 },
          data: { name: 'Initial', isInitial: true }
        },
        {
          id: 'node-red',
          type: 'state',
          position: { x: 150, y: 150 },
          size: { width: 140, height: 60 },
          data: { name: '红灯', entryAction: 'startTimer(30000)' }
        },
        {
          id: 'node-green',
          type: 'state',
          position: { x: 350, y: 150 },
          size: { width: 140, height: 60 },
          data: { name: '绿灯', entryAction: 'startTimer(30000)' }
        },
        {
          id: 'node-yellow',
          type: 'state',
          position: { x: 550, y: 150 },
          size: { width: 140, height: 60 },
          data: { name: '黄灯', entryAction: 'startTimer(3000)' }
        }
      ],
      edges: [
        {
          id: 'edge-1',
          source: 'node-initial',
          target: 'node-red',
          data: { event: 'START' }
        },
        {
          id: 'edge-2',
          source: 'node-red',
          target: 'node-green',
          data: { event: 'TIMER' }
        },
        {
          id: 'edge-3',
          source: 'node-green',
          target: 'node-yellow',
          data: { event: 'TIMER' }
        },
        {
          id: 'edge-4',
          source: 'node-yellow',
          target: 'node-red',
          data: { event: 'TIMER' }
        }
      ],
      metadata: {}
    }
  },
  {
    id: 'approval-workflow',
    name: '审批流程',
    description: '支持多级审批的层次状态机，包含草稿、待审批、审批中、已通过、已驳回状态',
    icon: '📝',
    content: {
      nodes: [
        {
          id: 'node-initial',
          type: 'initial',
          position: { x: 50, y: 180 },
          size: { width: 40, height: 40 },
          data: { name: 'Initial', isInitial: true }
        },
        {
          id: 'node-draft',
          type: 'state',
          position: { x: 150, y: 150 },
          size: { width: 140, height: 60 },
          data: { name: '草稿' }
        },
        {
          id: 'node-pending',
          type: 'state',
          position: { x: 350, y: 150 },
          size: { width: 140, height: 60 },
          data: { name: '待审批' }
        },
        {
          id: 'node-approving',
          type: 'compound',
          position: { x: 550, y: 100 },
          size: { width: 400, height: 200 },
          data: {
            name: '审批中',
            defaultSubState: 'node-level1',
            subStates: ['node-level1', 'node-level2']
          }
        },
        {
          id: 'node-level1',
          type: 'state',
          position: { x: 600, y: 150 },
          size: { width: 140, height: 60 },
          data: { name: '一级审批', parentId: 'node-approving' },
          parentId: 'node-approving'
        },
        {
          id: 'node-level2',
          type: 'state',
          position: { x: 800, y: 150 },
          size: { width: 140, height: 60 },
          data: { name: '二级审批', parentId: 'node-approving' },
          parentId: 'node-approving'
        },
        {
          id: 'node-approved',
          type: 'state',
          position: { x: 1000, y: 150 },
          size: { width: 140, height: 60 },
          data: { name: '已通过', isFinal: true }
        },
        {
          id: 'node-rejected',
          type: 'state',
          position: { x: 550, y: 350 },
          size: { width: 140, height: 60 },
          data: { name: '已驳回', isFinal: true }
        }
      ],
      edges: [
        {
          id: 'edge-1',
          source: 'node-initial',
          target: 'node-draft',
          data: { event: 'CREATE' }
        },
        {
          id: 'edge-2',
          source: 'node-draft',
          target: 'node-pending',
          data: { event: 'SUBMIT' }
        },
        {
          id: 'edge-3',
          source: 'node-pending',
          target: 'node-approving',
          data: { event: 'START_APPROVAL' }
        },
        {
          id: 'edge-4',
          source: 'node-level1',
          target: 'node-level2',
          data: { event: 'APPROVE' }
        },
        {
          id: 'edge-5',
          source: 'node-level2',
          target: 'node-approved',
          data: { event: 'APPROVE' }
        },
        {
          id: 'edge-6',
          source: 'node-level1',
          target: 'node-rejected',
          data: { event: 'REJECT' }
        },
        {
          id: 'edge-7',
          source: 'node-level2',
          target: 'node-rejected',
          data: { event: 'REJECT' }
        },
        {
          id: 'edge-8',
          source: 'node-rejected',
          target: 'node-draft',
          data: { event: 'RESUBMIT' }
        }
      ],
      metadata: {}
    }
  }
]

export const blankTemplate: FSMTemplate = {
  id: 'blank',
  name: '空白状态机',
  description: '从零开始创建一个新的状态机',
  icon: '➕',
  content: {
    nodes: [],
    edges: [],
    metadata: {}
  }
}
