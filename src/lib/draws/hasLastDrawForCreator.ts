import "server-only"

import { cache } from "react"
import { getSession } from "@/lib/getSession"
import { prisma } from "@/lib/prisma"
import { over } from "./over"

// Whether the group has a draw whose party is over, so drawing lots avoids
// who drew whom last time. Only for the creator of the group.
export const hasLastDrawForCreator = cache(async (groupId: string) => {
  const session = await getSession()

  if (!session) return false

  const draw = await prisma.draw.findFirst({
    where: {
      groupId,
      ...over(),
      group: { removed: false, userId: session.user.id },
    },
    select: { id: true },
  })

  return draw !== null
})
