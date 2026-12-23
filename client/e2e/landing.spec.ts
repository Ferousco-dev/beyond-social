import { expect, expectNoErrorScreen, test } from "./support/watch";

const PUBLIC_PAGES = ["/", "/pricing", "/blog", "/help", "/privacy", "/terms", "/security", "/status", "/login", "/signup", "/forgot-password"];

for (const path of PUBLIC_PAGES) {
  test(`public page ${path} opens with its content and no errors`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status(), `${path} answered`).toBeLessThan(400);
    await expect(page.locator("h1:visible, h2:visible").first()).toBeVisible();
    await expectNoErrorScreen(page);
  });
}

test("every link on the landing page goes somewhere real", async ({ page, request }) => {
  await page.goto("/");
  const hrefs = await page.locator("a[href]").evaluateAll((links) => links.map((a) => a.getAttribute("href") ?? ""));
  const internal = [...new Set(hrefs.filter((href) => href.startsWith("/") && !href.startsWith("//")).map((href) => href.split("#")[0] || "/"))];
  expect(internal.length, "the landing page has links").toBeGreaterThan(3);
  for (const href of internal) {
    const response = await request.get(href, { maxRedirects: 5 });
    expect(response.status(), `link ${href}`).toBeLessThan(400);
  }
});

test("the landing page's main buttons lead to sign-up and pricing", async ({ page }) => {
  await page.goto("/");
  const start = page.getByRole("link", { name: /get started|start free|try it|sign up/iu }).first();
  await expect(start).toBeVisible();
  await start.click();
  await expect(page).toHaveURL(/\/(signup|login|dashboard)/u);
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Open menu" });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("link", { name: /pricing/iu }).locator("visible=true").first().click();
  await expect(page).toHaveURL(/\/pricing/u);
});

test.describe("a first visit", () => {
  test.use({ returning: false });
  test("shows the cookie notice, and Accept closes it for good", async ({ page }) => {
    await page.goto("/");
    const notice = page.getByRole("region", { name: "Cookie notice" });
    await expect(notice).toBeVisible();
    await notice.getByRole("button", { name: "Accept" }).click();
    await expect(notice).toBeHidden();
    await page.reload();
    await expect(page.getByRole("region", { name: "Cookie notice" })).toBeHidden();
  });
});

test("the homepage shows the five steps, every FAQ answer and a WhatsApp chat link", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("#how ol > li")).toHaveCount(5);
  await expect(page.locator("#faq details")).toHaveCount(10);
  const whatsapp = page.getByRole("link", { name: "Chat with us on WhatsApp" });
  await expect(whatsapp).toBeVisible();
  await expect(whatsapp).toHaveAttribute("href", "https://wa.me/6580330585");
});

test("the header shrinks into a floating bar once the page scrolls", async ({ page }) => {
  await page.goto("/");
  const bar = page.locator("header > div").first();
  await expect(bar).toHaveAttribute("data-scrolled", "false");
  const before = (await bar.boundingBox())?.height ?? 0;
  await page.mouse.wheel(0, 900);
  await expect(bar).toHaveAttribute("data-scrolled", "true");
  await expect.poll(async () => (await bar.boundingBox())?.height ?? 0).toBeLessThan(before);
});

test("the homepage switches between light and dark", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Switch to dark mode" }).first().click();
  await expect(page.locator("html")).toHaveClass(/dark/u);
  await page.getByRole("button", { name: "Switch to light mode" }).first().click();
  await expect(page.locator("html")).not.toHaveClass(/dark/u);
});

test("how it works stays on screen and scrolling moves through all five steps", async ({ page }) => {
  await page.goto("/");
  const section = page.locator("#how");
  const last = section.locator("li").last();
  await section.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY));
  await expect(section.getByRole("heading", { level: 2 })).toBeInViewport();
  await expect(last).not.toBeInViewport({ ratio: 0.9 });
  await section.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().bottom + window.scrollY - window.innerHeight));
  await expect(section.getByRole("heading", { level: 2 })).toBeInViewport();
  await expect(last).toBeInViewport({ ratio: 0.9 });
});

test("the footer's company links leave for the company site and there is no community link", async ({ page }) => {
  await page.goto("/");
  const footer = page.locator("footer");
  await expect(footer.getByRole("link", { name: "About" })).toHaveAttribute("href", "https://beyondwebsg.com");
  await expect(footer.getByRole("link", { name: "Community" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Blog" })).toBeVisible();
});
