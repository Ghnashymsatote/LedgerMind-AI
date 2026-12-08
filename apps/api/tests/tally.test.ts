import { once } from "node:events";
import type { Server } from "node:http";
import type { PrismaClient } from "@ledgermind/database";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { createApp } from "../src/app.js";
import { hashSessionToken, sessionCookieName } from "../src/lib/session.js";
import { createTallyClient } from "../src/modules/tally/tally.client.js";
import { parseLedgers } from "../src/modules/tally/tally.parser.js";
import { buildExportRequest } from "../src/modules/tally/tally.requests.js";
import { tallyEnvironmentSchema } from "../src/modules/tally/tally.schema.js";
import { createTallyService } from "../src/modules/tally/tally.service.js";

const company = "Demo Traders Pvt Ltd";
const url = new URL("http://host.docker.internal:9000");
const collection = (records: string) => `<ENVELOPE><HEADER><STATUS>1</STATUS></HEADER><BODY><DATA><COLLECTION>${records}</COLLECTION></DATA></BODY></ENVELOPE>`;
const companyXml = collection(`<COMPANY NAME="${company}"/>`);
const ledger = (name: string, group: string) => `<LEDGER NAME="${name}"><PARENT>${group}</PARENT></LEDGER>`;

test("validates Tally configuration and escapes the company name in export XML", () => {
  expect(tallyEnvironmentSchema.safeParse({
    TALLY_BASE_URL: "http://user:password@localhost:9000",
    TALLY_TIMEOUT_MS: "0",
  }).success).toBe(false);
  expect(buildExportRequest("Ledger", 'A & B <Partners> "Ltd"')).toContain(
    "<SVCURRENTCOMPANY>A &amp; B &lt;Partners&gt; &quot;Ltd&quot;</SVCURRENTCOMPANY>",
  );
});

test("verifies the company by posting a read-only XML export", async () => {
  const fetchXml = vi.fn<typeof fetch>().mockResolvedValue(new Response(companyXml));
  const tally = createTallyService(company, createTallyClient(url, 1000, fetchXml));
  const result = await tally.status();
  expect(result).toMatchObject({ connected: true, company, error: null });
  expect(new Date(result.checkedAt).toISOString()).toBe(result.checkedAt);
  expect(fetchXml).toHaveBeenCalledWith(url, expect.objectContaining({
    method: "POST",
    redirect: "error",
    body: expect.stringContaining("<TYPE>Company</TYPE>"),
  }));
});

test("returns a meaningful error for a refused connection", async () => {
  const fetchXml = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } }));
  const tally = createTallyService(company, createTallyClient(url, 1000, fetchXml));
  expect(await tally.status()).toMatchObject({ connected: false, error: { code: "CONNECTION_FAILED" } });
});

test("times out even when headers arrive but the body stalls", async () => {
  const fetchXml = vi.fn<typeof fetch>().mockImplementation(async (_url, options) => new Response(
    new ReadableStream({
      start(controller) {
        options?.signal?.addEventListener("abort", () => controller.error(options.signal?.reason), { once: true });
      },
    }),
  ));
  const tally = createTallyService(company, createTallyClient(url, 10, fetchXml));
  expect(await tally.status()).toMatchObject({ connected: false, error: { code: "TIMEOUT" } });
});

test.each([
  ["company not found", collection('<COMPANY NAME="Another Company"/>'), "COMPANY_NOT_FOUND"],
  ["empty company list", collection(""), "COMPANY_NOT_FOUND"],
  ["malformed XML", "<ENVELOPE><HEADER></ENVELOPE>", "INVALID_XML"],
  ["empty response", " ", "INVALID_XML"],
  ["generic HTTP heartbeat", "<RESPONSE>TallyPrime Server is Running</RESPONSE>", "INVALID_XML"],
  ["line error", "<LINEERROR>Unable to export</LINEERROR>", "TALLY_ERROR"],
  ["failure status", "<ENVELOPE><HEADER><STATUS>0</STATUS></HEADER><BODY/></ENVELOPE>", "TALLY_ERROR"],
  ["external entity declaration", '<!DOCTYPE ENVELOPE [<!ENTITY x SYSTEM "file:///private">]>' + companyXml, "INVALID_XML"],
])("handles %s", async (_label, xml, code) => {
  const tally = createTallyService(company, async () => xml);
  expect(await tally.status()).toMatchObject({ connected: false, error: { code } });
});

test("accepts empty ledger lists and normalizes a single ledger", () => {
  expect(parseLedgers(collection(""))).toEqual([]);
  expect(parseLedgers(collection(`<LEDGER NAME="A &amp; B &#x20B9; &amp;copy;">
    <PARENT TYPE="String">&#4; Primary</PARENT><GUID TYPE="String">00001</GUID>
    <LEDGSTREGDETAILS.LIST><GSTIN>0012AB</GSTIN></LEDGSTREGDETAILS.LIST>
    <LEDMAILINGDETAILS.LIST><STATE>Maharashtra</STATE></LEDMAILINGDETAILS.LIST>
  </LEDGER>`))).toEqual([{ name: "A & B ₹ &copy;", group: "Primary", guid: "00001", gstin: "0012AB", state: "Maharashtra" }]);
});

test("normalizes multiple ledgers and filters direct and nested creditors", async () => {
  const records = ledger("Direct", "Sundry Creditors") + ledger("Nested", "Local Vendors") + ledger("Debtor", "Sundry Debtors");
  const exportXml = vi.fn(async (request: string) => {
    if (request.includes("<TYPE>Company</TYPE>")) return companyXml;
    expect(request).toContain(`<SVCURRENTCOMPANY>${company}</SVCURRENTCOMPANY>`);
    if (request.includes("<TYPE>Ledger</TYPE>")) return collection(records);
    return collection('<GROUP NAME="Vendors"><PARENT>Sundry Creditors</PARENT></GROUP>'
      + '<GROUP NAME="Local Vendors"><PARENT>Vendors</PARENT></GROUP>');
  });
  const tally = createTallyService(company, exportXml);
  expect((await tally.ledgers()).ledgers.map(({ name }) => name)).toEqual(["Direct", "Nested", "Debtor"]);
  expect((await tally.suppliers()).ledgers.map(({ name }) => name)).toEqual(["Direct", "Nested"]);
});

describe("Tally API authorization and responses", () => {
  const admin = "a".repeat(43);
  const operator = "b".repeat(43);
  const exportXml = vi.fn<(xml: string) => Promise<string>>();
  let server: Server;
  let origin: string;

  beforeAll(async () => {
    const db = {
      session: { findUnique: async ({ where }: { where: { tokenHash: string } }) => ({
        user: { role: where.tokenHash === hashSessionToken(admin) ? "ADMIN" : "OPERATOR" },
      }) },
    } as unknown as PrismaClient;
    server = createApp(async () => undefined, {
      db,
      origin: "http://127.0.0.1:3000",
      tally: createTallyService(company, exportXml),
    }).listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Expected a TCP address");
    origin = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  });

  const paths = ["/tally/status", "/tally/ledgers", "/tally/ledgers/suppliers"];
  test("rejects anonymous and operator requests before contacting Tally", async () => {
    exportXml.mockClear();
    for (const path of paths) {
      expect((await fetch(origin + path)).status).toBe(401);
      expect((await fetch(origin + path, { headers: { Cookie: `${sessionCookieName}=${operator}` } })).status).toBe(403);
    }
    expect(exportXml).not.toHaveBeenCalled();
  });

  test("serves all three reads to an admin and returns stable upstream errors", async () => {
    const headers = { Cookie: `${sessionCookieName}=${admin}` };
    exportXml.mockImplementation(async (request) => request.includes("<TYPE>Company</TYPE>") ? companyXml : collection(""));
    for (const path of paths) {
      const response = await fetch(origin + path, { headers });
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toMatchObject(path.endsWith("status")
        ? { connected: true, company }
        : { company, ledgers: [] });
    }
    exportXml.mockResolvedValue("<LINEERROR>private upstream details</LINEERROR>");
    const response = await fetch(origin + "/tally/ledgers", { headers });
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ code: "TALLY_ERROR", error: expect.not.stringContaining("private") });
  });
});
