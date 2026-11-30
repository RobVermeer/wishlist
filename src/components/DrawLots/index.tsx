"use client"

import { FormEvent, useState, useTransition } from "react"
import { Ban, Dices, LoaderCircle, UserPlus, X } from "lucide-react"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useToast } from "@/components/ui/use-toast"
import { createDraw } from "@/lib/draws/createDraw"
import { today } from "@/lib/today"
import { useUnsavedChanges } from "@/components/UnsavedChanges"
import { DatePicker } from "@/components/DatePicker"

interface Props {
  groupId: string
  members: { id: string; name: string }[]
  previous?: { id: string; name: string }[]
  redraw?: boolean
  // Who don't draw each other in the previous draw
  exclusions?: Exclusion[]
  // Whether there's a draw whose party is over, whose pairs drawing avoids
  hasLastDraw?: boolean
}

interface Exclusion {
  first: string
  second: string
}

// With three participants, anyone who doesn't draw someone leaves no way to
// draw, as both of them then need to draw the third.
const minParticipantsForExclusions = 4

export const DrawLots = ({
  groupId,
  members,
  previous = [],
  redraw = false,
  exclusions: previousExclusions = [],
  hasLastDraw = false,
}: Props) => {
  const t = useTranslations("Draw.form")
  const tDraw = useTranslations("Draw")
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()
  const [extra, setExtra] = useState<{ name: string; email: string }[]>([])
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const everyone = [
    ...members.map(({ id }) => `member:${id}`),
    ...previous.map(({ id }) => `previous:${id}`),
  ]
  const [checked, setChecked] = useState(everyone)
  const [exclusions, setExclusions] = useState(previousExclusions)
  const [first, setFirst] = useState("")
  const [second, setSecond] = useState("")
  const { setForm, onOpenChange, confirmation } = useUnsavedChanges({
    open,
    onOpenChange: setOpen,
    onDiscard: reset,
  })

  // Everyone who takes part, named like the server action expects.
  const participants = [
    ...members.map(({ id, name }) => ({ key: `member:${id}`, name })),
    ...previous.map(({ id, name }) => ({ key: `previous:${id}`, name })),
  ]
    .filter(({ key }) => checked.includes(key))
    .concat(
      extra.map(({ name, email }) => ({
        key: `email:${email.toLowerCase()}`,
        name,
      }))
    )
  const nameOf = (key: string) =>
    participants.find(participant => participant.key === key)?.name
  const canExclude = participants.length >= minParticipantsForExclusions
  const shownExclusions = canExclude
    ? exclusions.filter(({ first, second }) => nameOf(first) && nameOf(second))
    : []
  const firstKey = nameOf(first) ? first : ""
  const secondKey = nameOf(second) && second !== firstKey ? second : ""

  function reset() {
    setExtra([])
    setName("")
    setEmail("")
    setChecked(everyone)
    setExclusions(previousExclusions)
    setFirst("")
    setSecond("")
  }

  function toggle(key: string, on: boolean) {
    setChecked(on ? [...checked, key] : checked.filter(other => other !== key))
  }

  function addExclusion() {
    setExclusions([...exclusions, { first: firstKey, second: secondKey }])
    setFirst("")
    setSecond("")
  }

  function addPerson() {
    setExtra([...extra, { name: name.trim(), email: email.trim() }])
    setName("")
    setEmail("")
  }

  async function handleSubmit(data: FormData) {
    const { type, errors } = await createDraw(groupId, data)

    if (type === "error") {
      errors.forEach(title => {
        toast({ variant: "destructive", title })
      })
      return
    }

    setOpen(false)
    reset()
    toast({ title: tDraw("toast") })
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)

    // Someone filled in without pressing "Voeg toe" takes part too.
    if (name.trim() || email.trim()) {
      data.append("extraName", name.trim())
      data.append("extraEmail", email.trim())
    }

    startTransition(() => handleSubmit(data))
  }

  return (
    <Dialog
      open={open}
      onOpenChange={open => {
        // Start from the draw as it is now, which changes after drawing.
        if (open) reset()
        onOpenChange(open)
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Dices size="16" className="mr-2" />{" "}
          {redraw ? tDraw("manage.redraw") : tDraw("manage.button")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-dvh overflow-y-auto sm:max-h-[calc(100dvh-4rem)] sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{redraw ? t("redrawTitle") : t("title")}</DialogTitle>
          <DialogDescription>
            {redraw ? t("redrawText") : t("text")}
          </DialogDescription>
        </DialogHeader>
        <form
          ref={setForm}
          onSubmit={onSubmit}
          id="draw"
          className="grid gap-4 py-4"
        >
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">
              {t("participants")}
            </legend>
            {members.map(member => (
              <div key={member.id} className="flex items-center gap-2">
                <Checkbox
                  id={`draw-${member.id}`}
                  name="members"
                  value={member.id}
                  checked={checked.includes(`member:${member.id}`)}
                  onCheckedChange={on =>
                    toggle(`member:${member.id}`, on === true)
                  }
                />
                <Label htmlFor={`draw-${member.id}`} className="font-normal">
                  {member.name}
                </Label>
              </div>
            ))}
            {previous.map(person => (
              <div key={person.id} className="flex items-center gap-2">
                <Checkbox
                  id={`draw-${person.id}`}
                  name="previous"
                  value={person.id}
                  checked={checked.includes(`previous:${person.id}`)}
                  onCheckedChange={on =>
                    toggle(`previous:${person.id}`, on === true)
                  }
                />
                <Label htmlFor={`draw-${person.id}`} className="font-normal">
                  {person.name}{" "}
                  <small className="text-muted-foreground">
                    {t("notInGroup")}
                  </small>
                </Label>
              </div>
            ))}
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">
              {t("extra.title")}
            </legend>
            <p className="text-sm text-muted-foreground">{t("extra.text")}</p>
            {extra.length > 0 && (
              <ul className="grid gap-1">
                {extra.map((person, index) => (
                  <li
                    key={`${person.email}-${index}`}
                    className="flex items-center justify-between gap-2 rounded-md bg-secondary px-3 py-1.5 text-sm"
                  >
                    <span className="truncate">
                      {person.name}{" "}
                      <span className="text-muted-foreground">
                        {person.email}
                      </span>
                    </span>
                    <input type="hidden" name="extraName" value={person.name} />
                    <input
                      type="hidden"
                      name="extraEmail"
                      value={person.email}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 shrink-0"
                      aria-label={t("extra.remove", { name: person.name })}
                      onClick={() =>
                        setExtra(extra.filter((_, other) => other !== index))
                      }
                    >
                      <X size="14" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-1">
                <Label htmlFor="draw-extra-name" className="text-xs">
                  {t("extra.name")}
                </Label>
                <Input
                  id="draw-extra-name"
                  value={name}
                  onChange={event => setName(event.target.value)}
                  placeholder={t("extra.namePlaceholder")}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="draw-extra-email" className="text-xs">
                  {t("extra.email")}
                </Label>
                <Input
                  id="draw-extra-email"
                  type="email"
                  value={email}
                  onChange={event => setEmail(event.target.value)}
                  placeholder={t("extra.emailPlaceholder")}
                />
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              className="justify-self-start"
              disabled={!name.trim() || !email.trim()}
              onClick={addPerson}
            >
              <UserPlus size="16" className="mr-2" /> {t("extra.add")}
            </Button>
          </fieldset>
          {canExclude && (
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-medium">
                {t("exclusions.title")}
              </legend>
              <p className="text-sm text-muted-foreground">
                {t("exclusions.text")}
              </p>
              {hasLastDraw && (
                <p className="text-sm text-muted-foreground">
                  {t("exclusions.lastTime")}
                </p>
              )}
              {shownExclusions.length > 0 && (
                <ul className="grid gap-1">
                  {shownExclusions.map(exclusion => {
                    const names = {
                      first: nameOf(exclusion.first)!,
                      second: nameOf(exclusion.second)!,
                    }

                    return (
                      <li
                        key={`${exclusion.first} ${exclusion.second}`}
                        className="flex items-center justify-between gap-2 rounded-md bg-secondary px-3 py-1.5 text-sm"
                      >
                        <span className="truncate">
                          {t("exclusions.pair", names)}
                        </span>
                        <input
                          type="hidden"
                          name="exclusionFirst"
                          value={exclusion.first}
                        />
                        <input
                          type="hidden"
                          name="exclusionSecond"
                          value={exclusion.second}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-7 shrink-0"
                          aria-label={t("exclusions.remove", names)}
                          onClick={() =>
                            setExclusions(
                              exclusions.filter(other => other !== exclusion)
                            )
                          }
                        >
                          <X size="14" />
                        </Button>
                      </li>
                    )
                  })}
                </ul>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div className="grid gap-1">
                  <Label htmlFor="draw-exclusion-first" className="text-xs">
                    {t("exclusions.first")}
                  </Label>
                  <Select value={firstKey} onValueChange={setFirst}>
                    <SelectTrigger id="draw-exclusion-first">
                      <SelectValue placeholder={t("exclusions.placeholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {participants.map(({ key, name }) => (
                        <SelectItem key={key} value={key}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="draw-exclusion-second" className="text-xs">
                    {t("exclusions.second")}
                  </Label>
                  <Select value={secondKey} onValueChange={setSecond}>
                    <SelectTrigger id="draw-exclusion-second">
                      <SelectValue placeholder={t("exclusions.placeholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {participants
                        .filter(({ key }) => key !== firstKey)
                        .map(({ key, name }) => (
                          <SelectItem key={key} value={key}>
                            {name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                className="justify-self-start"
                disabled={!firstKey || !secondKey}
                onClick={addExclusion}
              >
                <Ban size="16" className="mr-2" /> {t("exclusions.add")}
              </Button>
            </fieldset>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="draw-budget">
                {t.rich("budget", { small: chunks => <small>{chunks}</small> })}
              </Label>
              <Input
                id="draw-budget"
                name="budget"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                placeholder="25"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="draw-date">{t("date")}</Label>
              <DatePicker
                id="draw-date"
                name="date"
                placeholder={t("datePlaceholder")}
                min={today()}
              />
            </div>
          </div>
        </form>
        <DialogFooter>
          <Button type="submit" form="draw" disabled={pending}>
            {pending ? (
              <LoaderCircle size="16" className="mr-2 animate-spin" />
            ) : (
              <Dices size="16" className="mr-2" />
            )}
            {t("submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
      {confirmation}
    </Dialog>
  )
}
