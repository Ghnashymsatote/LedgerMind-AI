const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };

export function escapeXml(value: string) {
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

const collections = {
  Company: "Name",
  Group: "Name, Parent",
  Ledger: "Name, Parent, GUID, PartyGSTIN, LedGSTRegDetails.GSTIN, LedGSTRegDetails.State, LedMailingDetails.State, LedStateName",
  Voucher: "Date, Reference, PartyLedgerName, Narration, MasterID, IsCancelled, IsOptional",
};

export function buildExportRequest(type: keyof typeof collections, company?: string, date?: string) {
  const collection = `LedgerMind${type}`;
  const companyVariable = company === undefined
    ? ""
    : `<SVCURRENTCOMPANY>${escapeXml(company)}</SVCURRENTCOMPANY>`;
  const period = date === undefined ? "" : `<SVFROMDATE TYPE="Date">${escapeXml(date)}</SVFROMDATE><SVTODATE TYPE="Date">${escapeXml(date)}</SVTODATE>`;

  return `<ENVELOPE>
  <HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Collection</TYPE><ID>${collection}</ID></HEADER>
  <BODY><DESC>
    <STATICVARIABLES>${companyVariable}${period}<SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT></STATICVARIABLES>
    <TDL><TDLMESSAGE><COLLECTION NAME="${collection}"><TYPE>${type}</TYPE><FETCH>${collections[type]}</FETCH></COLLECTION></TDLMESSAGE></TDL>
  </DESC></BODY>
</ENVELOPE>`;
}
