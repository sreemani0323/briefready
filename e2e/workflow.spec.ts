import { expect, test } from "@playwright/test";

const REQUEST = "Hi, need a website for my bakery ASAP. People should see the menu, maybe online booking.";

test("a pasted request becomes a brief that can be copied", async ({ page }) => {
  await page.goto("/");
  await page.locator("#request").fill(REQUEST);
  // Words that were typed but not reviewed yet survive a refresh too.
  await page.reload();
  await expect(page.locator("#request")).toHaveValue(REQUEST);
  await page.getByRole("button", { name: "Review request" }).click();
  await expect(page.locator(".group.confirmed")).toContainText("“website for my bakery”");
  await expect(page.locator(".group.unclear")).toContainText("ASAP");
  await expect(page.locator(".group.missing")).toContainText("Which pages are needed");
  await page.getByRole("button", { name: "Copy brief" }).first().click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("WEBSITE FOR MY BAKERY");
  expect(copied).toContain("To be confirmed: the client said “ASAP”");
  // A point in the client's own words is shown once. After rewording, the proof stays beside it.
  await expect(page.locator(".group.confirmed textarea")).toHaveCount(0);
  await page.locator(".document").getByLabel("Deliverable").fill("Bakery website");
  await page.keyboard.press("Enter");
  await expect(page.locator(".group.confirmed textarea")).toHaveValue("Bakery website");
  await expect(page.locator(".group.confirmed")).toContainText("Client: “website for my bakery”");
  // On paper there is only the brief.
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".sheet")).toBeVisible();
  for (const hidden of [".bar", ".work", ".messages"]) await expect(page.locator(hidden)).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  // A refresh must not lose the work.
  await page.reload();
  await expect(page.locator(".group.confirmed")).toContainText("website for my bakery");
  // A second tab shows the same draft, and both follow each other's changes.
  const second = await page.context().newPage();
  await second.goto("/");
  await second.locator(".notes textarea").fill("Called the client");
  await expect(page.locator(".notes textarea")).toHaveValue("Called the client");
  await page.getByRole("button", { name: "New request" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.locator("#request")).toHaveValue("");
  await expect(second.locator("#request")).toBeVisible();
});

test("the client answers on a phone and the open brief becomes ready", async ({ page, browser }) => {
  await page.goto("/");
  await page.locator("#request").fill(REQUEST);
  await page.getByRole("button", { name: "Review request" }).click();
  await page.getByRole("button", { name: "Create client link" }).click();
  await page.waitForURL(/\/b\//);
  await expect(page.locator("#ask-title").filter({ visible: true })).toBeInViewport();
  const link = (await page.getByRole("link", { name: "See their page" }).getAttribute("href"))!;
  expect(decodeURIComponent((await page.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href"))!)).toContain(link);

  const phone = await (await browser.newContext({ viewport: { width: 375, height: 812 } })).newPage();
  await phone.goto(link);
  await phone.getByLabel(/What date do you need/).fill("soon");
  await phone.getByLabel(/Which pages/).fill("Home, Menu and Contact");
  // The client closes the page half-way and comes back.
  await phone.reload();
  await expect(phone.getByLabel(/Which pages/)).toHaveValue("Home, Menu and Contact");
  await phone.getByLabel(/Who will provide/).fill("I will send the text and photos by 5 January");
  await phone.getByLabel(/call this finished/).fill("People can see the menu on their phone");
  await phone.getByLabel(/online booking/).fill("No thanks");
  await phone.getByRole("button", { name: "Send answers" }).click();
  await expect(phone.getByText("Thank you, your answers were sent.")).toBeVisible();

  // The vague answer is asked again on the same page.
  await phone.getByLabel(/You said “soon”/).fill("20 January 2027");
  await phone.getByRole("button", { name: "Send answers" }).click();
  await expect(phone.getByText("Nothing else is needed.")).toBeVisible();

  const seen = (selector: string) => page.locator(selector).filter({ visible: true });
  await expect(seen(".state")).toHaveText("Ready to start", { timeout: 30_000 });
  await expect(seen(".document")).toContainText("Not included");
  // The page before saving stays hidden in memory. Links must reach the visible one.
  for (const [name, id] of [["Brief", "#brief-title"], ["Review", "#review-title"], ["Questions", "#ask-title"]]) {
    await page.getByRole("link", { name, exact: true }).click();
    await expect(seen(id)).toBeInViewport();
  }
});
