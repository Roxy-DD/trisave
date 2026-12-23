export type Direction = 'up' | 'down' | 'flat'
export type DirectionPoint = { x: number; value: number | null }
export type ColorStop = { offset: number; direction: Direction }

export function directionStops(points: DirectionPoint[]): ColorStop[] {
  const valid = points.filter((p): p is { x: number; value: number } =>
    p.value != null && Number.isFinite(p.value) && Number.isFinite(p.x))
  if (valid.length < 2 || valid.at(-1)!.x <= valid[0].x)
    return [{ offset: 0, direction: 'flat' }, { offset: 1, direction: 'flat' }]
  const start = valid[0].x, span = valid.at(-1)!.x - start
  const stops: ColorStop[] = []
  for (let i = 1; i < valid.length; i++) {
    const a = valid[i - 1], b = valid[i]
    const direction: Direction = b.value > a.value ? 'up' : b.value < a.value ? 'down' : 'flat'
    const end = { offset: (b.x - start) / span, direction }
    if (stops.at(-1)?.direction === direction) stops[stops.length - 1] = end
    else stops.push({ offset: (a.x - start) / span, direction }, end)
  }
  return stops
}
