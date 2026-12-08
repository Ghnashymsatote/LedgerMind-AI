import type { PrismaClient } from "@ledgermind/database";
import express from "express";
import type { InvoiceStorage } from "./lib/invoice-storage.js";
import type { ExtractionClient } from "./lib/extraction-client.js";
import { registerInvoiceRoutes } from "./modules/invoices/invoice.routes.js";
import { createInvoiceService } from "./modules/invoices/invoice.service.js";
import { createRequireSession } from "./middleware/authentication.js";
import { handleError } from "./middleware/error-handler.js";
import { checkOrigin } from "./middleware/origin.js";
import { registerAuthRoutes } from "./modules/auth/auth.routes.js";
import { createAuthService } from "./modules/auth/auth.service.js";
import { registerSupplierRoutes } from "./modules/suppliers/supplier.routes.js";
import { createSupplierService } from "./modules/suppliers/supplier.service.js";
import { registerTallyRoutes } from "./modules/tally/tally.routes.js";
import type { TallyService } from "./modules/tally/tally.service.js";
import type { ExportPurchaseVoucher } from "./modules/tally/purchase-voucher.service.js";
import type { TallySyncJobs } from "./modules/tally-sync/sync-job.service.js";
import { registerPurchaseSyncRoutes } from "./modules/tally/purchase-sync.routes.js";
import { registerSyncMonitorRoutes } from "./modules/tally-sync/sync-monitor.routes.js";
import { getDashboard } from "./modules/dashboard/dashboard.service.js";

interface BusinessDependencies {
  db: PrismaClient;
  origin: string;
  tally?: TallyService;
  exportVoucher?: ExportPurchaseVoucher;
  purchaseSync?: TallySyncJobs;
  invoices?: { storage: InvoiceStorage; maxBytes: number; extraction: ExtractionClient };
}

export function createApp(checkDatabase: () => Promise<unknown>, business?: BusinessDependencies) {
  const app = express();

  app.disable("x-powered-by");

  app.get("/health", (_request, response) => {
    response.json({ status: "ok" });
  });

  app.get("/ready", async (_request, response) => {
    try {
      await checkDatabase();
      response.json({ status: "ready" });
    } catch {
      response.status(503).json({ status: "unavailable" });
    }
  });

  if (!business) {
    return app;
  }

  const { db, origin, invoices } = business;
  const router = express.Router();

  const authService = createAuthService(db);
  const supplierService = createSupplierService(db);
  const requireSession = createRequireSession(authService);
  const protectOrigin = checkOrigin(origin);
  const parseJson = express.json({ limit: "8kb" });

  router.use(["/auth", "/suppliers"], protectOrigin, parseJson);

  registerAuthRoutes(router, authService, requireSession, origin);
  registerSupplierRoutes(router, supplierService, requireSession);
  if (business.tally) registerTallyRoutes(router, business.tally, requireSession);
  if (business.purchaseSync) registerSyncMonitorRoutes(router, db, requireSession);

  if (invoices) {
    router.get("/dashboard", requireSession, async (_request, response) => {
      response.set("Cache-Control", "no-store");
      response.json(await getDashboard(db, response.locals.user.role === "ADMIN"));
    });
    const invoiceService = createInvoiceService(db, invoices.storage, invoices.extraction);

    router.use("/invoices", protectOrigin, express.json({ limit: "256kb" }));
    registerInvoiceRoutes(router, invoiceService, requireSession, invoices.maxBytes, business.exportVoucher);
    if (business.purchaseSync) registerPurchaseSyncRoutes(router, business.purchaseSync);
  }

  router.use(handleError);
  app.use(router);

  return app;
}
