import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

test("Overview renders live invoice and Tally data in both themes", async ({ page }) => {
  const email = process.env.PLAYWRIGHT_ADMIN_EMAIL;
  const password = process.env.PLAYWRIGHT_ADMIN_PASSWORD;
  test.skip(!email || !password || process.env.PLAYWRIGHT_MOCK_TALLY !== "1",
    "Use a dedicated admin account and the isolated mock Tally stack.");
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1440, height: 960 });
  const origin = new URL(test.info().project.use.baseURL!).origin;
  const headers = { Origin: origin };
  expect((await page.request.post("/api/auth/login", { headers, data: { email, password } })).ok()).toBe(true);
  const supplier = await page.request.post("/api/suppliers", {
    headers, data: { name: "Demo Office Supplies", tallyLedgerName: "LedgerMind Demo Supplier" },
  });
  expect(supplier.status()).toBe(201);
  const { id: supplierId } = await supplier.json();
  const prefix = Date.now();
  const samples = [
    { name: "Facilities maintenance", amount: 18_500, state: "post" },
    { name: "Office supply subscription", amount: 7_600, state: "post" },
    { name: "Managed IT services", amount: 32_400, state: "verify" },
    { name: "Warehouse equipment", amount: 124_600, state: "approve" },
    { name: "Stationery replenishment", amount: 4_875, state: "review" },
    { name: "Workstation accessories", amount: 28_200, state: "review" },
    { name: "Office lighting", amount: 9_450, state: "review" },
  ];
  const outcomes: { path: string; state: string }[] = [];
  for (const [index, { name, amount, state }] of samples.entries()) {
    const number = `DEMO-${state === "verify" ? "UNKNOWN-" : ""}${prefix}-${index + 1}`;
    const upload = await page.request.post("/api/invoices/upload", { headers, multipart: {
      supplierId,
      file: {
        name: `${name}.pdf`, mimeType: "application/pdf",
        buffer: Buffer.from(`%PDF-1.7\n${number}\n%%EOF\n`),
      },
    } });
    expect(upload.status()).toBe(201);
    const path = `/api/invoices/${(await upload.json()).id}`;
    const initial = await (await page.request.get(path)).json();
    const saved = await page.request.patch(path, { headers, data: {
      version: initial.version, invoiceNumber: number, invoiceDate: "2026-11-30", currency: "INR",
      supplierGstin: null, buyerName: "Demo Buyer", buyerGstin: null,
      taxableAmount: String(amount), cgstAmount: null, sgstAmount: null, igstAmount: null,
      totalTax: "0", invoiceTotal: String(amount),
      lines: [{ description: name, hsnSac: null, quantity: "1", unitPrice: String(amount),
        taxableAmount: String(amount), taxRate: null, cgstAmount: null, sgstAmount: null, igstAmount: null, totalAmount: String(amount) }],
    } });
    expect(saved.ok()).toBe(true);
    if (state === "review") continue;
    const approved = await page.request.post(`${path}/review`, {
      headers, data: { action: "approve", version: (await saved.json()).version },
    });
    expect(approved.ok()).toBe(true);
    if (state === "approve") continue;
    const queued = await page.request.post(`${path}/tally-purchase`, {
      headers, data: { action: "send", version: (await approved.json()).version },
    });
    expect(queued.status()).toBe(202);
    outcomes.push({ path, state: state === "post" ? "SUCCEEDED" : "NEEDS_VERIFICATION" });
  }
  for (const { path, state } of outcomes) {
    await expect.poll(async () => (await (await page.request.get(`${path}/tally-purchase`)).json()).job?.status).toBe(state);
  }

  const renderErrors: string[] = [];
  page.on("pageerror", (error) => renderErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && /hydration|encountered a script tag/i.test(message.text())) renderErrors.push(message.text());
  });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Needs review, 3", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Approved, 4", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Posted to Tally, 2", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Tally needs attention, 1", exact: true })).toBeVisible();
  const amount = page.getByRole("table", { name: "Recent invoices" }).getByText("₹1,24,600.00");
  await expect(amount).toBeVisible();
  expect(await amount.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/Geist/i);

  const directory = process.env.PLAYWRIGHT_SCREENSHOT_DIR;
  if (directory) {
    await mkdir(directory, { recursive: true });
    await page.screenshot({ path: join(directory, "overview-light.png"), fullPage: true, animations: "disabled" });
  }
  const geometry = await page.getByRole("heading", { name: "Recent invoices" }).boundingBox();
  const theme = page.getByRole("button", { name: "Change color theme" });
  await theme.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitemradio", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  expect(await page.getByRole("heading", { name: "Recent invoices" }).boundingBox()).toEqual(geometry);
  if (directory) {
    await theme.blur();
    await page.screenshot({ path: join(directory, "overview-dark.png"), fullPage: true, animations: "disabled" });
  }

  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();
  const toggle = page.getByRole("button", { name: "Toggle sidebar" });
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("link", { name: "Invoices", exact: true })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");

  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await toggle.click();
  const navigation = page.getByRole("dialog", { name: "Navigation" });
  await expect(navigation).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(navigation).toBeHidden();
  await page.getByRole("link", { name: "Needs review, 3", exact: true }).click();
  await expect(page).toHaveURL(/\/invoices\?status=NEEDS_REVIEW$/);
  await expect(page.getByRole("button", { name: "Needs review", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(renderErrors).toEqual([]);

  const operatorEmail = process.env.PLAYWRIGHT_OPERATOR_EMAIL;
  const operatorPassword = process.env.PLAYWRIGHT_OPERATOR_PASSWORD;
  if (operatorEmail && operatorPassword) {
    const operator = await page.context().browser()!.newContext({ baseURL: origin });
    try {
      expect((await operator.request.post("/api/auth/login", {
        headers, data: { email: operatorEmail, password: operatorPassword },
      })).ok()).toBe(true);
      const operatorPage = await operator.newPage();
      await operatorPage.goto("/dashboard");
      await expect(operatorPage.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
      await expect(operatorPage.getByRole("heading", { name: "Tally synchronization" })).toHaveCount(0);
      await expect(operatorPage.getByRole("link", { name: "Sync Monitor", exact: true })).toHaveCount(0);
    } finally {
      await operator.close();
    }
  }
});
