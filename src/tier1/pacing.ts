export interface LookStep {
  readonly yaw: number
  readonly pitch: number
  readonly delayMs: number
}

export interface SmoothLookOptions {
  readonly maxDegPerStep?: number
  readonly stepMs?: number
  readonly rng?: () => number
  readonly jitterDeg?: number
}

function normalizeYawDeg(yaw: number): number {
  let y = ((yaw + 180) % 360 + 360) % 360 - 180
  if (y === -180 && yaw > 0) y = 180
  return y
}

function clampPitchDeg(pitch: number): number {
  return Math.max(-90, Math.min(90, pitch))
}

function shortestYawDelta(fromYaw: number, toYaw: number): number {
  let delta = normalizeYawDeg(toYaw) - normalizeYawDeg(fromYaw)
  if (delta > 180) delta -= 360
  if (delta < -180) delta += 360
  return delta
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return c * c * (3 - 2 * c)
}

/**
 * Plans a smooth kinematic head rotation path along the shortest yaw arc in [-180, 180]
 * with pitch clamped to [-90, 90] and smoothstep easing.
 */
export function planSmoothLookPath(
  from: { yaw: number; pitch: number },
  to: { yaw: number; pitch: number },
  opts: SmoothLookOptions = {},
): LookStep[] {
  const maxDegPerStep = Math.max(1, opts.maxDegPerStep ?? 15)
  const stepMs = Math.max(1, opts.stepMs ?? 50)
  const rng = opts.rng ?? Math.random
  const jitterDeg = Math.max(0, opts.jitterDeg ?? 0)

  const startYaw = normalizeYawDeg(from.yaw)
  const targetYaw = normalizeYawDeg(to.yaw)
  const startPitch = clampPitchDeg(from.pitch)
  const targetPitch = clampPitchDeg(to.pitch)

  const yawDelta = shortestYawDelta(startYaw, targetYaw)
  const pitchDelta = targetPitch - startPitch
  const angularDist = Math.hypot(yawDelta, pitchDelta)
  const steps = Math.max(1, Math.ceil(angularDist / maxDegPerStep))

  const result: LookStep[] = []
  for (let i = 1; i <= steps; i++) {
    const isFinal = i === steps
    if (isFinal) {
      result.push({ yaw: targetYaw, pitch: targetPitch, delayMs: stepMs })
      continue
    }
    const eased = smoothstep(i / steps)
    const yawJitter = jitterDeg > 0 ? (rng() * 2 - 1) * jitterDeg : 0
    const pitchJitter = jitterDeg > 0 ? (rng() * 2 - 1) * jitterDeg : 0
    const yaw = normalizeYawDeg(startYaw + yawDelta * eased + yawJitter)
    const pitch = clampPitchDeg(startPitch + pitchDelta * eased + pitchJitter)
    result.push({ yaw, pitch, delayMs: stepMs })
  }
  return result
}

/**
 * Samples a bounded delay in [Math.max(0, baseMs - spreadMs), baseMs + spreadMs]
 * using a symmetric triangular distribution (centered around baseMs).
 */
export function samplePacedDelayMs(
  baseMs: number,
  spreadMs: number,
  rng: () => number = Math.random,
): number {
  const spread = Math.max(0, spreadMs)
  const u1 = Math.max(0, Math.min(1, rng()))
  const u2 = Math.max(0, Math.min(1, rng()))
  const tri = u1 + u2 - 1 // [-1, 1], peak at 0
  return Math.max(0, Math.round(baseMs + tri * spread))
}
