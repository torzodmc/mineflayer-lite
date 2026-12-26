import type { Bot } from 'mineflayer'
import type { TaskContext, TaskDefinition } from '../../../src/tasks.js'

export const inspectAndWriteTask: TaskDefinition<
  { sendArm?: boolean; tryReserved?: boolean; chatMsg?: string; callMainVal?: number },
  { entityId: number | null; posX: number; posY: number; posZ: number; mainEcho?: unknown },
  { stage: string },
  { echo: (val: number) => unknown }
> = {
  id: 'inspect-and-write',
  async run(ctx, args) {
    const bot = ctx.bot as Bot
    ctx.reportProgress({ stage: 'started' })
    if (args.sendArm) {
      bot._client.write('arm_animation', { hand: 0 })
    }
    if (args.tryReserved) {
      // Should be silently filtered/rejected by Tier 0 WriteArbiter!
      bot._client.write('keep_alive', { keepAliveId: 999999n })
    }
    if (args.chatMsg) {
      ;(bot._client as unknown as { chat(m: string): void }).chat(args.chatMsg)
    }
    let mainEcho: unknown
    if (args.callMainVal !== undefined) {
      mainEcho = await ctx.callMain('echo', args.callMainVal)
    }
    return {
      entityId: bot.entity?.id ?? null,
      posX: bot.entity?.position?.x ?? 0,
      posY: bot.entity?.position?.y ?? 0,
      posZ: bot.entity?.position?.z ?? 0,
      mainEcho,
    }
  },
}

export const uncaughtCrashTask: TaskDefinition<Record<string, never>, never> = {
  id: 'uncaught-crash',
  async run() {
    setTimeout(() => {
      throw new Error('simulated-uncaught-worker-crash')
    }, 5)
    await new Promise(() => {})
    throw new Error('unreachable')
  },
}

export const exitWorkerTask: TaskDefinition<Record<string, never>, never> = {
  id: 'exit-worker',
  async run() {
    setTimeout(() => {
      process.exit(1)
    }, 5)
    await new Promise(() => {})
    throw new Error('unreachable')
  },
}

export const infiniteLoopTask: TaskDefinition<Record<string, never>, never> = {
  id: 'infinite-loop',
  async run() {
    // Deliberate synchronous CPU spin to test parent heartbeat watchdog termination (C09)
    // eslint-disable-next-line no-constant-condition
    while (true) {
      // spin
    }
  },
}

export const clickThenCrashTask: TaskDefinition<Record<string, never>, never> = {
  id: 'click-then-crash',
  async run(ctx: TaskContext) {
    const bot = ctx.bot as Bot
    bot._client.write('window_click', {
      windowId: 0,
      stateId: 1,
      slot: 9,
      mouseButton: 0,
      mode: 0,
      changedSlots: [],
      cursorItem: { itemCount: 0 },
    })
    await new Promise((r) => setTimeout(r, 40))
    process.exit(1)
  },
}
