const failures = {
  CONNECTION_FAILED: [503, "Could not reach TallyPrime. Check that it is running and its HTTP port is accessible."],
  TIMEOUT: [504, "TallyPrime did not respond in time."],
  HTTP_ERROR: [502, "TallyPrime returned an HTTP error."],
  INVALID_XML: [502, "TallyPrime returned an empty, malformed, or unexpected XML response."],
  RESPONSE_TOO_LARGE: [502, "The TallyPrime response exceeded the size limit."],
  TALLY_ERROR: [502, "TallyPrime rejected the export. Check that the company is loaded and accessible."],
  COMPANY_NOT_FOUND: [503, "The configured company was not found. Open it in TallyPrime and check its exact name."],
} as const;

export class TallyError extends Error {
  readonly status: number;

  constructor(readonly code: keyof typeof failures) {
    const [status, message] = failures[code];
    super(message);
    this.status = status;
  }
}
