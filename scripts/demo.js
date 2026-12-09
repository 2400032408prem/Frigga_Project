import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { openFixture } from "./fixture.js";

const fixture = await openFixture();
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
  });
  const page = await browser.newPage({
    viewport: { width: 1200, height: 950 },
  });
  await page.goto(fixture.url);
  await page.getByText("Your board is clear").waitFor();
  await mkdir("docs", { recursive: true });
  async function newItem(title, note, author, priority, captureForm = false) {
    await page.getByRole("button", { name: "New handoff" }).click();
    await page.getByLabel("Title", { exact: true }).fill(title);
    await page.getByLabel("Next step").fill(note);
    await page.getByLabel("Reported by").fill(author);
    await page.getByLabel("Priority").selectOption(priority);
    if (captureForm) {
      await page.locator("form").screenshot({ path: "docs/create-handoff.png" });
    }
    await page.getByRole("button", { name: "Save handoff" }).click();
    await page.getByRole("heading", { name: title }).waitFor();
  }
  await newItem(
    "Verify the nightly backup",
    "Check the restore report before the morning shift signs off.",
    "Mira",
    "Routine",
    true,
  );
  await page.getByRole("button", { name: "Claim", exact: true }).click();
  await page.getByLabel("Your name").fill("   ");
  await page.getByRole("button", { name: "Save handoff" }).click();
  await page.getByRole("alert").filter({ hasText: /owner/ }).waitFor();
  await page.locator("article").screenshot({ path: "docs/claim-validation.png" });
  await page.getByLabel("Your name").fill("Ravi");
  await page.getByRole("button", { name: "Save handoff" }).click();
  await page.getByRole("button", { name: "Resolve", exact: true }).click();
  await page
    .getByLabel("Resolution")
    .fill("Restored a sample and verified the checksum.");
  await page.locator("article").screenshot({ path: "docs/resolve-handoff.png" });
  await page.getByRole("button", { name: "Save handoff" }).click();
  await page
    .getByText("Restored a sample and verified the checksum.")
    .waitFor();
  await newItem(
    "Review delayed invoice jobs",
    "Inspect the retry queue after the payment provider maintenance window.",
    "Asha",
    "Urgent",
  );
  await newItem(
    "Watch the warehouse sync",
    "Confirm the next inventory import completes before releasing the daily report.",
    "Lee",
    "Routine",
  );
  const invoice = page.locator("article").filter({ hasText: "Review delayed invoice jobs" });
  const warehouse = page.locator("article").filter({ hasText: "Watch the warehouse sync" });
  const otherClaim = warehouse.getByRole("button", { name: "Claim", exact: true });
  await invoice.getByRole("button", { name: "Claim", exact: true }).click();
  assert.ok(await otherClaim.isDisabled());
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.ok(await otherClaim.isEnabled());
  await invoice.getByRole("button", { name: "Claim", exact: true }).click();
  await page.getByLabel("Your name").fill("Dev");
  await page.getByRole("button", { name: "Save handoff" }).click();
  await page.getByText("Dev", { exact: true }).waitFor();
  await page.reload();
  await page
    .getByRole("heading", { name: "Watch the warehouse sync" })
    .waitFor();
  assert.equal(await page.locator("article").count(), 3);
  await page.screenshot({ path: "docs/board.png", fullPage: true });
  await page.getByRole("button", { name: "Resolved", exact: true }).click();
  assert.equal(await page.locator("article").count(), 1);
  await page.setViewportSize({ width: 375, height: 800 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.getByRole("button", { name: /Refresh/ }).click();
  await page.getByRole("heading", { name: "Verify the nightly backup" }).waitFor();
  assert.equal(await page.locator("article").count(), 1);
  assert.equal(await page.getByRole("button", { name: "Resolved", exact: true }).getAttribute("aria-pressed"), "true");
  await page.screenshot({ path: "docs/resolved-mobile.png", fullPage: true });
  console.log("Browser workflow passed. Five screenshots saved in docs/.");
} finally {
  try {
    await browser?.close();
  } finally {
    await fixture.close();
  }
}
