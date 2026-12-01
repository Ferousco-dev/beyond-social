import { stack, USER_STATE } from "./support/stack";
import { expect, expectNoErrorScreen, test } from "./support/watch";

test.use({ storageState: USER_STATE });

/** How many times each fake provider was asked, so a test proves the real flow reached it. */
async function providerCalls(): Promise<Record<string, number>> {
  return (await (await fetch(`${stack.fakeUrl}/calls`)).json()) as Record<string, number>;
}

test("idea to finished video to post: the whole journey, with fake generation", async ({ page }) => {
  test.setTimeout(240_000);

  await page.goto("/dashboard/videos/new");
  const idea = page.getByPlaceholder(/promo for our new serum/iu);
  await idea.fill("A 15-second promo for a bakery's new chocolate cake");
  await page.getByRole("button", { name: "Generate video" }).last().click();

  const review = page.getByRole("dialog");
  await expect(review.getByText(/final review/iu)).toBeVisible({ timeout: 60_000 });
  await expect(review.getByText(/\d+ credits/iu)).toBeVisible();
  await review.getByRole("button", { name: "Generate video" }).click();
  await review.getByRole("button", { name: "Confirm and generate" }).click();

  await page.waitForURL(/\/editor\//u, { timeout: 60_000 });
  await expectNoErrorScreen(page);
  await expect(page.getByText(/added to your timeline/iu)).toBeVisible({ timeout: 120_000 });
  const calls = await providerCalls();
  expect(Object.keys(calls).some((name) => name.startsWith("kie.task")), "the fake video provider was asked to render").toBe(true);
  expect(calls.gemini ?? 0, "our AI wrote the brief").toBeGreaterThan(0);

  await expect(page.getByText(/^Saved$/u)).toBeVisible({ timeout: 30_000 });

  await page.getByRole("button", { name: /^Export$/u }).click();
  const post = page.getByRole("dialog");
  await expect(post.getByText("Post your video")).toBeVisible();
  await expect(post.getByRole("button", { name: /save to laptop/iu })).toBeVisible();
  await post.getByRole("button", { name: /close/iu }).click();
});

test("the editor's AI chat edits a project and the change is saved", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/dashboard/projects");
  await page.locator('a[href^="/editor/"]').first().click();
  await page.waitForURL(/\/editor\//u);

  await page.getByRole("button", { name: /add a title at the start/iu }).click();
  await expect(page.getByText(/working/iu)).toHaveCount(0, { timeout: 60_000 });

  await expect(page.getByText(/^Saved$/u)).toBeVisible({ timeout: 30_000 });
  await expectNoErrorScreen(page);
});

test("Discover finds posts for a topic", async ({ page }) => {
  await page.goto("/dashboard/trends");
  await page.getByRole("searchbox").or(page.getByRole("textbox")).first().fill("cake");
  await page.keyboard.press("Enter");
  await expect(page.getByText(/Showing \d+ of \d+ for/u)).toBeVisible({ timeout: 90_000 });
});

test("a notification setting stays switched after a reload", async ({ page }) => {
  await page.goto("/dashboard/settings/notifications");
  const toggle = page.getByRole("switch").first();
  const before = await toggle.getAttribute("aria-checked");
  await toggle.click();
  await expect(toggle).not.toHaveAttribute("aria-checked", before ?? "");
  await page.reload();
  await expect(page.getByRole("switch").first()).not.toHaveAttribute("aria-checked", before ?? "");
});

test("an idea that is already there shows as one line, and Edit opens it", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("bs:generate-draft", JSON.stringify({ idea: "A short promo for our new vitamin C serum" })));
  await page.goto("/dashboard/videos/new");
  await expect(page.getByText("A short promo for our new vitamin C serum")).toBeVisible();
  await expect(page.getByPlaceholder(/promo for our new serum/iu)).toHaveCount(0);
  await page.getByRole("button", { name: "Edit" }).first().click();
  await expect(page.getByPlaceholder(/promo for our new serum/iu)).toHaveValue("A short promo for our new vitamin C serum");
});

test("typing in Extras says our AI will add it when you generate", async ({ page }) => {
  await page.goto("/dashboard/videos/new");
  await page.getByPlaceholder(/want something different/iu).fill("End with the code SAVE20");
  await expect(page.getByText("Our AI adds this to your script when you press Generate video.")).toBeVisible();
});

test("after Generate asks for an idea, the box stays open while you type it", async ({ page }) => {
  await page.goto("/dashboard/videos/new");
  await page.getByRole("button", { name: "Generate video" }).last().click();
  await expect(page.getByText("Say what the video is about in a sentence or two.")).toBeVisible();
  const box = page.getByPlaceholder(/promo for our new serum/iu);
  await box.pressSequentially("A cake promo");
  await expect(box).toHaveValue("A cake promo");
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
});

/** A small real PNG, so the upload and the server's type check both pass. */
const PHOTO = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("a photo added with + is read by our AI and opens the video", async ({ page }) => {
  test.setTimeout(180_000);
  const before = (await providerCalls()).gemini ?? 0;

  await page.goto("/dashboard/new");
  await page.getByRole("button", { name: /start with my own idea/iu }).click();
  await page.getByLabel("What is the video about?").fill("A short promo for our new glow serum");
  await page.locator('input[type="file"]').setInputFiles({ name: "serum.png", mimeType: "image/png", buffer: PHOTO });
  await expect(page.getByRole("button", { name: "Remove serum.png" })).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "Continue" }).click();

  await page.waitForURL(/\/dashboard\/videos\/new/u);
  await expect(page.getByText("1 file")).toBeVisible({ timeout: 90_000 });
  expect((await providerCalls()).gemini ?? 0, "our AI looked at the photo").toBeGreaterThan(before);

  await page.getByRole("button", { name: "Generate video" }).last().click();
  await expect(page.getByRole("dialog").getByText("Your photo opens the video")).toBeVisible({ timeout: 60_000 });
});

test("Plan my week writes ideas, and Make this opens one in the form", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/dashboard/new");
  const week = page.getByRole("region", { name: "Your week" });
  const plan = week.getByRole("button", { name: "Plan my week" });
  if (await plan.isVisible()) await plan.click();
  const makeButtons = week.getByRole("button", { name: /^Make this:/u });
  await expect(makeButtons.first()).toBeVisible({ timeout: 60_000 });
  expect(await makeButtons.count()).toBeGreaterThanOrEqual(3);

  const label = (await makeButtons.first().getAttribute("aria-label")) ?? "";
  await makeButtons.first().click();
  await page.waitForURL(/\/dashboard\/videos\/new/u);
  await expectNoErrorScreen(page);
  await expect(page.getByText(label.replace(/^Make this: /u, ""), { exact: false }).first()).toBeVisible({ timeout: 60_000 });
});
