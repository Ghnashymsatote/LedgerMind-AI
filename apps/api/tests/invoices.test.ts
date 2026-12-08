import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@ledgermind/database";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { createApp } from "../src/app.js";
import { createLocalInvoiceStorage } from "../src/lib/invoice-storage.js";
import { hashPassword } from "../src/lib/password.js";
import { createPurchaseVoucherService } from "../src/modules/tally/purchase-voucher.service.js";
import { createPurchaseSync } from "../src/modules/tally/purchase-sync.js";
import { createPurchaseImport } from "../src/modules/tally/purchase-import.js";
import { createTallyClient } from "../src/modules/tally/tally.client.js";
import { TallyError } from "../src/modules/tally/tally.errors.js";
import type { TallyService } from "../src/modules/tally/tally.service.js";
import { createTallySyncJobs, type TallySyncJobs } from "../src/modules/tally-sync/sync-job.service.js";
import { startTallyWorker } from "../src/modules/tally-sync/worker.js";

describe.skipIf(process.env.RUN_DB_TESTS !== "1")("invoice routes with PostgreSQL and private storage", () => {
  const origin = "http://127.0.0.1:3000";
  const runId = randomUUID();
  const supplierName = `Invoice test ${runId}`;
  const email = `invoice-${runId}@example.test`;
  const adminEmail = `invoice-admin-${runId}@example.test`;
  const maxBytes = 512;
  const pdf = Buffer.from("%PDF-1.7\n% sample invoice\n%%EOF\n");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+yZ1kAAAAASUVORK5CYII=", "base64");
  let db: PrismaClient;
  let directory: string;
  let server: Server;
  let mockTally: Server;
  let purchaseSync: TallySyncJobs;
  let closeWorker: (() => Promise<void>) | undefined;
  let supplierId: string;
  let base: string;
  let cookie: string;
  let adminCookie: string;
  const company = "Demo Traders";
  const queueName = `invoice-tests-${runId}`;
  const workerRedisUrl = process.env.TALLY_TEST_REDIS_URL;
  let tallyResponse: string | null;
  const submit = vi.fn<ReturnType<typeof createPurchaseImport>>();
  const voucherReferences = vi.fn<TallyService["voucherReferences"]>().mockResolvedValue([]);

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "ledgermind-invoices-"));
    db = new PrismaClient();
    const password = randomUUID();
    const passwordHash = await hashPassword(password);
    await db.user.createMany({ data: [
      { email, role: "OPERATOR", passwordHash },
      { email: adminEmail, role: "ADMIN", passwordHash },
    ] });
    const supplier = await db.supplier.create({ data: { name: supplierName, tallyLedgerName: "Test ledger" } });
    supplierId = supplier.id;

    mockTally = createServer((request, response) => {
      request.resume();
      request.on("end", () => {
        if (tallyResponse !== null) response.end(tallyResponse);
      });
    }).listen(0, "127.0.0.1");
    await once(mockTally, "listening");
    const tallyAddress = mockTally.address();
    if (!tallyAddress || typeof tallyAddress === "string") throw new Error("Expected a Tally TCP address");
    submit.mockImplementation(createPurchaseImport(createTallyClient(new URL(`http://127.0.0.1:${tallyAddress.port}`), 500)));
    const exportVoucher = createPurchaseVoucherService(db, {
      company, purchase: "Purchase Account", cgst: "CGST", sgst: "SGST", igst: "IGST",
    });
    const posting = createPurchaseSync(db, exportVoucher, {
      voucherReferences,
      async ledgers() {
        return { company, ledgers: ["Test ledger", "Purchase Account", "IGST"].map((name) => ({
          name, group: null, guid: null, gstin: null, state: null,
        })) };
      },
    }, submit, company);
    purchaseSync = createTallySyncJobs(db, posting);
    server = createApp(() => db.$queryRaw`SELECT 1`, {
      db, origin, exportVoucher, purchaseSync, invoices: { storage: createLocalInvoiceStorage(directory), maxBytes, extraction: {
        extract: async ({ supplierName }) => ({
          provider: "mock", model: "test", supplier_name: { value: supplierName, confidence: 1 },
          supplier_gstin: { value: null, confidence: null }, buyer_name: { value: null, confidence: null },
          buyer_gstin: { value: null, confidence: null }, invoice_number: { value: null, confidence: null },
          invoice_date: { value: null, confidence: null }, currency: { value: "INR", confidence: 1 },
          taxable_amount: { value: null, confidence: null }, cgst_amount: { value: null, confidence: null },
          sgst_amount: { value: null, confidence: null }, igst_amount: { value: null, confidence: null },
          total_tax: { value: null, confidence: null }, invoice_total: { value: null, confidence: null },
          lines: [], warnings: ["test mock"],
        }),
      } },
    }).listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Expected a TCP address");
    base = `http://127.0.0.1:${address.port}`;
    async function signIn(email: string) {
      const login = await fetch(`${base}/auth/login`, {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      expect(login.status).toBe(200);
      const session = login.headers.get("set-cookie")?.split(";")[0] ?? "";
      expect(session).toMatch(/^ledgermind_session=/);
      return session;
    }
    cookie = await signIn(email);
    adminCookie = await signIn(adminEmail);
  }, 20_000);

  afterAll(async () => {
    try {
      await closeWorker?.();
      if (mockTally) {
        await new Promise<void>((resolve) => {
          mockTally.close(() => resolve());
          mockTally.closeAllConnections();
        });
      }
      if (server) await new Promise<void>((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
      if (db) {
        if (supplierId) {
          await db.tallySyncJob.deleteMany({ where: { invoice: { supplierId } } });
          await db.tallyVerificationCheck.deleteMany({ where: { attempt: { invoice: { supplierId } } } });
          await db.tallyPurchaseAttempt.deleteMany({ where: { invoice: { supplierId } } });
          await db.invoice.deleteMany({ where: { supplierId } });
          await db.supplier.deleteMany({ where: { id: supplierId } });
        }
        await db.user.deleteMany({ where: { email: { in: [email, adminEmail] } } });
      }
    } finally {
      await db?.$disconnect();
      if (directory) await rm(directory, { recursive: true, force: true });
    }
  });

  function upload(bytes: Buffer<ArrayBuffer>, options: {
    name?: string; type?: string; supplier?: string; authorization?: string; origin?: string;
  } = {}) {
    const form = new FormData();
    form.set("supplierId", options.supplier ?? supplierId);
    form.set("file", new Blob([bytes], { type: options.type ?? "application/pdf" }), options.name ?? "invoice.pdf");
    return fetch(`${base}/invoices/upload`, {
      method: "POST",
      headers: { Origin: options.origin ?? origin, Cookie: options.authorization ?? cookie },
      body: form,
    });
  }

  function get(path: string, authenticated = true) {
    return fetch(base + path, { headers: authenticated ? { Cookie: cookie } : undefined });
  }

  test("rejects anonymous, cross-origin, invalid, oversized, and missing-supplier uploads without writing files", async () => {
    expect((await upload(pdf, { authorization: "" })).status).toBe(401);
    expect((await upload(pdf, { origin: "https://example.invalid" })).status).toBe(403);
    expect((await upload(Buffer.from("plain text"), { name: "looks-valid.pdf" })).status).toBe(415);
    const tooLarge = await upload(Buffer.concat([pdf, Buffer.alloc(maxBytes)]));
    expect(tooLarge.status).toBe(413);
    expect((await upload(pdf, { supplier: randomUUID() })).status).toBe(404);
    expect((await get("/invoices", false)).status).toBe(401);
    expect(await readdir(directory)).toEqual([]);
  });

  test("uploads as an OPERATOR, paginates, filters, and serves exact bytes only to authenticated users", async () => {
    const exactLimit = Buffer.concat([pdf, Buffer.alloc(maxBytes - pdf.length)]);
    const first = await upload(exactLimit, { name: "quarterly-statement.exe", type: "application/octet-stream" });
    expect(first.status).toBe(201);
    const invoice = await first.json();
    expect(invoice).toMatchObject({
      status: "NEEDS_REVIEW", fileName: "quarterly-statement.pdf", mimeType: "application/pdf",
      sizeBytes: maxBytes, supplier: { id: supplierId }, uploadedBy: { email },
    });
    expect(invoice).not.toHaveProperty("storageKey");

    const second = await upload(png, { name: "réçu.png", type: "text/plain" });
    expect(second.status).toBe(201);
    const image = await second.json();
    expect(image.fileName).toBe("réçu.png");
    const filter = `supplierId=${supplierId}&status=NEEDS_REVIEW&pageSize=1`;
    const firstPage = await (await get(`/invoices?${filter}&page=1`)).json();
    const secondPage = await (await get(`/invoices?${filter}&page=2`)).json();
    expect(firstPage).toMatchObject({ total: 2, page: 1, pageSize: 1, items: [{ id: image.id, invoiceTotal: null, currency: "INR" }] });
    expect(secondPage).toMatchObject({ total: 2, page: 2, pageSize: 1, items: [{ id: invoice.id }] });
    await db.invoice.update({ where: { id: image.id }, data: { invoiceTotal: 0 } });
    expect(await (await get(`/invoices?${filter}&page=1`)).json()).toMatchObject({
      items: [{ id: image.id, invoiceTotal: "0", currency: "INR" }],
    });
    const match = await (await get(`/invoices?${filter}&search=QuarterLY`)).json();
    expect(match).toMatchObject({ total: 1, items: [{ id: invoice.id }] });
    const bySupplierName = await (await get(`/invoices?${filter}&search=${encodeURIComponent(supplierName)}`)).json();
    expect(bySupplierName.total).toBe(2);
    const csvPath = `/invoices/export.csv?supplierId=${supplierId}&status=NEEDS_REVIEW`;
    const allCsv = await (await get(csvPath)).text();
    expect(allCsv.trimEnd().split("\r\n")).toHaveLength(3);
    const filteredCsv = await (await get(csvPath + "&search=QuarterLY")).text();
    expect(filteredCsv.trimEnd().split("\r\n")).toHaveLength(2);
    expect(filteredCsv).not.toContain("0.00");
    expect((await get("/invoices?page=0")).status).toBe(400);
    const extracted = await (await get(`/invoices/${invoice.id}`)).json();
    expect(extracted).toMatchObject({ ...invoice, currency: "INR", lines: [], extractionWarnings: ["test mock"] });
    expect(extracted.extractionRuns).toMatchObject([{ status: "SUCCEEDED", provider: "mock", model: "test" }]);
    const retry = await fetch(`${base}/invoices/${invoice.id}/extraction/retry`, { method: "POST", headers: { Origin: origin, Cookie: cookie } });
    expect(retry.status).toBe(409);
    const correction = await fetch(`${base}/invoices/${invoice.id}`, {
      method: "PATCH", headers: { Origin: origin, Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        version: extracted.version, invoiceNumber: "INV-100", invoiceDate: "2026-11-24", supplierGstin: "27AAPFU0939F1ZV",
        buyerName: "Example Buyer", buyerGstin: null, currency: "INR", taxableAmount: "1000.00",
        cgstAmount: "90.00", sgstAmount: "90.00", igstAmount: null, totalTax: "180.00",
        invoiceTotal: "1180.00", lines: [{ description: "Service", hsnSac: "9983", quantity: "1.0000",
          unitPrice: "1000.00", taxableAmount: "1000.00", taxRate: "18.0000", cgstAmount: "90.00",
          sgstAmount: "90.00", igstAmount: null, totalAmount: "1180.00" }],
      }),
    });
    expect(correction.status).toBe(200);
    expect(await correction.json()).toMatchObject({ invoiceNumber: "INV-100", invoiceTotal: "1180", lines: [{ hsnSac: "9983", quantity: "1" }] });
    expect((await get(`/invoices/${invoice.id}`, false)).status).toBe(401);

    const path = `/invoices/${invoice.id}/file`;
    expect((await get(path, false)).status).toBe(401);
    expect((await get("/invoices/%2e%2e%2fother/file")).status).toBe(404);
    expect((await get(`/invoices/${randomUUID()}/file`)).status).toBe(404);
    const view = await get(path);
    expect(view.status).toBe(200);
    expect(view.headers.get("cache-control")).toBe("no-store");
    expect(view.headers.get("content-type")).toBe("application/pdf");
    expect(view.headers.get("content-disposition")).toMatch(/^inline/);
    expect(view.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Buffer.from(await view.arrayBuffer())).toEqual(exactLimit);

    const download = await get(`${path}?download=1`);
    expect(download.headers.get("content-disposition")).toMatch(/^attachment/);
    expect(Buffer.from(await download.arrayBuffer())).toEqual(exactLimit);
    const imageFile = await get(`/invoices/${image.id}/file`);
    expect(imageFile.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await imageFile.arrayBuffer())).toEqual(png);
    const files = await readdir(directory);
    expect(files).toHaveLength(2);
    expect(files).not.toContain("quarterly-statement.pdf");
  }, 15_000);

  test("guards versioned review and records approval, rejection and reopening", async () => {
    const originalBytes = Buffer.concat([pdf, Buffer.from("review source")]);
    const duplicateBytes = Buffer.concat([pdf, Buffer.from("another source")]);
    const [first, duplicate, sameFile] = await Promise.all([
      upload(originalBytes), upload(duplicateBytes), upload(originalBytes),
    ]);
    expect([first.status, duplicate.status, sameFile.status]).toEqual([201, 201, 201]);
    const [{ id }, { id: duplicateId }, { id: sameFileId }] = await Promise.all([first.json(), duplicate.json(), sameFile.json()]);
    expect((await get(`/invoices/${id}`, false)).status).toBe(401);
    const initialReview = await (await get(`/invoices/${id}`)).json();
    expect(initialReview.duplicateMatches).toMatchObject([{ id: sameFileId, sameFile: true, sameInvoiceNumber: false }]);
    expect(initialReview.duplicateMatches[0]).not.toHaveProperty("documentHash");
    async function write(invoiceId: string, suffix: string, body: object, method = "POST") {
      return fetch(`${base}/invoices/${invoiceId}${suffix}`, {
        method, headers: { Origin: origin, Cookie: cookie, "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
    }
    const correction = {
      version: 1, invoiceNumber: "REVIEW-100", invoiceDate: "2026-11-25",
      supplierGstin: null, buyerName: "Buyer", buyerGstin: null, currency: "INR",
      taxableAmount: "10.05", cgstAmount: null, sgstAmount: null, igstAmount: "1.81", totalTax: "1.81", invoiceTotal: "11.86",
      lines: [{ description: "Service", hsnSac: null, quantity: "3", unitPrice: "3.35",
        taxableAmount: "10.05", taxRate: "18", cgstAmount: null, sgstAmount: null, igstAmount: "1.81", totalAmount: "11.86" }],
    };
    const incomplete = await write(id, "/review", { action: "approve", version: 1 });
    expect(incomplete.status).toBe(422);
    expect((await incomplete.json()).error).toContain("Enter an invoice number.");
    const malformedRate = await write(id, "", {
      ...correction, lines: [{ ...correction.lines[0], taxRate: "18%" }],
    }, "PATCH");
    expect(malformedRate.status).toBe(400);
    expect((await malformedRate.json()).error).toContain("Line 1 · Tax %:");
    expect((await write(id, "", correction, "PATCH")).status).toBe(200);
    const correctedDuplicate = await write(duplicateId, "", { ...correction, invoiceNumber: " ｒｅｖｉｅｗ-100 " }, "PATCH");
    expect(correctedDuplicate.status).toBe(200);
    expect((await correctedDuplicate.json()).duplicateMatches).toMatchObject([{
      id, sameFile: false, sameInvoiceNumber: true, invoiceTotal: "11.86",
      invoiceDate: "2026-11-25T00:00:00.000Z", status: "NEEDS_REVIEW",
    }]);
    expect((await write(sameFileId, "", { ...correction, invoiceNumber: "OTHER-100" }, "PATCH")).status).toBe(200);
    expect((await write(id, "", correction, "PATCH")).status).toBe(409);
    expect((await write(id, "/review", { action: "approve", version: 1 })).status).toBe(409);

    const approval = await write(id, "/review", { action: "approve", version: 2 });
    expect(approval.status).toBe(200);
    expect(await approval.json()).toMatchObject({
      status: "APPROVED", version: 3,
      reviewEvents: [{ action: "APPROVED", invoiceVersion: 2, actor: { email } }, { action: "CORRECTED", invoiceVersion: 2 }],
    });
    expect((await (await get(`/invoices/${duplicateId}`)).json()).duplicateMatches)
      .toMatchObject([{ id, sameInvoiceNumber: true, status: "APPROVED" }]);
    const event = await db.invoiceReviewEvent.findFirstOrThrow({ where: { invoiceId: id, action: "APPROVED" } });
    expect(event.snapshot).toMatchObject({ invoiceNumber: "REVIEW-100", invoiceTotal: "11.86", version: 2 });
    const voucherPath = `/invoices/${id}/purchase-voucher`;
    const getVoucher = () => fetch(base + voucherPath, { headers: { Cookie: adminCookie } });
    expect((await get(voucherPath, false)).status).toBe(401);
    expect((await get(voucherPath)).status).toBe(403);
    const voucher = await getVoucher();
    expect(voucher.status).toBe(200);
    expect(voucher.headers.get("content-type")).toContain("application/xml");
    expect(voucher.headers.get("content-disposition")).toMatch(/^attachment/);
    expect(await voucher.text()).toContain("<REFERENCE>REVIEW-100</REFERENCE>");
    expect((await write(id, "", { ...correction, version: 3 }, "PATCH")).status).toBe(409);
    expect((await write(duplicateId, "/review", { action: "approve", version: 2 })).status).toBe(409);
    expect((await write(sameFileId, "/review", { action: "approve", version: 2 })).status).toBe(409);
    expect((await write(duplicateId, "/review", { action: "reject", version: 2, reason: " " })).status).toBe(400);
    const rejection = await write(duplicateId, "/review", { action: "reject", version: 2, reason: "Duplicate copy" });
    expect(await rejection.json()).toMatchObject({ status: "REJECTED", reviewEvents: [{ action: "REJECTED", reason: "Duplicate copy" }, {}] });

    const reopened = await write(id, "/review", { action: "reopen", version: 3 });
    expect(await reopened.json()).toMatchObject({ status: "NEEDS_REVIEW", version: 4 });
    expect((await getVoucher()).status).toBe(409);
    expect((await write(id, "", { ...correction, invoiceTotal: "11.85", version: 4 }, "PATCH")).status).toBe(200);
    const invalid = await write(id, "/review", { action: "approve", version: 5 });
    expect(invalid.status).toBe(422);
    expect((await invalid.json()).error).toContain("Invoice total must equal taxable amount plus total tax.");
    expect((await write(id, "", { ...correction, version: 5 }, "PATCH")).status).toBe(200);
    expect((await write(id, "/review", { action: "approve", version: 6 })).status).toBe(200);
    const syncPath = `${base}/invoices/${id}/tally-purchase`;
    const sync = (action: object, session = adminCookie, path = syncPath) => fetch(path, {
      method: "POST", headers: { Origin: origin, Cookie: session, "Content-Type": "application/json" },
      body: JSON.stringify(action),
    });
    const send = { action: "send", version: 7 };
    const dashboard = async () => (await fetch(`${base}/dashboard`, { headers: { Cookie: adminCookie } })).json();
    expect((await get("/dashboard", false)).status).toBe(401);
    expect(await (await get("/dashboard")).json()).toMatchObject({ approved: 1, tally: null });
    const monitor = (query = "") => fetch(`${base}/sync-jobs${query}`, { headers: { Cookie: adminCookie } });
    expect((await get("/sync-jobs", false)).status).toBe(401);
    expect((await get("/sync-jobs")).status).toBe(403);
    expect((await monitor("?status=INVALID")).status).toBe(400);
    expect((await monitor("?page=0")).status).toBe(400);
    expect((await sync(send, "")).status).toBe(401);
    expect((await sync(send, cookie)).status).toBe(403);
    expect((await sync({ ...send, version: 6 })).status).toBe(409);
    expect((await sync({ ...send, version: 2 }, adminCookie, `${base}/invoices/${sameFileId}/tally-purchase`)).status).toBe(409);

    async function enqueue(action = send, path = syncPath) {
      const response = await sync(action, adminCookie, path);
      expect(response.status).toBe(202);
      return (await response.json()).job.id as string;
    }

    async function expectJob(jobId: string, status: string) {
      if (!workerRedisUrl) await purchaseSync.process(jobId);
      await vi.waitFor(async () => {
        expect(await db.tallySyncJob.findUnique({ where: { id: jobId } })).toMatchObject({ status });
      }, { timeout: 7_000 });
    }

    const queued = await Promise.all([enqueue(), enqueue()]);
    expect(queued[0]).toBe(queued[1]);
    expect(await db.tallySyncJob.count({ where: { invoiceId: id } })).toBe(1);
    expect(await purchaseSync.status(id)).toMatchObject({ job: { status: "QUEUED" }, attempt: null });
    expect(await (await monitor("?status=QUEUED")).json()).toMatchObject({
      page: 1, pageSize: 20, total: 1,
      items: [{ id: queued[0], status: "QUEUED", invoice: { id }, canCheck: false, canRetry: false }],
    });
    expect(await (await monitor("?status=QUEUED&page=2")).json()).toMatchObject({ page: 2, total: 1, items: [] });
    expect((await write(id, "/review", { action: "reopen", version: 7 })).status).toBe(409);
    voucherReferences.mockResolvedValueOnce([{ date: "20261125", party: "Test ledger", reference: "REVIEW-100", marker: null, id: "20", inactive: false }]);
    if (workerRedisUrl) {
      const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
      closeWorker = startTallyWorker(db, purchaseSync, "redis://127.0.0.1:1", queueName);
      try {
        await vi.waitFor(() => expect(error).toHaveBeenCalledWith("Tally Redis connection unavailable."));
        expect(await purchaseSync.status(id)).toMatchObject({ job: { status: "QUEUED" } });
      } finally {
        await closeWorker();
        error.mockRestore();
      }
      closeWorker = startTallyWorker(db, purchaseSync, workerRedisUrl, queueName);
    }
    await expectJob(queued[0], "FAILED");
    expect(submit).not.toHaveBeenCalled();

    tallyResponse = "<RESPONSE><LINEERROR>Ledger does not exist</LINEERROR></RESPONSE>";
    const rejectedJob = await enqueue();
    await expectJob(rejectedJob, "FAILED");
    expect(await purchaseSync.status(id)).toMatchObject({ attempt: { id: rejectedJob, status: "REJECTED" } });
    expect(await (await monitor("?status=FAILED")).json()).toMatchObject({
      total: 2,
      items: [
        { id: rejectedJob, canRetry: true, attempt: { code: "TALLY_REJECTED" } },
        { id: queued[0], canRetry: false, attempt: null },
      ],
    });
    tallyResponse = null;
    const retry = { ...send, expectedJobId: rejectedJob };
    const timeoutJob = await enqueue(retry);
    const listPath = `/invoices?supplierId=${supplierId}&status=APPROVED`;
    const adminList = () => fetch(base + listPath, { headers: { Cookie: adminCookie } }).then((response) => response.json());
    const historyPath = `/sync-jobs/${timeoutJob}/verification-history`;
    const history = (query = "") => fetch(base + historyPath + query, { headers: { Cookie: adminCookie } });
    expect((await sync(retry)).status).toBe(409);
    await expectJob(timeoutJob, "NEEDS_VERIFICATION");
    expect(await adminList()).toMatchObject({ items: [{ id, invoiceTotal: "11.86", currency: "INR",
      tally: { jobId: timeoutJob, status: "NEEDS_VERIFICATION" } }] });
    const operatorRows = (await (await get(listPath)).json()).items;
    expect(operatorRows[0]).toMatchObject({ id, invoiceTotal: "11.86", currency: "INR" });
    expect(operatorRows[0]).not.toHaveProperty("tally");
    const exportPath = `/invoices/export.csv?supplierId=${supplierId}&status=APPROVED`;
    expect((await get(exportPath, false)).status).toBe(401);
    expect((await get(exportPath + "&page=1")).status).toBe(400);
    const operatorExport = await get(exportPath);
    expect(operatorExport.status).toBe(200);
    expect(operatorExport.headers.get("content-disposition")).toContain("invoices.csv");
    expect(await operatorExport.text()).toContain(
      'Workflow status\r\n"' + supplierName + '","REVIEW-100",2026-11-25,11.86,"INR",APPROVED\r\n',
    );
    const adminExport = await fetch(base + exportPath, { headers: { Cookie: adminCookie } });
    expect(await adminExport.text()).toContain("APPROVED,NEEDS_VERIFICATION\r\n");
    expect(await (await monitor(`?jobId=${timeoutJob}`)).json()).toMatchObject({
      total: 1, items: [{ id: timeoutJob, canCheck: true }],
    });
    expect((await get(`/sync-jobs?jobId=${timeoutJob}`)).status).toBe(403);
    expect(await dashboard()).toMatchObject({ needsReview: expect.any(Number), approved: 1, tally: { posted: 0, attention: 1 } });
    expect(await (await monitor("?status=ATTENTION")).json()).toMatchObject({ total: 3 });
    expect(await purchaseSync.status(id)).toMatchObject({ attempt: { id: timeoutJob, status: "UNKNOWN", code: "TIMEOUT" } });
    expect(await (await monitor("?status=NEEDS_VERIFICATION")).json()).toMatchObject({
      total: 1, items: [{ id: timeoutJob, canCheck: true, canRetry: false, attempt: { code: "TIMEOUT" } }],
    });
    expect((await sync({ action: "check", expectedJobId: rejectedJob })).status).toBe(409);
    expect((await get(historyPath, false)).status).toBe(401);
    expect((await get(historyPath)).status).toBe(403);
    expect((await history("?page=0")).status).toBe(400);
    expect(await (await history()).json()).toEqual({ page: 1, items: [], hasMore: false });
    expect(submit.mock.calls[1][0]).toContain(`<NARRATION>LedgerMind purchase attempt ${timeoutJob}</NARRATION>`);
    voucherReferences.mockRejectedValueOnce(new TallyError("CONNECTION_FAILED"));
    expect((await sync({ action: "check", expectedJobId: timeoutJob })).status).toBe(503);
    expect(await purchaseSync.status(id)).toMatchObject({ job: { status: "NEEDS_VERIFICATION" }, attempt: { status: "UNKNOWN" } });
    expect(await (await sync({ action: "check" })).json()).toMatchObject({ job: { status: "NEEDS_VERIFICATION" }, attempt: { status: "UNKNOWN" } });
    expect((await sync(send)).status).toBe(409);
    expect(submit).toHaveBeenCalledTimes(2);
    voucherReferences.mockResolvedValueOnce([{ date: "20261125", party: "Test ledger", reference: "REVIEW-100",
      marker: `LedgerMind purchase attempt ${timeoutJob}`, id: "42", inactive: false }]);
    expect(await (await sync({ action: "check", expectedJobId: timeoutJob })).json()).toMatchObject({
      job: { status: "SUCCEEDED" }, attempt: { status: "CREATED", voucherId: "42" },
    });
    expect(await (await history()).json()).toMatchObject({
      page: 1, hasMore: false,
      items: [
        { outcome: "VOUCHER_FOUND", voucherId: "42", checkedAt: expect.any(String), actor: { email: adminEmail } },
        { outcome: "NOT_CONFIRMED", code: "VOUCHER_NOT_CONFIRMED", checkedAt: expect.any(String), actor: { email: adminEmail } },
        { outcome: "CHECK_FAILED", code: "CONNECTION_FAILED", checkedAt: expect.any(String), actor: { email: adminEmail } },
      ],
    });
    expect(await (await monitor("?status=SUCCEEDED")).json()).toMatchObject({
      total: 1, items: [{ id: timeoutJob, canCheck: false, canRetry: false, attempt: { voucherId: "42" } }],
    });
    const posted = await db.tallySyncJob.findUniqueOrThrow({ where: { id: timeoutJob } });
    await db.tallySyncJob.create({ data: {
      invoiceId: id, invoiceVersion: posted.invoiceVersion - 1, actorId: posted.actorId,
      company: posted.company, status: "FAILED",
      createdAt: new Date(posted.createdAt.getTime() + 1000),
    } });
    expect(await adminList()).toMatchObject({ items: [{ id, tally: { jobId: timeoutJob, status: "SUCCEEDED" } }] });
    expect(await dashboard()).toMatchObject({
      approved: 1, tally: { posted: 1, attention: 0 },
      recentActivity: expect.arrayContaining([expect.objectContaining({ invoiceId: id, event: "TALLY_SUCCEEDED" })]),
    });
    expect((await write(id, "/review", { action: "reopen", version: 7 })).status).toBe(409);

    expect((await write(duplicateId, "/review", { action: "reopen", version: 3 })).status).toBe(200);
    expect((await write(duplicateId, "", { ...correction, invoiceNumber: "NEW-100", version: 4 }, "PATCH")).status).toBe(200);
    expect((await write(duplicateId, "/review", { action: "approve", version: 5 })).status).toBe(200);
    const otherPath = `${base}/invoices/${duplicateId}/tally-purchase`;
    tallyResponse = "<RESPONSE><CREATED>1</CREATED><ERRORS>0</ERRORS><LASTVCHID>123</LASTVCHID></RESPONSE>";
    const successfulJob = await enqueue({ ...send, version: 6 }, otherPath);
    await expectJob(successfulJob, "SUCCEEDED");
    expect(await purchaseSync.status(duplicateId)).toMatchObject({ attempt: { status: "CREATED", voucherId: "123" } });
    await purchaseSync.process(successfulJob);
    expect(submit).toHaveBeenCalledTimes(3);

    // Simulate a process stopping after the reservation, before it could persist a result.
    await closeWorker?.();
    closeWorker = undefined;
    const recoveryBytes = Buffer.concat([pdf, Buffer.from("recovery source")]);
    const { id: recoveryInvoice } = await (await upload(recoveryBytes)).json();
    expect((await write(recoveryInvoice, "", { ...correction, invoiceNumber: "RECOVERY-100" }, "PATCH")).status).toBe(200);
    expect((await write(recoveryInvoice, "/review", { action: "approve", version: 2 })).status).toBe(200);
    const recoveryJob = await enqueue({ ...send, version: 3 }, `${base}/invoices/${recoveryInvoice}/tally-purchase`);
    submit.mockRejectedValueOnce(new Error("Interrupted worker"));
    await expect(purchaseSync.process(recoveryJob)).rejects.toThrow("Interrupted worker");
    expect(await purchaseSync.status(recoveryInvoice)).toMatchObject({ job: { status: "PROCESSING" }, attempt: { status: "PENDING" } });
    if (workerRedisUrl) closeWorker = startTallyWorker(db, purchaseSync, workerRedisUrl, queueName);
    await expectJob(recoveryJob, "NEEDS_VERIFICATION");
    expect(submit).toHaveBeenCalledTimes(4);
  }, 35_000);
});
