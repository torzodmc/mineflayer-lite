import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { WorkerTaskRunner, validateInlineSteps } from '../../src/tier2/task-runner.js'
import { WORKFLOW_INTERPRETER_V1_REF } from '../../src/tasks.js'
import { SerializationError } from '../../src/core/errors.js'
import type { WireError } from '../../src/core/types.js'

test('P10 (Review Focus #7): WorkerTaskRunner handles allowlisted callMain, bounded progress, TASK_CANCEL abort, and upfront InlineStep validation', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'mflite-tasks-'))
  try {
    const taskFile = path.join(dir, 'sample-task.mjs')
    await writeFile(
      taskFile,
      `
export const echoTask = {
  id: 'echo',
  async run(ctx, args, signal) {
    ctx.reportProgress({ step: 1 });
    ctx.reportProgress({ step: 2 });
    const doubled = await ctx.callMain('double', args.n);
    // Attempt forbidden method
    let forbiddenBlocked = false;
    try { await ctx.callMain('secretOp'); } catch { forbiddenBlocked = true; }
    return { doubled, forbiddenBlocked, aborted: signal.aborted };
  }
};
export const waitTask = {
  id: 'wait',
  async run(ctx, _args, signal) {
    await new Promise((resolve, reject) => {
      const t = setTimeout(resolve, 5000);
      signal.addEventListener('abort', () => { clearTimeout(t); reject(new Error('aborted')); }, { once: true });
    });
    return 'should-not-reach';
  }
};
`,
      'utf8',
    )

    const progressEvents: unknown[] = []
    const results = new Map<string, unknown>()
    const errors = new Map<string, WireError>()
    const cancelled = new Map<string, string>()

    const runner = new WorkerTaskRunner({
      bot: {},
      trustedRoots: [dir],
      sink: {
        sendProgress: (_id, p) => progressEvents.push(p),
        sendResult: (id, v) => results.set(id, v),
        sendError: (id, e) => errors.set(id, e),
        sendCancelled: (id, r) => cancelled.set(id, r ?? ''),
        sendCancelAck: () => {},
        sendMainRequest: (req) => {
          if (req.method === 'double') {
            runner.handleMainResponse(req.callId, Number(req.args[0]) * 2)
          }
        },
      },
    })

    // 1. Progress cap (window=1 drops second progress cleanly) + allowlisted callMain
    await runner.startTask({
      taskId: 't1',
      ref: { kind: 'module-ref', fileUrl: pathToFileURL(taskFile).href, exportName: 'echoTask' },
      args: { n: 21 },
      allowMainMethods: ['double'],
      progressCreditWindow: 1,
    })
    assert.equal(progressEvents.length, 1)
    assert.deepEqual(results.get('t1'), { doubled: 42, forbiddenBlocked: true, aborted: false })

    // 2. TASK_CANCEL drives worker-local AbortController and produces single TASK_CANCELLED terminal
    const runPromise = runner.startTask({
      taskId: 't2',
      ref: { kind: 'module-ref', fileUrl: pathToFileURL(taskFile).href, exportName: 'waitTask' },
      args: {},
      allowMainMethods: [],
      progressCreditWindow: 4,
    })
    await new Promise((r) => setTimeout(r, 30))
    runner.cancelTask('t2', 'user-stop')
    await runPromise
    assert.ok(cancelled.has('t2'))
    assert.equal(results.has('t2'), false)

    // 3. Upfront workflowInterpreterV1 InlineStep validation rejects unknown ops before running
    assert.throws(() => validateInlineSteps({ steps: [{ op: 'eval', code: '1+1' }] }), SerializationError)
    await runner.startTask({
      taskId: 't3',
      ref: { kind: WORKFLOW_INTERPRETER_V1_REF.kind },
      args: { steps: [{ op: 'wait', ms: 10 }] },
      allowMainMethods: [],
      progressCreditWindow: 4,
    })
    assert.deepEqual(results.get('t3'), { completedSteps: 1 })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
