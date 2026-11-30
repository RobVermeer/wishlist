"use server"

import * as z from "zod"
import { translateIssues } from "@/lib/translateIssues"
import { getTranslations } from "next-intl/server"
import { revalidatePath } from "next/cache"
import { getSession } from "@/lib/getSession"
import { prisma } from "@/lib/prisma"
import { drawSchema } from "@/lib/schema"
import { sendDrawLotsEmail } from "@/lib/email"
import { getErrorMessage } from "@/lib/utils"
import { getFirstName } from "@/lib/users/getFirstName"
import { today } from "@/lib/today"
import { drawLots, maxParticipants } from "./drawLots"

export const createDraw = async (groupId: string, data: FormData) => {
  try {
    const session = await getSession()
    const t = await getTranslations("Errors")

    if (!session) {
      throw new Error(t("notLoggedIn"))
    }

    const group = await prisma.group.findFirst({
      where: { id: groupId, removed: false, userId: session.user.id },
      select: {
        id: true,
        title: true,
        members: {
          select: { id: true, firstName: true, name: true, email: true },
        },
      },
    })

    if (!group) {
      throw new Error(t("group.notFound"))
    }

    const extraNames = data.getAll("extraName").map(name => name.toString())
    const previousIds = data.getAll("previous").map(id => id.toString())
    const previous = previousIds.length
      ? await prisma.drawParticipant.findMany({
          where: {
            id: { in: previousIds },
            userId: null,
            draw: { groupId, cancelledAt: null },
          },
          select: { id: true, name: true, email: true },
        })
      : []
    const exclusionSeconds = data
      .getAll("exclusionSecond")
      .map(key => key.toString())
    const { members, extra, exclusions, budget, date } = drawSchema.parse({
      members: data.getAll("members").map(member => member.toString()),
      extra: [
        ...previous.map(({ name, email }) => ({ name, email })),
        ...data.getAll("extraEmail").map((email, index) => ({
          name: extraNames[index] ?? "",
          email: email.toString().trim(),
        })),
      ],
      exclusions: data.getAll("exclusionFirst").map((first, index) => ({
        first: first.toString(),
        second: exclusionSeconds[index] ?? "",
      })),
      budget: data.get("budget")?.toString() || undefined,
      date: data.get("date")?.toString() || undefined,
    })

    const extraMemberIds = group.members
      .filter(member => extra.some(({ email }) => email === member.email))
      .map(({ id }) => id)
    const participants: {
      name: string
      email: string
      userId: string | null
    }[] = [
      ...group.members
        .filter(
          member =>
            (members.includes(member.id) ||
              extraMemberIds.includes(member.id)) &&
            member.email
        )
        .map(member => ({
          name: getFirstName(member),
          email: member.email!.toLowerCase(),
          userId: member.id,
        })),
      ...extra
        .filter(({ email }) =>
          group.members.every(member => member.email !== email)
        )
        .map(({ name, email }) => ({ name, email, userId: null })),
    ]

    if (
      new Set(participants.map(({ email }) => email)).size !==
        participants.length ||
      new Set(extra.map(({ email }) => email)).size !== extra.length
    ) {
      throw new Error(t("draw.duplicateEmail"))
    }

    if (participants.length < 2) {
      throw new Error(t("draw.tooFewParticipants"))
    }

    if (participants.length > maxParticipants) {
      throw new Error(t("draw.tooManyParticipants", { max: maxParticipants }))
    }

    // The form names participants by their user id, the id of a participant
    // of the previous draw or the e-mail address they were added with.
    const indexOf = new Map<string, number>()
    participants.forEach(({ email, userId }, index) => {
      indexOf.set(`email:${email}`, index)
      if (userId) indexOf.set(`member:${userId}`, index)
    })
    for (const { id, email } of previous) {
      const index = indexOf.get(`email:${email}`)
      if (index !== undefined) indexOf.set(`previous:${id}`, index)
    }
    const pairs = new Map<string, [number, number]>()
    for (const { first, second } of exclusions) {
      const a = indexOf.get(first)
      const b = indexOf.get(second)

      if (a === undefined || b === undefined) {
        throw new Error(t("draw.exclusionNotTakingPart"))
      }

      if (a !== b) pairs.set(`${Math.min(a, b)} ${Math.max(a, b)}`, [a, b])
    }

    // Nobody draws the same person as last time, the latest draw whose party
    // is over. Participants are the same person by account or e-mail address.
    const lastTime = await prisma.draw.findFirst({
      where: { groupId, date: { lt: new Date(today()) } },
      orderBy: { createdAt: "desc" },
      select: {
        participants: {
          select: {
            userId: true,
            email: true,
            receiver: { select: { userId: true, email: true } },
          },
        },
      },
    })
    const indexOfPerson = (person: { userId: string | null; email: string }) =>
      participants.findIndex(
        participant =>
          (person.userId !== null && participant.userId === person.userId) ||
          participant.email === person.email.toLowerCase()
      )
    const avoid = (lastTime?.participants ?? []).flatMap(
      ({ receiver, ...giver }): [number, number][] => {
        const a = receiver ? indexOfPerson(giver) : -1
        const b = receiver ? indexOfPerson(receiver) : -1

        return a === -1 || b === -1 ? [] : [[a, b]]
      }
    )

    const receivers = drawLots(participants.length, [...pairs.values()], avoid)

    if (!receivers) {
      throw new Error(t("draw.impossible"))
    }

    const now = new Date()

    const { redraw } = await prisma.$transaction(async tx => {
      const { count } = await tx.draw.updateMany({
        where: { groupId, cancelledAt: null },
        data: { cancelledAt: now },
      })
      const draw = await tx.draw.create({
        data: {
          groupId,
          createdAt: now,
          budget: budget ?? null,
          date: new Date(date),
        },
      })
      const rows: { id: string }[] = []

      for (const participant of participants) {
        rows.push(
          await tx.drawParticipant.create({
            data: { ...participant, drawId: draw.id, lastSentAt: now },
          })
        )
      }

      for (const [index, row] of rows.entries()) {
        await tx.drawParticipant.update({
          where: { id: row.id },
          data: { receiverId: rows[receivers[index]].id },
        })
      }

      // Kept so drawing lots again starts with the same exclusions.
      await tx.drawExclusion.createMany({
        data: [...pairs.values()].map(([a, b]) => ({
          participantId: rows[a].id,
          otherId: rows[b].id,
        })),
      })

      return { redraw: count > 0 }
    })

    const creator = getFirstName({
      firstName: session.user.firstName ?? null,
      name: session.user.name ?? null,
    })

    await Promise.all(
      participants.map((participant, index) =>
        sendDrawLotsEmail({
          to: participant.email,
          name: participant.name,
          receiver: participants[receivers[index]].name,
          group,
          creator,
          budget: budget ?? null,
          date: new Date(date),
          redraw,
          member: participant.userId !== null,
        })
      )
    )

    revalidatePath("/")

    return {
      type: "success" as const,
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        type: "error" as const,
        errors: translateIssues(error, await getTranslations("Validation")),
      }
    }

    return {
      type: "error" as const,
      errors: [getErrorMessage(error)],
    }
  }
}
