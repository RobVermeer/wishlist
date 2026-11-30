import { shuffle } from "@/lib/utils"

export const maxParticipants = 30

// Whether each giver can draw a different receiver, trying the givers in
// order and the receivers in the order of their list (Kuhn's algorithm).
function canDraw(givers: number[], allowed: number[][], taken: Set<number>) {
  const receiverOf = new Map<number, number>()

  function assign(giver: number, seen: Set<number>): boolean {
    for (const receiver of allowed[giver]) {
      if (taken.has(receiver) || seen.has(receiver)) continue
      seen.add(receiver)
      const other = receiverOf.get(receiver)

      if (other === undefined || assign(other, seen)) {
        receiverOf.set(receiver, giver)
        return true
      }
    }

    return false
  }

  return givers.every(giver => assign(giver, new Set()))
}

// A random draw in which each giver draws one of the receivers they're
// allowed, or null when there's none.
function randomDraw(allowed: number[][]) {
  const indexes = allowed.map((_, giver) => giver)
  const valid = (receivers: number[]) =>
    receivers.every((receiver, giver) => allowed[giver].includes(receiver))

  if (!canDraw(indexes, allowed, new Set())) return null

  // Shuffling until it fits gives every possible draw the same chance. With
  // a lot of exclusions that can take long, so then pick one by one.
  for (let attempt = 0; attempt < 1000; attempt++) {
    const receivers = shuffle([...indexes])
    if (valid(receivers)) return receivers
  }

  const receivers: number[] = []
  const taken = new Set<number>()

  for (const giver of indexes) {
    const rest = indexes.slice(giver + 1)
    const receiver = shuffle([...allowed[giver]]).find(
      receiver =>
        !taken.has(receiver) &&
        canDraw(rest, allowed, new Set([...taken, receiver]))
    )!
    receivers.push(receiver)
    taken.add(receiver)
  }

  return receivers
}

// Whether another draw than the given one is allowed.
function hasOtherDraw(allowed: number[][], receivers: number[]) {
  const indexes = allowed.map((_, giver) => giver)

  return receivers.some((receiver, giver) =>
    canDraw(
      indexes,
      allowed.map((receivers, other) =>
        other === giver ? receivers.filter(r => r !== receiver) : receivers
      ),
      new Set()
    )
  )
}

// Returns for each participant the index of the participant they drew, or
// null when there's no way to draw. Nobody draws themselves, and the two
// participants of an exclusion don't draw each other. Givers in `avoid` don't
// draw that receiver again either, unless that leaves one way to draw or
// none: then everyone could tell who drew whom, or nobody could draw.
export function drawLots(
  count: number,
  exclusions: [number, number][] = [],
  avoid: [number, number][] = []
) {
  const indexes = [...Array(count).keys()]
  const excluded = new Set(
    exclusions.flatMap(([a, b]) => [`${a} ${b}`, `${b} ${a}`])
  )
  const allowed = indexes.map(giver =>
    indexes.filter(
      receiver => receiver !== giver && !excluded.has(`${giver} ${receiver}`)
    )
  )
  const avoided = new Set(
    avoid.map(([giver, receiver]) => `${giver} ${receiver}`)
  )
  const preferred = allowed.map((receivers, giver) =>
    receivers.filter(receiver => !avoided.has(`${giver} ${receiver}`))
  )
  const receivers = avoided.size ? randomDraw(preferred) : null

  if (receivers && hasOtherDraw(preferred, receivers)) return receivers

  return randomDraw(allowed)
}
