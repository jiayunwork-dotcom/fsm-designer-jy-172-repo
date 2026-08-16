import type { Node, Edge, StateMachineContent } from '@/types/fsm'

export interface GeneratedCode {
  typescript: string
  python: string
  go: string
  tests: {
    typescript: string
    python: string
    go: string
  }
}

export function generateCode(content: StateMachineContent, name: string): GeneratedCode {
  const className = name.replace(/[^a-zA-Z0-9]/g, '').replace(/^[a-z]/, c => c.toUpperCase())
  
  return {
    typescript: generateTypeScript(content, className),
    python: generatePython(content, className),
    go: generateGo(content, className),
    tests: {
      typescript: generateTypeScriptTests(content, className),
      python: generatePythonTests(content, className),
      go: generateGoTests(content, className)
    }
  }
}

function generateTypeScript(content: StateMachineContent, className: string): string {
  const { nodes, edges } = content
  const stateNames = nodes.map(n => `'${n.data.name || n.id}'`).join(' | ')
  const eventNames = [...new Set(edges.map(e => e.data.event))].map(e => `'${e}'`).join(' | ')

  const stateEnum = nodes.map(n => `${toConstName(n.data.name || n.id)} = '${n.data.name || n.id}'`).join(',\n  ')
  const eventEnum = [...new Set(edges.map(e => e.data.event))].map(e => `${toConstName(e)} = '${e}'`).join(',\n  ')

  const transitions = generateTSTransitions(nodes, edges)
  const guards = generateTSGuards(edges)
  const actions = generateTSActions(edges, nodes)

  return `export enum State {
  ${stateEnum}
}

export enum Event {
  ${eventEnum}
}

export interface StateMachineContext {
  ${generateContextType(nodes, edges)}
}

export class ${className}StateMachine {
  private currentState: State
  private context: StateMachineContext

  constructor(initialContext: Partial<StateMachineContext> = {}) {
    this.currentState = ${findInitialState(nodes, edges)}
    this.context = {
      ${generateDefaultContext(nodes, edges)}
      ...initialContext
    }
  }

  getCurrentState(): State {
    return this.currentState
  }

  getContext(): StateMachineContext {
    return { ...this.context }
  }

  async send(event: Event, eventData?: any): Promise<State> {
    const transition = this.findTransition(this.currentState, event)
    if (!transition) {
      return this.currentState
    }

    const guardResult = await this.evaluateGuard(transition.guard, eventData)
    if (!guardResult) {
      return this.currentState
    }

    if (transition.action) {
      await this.executeAction(transition.action, eventData)
    }

    const fromState = this.currentState
    await this.exitState(fromState)
    
    this.currentState = transition.target
    
    await this.enterState(this.currentState)
    
    return this.currentState
  }

  private findTransition(from: State, event: Event): Transition | null {
    ${transitions}
  }

  ${guards}

  ${actions}

  private async exitState(state: State): Promise<void> {
    ${generateTSExitActions(nodes)}
  }

  private async enterState(state: State): Promise<void> {
    ${generateTSEntryActions(nodes)}
  }

  isFinal(): boolean {
    return ${generateIsFinalCheck(nodes)}
  }
}

interface Transition {
  target: State
  guard?: string
  action?: string
}
`
}

function generateTSTransitions(nodes: Node[], edges: Edge[]): string {
  const transitionsByState = new Map<string, Edge[]>()
  edges.forEach(e => {
    if (!transitionsByState.has(e.source)) {
      transitionsByState.set(e.source, [])
    }
    transitionsByState.get(e.source)!.push(e)
  })

  let code = `switch (from) {\n`
  
  nodes.forEach(node => {
    const stateEdges = transitionsByState.get(node.id) || []
    if (stateEdges.length === 0) return
    
    const stateName = toConstName(node.data.name || node.id)
    code += `    case State.${stateName}:\n`
    code += `      switch (event) {\n`
    
    const edgesByEvent = new Map<string, Edge[]>()
    stateEdges.forEach(e => {
      if (!edgesByEvent.has(e.data.event)) {
        edgesByEvent.set(e.data.event, [])
      }
      edgesByEvent.get(e.data.event)!.push(e)
    })

    edgesByEvent.forEach((eventEdges, event) => {
      const eventName = toConstName(event)
      code += `        case Event.${eventName}:\n`
      
      if (eventEdges.length === 1 && !eventEdges[0].data.guard) {
        const target = nodes.find(n => n.id === eventEdges[0].target)
        if (target) {
          code += `          return { target: State.${toConstName(target.data.name || target.id)}${eventEdges[0].data.action ? `, action: '${eventEdges[0].data.action}'` : ''} }\n`
        }
      } else {
        eventEdges.forEach((edge, idx) => {
          const target = nodes.find(n => n.id === edge.target)
          if (!target) return
          
          if (edge.data.guard) {
            const prefix = idx === 0 ? 'if' : 'else if'
            code += `          ${prefix} (await this.guard_${toFuncName(edge.data.guard)}(eventData)) {\n`
            code += `            return { target: State.${toConstName(target.data.name || target.id)}, guard: '${edge.data.guard}'${edge.data.action ? `, action: '${edge.data.action}'` : ''} }\n`
            code += `          }\n`
          } else {
            code += `          return { target: State.${toConstName(target.data.name || target.id)}${edge.data.action ? `, action: '${edge.data.action}'` : ''} }\n`
          }
        })
        code += `          return null\n`
      }
      code += `\n`
    })
    
    code += `        default:\n`
    code += `          return null\n`
    code += `      }\n`
  })
  
  code += `    default:\n`
  code += `      return null\n`
  code += `  }`
  
  return code
}

function generateTSGuards(edges: Edge[]): string {
  const guards = [...new Set(edges.map(e => e.data.guard).filter(Boolean) as string[])]
  
  return guards.map(guard => `
  private async guard_${toFuncName(guard)}(eventData?: any): Promise<boolean> {
    // TODO: Implement guard logic for: ${guard}
    // Example: return this.context.someValue > 0
    return true
  }`).join('\n')
}

function generateTSActions(edges: Edge[], nodes: Node[]): string {
  const edgeActions = [...new Set(edges.map(e => e.data.action).filter(Boolean) as string[])]
  const nodeActions: string[] = []
  
  nodes.forEach(n => {
    if (n.data.entryAction) nodeActions.push(n.data.entryAction)
    if (n.data.exitAction) nodeActions.push(n.data.exitAction)
  })
  
  const allActions = [...new Set([...edgeActions, ...nodeActions])]
  
  return allActions.map(action => `
  private async action_${toFuncName(action)}(eventData?: any): Promise<void> {
    // TODO: Implement action: ${action}
    // Example: this.context.counter++
  }`).join('\n')
}

function generateTSEntryActions(nodes: Node[]): string {
  const entryNodes = nodes.filter(n => n.data.entryAction)
  if (entryNodes.length === 0) return '// No entry actions defined'
  
  let code = 'switch (state) {\n'
  entryNodes.forEach(node => {
    code += `    case State.${toConstName(node.data.name || node.id)}:\n`
    code += `      await this.action_${toFuncName(node.data.entryAction!)}()\n`
    code += `      break\n`
  })
  code += '  }'
  return code
}

function generateTSExitActions(nodes: Node[]): string {
  const exitNodes = nodes.filter(n => n.data.exitAction)
  if (exitNodes.length === 0) return '// No exit actions defined'
  
  let code = 'switch (state) {\n'
  exitNodes.forEach(node => {
    code += `    case State.${toConstName(node.data.name || node.id)}:\n`
    code += `      await this.action_${toFuncName(node.data.exitAction!)}()\n`
    code += `      break\n`
  })
  code += '  }'
  return code
}

function generateIsFinalCheck(nodes: Node[]): string {
  const finalNodes = nodes.filter(n => n.type === 'final' || n.data.isFinal)
  if (finalNodes.length === 0) return 'false'
  
  return finalNodes.map(n => `this.currentState === State.${toConstName(n.data.name || n.id)}`).join(' || ')
}

function findInitialState(nodes: Node[], edges: Edge[]): string {
  const initial = nodes.find(n => n.type === 'initial' || n.data.isInitial)
  if (!initial) return 'State.IDLE'

  const outgoingEdges = edges.filter(e => e.source === initial.id)
  const firstEdge = outgoingEdges[0]
  if (firstEdge) {
    const target = nodes.find(n => n.id === firstEdge.target)
    if (target) {
      return `State.${toConstName(target.data.name || target.id)}`
    }
  }
  
  return `State.${toConstName(initial.data.name || initial.id)}`
}

function generatePython(content: StateMachineContent, className: string): string {
  const { nodes, edges } = content
  
  const states = nodes.map(n => `    ${toConstName(n.data.name || n.id)} = "${n.data.name || n.id}"`).join('\n')
  const events = [...new Set(edges.map(e => e.data.event))].map(e => `    ${toConstName(e)} = "${e}"`).join('\n')
  
  return `from enum import Enum
from typing import Any, Optional, Dict
from dataclasses import dataclass, field


class State(str, Enum):
${states}


class Event(str, Enum):
${events}


@dataclass
class StateMachineContext:
    ${generatePythonContext(nodes, edges)}


class ${className}StateMachine:
    def __init__(self, initial_context: Optional[Dict[str, Any]] = None):
        self.current_state: State = ${findInitialStatePython(nodes)}
        self.context = StateMachineContext(
            ${generatePythonDefaultContext(nodes, edges)}
            **(initial_context or {})
        )

    def get_current_state(self) -> State:
        return self.current_state

    def get_context(self) -> StateMachineContext:
        from dataclasses import asdict
        return asdict(self.context)

    async def send(self, event: Event, event_data: Any = None) -> State:
        transition = self._find_transition(self.current_state, event)
        if not transition:
            return self.current_state

        guard_result = await self._evaluate_guard(transition.get("guard"), event_data)
        if not guard_result:
            return self.current_state

        if transition.get("action"):
            await self._execute_action(transition["action"], event_data)

        from_state = self.current_state
        await self._exit_state(from_state)

        self.current_state = transition["target"]

        await self._enter_state(self.current_state)

        return self.current_state

    def _find_transition(self, from_state: State, event: Event) -> Optional[Dict]:
        ${generatePythonTransitions(nodes, edges)}

    ${generatePythonGuards(edges)}

    ${generatePythonActions(edges, nodes)}

    async def _exit_state(self, state: State) -> None:
        ${generatePythonExitActions(nodes)}

    async def _enter_state(self, state: State) -> None:
        ${generatePythonEntryActions(nodes)}

    def is_final(self) -> bool:
        return ${generatePythonIsFinalCheck(nodes)}
`
}

function generatePythonTransitions(nodes: Node[], edges: Edge[]): string {
  const transitionsByState = new Map<string, Edge[]>()
  edges.forEach(e => {
    if (!transitionsByState.has(e.source)) {
      transitionsByState.set(e.source, [])
    }
    transitionsByState.get(e.source)!.push(e)
  })

  let code = `if from_state == State.${toConstName(nodes[0]?.data.name || nodes[0]?.id)}:
        pass
    `
  
  return `return None  # TODO: Implement transitions`
}

function generatePythonGuards(edges: Edge[]): string {
  const guards = [...new Set(edges.map(e => e.data.guard).filter(Boolean) as string[])]
  
  return guards.map(guard => `
    async def _guard_${toFuncName(guard)}(self, event_data: Any = None) -> bool:
        """Guard: ${guard}"""
        # TODO: Implement guard logic
        return True
`).join('\n')
}

function generatePythonActions(edges: Edge[], nodes: Node[]): string {
  const edgeActions = [...new Set(edges.map(e => e.data.action).filter(Boolean) as string[])]
  const nodeActions: string[] = []
  
  nodes.forEach(n => {
    if (n.data.entryAction) nodeActions.push(n.data.entryAction)
    if (n.data.exitAction) nodeActions.push(n.data.exitAction)
  })
  
  const allActions = [...new Set([...edgeActions, ...nodeActions])]
  
  return allActions.map(action => `
    async def _action_${toFuncName(action)}(self, event_data: Any = None) -> None:
        """Action: ${action}"""
        # TODO: Implement action
        pass
`).join('\n')
}

function generatePythonEntryActions(nodes: Node[]): string {
  const entryNodes = nodes.filter(n => n.data.entryAction)
  if (entryNodes.length === 0) return 'pass  # No entry actions defined'
  
  let code = `if False:
            pass`
  return code
}

function generatePythonExitActions(nodes: Node[]): string {
  const exitNodes = nodes.filter(n => n.data.exitAction)
  if (exitNodes.length === 0) return 'pass  # No exit actions defined'
  
  return 'pass'
}

function generatePythonIsFinalCheck(nodes: Node[]): string {
  const finalNodes = nodes.filter(n => n.type === 'final' || n.data.isFinal)
  if (finalNodes.length === 0) return 'False'
  
  return finalNodes.map(n => `self.current_state == State.${toConstName(n.data.name || n.id)}`).join(' or ')
}

function findInitialStatePython(nodes: Node[]): string {
  const initial = nodes.find(n => n.type === 'initial' || n.data.isInitial)
  if (!initial) return 'State.IDLE'
  return `State.${toConstName(initial.data.name || initial.id)}`
}

function generateGo(content: StateMachineContent, className: string): string {
  const { nodes, edges } = content
  
  const stateConsts = nodes.map(n => `\t${toGoName(n.data.name || n.id)} State = "${n.data.name || n.id}"`).join('\n')
  const eventConsts = [...new Set(edges.map(e => e.data.event))].map(e => `\t${toGoName(e)} Event = "${e}"`).join('\n')

  return `package fsm

import (
	"context"
	"errors"
)

type State string
type Event string

const (
${stateConsts}
)

const (
${eventConsts}
)

type ${className}Context struct {
	${generateGoContext(nodes, edges)}
}

type ${className}StateMachine struct {
	currentState State
	ctx          ${className}Context
	mu           sync.RWMutex
}

func New${className}StateMachine(initialCtx *${className}Context) *${className}StateMachine {
	ctx := ${className}Context{
		${generateGoDefaultContext(nodes, edges)}
	}
	if initialCtx != nil {
		ctx = *initialCtx
	}
	return &${className}StateMachine{
		currentState: ${findInitialStateGo(nodes)},
		ctx:          ctx,
	}
}

func (sm *${className}StateMachine) CurrentState() State {
	sm.mu.RLock()
	defer sm.mu.RUnlock()
	return sm.currentState
}

func (sm *${className}StateMachine) Context() ${className}Context {
	sm.mu.RLock()
	defer sm.mu.RUnlock()
	return sm.ctx
}

func (sm *${className}StateMachine) Send(ctx context.Context, event Event, eventData interface{}) (State, error) {
	sm.mu.Lock()
	defer sm.mu.Unlock()

	transition, err := sm.findTransition(sm.currentState, event)
	if err != nil {
		return sm.currentState, err
	}
	if transition == nil {
		return sm.currentState, nil
	}

	if transition.Guard != nil {
		ok, err := transition.Guard(ctx, eventData)
		if err != nil {
			return sm.currentState, err
		}
		if !ok {
			return sm.currentState, nil
		}
	}

	if transition.Action != nil {
		if err := transition.Action(ctx, eventData); err != nil {
			return sm.currentState, err
		}
	}

	fromState := sm.currentState
	if err := sm.exitState(ctx, fromState); err != nil {
		return sm.currentState, err
	}

	sm.currentState = transition.Target

	if err := sm.enterState(ctx, sm.currentState); err != nil {
		return sm.currentState, err
	}

	return sm.currentState, nil
}

type transition struct {
	Target State
	Guard  func(context.Context, interface{}) (bool, error)
	Action func(context.Context, interface{}) error
}

func (sm *${className}StateMachine) findTransition(from State, event Event) (*transition, error) {
	${generateGoTransitions(nodes, edges)}
}

${generateGoGuards(edges, className)}

${generateGoActions(edges, nodes, className)}

func (sm *${className}StateMachine) exitState(ctx context.Context, state State) error {
	${generateGoExitActions(nodes, className)}
}

func (sm *${className}StateMachine) enterState(ctx context.Context, state State) error {
	${generateGoEntryActions(nodes, className)}
}

func (sm *${className}StateMachine) IsFinal() bool {
	sm.mu.RLock()
	defer sm.mu.RUnlock()
	return ${generateGoIsFinalCheck(nodes)}
}

var (
	ErrNoTransition = errors.New("no transition found")
)
`
}

function generateGoTransitions(nodes: Node[], edges: Edge[]): string {
  return `return nil, nil  // TODO: Implement transitions`
}

function generateGoGuards(edges: Edge[], className: string): string {
  const guards = [...new Set(edges.map(e => e.data.guard).filter(Boolean) as string[])]
  
  return guards.map(guard => `
func (sm *${className}StateMachine) guard_${toFuncName(guard)}(ctx context.Context, eventData interface{}) (bool, error) {
	// Guard: ${guard}
	// TODO: Implement guard logic
	return true, nil
}
`).join('\n')
}

function generateGoActions(edges: Edge[], nodes: Node[], className: string): string {
  const edgeActions = [...new Set(edges.map(e => e.data.action).filter(Boolean) as string[])]
  const nodeActions: string[] = []
  
  nodes.forEach(n => {
    if (n.data.entryAction) nodeActions.push(n.data.entryAction)
    if (n.data.exitAction) nodeActions.push(n.data.exitAction)
  })
  
  const allActions = [...new Set([...edgeActions, ...nodeActions])]
  
  return allActions.map(action => `
func (sm *${className}StateMachine) action_${toFuncName(action)}(ctx context.Context, eventData interface{}) error {
	// Action: ${action}
	// TODO: Implement action
	return nil
}
`).join('\n')
}

function generateGoEntryActions(nodes: Node[], className: string): string {
  return 'return nil'
}

function generateGoExitActions(nodes: Node[], className: string): string {
  return 'return nil'
}

function generateGoIsFinalCheck(nodes: Node[]): string {
  const finalNodes = nodes.filter(n => n.type === 'final' || n.data.isFinal)
  if (finalNodes.length === 0) return 'false'
  
  return finalNodes.map(n => `sm.currentState == ${toGoName(n.data.name || n.id)}`).join(' || ')
}

function findInitialStateGo(nodes: Node[]): string {
  const initial = nodes.find(n => n.type === 'initial' || n.data.isInitial)
  if (!initial) return 'State("idle")'
  return toGoName(initial.data.name || initial.id)
}

function generateTypeScriptTests(content: StateMachineContent, className: string): string {
  const { nodes, edges } = content
  
  const testCases = edges.map((edge, idx) => {
    const sourceNode = nodes.find(n => n.id === edge.source)
    const targetNode = nodes.find(n => n.id === edge.target)
    if (!sourceNode || !targetNode) return ''
    
    return `
  it('should transition from ${sourceNode.data.name} to ${targetNode.data.name} on ${edge.data.event}', async () => {
    const sm = new ${className}StateMachine()
    // TODO: Set up state to ${sourceNode.data.name}
    // const result = await sm.send(Event.${toConstName(edge.data.event)})
    // expect(result).toBe(State.${toConstName(targetNode.data.name)})
  })`
  }).join('\n')

  return `import { ${className}StateMachine, State, Event } from './${className.toLowerCase()}-state-machine'

describe('${className}StateMachine', () => {
  it('should initialize correctly', () => {
    const sm = new ${className}StateMachine()
    expect(sm.getCurrentState()).toBeDefined()
  })
${testCases}
})
`
}

function generatePythonTests(content: StateMachineContent, className: string): string {
  return `import pytest
from .${className.toLowerCase()}_state_machine import ${className}StateMachine, State, Event


@pytest.mark.asyncio
async def test_initialization():
    sm = ${className}StateMachine()
    assert sm.get_current_state() is not None


@pytest.mark.asyncio
async def test_transitions():
    sm = ${className}StateMachine()
    # TODO: Add transition tests
    pass
`
}

function generateGoTests(content: StateMachineContent, className: string): string {
  return `package fsm

import (
	"context"
	"testing"
)

func TestNew${className}StateMachine(t *testing.T) {
	sm := New${className}StateMachine(nil)
	if sm.CurrentState() == "" {
		t.Error("expected non-empty initial state")
	}
}

func Test${className}StateMachine_Send(t *testing.T) {
	sm := New${className}StateMachine(nil)
	ctx := context.Background()
	
	// TODO: Add transition tests
	_, err := sm.Send(ctx, Event("test"), nil)
	if err != nil {
		t.Logf("Send error: %v", err)
	}
}
`
}

function toConstName(s: string): string {
  return s.replace(/[^a-zA-Z0-9]/g, '_').replace(/^_+/, '').toUpperCase()
}

function toFuncName(s: string): string {
  return s.replace(/[^a-zA-Z0-9]/g, '_').replace(/^_+/, '').toLowerCase()
}

function toGoName(s: string): string {
  return s.replace(/[^a-zA-Z0-9]/g, '_').replace(/(^|_)([a-z])/g, (_, _2, c) => c.toUpperCase())
}

function generateContextType(nodes: Node[], edges: Edge[]): string {
  return `[key: string]: any`
}

function generateDefaultContext(nodes: Node[], edges: Edge[]): string {
  return ''
}

function generatePythonContext(nodes: Node[], edges: Edge[]): string {
  return 'pass'
}

function generatePythonDefaultContext(nodes: Node[], edges: Edge[]): string {
  return ''
}

function generateGoContext(nodes: Node[], edges: Edge[]): string {
  return ''
}

function generateGoDefaultContext(nodes: Node[], edges: Edge[]): string {
  return ''
}
