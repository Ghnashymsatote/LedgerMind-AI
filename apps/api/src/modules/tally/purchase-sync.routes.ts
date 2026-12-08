import type { Router } from "express";
import { z } from "zod";
import { requireAdmin } from "../../middleware/authorization.js";
import { invoiceId } from "../invoices/invoice.schema.js";
import type { TallySyncJobs } from "../tally-sync/sync-job.service.js";
import { TallyError } from "./tally.errors.js";

const action = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("send"), version: z.number().int().positive(), expectedJobId: z.uuid().optional() }),
  z.strictObject({ action: z.literal("check"), expectedJobId: z.uuid().optional() }),
]);

export function registerPurchaseSyncRoutes(router: Router, sync: TallySyncJobs) {
  const path = "/invoices/:id/tally-purchase";
  router.get(path, requireAdmin, async (request, response) => {
    const id = invoiceId.safeParse(request.params.id);
    if (!id.success) { response.status(404).json({ error: "Invoice not found." }); return; }
    response.json(await sync.status(id.data));
  });
  router.post(path, requireAdmin, async (request, response) => {
    const id = invoiceId.safeParse(request.params.id);
    const body = action.safeParse(request.body);
    if (!id.success) { response.status(404).json({ error: "Invoice not found." }); return; }
    if (!body.success) { response.status(400).json({ error: "Choose a valid Tally action." }); return; }
    try {
      const result = body.data.action === "send"
        ? await sync.enqueue(id.data, response.locals.user.id, body.data.version, body.data.expectedJobId)
        : await sync.reconcile(id.data, response.locals.user.id, body.data.expectedJobId);
      if ("status" in result && typeof result.status === "number") response.status(result.status).json({ error: result.error });
      else response.status(body.data.action === "send" ? 202 : 200).json(result);
    } catch (error) {
      if (!(error instanceof TallyError)) throw error;
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  });
}
