import type { Prisma } from "@/generated/prisma/client"
import { today } from "@/lib/today"

// A draw whose party is over, the opposite of notOver. Draws without a date
// are never over.
export const over = (): Prisma.DrawWhereInput => ({
  date: { lt: new Date(today()) },
})
