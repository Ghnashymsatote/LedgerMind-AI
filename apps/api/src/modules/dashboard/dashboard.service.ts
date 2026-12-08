import { Prisma, type PrismaClient } from "@ledgermind/database";
import { currentTallyOutcome } from "../tally-sync/current-outcome.js";

type Activity = { id: string; invoiceId: string; fileName: string; event: string; at: Date };

export function getDashboard(db: PrismaClient, isAdmin: boolean) {
  return db.$transaction(async (tx) => {
    const invoices = await tx.invoice.groupBy({ by: ["status"], _count: true });
    const count = (status: string) => invoices.find((row) => row.status === status)?._count ?? 0;
    // Count each current approval once. Older failures stay in job history.
    const [tally] = isAdmin ? await tx.$queryRaw<{ posted: number; attention: number }[]>`
      SELECT
        COUNT(*) FILTER (WHERE outcome.status = 'SUCCEEDED')::int AS posted,
        COUNT(*) FILTER (WHERE outcome.status IN ('FAILED', 'NEEDS_VERIFICATION'))::int AS attention
      FROM "Invoice" i
      CROSS JOIN LATERAL (${currentTallyOutcome(Prisma.sql`i.id`, Prisma.sql`i.version`)}) outcome
      WHERE i.status = 'APPROVED'
    ` : [];

    const recentActivity = await tx.$queryRaw<Activity[]>`
      SELECT activity.*, i."fileName"
      FROM (
        (SELECT id, id AS "invoiceId", 'UPLOADED' AS event, "uploadedAt" AS at
          FROM "Invoice" ORDER BY "uploadedAt" DESC, id DESC LIMIT 8)
        UNION ALL
        (SELECT id, "invoiceId", action::text AS event, "createdAt" AS at
          FROM "InvoiceReviewEvent" ORDER BY "createdAt" DESC, id DESC LIMIT 8)
        ${isAdmin ? Prisma.sql`
          UNION ALL
          (SELECT id, "invoiceId", 'TALLY_' || status::text AS event,
            COALESCE("finishedAt", "startedAt", "createdAt") AS at
            FROM "TallySyncJob" ORDER BY at DESC, id DESC LIMIT 8)
        ` : Prisma.empty}
      ) activity
      JOIN "Invoice" i ON i.id = activity."invoiceId"
      ORDER BY activity.at DESC, activity.id DESC
      LIMIT 8
    `;
    return { needsReview: count("NEEDS_REVIEW"), approved: count("APPROVED"), tally: tally ?? null, recentActivity };
  }, { isolationLevel: "RepeatableRead" });
}
