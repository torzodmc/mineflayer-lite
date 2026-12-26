import type { Bot } from 'mineflayer'
import type { TaskContext, TaskDefinition } from '../../../src/tasks.js'

export interface InspectBlockArgs {
  readonly x: number
  readonly y: number
  readonly z: number
}

export interface InspectBlockResult {
  readonly blockName: string | null
}

export const inspectBlockTask: TaskDefinition<InspectBlockArgs, InspectBlockResult> = {
  id: 'inspect-block',
  async run(ctx: TaskContext, args: InspectBlockArgs): Promise<InspectBlockResult> {
    const bot = ctx.bot as Bot
    const vec3Mod = (await import('vec3')) as unknown as {
      Vec3: new (x: number, y: number, z: number) => Parameters<Bot['blockAt']>[0]
    }
    const block = bot.blockAt(new vec3Mod.Vec3(args.x, args.y, args.z))
    return { blockName: block ? block.name : null }
  },
}
