import type { Bot } from 'mineflayer'
import type { TaskContext, TaskDefinition } from '../../../src/tasks.js'

export interface PathfinderInspectArgs {
  readonly wallPos: { readonly x: number; readonly y: number; readonly z: number }
  readonly goalPos: { readonly x: number; readonly y: number; readonly z: number }
  readonly missingChunkPos: { readonly x: number; readonly y: number; readonly z: number }
}

export interface PathfinderInspectResult {
  readonly hasPathfinder: boolean
  readonly wallBlockName: string | null
  readonly missingChunkBlockIsNull: boolean
  readonly pathStatus: string
  readonly pathLength: number
  readonly avoidsWall: boolean
  readonly botEntityPos: { readonly x: number; readonly y: number; readonly z: number }
}

export const pathfinderInspectTask: TaskDefinition<PathfinderInspectArgs, PathfinderInspectResult> = {
  id: 'pathfinder-inspect',
  async run(ctx: TaskContext, args: PathfinderInspectArgs): Promise<PathfinderInspectResult> {
    const bot = ctx.bot as Bot & {
      pathfinder?: {
        getPathTo(movements: unknown, goal: unknown, timeout?: number): { status: string; path: Array<{ x: number; y: number; z: number }> }
      }
    }
    const vec3Mod = (await import('vec3')) as unknown as {
      Vec3: new (x: number, y: number, z: number) => { x: number; y: number; z: number }
    }
    const pfMod = (await import('mineflayer-pathfinder')) as unknown as {
      Movements?: new (b: Bot) => unknown
      goals?: { GoalBlock?: new (x: number, y: number, z: number) => unknown }
      default?: {
        Movements?: new (b: Bot) => unknown
        goals?: { GoalBlock?: new (x: number, y: number, z: number) => unknown }
      }
    }
    const Movements = pfMod.Movements ?? pfMod.default?.Movements
    const GoalBlock = pfMod.goals?.GoalBlock ?? pfMod.default?.goals?.GoalBlock

    const wallBlock = bot.blockAt(new vec3Mod.Vec3(args.wallPos.x, args.wallPos.y, args.wallPos.z) as unknown as Parameters<Bot['blockAt']>[0])
    const missingBlock = bot.blockAt(new vec3Mod.Vec3(args.missingChunkPos.x, args.missingChunkPos.y, args.missingChunkPos.z) as unknown as Parameters<Bot['blockAt']>[0])

    let pathStatus = 'unavailable'
    let pathLength = 0
    let avoidsWall = false

    if (bot.pathfinder && Movements && GoalBlock) {
      const movements = new Movements(bot) as { canDig?: boolean; allowParkour?: boolean }
      movements.canDig = false
      const res = bot.pathfinder.getPathTo(
        movements,
        new GoalBlock(args.goalPos.x, args.goalPos.y, args.goalPos.z),
        8000,
      )
      pathStatus = res.status
      pathLength = res.path.length
      avoidsWall = !res.path.some(
        (n) => Math.floor(n.x) === args.wallPos.x && Math.floor(n.y) === args.wallPos.y && Math.floor(n.z) === args.wallPos.z,
      )
    }

    return {
      hasPathfinder: Boolean(bot.pathfinder),
      wallBlockName: wallBlock?.name ?? null,
      missingChunkBlockIsNull: missingBlock === null,
      pathStatus,
      pathLength,
      avoidsWall,
      botEntityPos: {
        x: bot.entity?.position?.x ?? 0,
        y: bot.entity?.position?.y ?? 0,
        z: bot.entity?.position?.z ?? 0,
      },
    }
  },
}
