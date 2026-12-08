import { expect, test } from "@playwright/test";

test("bulk upload keeps successful invoices and retries only the failed file", async ({ page }) => {
  const email = process.env.PLAYWRIGHT_ADMIN_EMAIL;
  const password = process.env.PLAYWRIGHT_ADMIN_PASSWORD;
  test.skip(!email || !password, "Supply a dedicated ADMIN account.");
  test.setTimeout(90_000);
  const origin = new URL(test.info().project.use.baseURL!).origin;
  const login = await page.request.post("/api/auth/login", { headers: { Origin: origin }, data: { email, password } });
  expect(login.ok()).toBe(true);
  const name = `Bulk browser supplier ${Date.now()}`;
  const created = await page.request.post("/api/suppliers", {
    headers: { Origin: origin }, data: { name, tallyLedgerName: "Bulk browser ledger" },
  });
  expect(created.status()).toBe(201);

  let firstRequests = 0;
  let retryRequests = 0;
  await page.route("**/api/invoices/upload", async (route) => {
    const body = route.request().postDataBuffer();
    if (body?.includes(Buffer.from("first-invoice.pdf"))) firstRequests++;
    if (body?.includes(Buffer.from("retry-invoice.pdf")) && ++retryRequests === 1) {
      await route.fulfill({ status: 503, json: { error: "Temporary test failure." } });
      return;
    }
    await route.continue();
  });

  await page.goto("/invoices/upload");
  await page.getByRole("button", { name: "Bulk upload", exact: true }).click();
  await page.getByRole("combobox", { name: "Supplier", exact: true }).click();
  await page.getByRole("option", { name, exact: true }).click();
  await page.getByLabel("Invoice files").setInputFiles([
    { name: "first-invoice.pdf", mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.7\n${name} first\n%%EOF\n`) },
    { name: "retry-invoice.pdf", mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.7\n${name} second\n%%EOF\n`) },
    { name: "invalid.txt", mimeType: "text/plain", buffer: Buffer.from("Not an invoice.") },
  ]);
  await page.getByRole("button", { name: "Upload 2 files" }).click();
  const list = page.getByRole("list", { name: "Invoice upload results" });
  const first = list.getByRole("listitem").filter({ hasText: "first-invoice.pdf" });
  const retry = list.getByRole("listitem").filter({ hasText: "retry-invoice.pdf" });
  await expect(first.getByRole("link", { name: "Open invoice" })).toBeVisible();
  await expect(list.getByText("Choose a PDF, PNG, or JPEG file.")).toBeVisible();
  await expect(retry.getByText(/Temporary test failure/)).toBeVisible();
  await retry.getByRole("button", { name: "Retry upload" }).click();
  await expect(retry.getByRole("link", { name: "Open invoice" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "2 of 3 uploaded" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start another batch" })).toBeEnabled();
  expect(firstRequests).toBe(1);
  expect(retryRequests).toBe(2);
  await first.getByRole("link", { name: "Open invoice" }).click();
  await expect(page.getByRole("heading", { name: "first-invoice.pdf" })).toBeVisible();
});

test("an operator uploads an invoice and can find and download it", async ({ page, request }) => {
  const email = process.env.PLAYWRIGHT_OPERATOR_EMAIL;
  const password = process.env.PLAYWRIGHT_OPERATOR_PASSWORD;
  const adminEmail = process.env.PLAYWRIGHT_ADMIN_EMAIL;
  const adminPassword = process.env.PLAYWRIGHT_ADMIN_PASSWORD;
  test.skip(!email || !password || !adminEmail || !adminPassword, "Supply dedicated ADMIN and OPERATOR accounts.");
  if (!email || !password || !adminEmail || !adminPassword) return;
  test.setTimeout(process.env.PLAYWRIGHT_MOCK_TALLY === "1" ? 150_000 : 90_000);
  await page.setViewportSize({ width: 1440, height: 900 });

  const supplierName = process.env.PLAYWRIGHT_INVOICE_SUPPLIER ?? `Invoice browser supplier ${Date.now()}`;
  const webOrigin = new URL(test.info().project.use.baseURL!).origin;
  const login = await request.post("/api/auth/login", {
    headers: { Origin: webOrigin }, data: { email: adminEmail, password: adminPassword },
  });
  expect(login.ok()).toBe(true);
  const supplier = await request.post("/api/suppliers", {
    headers: { Origin: webOrigin }, data: {
      name: supplierName,
      tallyLedgerName: process.env.PLAYWRIGHT_MOCK_TALLY === "1" ? "LedgerMind Demo Supplier" : "Invoice browser ledger",
    },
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
  const png = Buffer.concat([
    Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+yZ1kAAAAASUVORK5CYII=", "base64"),
    Buffer.from(fileName),
  ]);
  const supplierSelect = page.getByRole("combobox", { name: "Supplier", exact: true });
  await supplierSelect.click();
  await page.getByRole("option", { name: supplierName, exact: true }).click();
  await page.getByLabel("Invoice file").setInputFiles({ name: fileName, mimeType: "image/png", buffer: png });
  await expect(supplierSelect).toHaveText(supplierName);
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
  await expect(page.getByRole("status").filter({ hasText: "Unsaved corrections" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(handle).toBeHidden();
  await expect(page.getByLabel("Buyer name")).toHaveValue("Review test buyer");
  await page.getByRole("button", { name: "Save corrections" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Corrections saved." })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Unsaved corrections" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Buyer name")).toHaveValue("Review test buyer");

  const invoicePath = new URL(page.url()).pathname;
  const duplicateRetry = await page.request.post("/api" + invoicePath + "/extraction/retry", { headers: { Origin: webOrigin } });
  expect(duplicateRetry.status()).toBe(409);

  const reviewPath = "/api" + invoicePath;
  const saved = await (await page.request.get(reviewPath)).json();
  const invoiceNumber = "TEST-" + Date.now();
  const correction = {
    version: saved.version, invoiceNumber, invoiceDate: "2026-11-25",
    supplierGstin: null, buyerName: "Review test buyer", buyerGstin: null, currency: "INR",
    taxableAmount: "100", cgstAmount: null, sgstAmount: null, igstAmount: null, totalTax: "0", invoiceTotal: "100",
    lines: [{ description: "Supplies", hsnSac: null, quantity: "1", unitPrice: "100", taxableAmount: "100",
      taxRate: null, cgstAmount: null, sgstAmount: null, igstAmount: null, totalAmount: "100" }],
  };
  const ready = await page.request.patch(reviewPath, { headers: { Origin: webOrigin }, data: correction });
  expect(ready.ok()).toBe(true);
  await page.reload();
  await page.getByRole("button", { name: "Approve invoice" }).click();
  await page.getByRole("dialog", { name: "Approve invoice" }).getByRole("button", { name: "Confirm approve" }).click();
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();
  await expect(page.getByText(/^Approved \(version /)).toBeVisible();

  if (process.env.PLAYWRIGHT_MOCK_TALLY === "1") {
    const unknownNumber = `DEMO-UNKNOWN-${invoiceNumber}`;
    const secondUpload = await page.request.post("/api/invoices/upload", {
      headers: { Origin: webOrigin },
      multipart: { supplierId, file: { name: "uncertain.png", mimeType: "image/png", buffer: Buffer.concat([png, Buffer.from(unknownNumber)]) } },
    });
    expect(secondUpload.status()).toBe(201);
    const second = await secondUpload.json();
    const secondPath = `/invoices/${second.id}`;
    const secondDetail = await page.request.get(`/api${secondPath}`);
    expect(secondDetail.ok()).toBe(true);
    const corrected = await page.request.patch(`/api${secondPath}`, {
      headers: { Origin: webOrigin }, data: { ...correction, version: (await secondDetail.json()).version, invoiceNumber: unknownNumber },
    });
    expect(corrected.ok(), await corrected.text()).toBe(true);
    const approved = await page.request.post(`/api${secondPath}/review`, {
      headers: { Origin: webOrigin }, data: { action: "approve", version: (await corrected.json()).version },
    });
    expect(approved.ok()).toBe(true);

    const admin = await page.context().browser()!.newContext({ baseURL: webOrigin });
    try {
      expect((await admin.request.post("/api/auth/login", {
        headers: { Origin: webOrigin }, data: { email: adminEmail, password: adminPassword },
      })).ok()).toBe(true);
      const adminPage = await admin.newPage();
      for (const [invoice, number, outcome] of [
        [invoicePath, invoiceNumber, "Posted"],
        [secondPath, unknownNumber, "Needs verification"],
      ]) {
        await adminPage.goto(invoice);
        await adminPage.getByRole("button", { name: "Send to Tally" }).click();
        const accepted = adminPage.waitForResponse((response) =>
          response.url().endsWith("/tally-purchase") && response.request().method() === "POST");
        await adminPage.getByRole("button", { name: "Confirm send" }).click();
        expect((await accepted).status()).toBe(202);
        await adminPage.goto("/sync-monitor");
        const row = adminPage.getByRole("row").filter({ has: adminPage.getByRole("link", { name: number, exact: true }) });
        await expect(row.getByText(outcome, { exact: true })).toBeVisible();
        if (outcome === "Needs verification") {
          const attention = adminPage.getByRole("button", { name: "Needs attention", exact: true });
          await attention.click();
          await expect(attention).toHaveAttribute("aria-pressed", "true");
          await expect(row.getByText("Needs verification", { exact: true })).toBeVisible();
          await adminPage.goto("/invoices?status=APPROVED");
          const jobLink = adminPage.getByRole("link", { name: "Open Tally job for uncertain.png, Needs verification" });
          await expect(jobLink).toBeVisible();
          await jobLink.click();
          await expect(adminPage).toHaveURL(/\/sync-monitor\?jobId=/);
          await row.getByRole("button", { name: "Check Tally" }).click();
          await expect(adminPage.getByRole("status").filter({ hasText: "Tally check complete" })).toBeVisible();
          await expect(row.getByText("Posted", { exact: true })).toBeVisible();
          await row.getByRole("button", { name: "Verification history" }).click();
          await expect(row.getByText("Voucher found", { exact: true })).toBeVisible();
          await expect(row.getByText(adminEmail, { exact: true })).toBeVisible();
        }
      }
      await adminPage.goto("/settings");
      await expect(adminPage.getByText("LedgerMind Mock Company", { exact: true })).toBeVisible();
      await adminPage.getByRole("button", { name: "Test Connection" }).click();
      await expect(adminPage.getByText("Connected", { exact: true })).toBeVisible();
      await adminPage.goto("/dashboard");
      await expect(adminPage.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
      await expect(adminPage.getByRole("link", { name: /Posted to Tally/ })).toBeVisible();
      await adminPage.getByRole("link", { name: /Needs review/ }).click();
      await expect(adminPage.getByRole("button", { name: "Needs review" })).toHaveAttribute("aria-pressed", "true");
    } finally {
      await admin.close();
    }
  }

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
  await expect(page.getByRole("columnheader", { name: "Tally", exact: true })).toHaveCount(0);
  await expect(page.getByRole("row").filter({ hasText: fileName })).toContainText("₹100.00");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByLabel("Search invoices")).toHaveValue("");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: `Open account menu for ${email}` }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get(path)).status()).toBe(401);
});
