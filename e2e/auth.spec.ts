import { test, expect, createUser, emailsTo, prisma, toasts } from "./fixtures"
import { testEnv } from "./support/env"

test.describe("unauthenticated visitor", () => {
  test("sees the landing page instead of the dashboard", async ({ page }) => {
    await page.goto("/")

    await expect(page).toHaveURL("/")
    await expect(
      page.getByRole("heading", {
        name: "Maak en deel je verlanglijstje, zodat je niet weer sokken krijgt.",
      })
    ).toBeVisible()
  })

  for (const path of [
    "/profile",
    "/profile/bought",
    "/group/some-group/some-wishlist",
    "/wishlist/some-wishlist",
  ]) {
    test(`is sent to login with a callback from ${path}`, async ({ page }) => {
      await page.goto(path)

      await expect(page).toHaveURL(
        `/login?callbackUrl=${encodeURIComponent(path)}`
      )
    })
  }
})

test("logged in user visiting login is redirected to the callback url", async ({
  signIn,
}) => {
  const user = await createUser()
  const page = await signIn(user)

  await page.goto(`/login?callbackUrl=${encodeURIComponent("/profile/bought")}`)

  await expect(page).toHaveURL("/profile/bought")
})

test("login ignores callback urls pointing to other sites", async ({
  signIn,
}) => {
  const user = await createUser()
  const page = await signIn(user)

  await page.goto(
    `/login?callbackUrl=${encodeURIComponent("https://example.com")}`
  )

  await expect(page).toHaveURL("/")
})

test("login with e-mail sends a magic link that signs a new user in", async ({
  page,
}) => {
  const start = new Date()
  const email = `magic-${start.getTime()}@e2e.test`

  await page.goto("/login")
  await page.getByRole("button", { name: "Inloggen met e-mail" }).click()

  const dialog = page.getByRole("dialog")
  await expect(
    dialog.getByText("Je e-mailadres", { exact: true })
  ).toBeVisible()
  await dialog.getByLabel("Je e-mailadres").fill(email)
  await dialog.getByRole("button", { name: "Inloggen" }).click()

  await expect(dialog.getByText("Check je inbox")).toBeVisible()
  await expect(dialog.getByText(email)).toBeVisible()

  await expect.poll(async () => (await emailsTo(email)).length).toBe(1)

  const [loginEmail] = await emailsTo(email)
  expect(loginEmail.subject).toBe("Inloggen bij Niet Weer Sokken")
  expect(loginEmail.from).toBe("Niet Weer Sokken <no-reply@nietweersokken.nl>")

  const mail = await page.context().newPage()
  await mail.setContent(loginEmail.html)
  await expect(mail.locator("html")).toHaveAttribute("lang", "nl")
  await expect(
    mail.getByRole("heading", { name: "Inloggen bij Niet Weer Sokken" })
  ).toBeVisible()
  await expect(mail.getByRole("link", { name: "Inloggen" })).toBeVisible()
  for (const text of [
    "Klik op de knop hieronder om in te loggen.",
    "De knop werkt één keer en 24 uur lang.",
    "Werkt de knop niet? Kopieer dan deze link en plak hem in je browser.",
    "Heb je niet geprobeerd in te loggen? Dan kun je deze e-mail negeren. Zonder de knop kan niemand met je e-mailadres inloggen.",
    "Je krijgt deze e-mail omdat iemand met dit e-mailadres wilde inloggen bij Niet Weer Sokken.",
  ]) {
    await expect(mail.getByText(text)).toBeVisible()
  }
  await mail.close()

  const link = loginEmail.html
    .match(/href="([^"]*\/api\/auth\/callback\/email[^"]*)"/)?.[1]
    ?.replaceAll("&amp;", "&")
  expect(link).toContain(testEnv.NEXTAUTH_URL)

  await page.goto(link!)

  await expect(page).toHaveURL("/")

  const nameDialog = page.getByRole("dialog", { name: "Vul je naam in" })
  await expect(nameDialog).toBeVisible()
  await nameDialog.getByLabel("Voornaam").fill("Magda")
  await nameDialog.getByRole("button", { name: "Opslaan" }).click()

  await expect(nameDialog).toBeHidden()
  await expect(toasts(page)).toContainText("Je gegevens zijn opgeslagen")

  const user = await prisma.user.findUniqueOrThrow({ where: { email } })
  expect(user.firstName).toBe("Magda")
  expect(user.emailVerified).not.toBeNull()
  expect(user.createdAt!.getTime()).toBeGreaterThanOrEqual(start.getTime())
})

test("the login link only holds the page to come back to", async ({ page }) => {
  const email = `callback-${Date.now()}@e2e.test`

  await page.goto(`/login?callbackUrl=${encodeURIComponent("/profile/bought")}`)
  await page.getByRole("button", { name: "Inloggen met e-mail" }).click()

  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("E-mail").fill(email)
  await dialog.getByRole("button", { name: "Inloggen" }).click()

  await expect.poll(async () => (await emailsTo(email)).length).toBe(1)

  const [loginEmail] = await emailsTo(email)
  const link = new URL(
    loginEmail.html
      .match(/href="([^"]*\/api\/auth\/callback\/email[^"]*)"/)![1]
      .replaceAll("&amp;", "&")
  )
  expect(link.searchParams.get("callbackUrl")).toBe(
    `${testEnv.NEXTAUTH_URL}/profile/bought`
  )

  await page.goto(link.href)

  await expect(page).toHaveURL("/profile/bought")
})

test("the login e-mail uses the same red as the app", async ({ page }) => {
  const email = `red-${Date.now()}@e2e.test`

  await page.goto("/login")
  await page.getByRole("button", { name: "Inloggen met e-mail" }).click()

  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("E-mail").fill(email)
  await dialog.getByRole("button", { name: "Inloggen" }).click()

  await expect.poll(async () => (await emailsTo(email)).length).toBe(1)

  const [loginEmail] = await emailsTo(email)
  // The red of the logo, the icons and the primary button in the app.
  const red = "rgb(219, 36, 60)"

  const mail = await page.context().newPage()
  await mail.setContent(loginEmail.html)
  const button = mail.getByRole("link", { name: "Inloggen" })
  await expect(button).toHaveCSS("background-color", red)
  await expect(button).toHaveCSS("color", "rgb(255, 255, 255)")
  await expect(button.locator("xpath=ancestor::table[1]")).toHaveCSS(
    "border-color",
    red
  )
  await expect(mail.getByRole("link", { name: "Niet Weer Sokken" })).toHaveCSS(
    "color",
    red
  )
  await mail.close()
})

test("the login e-mail shows the link to copy when the button doesn't work", async ({
  page,
}) => {
  const email = `copy-${Date.now()}@e2e.test`

  await page.goto("/login")
  await page.getByRole("button", { name: "Inloggen met e-mail" }).click()

  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("E-mail").fill(email)
  await dialog.getByRole("button", { name: "Inloggen" }).click()

  await expect.poll(async () => (await emailsTo(email)).length).toBe(1)

  const [loginEmail] = await emailsTo(email)
  const mail = await page.context().newPage()
  await mail.setContent(loginEmail.html)
  const href = await mail
    .getByRole("link", { name: "Inloggen" })
    .getAttribute("href")
  expect(href).toContain("/api/auth/callback/email")
  const copy = mail.getByRole("link", { name: href!, exact: true })
  await expect(copy).toBeVisible()
  await expect(copy).toHaveAttribute("href", href!)
  await mail.close()

  await page.goto(href!)

  await expect(page).toHaveURL("/")
})

test("the login e-mail fits on a phone", async ({ page, browser }) => {
  const email = `phone-${Date.now()}@e2e.test`

  await page.goto("/login")
  await page.getByRole("button", { name: "Inloggen met e-mail" }).click()

  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("E-mail").fill(email)
  await dialog.getByRole("button", { name: "Inloggen" }).click()

  await expect.poll(async () => (await emailsTo(email)).length).toBe(1)

  const [loginEmail] = await emailsTo(email)
  const phone = await browser.newPage({
    viewport: { width: 375, height: 667 },
    isMobile: true,
  })
  await phone.setContent(loginEmail.html)
  await expect(phone.getByRole("link", { name: "Inloggen" })).toBeInViewport()
  expect(
    await phone.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(375)
  await phone.close()
})

test("an address gets at most three login e-mails in ten minutes", async ({
  page,
}) => {
  const email = `flood-${Date.now()}@e2e.test`

  for (let attempt = 0; attempt < 4; attempt++) {
    await page.goto("/login")
    await page.getByRole("button", { name: "Inloggen met e-mail" }).click()

    const dialog = page.getByRole("dialog")
    await dialog.getByLabel("E-mail").fill(email)
    await dialog.getByRole("button", { name: "Inloggen" }).click()
    await expect(dialog.getByText("Check je inbox")).toBeVisible()
  }

  expect(await emailsTo(email)).toHaveLength(3)
})

test("closing the login dialog lets you fix a typo in your e-mail address", async ({
  page,
}) => {
  const email = `typo-${Date.now()}@e2e.test`

  await page.goto("/login")
  await page.getByRole("button", { name: "Inloggen met e-mail" }).click()
  const dialog = page.getByRole("dialog")
  await dialog
    .getByLabel("E-mail")
    .fill(email.replace("@e2e.test", "@e2e.tset"))
  await dialog.getByRole("button", { name: "Inloggen" }).click()
  await expect(dialog.getByText("Check je inbox")).toBeVisible()

  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "Inloggen met e-mail" }).click()
  await expect(dialog.getByLabel("E-mail")).toHaveValue("")
  await dialog.getByLabel("E-mail").fill(email)
  await dialog.getByRole("button", { name: "Inloggen" }).click()

  await expect(dialog.getByText(email)).toBeVisible()
  await expect.poll(async () => (await emailsTo(email)).length).toBe(1)
})

test("a login e-mail that can't be sent shows an error", async ({ page }) => {
  const email = `failed-${Date.now()}@e2e.test`
  await page.route("**/api/auth/signin/email", route =>
    route.fulfill({
      json: {
        url: `${testEnv.NEXTAUTH_URL}/api/auth/error?error=EmailSignin`,
      },
    })
  )

  await page.goto("/login")
  await page.getByRole("button", { name: "Inloggen met e-mail" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("E-mail").fill(email)
  await dialog.getByRole("button", { name: "Inloggen" }).click()

  await expect(toasts(page)).toContainText(
    "De e-mail kon niet worden verstuurd. Probeer het later nog eens."
  )
  await expect(dialog.getByText("Check je inbox")).toHaveCount(0)
  await expect(dialog.getByLabel("E-mail")).toHaveValue(email)
})

test("login with Google redirects to the Google consent screen", async ({
  page,
}) => {
  await page.route("https://accounts.google.com/**", route =>
    route.fulfill({ body: "Google" })
  )

  await page.goto(`/login?callbackUrl=${encodeURIComponent("/profile")}`)
  await page.getByRole("button", { name: "Inloggen met Google" }).click()

  await page.waitForURL(/accounts\.google\.com/)
  expect(
    (await page.context().cookies()).find(
      ({ name }) => name === "next-auth.callback-url"
    )?.value
  ).toBe(encodeURIComponent(`${testEnv.NEXTAUTH_URL}/profile`))

  const url = new URL(page.url())
  expect(url.searchParams.get("client_id")).toBe(testEnv.GOOGLE_CLIENT_ID)
  expect(url.searchParams.get("redirect_uri")).toBe(
    `${testEnv.NEXTAUTH_URL}/api/auth/callback/google`
  )
})

test("user without a first name is asked for it", async ({ signIn }) => {
  const user = await createUser({ firstName: null })
  const page = await signIn(user)

  await page.goto("/")

  const nameDialog = page.getByRole("dialog", { name: "Vul je naam in" })
  await expect(nameDialog).toBeVisible()
  await expect(nameDialog.getByRole("button")).toHaveText(["Opslaan"])
  await page.keyboard.press("Escape")
  await expect(nameDialog).toBeVisible()
  await nameDialog.getByLabel("Voornaam").fill("Nina")
  await nameDialog.getByRole("button", { name: "Opslaan" }).click()

  await expect(nameDialog).toBeHidden()
  await expect
    .poll(async () => {
      const { firstName } = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      })
      return firstName
    })
    .toBe("Nina")

  await page.reload()
  await expect(page.getByText("Wat je volgt")).toBeVisible()
  await expect(nameDialog).toBeHidden()
})

test("logging out ends the session", async ({ signIn }) => {
  const user = await createUser()
  const page = await signIn(user)

  await page.goto("/profile")
  const account = page.getByRole("region", { name: "Account" })
  await expect(account).toContainText(`Ingelogd als ${user.email}.`)
  await account.getByRole("button", { name: "Uitloggen" }).click()

  await expect(page).toHaveURL(/\/login/)
  await expect
    .poll(() =>
      prisma.session.count({ where: { sessionToken: user.sessionToken } })
    )
    .toBe(0)
})

test("the header links to the dashboard and your profile", async ({
  signIn,
}) => {
  const user = await createUser({ name: "Pieter Post" })
  const page = await signIn(user)
  const header = page.locator("header")

  await page.goto("/profile/bought")
  await expect(header.getByRole("button")).toHaveCount(0)
  await expect(header.getByText("PP")).toBeVisible()

  await header.getByRole("link", { name: "Niet Weer Sokken" }).click()
  await expect(page).toHaveURL("/")

  await header.getByRole("link", { name: "Je profiel" }).click()
  await expect(page).toHaveURL("/profile")
  await page.getByRole("link", { name: "Gekochte cadeaus" }).click()
  await expect(page).toHaveURL("/profile/bought")
})

test("only admins see the link to the admin on their profile", async ({
  signIn,
}) => {
  const user = await createUser()
  const page = await signIn(user)

  await page.goto("/profile")

  await expect(page.getByRole("button", { name: "Uitloggen" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0)
})

test("the old profile pages for wishlists and groups go to the dashboard", async ({
  signIn,
}) => {
  const user = await createUser()
  const page = await signIn(user)

  for (const path of ["/profile/wishlists", "/profile/groups"]) {
    await page.goto(path)
    await expect(page).toHaveURL("/")
  }
})

test("using the app remembers when you were last seen, once a day", async ({
  signIn,
}) => {
  const user = await createUser()
  const lastSeenAt = async () =>
    (await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).lastSeenAt
  const page = await signIn(user)

  await page.goto("/")
  await expect.poll(lastSeenAt).not.toBeNull()

  const anHourAgo = new Date(Date.now() - 60 * 60 * 1000)
  await prisma.user.update({
    where: { id: user.id },
    data: { lastSeenAt: anHourAgo },
  })
  await page.goto("/profile")
  await expect(page.getByRole("heading", { name: "Profiel" })).toBeVisible()
  expect(await lastSeenAt()).toEqual(anHourAgo)

  const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
  await prisma.user.update({
    where: { id: user.id },
    data: { lastSeenAt: twoDaysAgo },
  })
  await page.goto("/")
  await expect
    .poll(async () => (await lastSeenAt())!.getTime())
    .toBeGreaterThan(Date.now() - 60 * 1000)
})
