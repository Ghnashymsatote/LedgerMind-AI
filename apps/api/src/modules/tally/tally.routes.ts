import type { RequestHandler, Router } from "express";
import { requireAdmin } from "../../middleware/authorization.js";
import { TallyError } from "./tally.errors.js";
import type { TallyService } from "./tally.service.js";

export function registerTallyRoutes(router: Router, tally: TallyService, requireSession: RequestHandler) {
  router.use("/tally", requireSession, requireAdmin);

  function getData(read: () => Promise<unknown>): RequestHandler {
    return async (_request, response) => {
      response.set("Cache-Control", "no-store");
      try {
        response.json(await read());
      } catch (error) {
        if (!(error instanceof TallyError)) throw error;
        response.status(error.status).json({ code: error.code, error: error.message });
      }
    };
  }

  router.get("/tally/status", getData(tally.status));
  router.get("/tally/ledgers", getData(tally.ledgers));
  router.get("/tally/ledgers/suppliers", getData(tally.suppliers));
}
