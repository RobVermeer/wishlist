// The orders of the admin user list, as they appear in the URL. The first
// one is the default and stays out of the URL.
export const userSorts = ["naam", "nieuwste"] as const

export type UserSort = (typeof userSorts)[number]

export const parseUserSort = (value: unknown): UserSort =>
  userSorts.find(sort => sort === value) ?? "naam"
