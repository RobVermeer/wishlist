import Form from "next/form"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getTranslations } from "next-intl/server"
import { UserSort } from "@/lib/users/userSorts"

interface Props {
  search: string
  sort: UserSort
}

export const SearchUsers = async ({ search, sort }: Props) => {
  const t = await getTranslations("Admin")

  return (
    <Form action="/admin/users" className="grid flex-1 gap-2">
      <Label htmlFor="search-users">{t("users.search")}</Label>
      <div className="flex gap-2">
        <Input
          id="search-users"
          name="zoek"
          type="search"
          defaultValue={search}
        />
        <Button type="submit" variant="outline">
          {t("users.searchButton")}
        </Button>
      </div>
      {sort !== "naam" && <input type="hidden" name="sortering" value={sort} />}
    </Form>
  )
}
