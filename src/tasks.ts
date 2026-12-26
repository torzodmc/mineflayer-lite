/**
 * Parent-safe Tier 2 task contract (`src/tasks.ts`).
 * MUST NEVER import `mineflayer` or any Worker-only dependency at runtime!
 */
export const TASKS_API_VERSION = 1 as const

export interface TaskContext<P = unknown, M extends Record<string, (...args: never[]) => unknown> = Record<string, (...args: never[]) => unknown>> {
  /** Mineflayer Bot instance (only present inside the Tier 2 Worker isolate). */
  readonly bot: unknown
  readonly taskId: string
  readonly signal: AbortSignal
  reportProgress(progress: P): void
  callMain<K extends keyof M & string>(method: K, ...args: Parameters<M[K]>): Promise<Awaited<ReturnType<M[K]>>>
}

export interface TaskDefinition<
  A = unknown,
  R = unknown,
  P = unknown,
  M extends Record<string, (...args: never[]) => unknown> = Record<string, (...args: never[]) => unknown>,
> {
  readonly id: string
  run(ctx: TaskContext<P, M>, args: A, signal: AbortSignal): Promise<R>
}

export interface ModuleRef<D = TaskDefinition> {
  readonly kind: 'module-ref' | 'builtin-workflow'
  readonly fileUrl?: string
  readonly exportName?: string
  readonly integrity?: string
  readonly __phantom?: D
}

export interface TaskHandle<R = unknown, P = unknown> {
  readonly taskId: string
  readonly result: Promise<R>
  onProgress(fn: (progress: P) => void): () => void
  cancel(reason?: string): void
}

export type InlineStep =
  | { readonly op: 'goto'; readonly x: number; readonly y: number; readonly z: number; readonly range?: number }
  | { readonly op: 'dig'; readonly x: number; readonly y: number; readonly z: number }
  | { readonly op: 'wait'; readonly ms: number }

export interface InlineWorkflowArgs {
  readonly steps: readonly InlineStep[]
}

export interface InlineWorkflowResult {
  readonly completedSteps: number
}

export function moduleRef<D = TaskDefinition>(spec: {
  readonly fileUrl: string
  readonly exportName?: string
  readonly integrity?: string
}): ModuleRef<D> {
  return Object.freeze({
    kind: 'module-ref',
    fileUrl: spec.fileUrl,
    exportName: spec.exportName ?? 'default',
    integrity: spec.integrity,
  })
}

export const WORKFLOW_INTERPRETER_V1_REF: ModuleRef<TaskDefinition<InlineWorkflowArgs, InlineWorkflowResult, { stepIndex: number; op: string }>> =
  Object.freeze({
    kind: 'builtin-workflow',
  })
