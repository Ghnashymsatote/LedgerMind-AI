import { Prisma } from "@ledgermind/database";

export type CurrentTallyOutcome = {
  jobId: string | null;
  status: Prisma.TallySyncJobGetPayload<{ select: { status: true } }>["status"];
};

export function currentTallyOutcome(invoiceId: Prisma.Sql, invoiceVersion: Prisma.Sql) {
  return Prisma.sql`
    SELECT status, "jobId"
    FROM (
      SELECT status::text, id AS "jobId", 0 AS priority, "createdAt", id
      FROM "TallySyncJob" WHERE "invoiceId" = ${invoiceId} AND "invoiceVersion" = ${invoiceVersion}
      UNION ALL
      SELECT CASE status WHEN 'CREATED' THEN 'SUCCEEDED' WHEN 'REJECTED' THEN 'FAILED'
        ELSE 'NEEDS_VERIFICATION' END, NULL::uuid, 1, "createdAt", id
      FROM "TallyPurchaseAttempt" WHERE "invoiceId" = ${invoiceId} AND "invoiceVersion" = ${invoiceVersion}
    ) candidates
    ORDER BY priority, "createdAt" DESC, id DESC LIMIT 1
  `;
}
