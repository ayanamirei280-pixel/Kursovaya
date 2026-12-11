export type BracketSlot = {
  round: number
  position: number
  team1Id: number | null
  team2Id: number | null
  /** позиция матча следующего раунда и слот (1 или 2), куда попадает победитель */
  next: { position: number; slot: 1 | 2 } | null
}

export const isPowerOfTwo = (n: number) => n >= 2 && (n & (n - 1)) === 0

/** Классический посев: для 8 команд — 1,8,4,5,2,7,3,6 (первый и второй встретятся только в финале). */
export function seedOrder(size: number): number[] {
  let order = [1]
  while (order.length < size) {
    const total = order.length * 2 + 1
    order = order.flatMap((seed) => [seed, total - seed])
  }
  return order
}

/** teamIds — в порядке посева. */
export function buildBracket(teamIds: number[]): BracketSlot[] {
  if (!isPowerOfTwo(teamIds.length)) throw new Error('Число команд должно быть степенью двойки')
  const order = seedOrder(teamIds.length)
  const rounds = Math.log2(teamIds.length)
  const slots: BracketSlot[] = []

  for (let round = 1; round <= rounds; round++) {
    const count = teamIds.length / 2 ** round
    for (let position = 0; position < count; position++) {
      slots.push({
        round,
        position,
        team1Id: round === 1 ? teamIds[order[position * 2] - 1] : null,
        team2Id: round === 1 ? teamIds[order[position * 2 + 1] - 1] : null,
        next:
          round === rounds
            ? null
            : { position: Math.floor(position / 2), slot: position % 2 === 0 ? 1 : 2 },
      })
    }
  }
  return slots
}
