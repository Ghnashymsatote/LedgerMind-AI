import { createServer } from "node:http";

const company = "LedgerMind Mock Company";
const supplier = "LedgerMind Demo Supplier";
const vouchers = [];
const collection = (records) =>
  `<ENVELOPE><HEADER><STATUS>1</STATUS></HEADER><BODY><DATA><COLLECTION>${records}</COLLECTION></DATA></BODY></ENVELOPE>`;
const field = (xml, name) => xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([^<]*)</${name}>`))?.[1];
const ledgers = [
  [supplier, "Sundry Creditors"], ["Purchase Account", "Purchase Accounts"],
  ["CGST", "Duties &amp; Taxes"], ["SGST", "Duties &amp; Taxes"], ["IGST", "Duties &amp; Taxes"],
];

const server = createServer(async (request, response) => {
  if (request.method !== "POST") { response.writeHead(405).end(); return; }
  let xml = "";
  for await (const chunk of request) {
    xml += chunk;
    if (xml.length > 256_000) { response.writeHead(413).end(); return; }
  }
  response.setHeader("Content-Type", "text/xml");
  const report = field(xml, "ID");
  if (report === "LedgerMindCompany") { response.end(collection(`<COMPANY NAME="${company}"/>`)); return; }
  if (report === "LedgerMindGroup") { response.end(collection('<GROUP NAME="Sundry Creditors"/>')); return; }
  if (report === "LedgerMindLedger") {
    response.end(collection(ledgers.map(([name, group]) => `<LEDGER NAME="${name}"><PARENT>${group}</PARENT></LEDGER>`).join("")));
    return;
  }
  if (report === "LedgerMindVoucher") {
    const day = field(xml, "SVFROMDATE");
    response.end(collection(vouchers.filter(({ date }) => date === day).map(({ record }) => record).join("")));
    return;
  }
  const reference = field(xml, "REFERENCE");
  const date = field(xml, "DATE");
  const party = field(xml, "PARTYLEDGERNAME");
  const narration = field(xml, "NARRATION");
  if (!reference || !date || !narration || party !== supplier) {
    response.end("<RESPONSE><LINEERROR>Invalid demo supplier or voucher</LINEERROR></RESPONSE>");
    return;
  }
  const id = vouchers.length + 1;
  vouchers.push({ date, record: `<VOUCHER><DATE>${date}</DATE><REFERENCE>${reference}</REFERENCE><PARTYLEDGERNAME>${party}</PARTYLEDGERNAME><NARRATION>${narration}</NARRATION><MASTERID>${id}</MASTERID></VOUCHER>` });
  // Simulate losing the response after saving the voucher.
  if (reference.startsWith("DEMO-UNKNOWN-")) { response.destroy(); return; }
  response.end(`<RESPONSE><CREATED>1</CREATED><ERRORS>0</ERRORS><LASTVCHID>${id}</LASTVCHID></RESPONSE>`);
});

server.listen(9000, process.env.MOCK_TALLY_HOST ?? "127.0.0.1",
  () => console.log(`Mock Tally ready on port 9000 for ${company}`));
