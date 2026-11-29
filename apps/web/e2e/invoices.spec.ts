import { expect, test } from "@playwright/test";

test("an operator uploads an invoice and can find and download it", async ({ page, request }) => {
  const email = process.env.PLAYWRIGHT_OPERATOR_EMAIL;
  const password = process.env.PLAYWRIGHT_OPERATOR_PASSWORD;
  const adminEmail = process.env.PLAYWRIGHT_ADMIN_EMAIL;
  const adminPassword = process.env.PLAYWRIGHT_ADMIN_PASSWORD;
  test.skip(!email || !password || !adminEmail || !adminPassword, "Supply dedicated ADMIN and OPERATOR accounts.");
  if (!email || !password || !adminEmail || !adminPassword) return;
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });

  const supplierName = process.env.PLAYWRIGHT_INVOICE_SUPPLIER ?? `Invoice browser supplier ${Date.now()}`;
  const webOrigin = new URL(test.info().project.use.baseURL!).origin;
  const login = await request.post("/api/auth/login", {
    headers: { Origin: webOrigin }, data: { email: adminEmail, password: adminPassword },
  });
  expect(login.ok()).toBe(true);
  const supplier = await request.post("/api/suppliers", {
    headers: { Origin: webOrigin }, data: { name: supplierName, tallyLedgerName: "Invoice browser ledger" },
  });
  expect(supplier.status()).toBe(201);
  const { id: supplierId } = await supplier.json();

  await page.goto("/invoices/upload");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/suppliers$/);
  await page.getByRole("navigation", { name: "Dashboard" }).getByRole("link", { name: "Invoices" }).click();
  await page.getByRole("link", { name: "Upload invoice" }).click();
  await expect(page).toHaveURL(/\/invoices\/upload$/);

  await expect(
    page.getByRole("combobox", {
      name: "Supplier",
      exact: true,
    })
  ).toBeVisible();
  const fileName = `invoice-${supplierName}.png`;
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+yZ1kAAAAASUVORK5CYII=", "base64");
  const supplierSelect = page.getByRole("combobox", { name: "Supplier", exact: true });
  await supplierSelect.selectOption({ label: supplierName });
  await page.getByLabel("Invoice file").setInputFiles({ name: fileName, mimeType: "image/png", buffer: png });
  await expect(supplierSelect).toHaveValue(supplierId);
  await page.getByRole("button", { name: "Upload invoice" }).click();
  await expect(page.getByRole("heading", { name: fileName })).toBeVisible();

  await expect(page.getByText("Needs review", { exact: true })).toBeVisible();
  const handle = page.getByRole("separator", { name: "Resize document and review panels" });
  await expect(handle).toBeVisible();
  const initialWidth = await handle.getAttribute("aria-valuenow");
  expect(initialWidth).toBeTruthy();
  await handle.focus();
  await handle.press("ArrowRight");
  await expect(handle).not.toHaveAttribute("aria-valuenow", initialWidth!);

  await page.getByLabel("Buyer name").fill("Review test buyer");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(handle).toBeHidden();
  await expect(page.getByLabel("Buyer name")).toHaveValue("Review test buyer");
  await page.getByRole("button", { name: "Save corrections" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Corrections saved." })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Buyer name")).toHaveValue("Review test buyer");

  const invoicePath = new URL(page.url()).pathname;
  const duplicateRetry = await page.request.post("/api" + invoicePath + "/extraction/retry", { headers: { Origin: webOrigin } });
  expect(duplicateRetry.status()).toBe(409);

  const reviewPath = "/api" + invoicePath;
  const saved = await (await page.request.get(reviewPath)).json();
  const ready = await page.request.patch(reviewPath, { headers: { Origin: webOrigin }, data: {
    version: saved.version, invoiceNumber: "TEST-" + Date.now(), invoiceDate: "2026-11-25",
    supplierGstin: null, buyerName: "Review test buyer", buyerGstin: null, currency: "INR",
    taxableAmount: "100", cgstAmount: null, sgstAmount: null, igstAmount: null, totalTax: "0", invoiceTotal: "100",
    lines: [{ description: "Supplies", hsnSac: null, quantity: "1", unitPrice: "100", taxableAmount: "100",
      taxRate: null, cgstAmount: null, sgstAmount: null, igstAmount: null, totalAmount: "100" }],
  } });
  expect(ready.ok()).toBe(true);
  await page.reload();
  await page.getByRole("button", { name: "Approve invoice" }).click();
  await page.getByRole("dialog", { name: "Approve invoice" }).getByRole("button", { name: "Confirm approve" }).click();
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();
  await expect(page.getByText(/^Approved \(version /)).toBeVisible();

  const viewLink = page.getByRole("link", { name: "View file" });
  const downloadLink = page.getByRole("link", { name: "Download file" });
  const path = await viewLink.getAttribute("href");
  expect(path).toBeTruthy();
  if (!path) throw new Error("Missing invoice file URL");
  const file = await page.request.get(path);
  expect(file.status()).toBe(200);
  expect(file.headers()["content-type"]).toBe("image/png");
  expect(await file.body()).toEqual(png);
  expect((await request.get(path)).ok()).toBe(true);
  const download = await page.request.get((await downloadLink.getAttribute("href"))!);
  expect(download.headers()["content-disposition"]).toMatch(/^attachment/);

  await page.getByRole("link", { name: "Back to invoices" }).click();
  await page.getByLabel("Search invoices").fill(supplierName);
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByRole("link", { name: fileName })).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: `Open account menu for ${email}` }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get(path)).status()).toBe(401);
});
