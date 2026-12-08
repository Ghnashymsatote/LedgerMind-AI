import { expect, test, vi } from "vitest";
import { createPurchaseImport } from "../src/modules/tally/purchase-import.js";
import { buildPurchaseVoucher } from "../src/modules/tally/purchase-voucher.js";
import { createTallyClient } from "../src/modules/tally/tally.client.js";

const url = new URL("http://example.test:9000");
const { xml } = buildPurchaseVoucher({
  invoiceNumber: "DEMO-001", invoiceDate: "2026-11-29T00:00:00.000Z", currency: "INR",
  taxableAmount: "1000.00", cgstAmount: null, sgstAmount: null, igstAmount: null,
  totalTax: "0", invoiceTotal: "1000.00",
}, "Demo Supplier A", { company: "Demo Traders Pvt Ltd", purchase: "Purchase Account", cgst: "CGST", sgst: "SGST", igst: "IGST" });
if (!xml) throw new Error("Expected the test purchase voucher to be valid.");

const counters = "<CREATED>1</CREATED><ERRORS>0</ERRORS><ALTERED>0</ALTERED><LASTVCHID>123</LASTVCHID>";
const envelope = (body: string, status = "1") => `<ENVELOPE><HEADER><STATUS>${status}</STATUS></HEADER><BODY><DATA><IMPORTRESULT>${body}</IMPORTRESULT></DATA></BODY></ENVELOPE>`;

test.each([envelope(counters), `<RESPONSE>${counters}</RESPONSE>`])("accepts one confirmed creation and posts the generated voucher once", async (body) => {
  const fetchXml = vi.fn<typeof fetch>().mockResolvedValue(new Response(body));
  const submit = createPurchaseImport(createTallyClient(url, 1000, fetchXml));
  expect(await submit(xml)).toEqual({ outcome: "created", voucherId: "123" });
  expect(fetchXml).toHaveBeenCalledExactlyOnceWith(url, expect.objectContaining({ method: "POST", body: xml }));
});

test.each([
  "<LINEERROR>Ledger does not exist</LINEERROR>",
  "<RESPONSE><LINEERROR>Ledger does not exist</LINEERROR></RESPONSE>",
  envelope("<CREATED>0</CREATED><ERRORS>1</ERRORS>", "0"),
])("classifies an explicit Tally rejection", async (body) => {
  const submit = createPurchaseImport(async () => body);
  expect(await submit(xml)).toEqual({ outcome: "rejected", code: "TALLY_REJECTED" });
});

test.each([
  envelope(counters, "0"),
  envelope("<CREATED>1</CREATED><ERRORS>1</ERRORS>"),
  envelope("<CREATED>2</CREATED><ERRORS>0</ERRORS>"),
  envelope("<CREATED>0</CREATED><ERRORS>0</ERRORS><IGNORED>1</IGNORED>"),
])("requires reconciliation for ambiguous import counters", async (body) => {
  expect(await createPurchaseImport(async () => body)(xml)).toEqual({ outcome: "unknown", code: "INCONCLUSIVE_RESULT" });
});

test.each(["", "<RESPONSE>OK</RESPONSE>", "<RESPONSE>", envelope("<CREATED>1</CREATED>"),
  '<!DOCTYPE RESPONSE [<!ENTITY ext SYSTEM "file:///private">]><RESPONSE>&ext;</RESPONSE>'])("treats malformed or unrecognized replies as unknown", async (body) => {
  expect(await createPurchaseImport(async () => body)(xml)).toEqual({ outcome: "unknown", code: "INVALID_XML" });
});

test("leaves the outcome unknown after a timeout without retrying", async () => {
  const fetchXml = vi.fn<typeof fetch>().mockImplementation(async (_url, options) => {
    return new Promise((_resolve, reject) => {
      options?.signal?.addEventListener("abort", () => reject(options.signal?.reason), { once: true });
    });
  });
  const submit = createPurchaseImport(createTallyClient(url, 10, fetchXml));
  expect(await submit(xml)).toEqual({ outcome: "unknown", code: "TIMEOUT" });
  expect(fetchXml).toHaveBeenCalledTimes(1);
});

test("leaves the outcome unknown on a gateway error", async () => {
  const fetchXml = vi.fn<typeof fetch>().mockResolvedValue(new Response("Bad Gateway", { status: 502 }));
  expect(await createPurchaseImport(createTallyClient(url, 1000, fetchXml))(xml)).toEqual({ outcome: "unknown", code: "HTTP_ERROR" });
});
