import type { z } from "zod";
import type { tallyLedgerSchema } from "./tally.schema.js";

export type TallyLedger = z.infer<typeof tallyLedgerSchema>;
export type TallyGroup = { name: string; parent: string | null };
