/** Decides where the commits of a history and the lines between them are drawn. */

/** One line in the row of a commit, from one lane to another. `top` ends and `bottom` starts at the middle of the row. */
export interface Line {
  from: number
  to: number
  part: 'top' | 'bottom' | 'full'
  color: number
}

export interface GraphRow {
  lane: number
  color: number
  lines: Line[]
}

interface Lane {
  /** The commit that this lane runs to. */
  next: string
  color: number
  /** Nothing was drawn in it yet. */
  isReserved?: true
}

/**
 * Children must come before their parents. The first lane belongs to `main` and has color 0, so the default branch is
 * one straight line. Every other line takes the first free lane and the next color.
 */
export function layoutGraph(commits: { hash: string, parents: string[] }[], main: string): GraphRow[] {
  const lanes: (Lane | undefined)[] = [{ next: main, color: 0, isReserved: true }]
  let colors = 0
  const open = (next: string): number => {
    const free = lanes.findIndex(lane => lane === undefined)
    const at = free === -1 ? lanes.length : free
    lanes[at] = { next, color: ++colors }
    return at
  }

  return commits.map(({ hash, parents }) => {
    const lines: Line[] = []
    const found = lanes.findIndex(lane => lane?.next === hash)
    const lane = found === -1 ? open(hash) : found
    const { color } = lanes[lane]!
    lanes.forEach((other, at) => {
      if (other === undefined || other.isReserved || (found === -1 && at === lane)) return
      if (other.next !== hash) lines.push({ from: at, to: at, part: 'full', color: other.color })
      else {
        lines.push({ from: at, to: lane, part: 'top', color: other.color })
        // Several branches can start at one commit. Their lanes end here.
        if (at !== lane) lanes[at] = undefined
      }
    })

    const [first, ...others] = parents
    lanes[lane] = first === undefined ? undefined : { next: first, color }
    if (first !== undefined) lines.push({ from: lane, to: lane, part: 'bottom', color })
    for (const parent of others) {
      const known = lanes.findIndex(other => other?.next === parent && !other.isReserved)
      const to = known === -1 ? open(parent) : known
      lines.push({ from: lane, to, part: 'bottom', color: lanes[to]!.color })
    }
    return { lane, color, lines }
  })
}
