import { createHash, randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@ledgermind/database";
import type { ExtractionClient, ExtractionResult } from "../../lib/extraction-client.js";
import type { InvoiceStorage } from "../../lib/invoice-storage.js";
import { activeSyncStatuses } from "../tally-sync/sync-job.service.js";
import { currentTallyOutcome, type CurrentTallyOutcome } from "../tally-sync/current-outcome.js";
import { detectFileType, displayFileName } from "./invoice-file.js";
import type { InvoiceCorrection, InvoiceExportFilters, InvoiceFilters, InvoiceReview } from "./invoice.schema.js";
import { validateForApproval } from "./invoice-validation.js";

const detail = {
  id: true,
  fileName: true,
  mimeType: true,
  sizeBytes: true,
  uploadedAt: true,
  status: true,
  version: true,
  invoiceNumber: true,
  invoiceDate: true,
  supplierGstin: true,
  buyerName: true,
  buyerGstin: true,
  currency: true,
  taxableAmount: true,
  cgstAmount: true,
  sgstAmount: true,
  igstAmount: true,
  totalTax: true,
  invoiceTotal: true,
  discountAmount: true,
  roundingAdjustment: true,
  extractionWarnings: true,
  extractionConfidence: true,
  supplier: { select: {
      id: true,
      name: true
    } },
  uploadedBy: { select: {
      id: true,
      email: true
    } },
  lines: { orderBy: { position: "asc" as const } },
  reviewEvents: {
    orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
    select: {
      id: true,
      action: true,
      invoiceVersion: true,
      reason: true,
      createdAt: true,
      actor: { select: { email: true } }
    },
  },
  extractionRuns: {
    orderBy: { startedAt: "desc" as const },
    take: 1,
    select: {
      id: true,
      status: true,
      provider: true,
      model: true,
      error: true,
      startedAt: true,
      completedAt: true
    }
  },
} satisfies Prisma.InvoiceSelect;

function invoiceNumberKey(number: string | null) {
  return number?.normalize("NFKC").trim().toUpperCase() ?? null;
}

async function reviewDetail(db: Prisma.TransactionClient, id: string) {
  const row = await db.invoice.findUnique({
    where: { id }, select: { ...detail, supplierId: true, documentHash: true },
  });
  if (!row) return null;
  const { supplierId, documentHash, ...invoice } = row;
  if (invoice.status !== "NEEDS_REVIEW") return { ...invoice, duplicateMatches: [] };

  const numberKey = invoiceNumberKey(invoice.invoiceNumber);
  const candidates: Prisma.InvoiceWhereInput[] = [];
  if (documentHash) candidates.push({ documentHash });
  if (numberKey) candidates.push({ supplierId, invoiceNumber: { not: null } });
  if (!candidates.length) return { ...invoice, duplicateMatches: [] };

  const rows = await db.invoice.findMany({
    where: { id: { not: id }, OR: candidates },
    orderBy: invoiceOrder,
    select: {
      id: true, supplierId: true, documentHash: true, fileName: true,
      supplier: { select: { name: true } }, invoiceNumber: true,
      invoiceDate: true, invoiceTotal: true, currency: true, status: true,
    },
  });
  const matches = rows.flatMap(({ supplierId: otherSupplier, documentHash: otherHash, ...candidate }) => {
    const sameFile = documentHash !== null && documentHash === otherHash;
    const sameInvoiceNumber = !!numberKey && supplierId === otherSupplier &&
      numberKey === invoiceNumberKey(candidate.invoiceNumber);
    return sameFile || sameInvoiceNumber ? [{ ...candidate, sameFile, sameInvoiceNumber }] : [];
  });
  return { ...invoice, duplicateMatches: matches };
}

const summary = {
  id: true,
  fileName: true,
  mimeType: true,
  sizeBytes: true,
  uploadedAt: true,
  status: true,
  supplier: { select: {
      id: true,
      name: true
    } },
  uploadedBy: { select: {
      id: true,
      email: true
    } },
} as const;


const money = (value: string | null) => value && /^\d{1,16}(\.\d{1,2})?$/.test(value) ? value : null;

const signedMoney = (value: string | null) => value?.startsWith("-") && money(value.slice(1)) ? value : money(value);

const quantity = (value: string | null) => value && /^\d{1,14}(\.\d{1,4})?$/.test(value) ? value : null;

const rate = (value: string | null) => value && /^\d{1,3}(\.\d{1,4})?$/.test(value) ? value : null;

const date = (value: string | null) => value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00.000Z`) : null;

const values = (result: ExtractionResult) => Object.fromEntries(Object.entries(result)
  .filter(([, item]) => item && typeof item === "object" && "confidence" in item)
  .map(([key, item]) => [key, (item as {
    confidence: number | null;
  }).confidence]));


function extractedData(result: ExtractionResult) {
  return {
    invoiceNumber: result.invoice_number.value,
    invoiceDate: date(result.invoice_date.value),
    supplierGstin: result.supplier_gstin.value,
    buyerName: result.buyer_name.value,
    buyerGstin: result.buyer_gstin.value,
    currency: result.currency.value || "INR",
    taxableAmount: money(result.taxable_amount.value),
    cgstAmount: money(result.cgst_amount.value),
    sgstAmount: money(result.sgst_amount.value),
    igstAmount: money(result.igst_amount.value),
    totalTax: money(result.total_tax.value),
    invoiceTotal: money(result.invoice_total.value),
    discountAmount: money(result.discount_amount?.value ?? null),
    roundingAdjustment: signedMoney(result.rounding_adjustment?.value ?? null),
    extractionWarnings: result.warnings,
    extractionConfidence: values(result),
  };
}

export function createInvoiceService(db: PrismaClient,
   storage: InvoiceStorage, extraction: ExtractionClient) {

  async function runExtraction(invoiceId: string, bytes?: Buffer) {

    const claimed = await db.invoice.updateMany({
      where: { id: invoiceId, 
        status: { in: ["UPLOADED", "EXTRACTION_FAILED"] } },
      data: { status: "PROCESSING" },
    });

    if (!claimed.count) 
      return { outcome: "conflict" } as const;

    const invoice = await db.invoice.findUnique({
      where: {
         id: invoiceId }, 
         select: { storageKey: true,
           fileName: true,
            mimeType: true,
             supplier: { select: {
               name: true } } 
            },
    });

    if (!invoice) 
      return { outcome: "missing" } as const;

    const run = await db.extractionRun.create({
       data: { invoiceId } 
      });

    try {

      if (!bytes) {

        const stored = await storage.read(invoice.storageKey);

        if (!stored) 
          throw new Error("Stored invoice file is missing");

        const chunks: Buffer[] = [];

        for await (const chunk of stored.stream)
         chunks.push(Buffer.from(chunk));
        bytes = Buffer.concat(chunks);

      }
      const result = await extraction.extract({ 
        bytes, fileName: invoice.fileName, 
        mimeType: invoice.mimeType,
         supplierName: invoice.supplier.name
         });

      await db.$transaction(async (tx) => {

        await tx.invoiceLine.deleteMany({ where: { invoiceId } });

        await tx.invoice.update({
          where: { id: invoiceId }, data: {
            ...extractedData(result), status: "NEEDS_REVIEW",
            lines: {
              create: result.lines.map((line, position) => ({
                position, description: line.description.value, hsnSac: line.hsn_sac.value,
                quantity: quantity(line.quantity.value), unitPrice: money(line.unit_price.value),
                taxableAmount: money(line.taxable_amount.value), taxRate: rate(line.tax_rate.value),
                cgstAmount: money(line.cgst_amount.value), sgstAmount: money(line.sgst_amount.value),
                igstAmount: money(line.igst_amount.value), totalAmount: money(line.total_amount.value),
              }))
            },
          }
        });

        await tx.extractionRun.update({
          where: { id: run.id }, data: {
            status: "SUCCEEDED", provider: result.provider, model: result.model,
            rawResult: result as unknown as Prisma.InputJsonValue, completedAt: new Date(),
          }
        });
      });

      return { outcome: "succeeded" } as const;

    } catch (error) {
      const message = error instanceof Error && error.name === "TimeoutError"
        ? "Extraction service timed out." : "Invoice extraction failed. Retry when the extraction service is available.";
      await db.$transaction([
        db.invoice.update({ where: { id: invoiceId }, data: { status: "EXTRACTION_FAILED", extractionWarnings: [message] } }),
        db.extractionRun.update({ where: { id: run.id }, data: { status: "FAILED", error: message, completedAt: new Date() } }),
      ]);
      return { outcome: "failed" } as const;
    }
  }

  return {
    async upload(supplierId: string, 
      uploadedById: string,
       file: { originalname: string; buffer: Buffer }) {

      const kind = detectFileType(file.buffer);

      if (!kind) 
        return { outcome: "unsupported" } as const;

      const supplier = await db.supplier.findUnique({
         where: { id: supplierId }, select: { id: true } 
        });

      if (!supplier) 
        return { outcome: "missing-supplier" } as const;

      const storageKey = randomUUID();
      await storage.put(storageKey, file.buffer);

      try {

        const invoice = await db.invoice.create({
          data: {
            supplierId, uploadedById, 
            storageKey, 
            documentHash: createHash("sha256").update(file.buffer).digest("hex"), fileName: displayFileName(file.originalname, kind.extension),
            mimeType: kind.mimeType,
             sizeBytes: file.buffer.length,
          }, select: { id: true }
        });

        await runExtraction(invoice.id, file.buffer);

        return { outcome: "created",
           invoice: await db.invoice.findUniqueOrThrow({
             where: { id: invoice.id }, select: summary
             }) } as const;

      } catch (error) {
        const recorded = await db.invoice.findUnique({
           where: { storageKey }, 
           select: summary }).catch(() => undefined);

        if (recorded)
           return { 
          outcome: "created", invoice: recorded
         } as const;

        if (recorded === null)
           await storage.remove(storageKey).catch(() => undefined);

        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") return { outcome: "missing-supplier" } as const;
        throw error;

      }
    },
    async retry(id: string) { return runExtraction(id); },
    async save(id: string, actorId: string, { version, lines, ...fields }: InvoiceCorrection) {
      return db.$transaction(async (tx) => {
        const updated = await tx.invoice.updateMany({
          where: { id, version, status: "NEEDS_REVIEW" },
          data: {
            ...fields, invoiceDate: fields.invoiceDate ? new Date(`${fields.invoiceDate}T00:00:00.000Z`) : null,
            version: { increment: 1 },
          },
        });
        if (!updated.count) {
          const existing = await tx.invoice.findUnique({ where: { id }, select: { id: true } });
          return { outcome: existing ? "conflict" : "missing" } as const;
        }
        await tx.invoiceLine.deleteMany({
           where: { invoiceId: id }
           });
        await tx.invoiceLine.createMany({
           data: lines.map((line, position) => 
            ({ ...line, invoiceId: id, position }))
           });

        await tx.invoiceReviewEvent.create({ 
          data: { invoiceId: id, actorId,
             action: "CORRECTED", invoiceVersion: version + 1 }
             });

        return { 
          outcome: "saved",
           invoice: await reviewDetail(tx, id) } as const;
      });
    },
    async review(id: string, actorId: string, input: InvoiceReview) {
      try {
        return await db.$transaction(async (tx) => {
          if (input.action === "reopen") {
            await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${id}::uuid FOR UPDATE`;
            const posting = await tx.tallyPurchaseAttempt.findFirst({
              where: { invoiceId: id, status: { in: ["PENDING", "UNKNOWN", "CREATED"] } }, select: { id: true },
            });
            if (posting) return { outcome: "posting" } as const;
            const job = await tx.tallySyncJob.findFirst({
              where: { invoiceId: id, status: { in: [...activeSyncStatuses] } }, select: { id: true },
            });
            if (job) return { outcome: "posting" } as const;
          }
          const invoice = await tx.invoice.findUnique({
            where: { id }, include: { supplier: { select: { status: true, taxId: true } }, lines: { orderBy: { position: "asc" } } },
          });
          if (!invoice) return { outcome: "missing" } as const;
          const canReview = input.action === "reopen"
            ? invoice.status === "APPROVED" || invoice.status === "REJECTED"
            : invoice.status === "NEEDS_REVIEW";
          if (!canReview || invoice.version !== input.version) return { outcome: "conflict" } as const;

          const status = input.action === "approve" ? "APPROVED" : input.action === "reject" ? "REJECTED" : "NEEDS_REVIEW";
          let documentHash = invoice.documentHash;
          let approvedNumberKey: string | null = null;
          let snapshot: Prisma.InputJsonValue | undefined;
          if (input.action === "approve") {
            const issues = validateForApproval(invoice);
            if (issues.length) return { outcome: "invalid", issues } as const;
            if (!documentHash) {
              const file = await storage.read(invoice.storageKey);
              if (!file) return { outcome: "invalid", issues: ["The source document is unavailable."] } as const;
              const hash = createHash("sha256");
              for await (const chunk of file.stream) hash.update(chunk);
              documentHash = hash.digest("hex");
            }
            approvedNumberKey = invoiceNumberKey(invoice.invoiceNumber);
            const approved = await tx.invoice.findUniqueOrThrow({ where: { id }, select: { ...detail, reviewEvents: false, extractionRuns: false } });
            snapshot = JSON.parse(JSON.stringify(approved)) as Prisma.InputJsonValue;
          }

          const updated = await tx.invoice.updateMany({
            where: { id, version: input.version, status: invoice.status },
            data: { status, version: { increment: 1 }, documentHash, approvedNumberKey,
              approvedDocumentHash: input.action === "approve" ? documentHash : null },
          });
          if (!updated.count) return { outcome: "conflict" } as const;
          await tx.invoiceReviewEvent.create({
            data: {
              invoiceId: id, actorId, invoiceVersion: input.version,
              action: input.action === "approve" ? "APPROVED" : input.action === "reject" ? "REJECTED" : "REOPENED",
              reason: input.action === "reject" ? input.reason : undefined, snapshot,
            },
          });
          return { outcome: "reviewed", invoice: await reviewDetail(tx, id) } as const;
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { outcome: "duplicate" } as const;
        throw error;
      }
    },
    async list({ page, pageSize, search, supplierId, status }: InvoiceFilters, isAdmin: boolean) {
      const where = invoiceWhere({ search, supplierId, status });
      return db.$transaction(async (tx) => {
        const items = await tx.invoice.findMany({
          where, select: { ...summary, invoiceTotal: true, currency: true },
          orderBy: invoiceOrder, skip: (page - 1) * pageSize, take: pageSize,
        });
        const total = await tx.invoice.count({ where });
        if (!isAdmin) return { items, total, page, pageSize };
        const byInvoice = await tallyOutcomes(tx, items);
        return { items: items.map((invoice) => ({ ...invoice, tally: byInvoice.get(invoice.id) ?? null })), total, page, pageSize };
      }, { isolationLevel: "RepeatableRead" });
    },
    exportRows(filters: InvoiceExportFilters, isAdmin: boolean) {
      return db.$transaction(async (tx) => {
        const items = await tx.invoice.findMany({
          where: invoiceWhere(filters), orderBy: invoiceOrder,
          select: {
            id: true, supplier: { select: { name: true } }, invoiceNumber: true,
            invoiceDate: true, invoiceTotal: true, currency: true, status: true,
          },
        });
        const outcomes = isAdmin ? await tallyOutcomes(tx, items) : undefined;
        return items.map((item) => ({ ...item, tallyStatus: outcomes?.get(item.id)?.status }));
      }, { isolationLevel: "RepeatableRead" });
    },
    detail(id: string) {
      return db.$transaction((tx) => reviewDetail(tx, id), { isolationLevel: "RepeatableRead" });
    },
    async file(id: string) {
      const invoice = await db.invoice.findUnique({ where: { id }, select: { storageKey: true, fileName: true, mimeType: true } });
      if (!invoice) return null;
      const file = await storage.read(invoice.storageKey);
      return file && { ...file, fileName: invoice.fileName, mimeType: invoice.mimeType };
    },
  };
}

function invoiceWhere({ search, supplierId, status }: InvoiceExportFilters): Prisma.InvoiceWhereInput {
  return {
    supplierId, status, ...(search && {
      OR: [
        { fileName: { contains: search, mode: "insensitive" } },
        { supplier: { name: { contains: search, mode: "insensitive" } } },
      ],
    }),
  };
}

const invoiceOrder = [{ uploadedAt: "desc" }, { id: "desc" }] satisfies Prisma.InvoiceOrderByWithRelationInput[];

async function tallyOutcomes(tx: Prisma.TransactionClient, items: { id: string; status: string }[]) {
  const approved = items.filter(({ status }) => status === "APPROVED");
  const byInvoice = new Map<string, CurrentTallyOutcome>();
  const batchSize = 1000;
  for (let offset = 0; offset < approved.length; offset += batchSize) {
    const ids = approved.slice(offset, offset + batchSize).map(({ id }) => Prisma.sql`${id}::uuid`);
    const outcomes = await tx.$queryRaw<(CurrentTallyOutcome & { invoiceId: string })[]>`
      SELECT i.id AS "invoiceId", outcome.*
      FROM "Invoice" i
      CROSS JOIN LATERAL (${currentTallyOutcome(Prisma.sql`i.id`, Prisma.sql`i.version`)}) outcome
      WHERE i.id IN (${Prisma.join(ids)})
    `;
    for (const { invoiceId, ...tally } of outcomes) byInvoice.set(invoiceId, tally);
  }
  return byInvoice;
}

export type InvoiceService = ReturnType<typeof createInvoiceService>;
