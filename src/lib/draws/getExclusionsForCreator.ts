import "server-only"

import { cache } from "react"
import { getSession } from "@/lib/getSession"
import { prisma } from "@/lib/prisma"
import { notOver } from "./notOver"

// Who don't draw each other in the active draw of a group, for its creator to
// start the next draw with. Participants are named like the draw form names
// them: member:<user id>, or previous:<participant id> for someone who isn't
// in the group yet.
export const getExclusionsForCreator = cache(async (groupId: string) => {
  const session = await getSession()

  if (!session) return []

  const exclusions = await prisma.drawExclusion.findMany({
    where: {
      participant: {
        draw: {
          groupId,
          cancelledAt: null,
          ...notOver(),
          group: { removed: false, userId: session.user.id },
        },
      },
    },
    select: {
      participant: { select: { id: true, userId: true } },
      other: { select: { id: true, userId: true } },
    },
    orderBy: { id: "asc" },
  })

  const key = ({ id, userId }: { id: string; userId: string | null }) =>
    userId ? `member:${userId}` : `previous:${id}`

  return exclusions.map(({ participant, other }) => ({
    first: key(participant),
    second: key(other),
  }))
})
