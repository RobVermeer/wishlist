import "server-only"

import { prisma } from "@/lib/prisma"
import { getSession } from "@/lib/getSession"
import { cache } from "react"

// What someone bought for others, for admins only.
export const getBoughtWishlistItemsForAdmin = cache(async (userId: string) => {
  const session = await getSession()

  if (!session?.user.isAdmin) return []

  return prisma.wishlistItem.findMany({
    select: {
      id: true,
      title: true,
      removed: true,
      boughtAt: true,
      wishlist: {
        select: {
          title: true,
          removed: true,
          user: { select: { firstName: true, name: true } },
        },
      },
    },
    where: { userId },
    orderBy: [
      { boughtAt: { sort: "desc", nulls: "last" } },
      { createdAt: "desc" },
    ],
  })
})
