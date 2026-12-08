import { XMLParser, XMLValidator } from "fast-xml-parser";
import { TallyError } from "./tally.errors.js";
import { tallyLedgerSchema } from "./tally.schema.js";

type XmlObject = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  ignoreDeclaration: true,
  ignorePiTags: true,
  parseTagValue: false,
  processEntities: false,
  maxNestedTags: 40,
});
const predefinedEntities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function object(value: unknown): XmlObject | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as XmlObject : undefined;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : value === undefined ? [] : [value];
}

function validXmlCharacter(code: number) {
  return code === 9 || code === 10 || code === 13 || (code >= 32 && code <= 0xd7ff)
    || (code >= 0xe000 && code <= 0xfffd) || (code >= 0x10000 && code <= 0x10ffff);
}

function readText(node: unknown): string | null {
  const value = object(node)?.["#text"] ?? node;
  if (typeof value !== "string") return null;
  // Decode once, so a literal entity spelling in a ledger name stays literal.
  return value.replace(/&(#(?:x[\da-f]+|\d+)|amp|lt|gt|quot|apos);/gi, (entity, key: string) => {
    if (!key.startsWith("#")) return predefinedEntities[key] ?? entity;
    const hex = key[1].toLowerCase() === "x";
    const code = Number.parseInt(key.slice(hex ? 2 : 1), hex ? 16 : 10);
    if (code === 4) return ""; // Tally prefixes its Primary group with this marker.
    if (!validXmlCharacter(code)) throw new TallyError("INVALID_XML");
    return String.fromCodePoint(code);
  }).trim() || null;
}

function parseDocument(xml: string) {
  const source = xml.trim().replace(/\x04/g, "");
  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(source) || XMLValidator.validate(source) !== true) {
    throw new TallyError("INVALID_XML");
  }

  let parsed: XmlObject | undefined;
  try {
    parsed = object(parser.parse(source));
  } catch {
    throw new TallyError("INVALID_XML");
  }
  if (!parsed || Object.keys(parsed).length !== 1) throw new TallyError("INVALID_XML");
  return parsed;
}

function readCollection(xml: string, tag: "COMPANY" | "GROUP" | "LEDGER" | "VOUCHER") {
  const parsed = parseDocument(xml);
  const envelope = object(parsed.ENVELOPE);
  const body = object(envelope?.BODY);
  const data = object(body?.DATA);
  const collection = object(data?.COLLECTION);
  const status = readText(object(envelope?.HEADER)?.STATUS);
  if (parsed?.LINEERROR !== undefined || body?.LINEERROR !== undefined || data?.LINEERROR !== undefined
    || collection?.LINEERROR !== undefined || status === "0" || status === "-1" || status === "Failure") {
    throw new TallyError("TALLY_ERROR");
  }
  if (parsed?.RESPONSE !== undefined && /error|could not|cannot|not found|failed/i.test(readText(parsed.RESPONSE) ?? "")) {
    throw new TallyError("TALLY_ERROR");
  }
  if (status !== "1" || !data
    || (data.COLLECTION !== "" && !collection)
    || (collection && Object.keys(collection).some((key) => key !== tag && !key.startsWith("@_")))) {
    throw new TallyError("INVALID_XML");
  }
  return list(collection?.[tag]).map((record) => {
    const fields = object(record);
    if (!fields) throw new TallyError("INVALID_XML");
    return fields;
  });
}

function namedRecords(xml: string, tag: "COMPANY" | "GROUP" | "LEDGER") {
  return readCollection(xml, tag).map((fields) => {
    const name = readText(fields["@_NAME"]) ?? readText(fields.NAME);
    if (!name) throw new TallyError("INVALID_XML");
    return { fields, name };
  });
}

export function parseVoucherReferences(xml: string) {
  return readCollection(xml, "VOUCHER").map((fields) => ({
    date: readText(fields.DATE),
    party: readText(fields.PARTYLEDGERNAME),
    reference: readText(fields.REFERENCE),
    marker: readText(fields.NARRATION),
    id: readText(fields.MASTERID),
    inactive: [fields.ISCANCELLED, fields.ISOPTIONAL].some((value) => readText(value)?.toLowerCase() === "yes"),
  }));
}

const importCounters = ["CREATED", "ERRORS", "ALTERED", "DELETED", "COMBINED", "IGNORED", "CANCELLED", "EXCEPTIONS"] as const;

export function parsePurchaseImport(xml: string) {
  const parsed = parseDocument(xml);
  const envelope = object(parsed.ENVELOPE);
  const status = readText(object(envelope?.HEADER)?.STATUS);
  const body = object(envelope?.BODY);
  const data = object(body?.DATA);
  const response = object(parsed.RESPONSE);
  const result = object(data?.IMPORTRESULT) ?? object(response?.IMPORTRESULT)
    ?? (response && importCounters.some((key) => key in response) ? response : undefined);
  const hasLineError = [parsed, body, data, response, result].some((node) => readText(node?.LINEERROR));

  if (!result) {
    if (hasLineError) return { outcome: "rejected", code: "TALLY_REJECTED" } as const;
    throw new TallyError("INVALID_XML");
  }

  const [created, errors, ...otherCounts] = importCounters.map((key) => {
    if (result[key] === undefined && key !== "CREATED" && key !== "ERRORS") return 0n;
    const value = readText(result[key]);
    if (!value || !/^\d{1,18}$/.test(value)) throw new TallyError("INVALID_XML");
    return BigInt(value);
  });
  const otherActivity = otherCounts.some((count) => count > 0n);
  if (created === 0n && !otherActivity && (errors > 0n || hasLineError)) {
    return { outcome: "rejected", code: "TALLY_REJECTED" } as const;
  }
  if (created === 1n && errors === 0n && !otherActivity && !hasLineError && (!envelope || status === "1")) {
    const id = readText(result.LASTVCHID);
    return { outcome: "created", voucherId: id && /^[1-9]\d{0,17}$/.test(id) ? id : null } as const;
  }
  return { outcome: "unknown", code: "INCONCLUSIVE_RESULT" } as const;
}

export function parseCompanies(xml: string) {
  return namedRecords(xml, "COMPANY").map(({ name }) => name);
}

export function parseGroups(xml: string) {
  return namedRecords(xml, "GROUP").map(({ name, fields }) => ({ name, parent: readText(fields.PARENT) }));
}

function lastDetail(value: unknown, key: string) {
  return readText(object(list(value).at(-1))?.[key]);
}

export function parseLedgers(xml: string) {
  return namedRecords(xml, "LEDGER").map(({ name, fields }) => tallyLedgerSchema.parse({
    name,
    group: readText(fields.PARENT),
    guid: readText(fields.GUID),
    gstin: readText(fields.PARTYGSTIN) ?? lastDetail(fields["LEDGSTREGDETAILS.LIST"], "GSTIN"),
    state: readText(fields.LEDSTATENAME) ?? lastDetail(fields["LEDMAILINGDETAILS.LIST"], "STATE")
      ?? lastDetail(fields["LEDGSTREGDETAILS.LIST"], "STATE"),
  }));
}
