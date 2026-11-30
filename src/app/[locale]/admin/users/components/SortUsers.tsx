"use client"

import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { UserSort, userSorts } from "@/lib/users/userSorts"

interface Props {
  search: string
  sort: UserSort
}

// Changing the order starts again at the first page.
export const SortUsers = ({ search, sort }: Props) => {
  const t = useTranslations("Admin.users")
  const router = useRouter()

  const onValueChange = (value: string) => {
    const query = new URLSearchParams()
    if (search) query.set("zoek", search)
    if (value !== "naam") query.set("sortering", value)
    const params = query.toString()

    router.push(params ? `/admin/users?${params}` : "/admin/users")
  }

  return (
    <div className="grid gap-2 sm:w-44">
      <Label htmlFor="sort-users">{t("sort")}</Label>
      <Select value={sort} onValueChange={onValueChange}>
        <SelectTrigger id="sort-users">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {userSorts.map(value => (
            <SelectItem key={value} value={value}>
              {t(`sorts.${value}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
