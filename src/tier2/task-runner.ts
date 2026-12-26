import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  ProtocolCapabilityError,
  SerializationError,
  TaskCancelledError,
  serializeWireError,
} from '../core/errors.js'
import type { WireError } from '../core/types.js'
import type { InlineStep, InlineWorkflowArgs, InlineWorkflowResult, TaskContext, TaskDefinition } from '../tasks.js'
import { assertCloneablePayload } from './launch-spec.js'
import type { MainRequestPayload, TaskRunPayload } from './protocol.js'

export interface WorkerTaskPortSink {
  sendProgress(taskId: string, progress: unknown): void
  sendResult(taskId: string, value: unknown): void
  sendError(taskId: string, error: WireError): void
  sendCancelled(taskId: string, reason?: string): void
  sendCancelAck(taskId: string): void
  sendMainRequest(payload: MainRequestPayload): void
}

interface PendingMainCall {
  resolve(value: unknown): void
  reject(err: Error): void
  timer: NodeJS.Timeout
}

interface ActiveTask {
  readonly taskId: string
  readonly controller: AbortController
  readonly allowMainMethods: ReadonlySet<string>
  progressCredits: number
  settled: boolean
}

function isWithinTrustedRoots(filePath: string, trustedRoots: readonly string[]): boolean {
  const norm = (p: string) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p))
  const target = norm(filePath)
  return trustedRoots.some((root) => {
    const r = norm(root)
    const pref = r.endsWith(path.sep) ? r : r + path.sep
    return target === r || target.startsWith(pref)
  })
}

/**
 * Validates every `InlineStep` upfront before any step executes (`P10`).
 */
export function validateInlineSteps(args: unknown): readonly InlineStep[] {
  if (typeof args !== 'object' || args === null || !Array.isArray((args as InlineWorkflowArgs).steps)) {
    throw new SerializationError('workflowInterpreterV1 requires { steps: InlineStep[] }')
  }
  const steps = (args as InlineWorkflowArgs).steps
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i] as Record<string, unknown> | null
    if (!step || typeof step !== 'object') {
      throw new SerializationError(`Invalid InlineStep at index ${i}`)
    }
    if (step.op === 'goto') {
      if (typeof step.x !== 'number' || typeof step.y !== 'number' || typeof step.z !== 'number') {
        throw new SerializationError(`goto step ${i} requires numeric x, y, z`)
      }
    } else if (step.op === 'dig') {
      if (typeof step.x !== 'number' || typeof step.y !== 'number' || typeof step.z !== 'number') {
        throw new SerializationError(`dig step ${i} requires numeric x, y, z`)
      }
    } else if (step.op === 'wait') {
      if (typeof step.ms !== 'number' || !Number.isFinite(step.ms) || step.ms < 0) {
        throw new SerializationError(`wait step ${i} requires non-negative finite ms`)
      }
    } else {
      throw new SerializationError(`Unknown InlineStep op '${String(step.op)}' at index ${i}`)
    }
  }
  return steps
}

/**
 * Built-in safe `workflowInterpreterV1` DSL (`research/05 §5.4`).
 * Constructs goals locally inside the Worker; checks cancellation between steps.
 */
export async function runWorkflowInterpreterV1(
  ctx: TaskContext<{ stepIndex: number; op: string }>,
  args: InlineWorkflowArgs,
  signal: AbortSignal,
): Promise<InlineWorkflowResult> {
  const steps = validateInlineSteps(args)
  let completed = 0
  const bot = ctx.bot as {
    pathfinder?: { goto?(goal: unknown): Promise<void>; stop?(): void }
    blockAt?(pos: unknown): unknown
    dig?(block: unknown): Promise<void>
    clearControlStates?(): void
  }

  const onAbort = () => {
    try {
      bot?.pathfinder?.stop?.()
      bot?.clearControlStates?.()
    } catch {
      // ignore cleanup errors on cancel
    }
  }
  signal.addEventListener('abort', onAbort, { once: true })

  try {
    for (let i = 0; i < steps.length; i++) {
      signal.throwIfAborted()
      const step = steps[i]!
      ctx.reportProgress({ stepIndex: i, op: step.op })

      if (step.op === 'wait') {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => {
            signal.removeEventListener('abort', onCancel)
            resolve()
          }, step.ms)
          const onCancel = () => {
            clearTimeout(timer)
            reject(new TaskCancelledError('Workflow wait cancelled'))
          }
          if (signal.aborted) {
            onCancel()
            return
          }
          signal.addEventListener('abort', onCancel, { once: true })
        })
      } else if (step.op === 'goto') {
        if (!bot?.pathfinder?.goto) {
          throw new ProtocolCapabilityError('workflowInterpreterV1 goto requires mineflayer-pathfinder loaded')
        }
        const pfMod = (await import('mineflayer-pathfinder')) as {
          goals?: { GoalNear?: new (x: number, y: number, z: number, range: number) => unknown }
          default?: { goals?: { GoalNear?: new (x: number, y: number, z: number, range: number) => unknown } }
        }
        const GoalNear = pfMod.goals?.GoalNear ?? pfMod.default?.goals?.GoalNear
        if (!GoalNear) {
          throw new ProtocolCapabilityError('mineflayer-pathfinder GoalNear constructor unavailable')
        }
        await bot.pathfinder.goto(new GoalNear(step.x, step.y, step.z, step.range ?? 1))
      } else if (step.op === 'dig') {
        if (!bot?.blockAt || !bot?.dig) {
          throw new ProtocolCapabilityError('workflowInterpreterV1 dig requires Mineflayer blockAt/dig')
        }
        const vec3Mod = (await import('vec3')) as unknown as {
          default?: ((x: number, y: number, z: number) => unknown) | { Vec3?: new (x: number, y: number, z: number) => unknown }
          Vec3?: new (x: number, y: number, z: number) => unknown
        }
        const Vec3Ctor = vec3Mod.Vec3 ?? (typeof vec3Mod.default === 'object' ? vec3Mod.default?.Vec3 : undefined)
        const pos =
          typeof vec3Mod.default === 'function'
            ? vec3Mod.default(step.x, step.y, step.z)
            : Vec3Ctor
              ? new Vec3Ctor(step.x, step.y, step.z)
              : { x: step.x, y: step.y, z: step.z }
        const block = bot.blockAt(pos)
        if (block) {
          await bot.dig(block)
        }
      }

      completed++
    }
    return { completedSteps: completed }
  } finally {
    signal.removeEventListener('abort', onAbort)
  }
}

/**
 * Executes typed `TaskDefinition` modules and `workflowInterpreterV1` inside the Tier 2 Worker (`P10`).
 * Drives worker-local `AbortController` exclusively from parent `TASK_CANCEL` envelopes.
 */
export class WorkerTaskRunner {
  private readonly bot: unknown
  private readonly trustedRoots: readonly string[]
  private readonly sink: WorkerTaskPortSink
  private readonly mainCallTimeoutMs: number

  private readonly activeTasks = new Map<string, ActiveTask>()
  private readonly pendingMainCalls = new Map<string, PendingMainCall>()
  private callCounter = 0

  constructor(opts: {
    readonly bot: unknown
    readonly trustedRoots: readonly string[]
    readonly sink: WorkerTaskPortSink
    readonly mainCallTimeoutMs?: number
  }) {
    this.bot = opts.bot
    this.trustedRoots = opts.trustedRoots
    this.sink = opts.sink
    this.mainCallTimeoutMs = opts.mainCallTimeoutMs ?? 15000
  }

  async startTask(payload: TaskRunPayload): Promise<void> {
    const controller = new AbortController()
    const task: ActiveTask = {
      taskId: payload.taskId,
      controller,
      allowMainMethods: new Set(payload.allowMainMethods),
      progressCredits: Math.max(1, payload.progressCreditWindow || 32),
      settled: false,
    }
    this.activeTasks.set(payload.taskId, task)

    const ctx: TaskContext = {
      bot: this.bot,
      taskId: payload.taskId,
      signal: controller.signal,
      reportProgress: (progress: unknown) => {
        if (task.settled || controller.signal.aborted) return
        if (task.progressCredits <= 0) return // Bounded progress credit backpressure
        assertCloneablePayload(progress, 'taskProgress')
        task.progressCredits--
        this.sink.sendProgress(payload.taskId, progress)
      },
      callMain: (method: string, ...args: unknown[]) => {
        if (controller.signal.aborted) {
          return Promise.reject(new TaskCancelledError('Task cancelled before callMain'))
        }
        if (!task.allowMainMethods.has(method)) {
          return Promise.reject(
            new ProtocolCapabilityError(`Main RPC method '${method}' is not in allowlist`),
          )
        }
        assertCloneablePayload(args, `callMain(${method})`)
        const callId = `mc-${++this.callCounter}`
        return new Promise<unknown>((resolve, reject) => {
          const onAbort = () => {
            const p = this.pendingMainCalls.get(callId)
            if (p) {
              clearTimeout(p.timer)
              this.pendingMainCalls.delete(callId)
            }
            reject(new TaskCancelledError(`callMain(${method}) aborted by task cancellation`))
          }
          const timer = setTimeout(() => {
            controller.signal.removeEventListener('abort', onAbort)
            this.pendingMainCalls.delete(callId)
            reject(new Error(`callMain(${method}) timed out after ${this.mainCallTimeoutMs}ms`))
          }, this.mainCallTimeoutMs)
          controller.signal.addEventListener('abort', onAbort, { once: true })
          this.pendingMainCalls.set(callId, {
            resolve: (v) => {
              controller.signal.removeEventListener('abort', onAbort)
              clearTimeout(timer)
              resolve(v)
            },
            reject: (e) => {
              controller.signal.removeEventListener('abort', onAbort)
              clearTimeout(timer)
              reject(e)
            },
            timer,
          })
          this.sink.sendMainRequest({
            callId,
            taskId: payload.taskId,
            method,
            args,
          })
        }) as Promise<never>
      },
    }

    try {
      let result: unknown
      if (payload.ref.kind === 'builtin-workflow') {
        validateInlineSteps(payload.args)
        result = await runWorkflowInterpreterV1(
          ctx as TaskContext<{ stepIndex: number; op: string }>,
          payload.args as InlineWorkflowArgs,
          controller.signal,
        )
      } else {
        const def = await this.loadTrustedTask(payload.ref)
        result = await def.run(ctx, payload.args, controller.signal)
      }

      if (task.settled) return
      if (controller.signal.aborted) {
        task.settled = true
        this.sink.sendCancelled(payload.taskId, String(controller.signal.reason ?? 'cancelled'))
        return
      }
      assertCloneablePayload(result, 'taskResult')
      task.settled = true
      this.sink.sendResult(payload.taskId, result)
    } catch (err) {
      if (task.settled) return
      task.settled = true
      if (controller.signal.aborted || err instanceof TaskCancelledError) {
        this.sink.sendCancelled(payload.taskId, err instanceof Error ? err.message : String(err))
      } else {
        this.sink.sendError(payload.taskId, serializeWireError(err))
      }
    } finally {
      this.activeTasks.delete(payload.taskId)
    }
  }

  cancelTask(taskId: string, reason = 'cancelled'): void {
    const task = this.activeTasks.get(taskId)
    this.sink.sendCancelAck(taskId)
    if (!task || task.settled) return
    task.controller.abort(new TaskCancelledError(reason))
  }

  cancelAll(reason = 'worker-quiesce'): void {
    for (const [taskId] of [...this.activeTasks]) {
      this.cancelTask(taskId, reason)
    }
  }

  handleMainResponse(callId: string, value: unknown): void {
    const p = this.pendingMainCalls.get(callId)
    if (!p) return
    this.pendingMainCalls.delete(callId)
    p.resolve(value)
  }

  handleMainError(callId: string, err: WireError): void {
    const p = this.pendingMainCalls.get(callId)
    if (!p) return
    this.pendingMainCalls.delete(callId)
    const e = new Error(err.message)
    e.name = err.name
    p.reject(e)
  }

  private async loadTrustedTask(ref: TaskRunPayload['ref']): Promise<TaskDefinition> {
    if (!ref.fileUrl) {
      throw new ProtocolCapabilityError('ModuleRef missing fileUrl')
    }
    const url = new URL(ref.fileUrl)
    if (url.protocol !== 'file:') {
      throw new ProtocolCapabilityError(`Task ModuleRef must use file:// URL (got ${url.protocol})`)
    }
    const filePath = fileURLToPath(url)
    if (!isWithinTrustedRoots(filePath, this.trustedRoots)) {
      throw new ProtocolCapabilityError(`Task ModuleRef escapes trustedRoots: ${filePath}`)
    }
    if (ref.integrity) {
      const bytes = await readFile(filePath)
      const actualHex = `sha256:${createHash('sha256').update(bytes).digest('hex')}`
      const actualB64 = `sha256-${createHash('sha256').update(bytes).digest('base64')}`
      if (ref.integrity !== actualHex && ref.integrity !== actualB64) {
        throw new ProtocolCapabilityError('Task ModuleRef integrity mismatch')
      }
    }
    const mod = (await import(ref.fileUrl)) as Record<string, unknown>
    const expName = ref.exportName ?? 'default'
    const candidate = mod[expName] ?? mod.default
    if (typeof candidate === 'object' && candidate !== null && typeof (candidate as TaskDefinition).run === 'function') {
      return candidate as TaskDefinition
    }
    if (typeof candidate === 'function') {
      return { id: expName, run: candidate as TaskDefinition['run'] }
    }
    throw new ProtocolCapabilityError(`Task ModuleRef export '${expName}' is not a valid TaskDefinition`)
  }
}
