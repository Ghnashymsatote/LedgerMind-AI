import { TallyError } from "./tally.errors.js";

const maxResponseBytes = 8 * 1024 * 1024;

export function createTallyClient(url: URL, timeoutMs: number, fetchXml = fetch) {
  return async function postXml(xml: string) {
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      const response = await fetchXml(url, {
        method: "POST",
        headers: { "Content-Type": "text/xml; charset=utf-8", Accept: "text/xml, application/xml" },
        body: xml,
        redirect: "error",
        signal,
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw new TallyError("HTTP_ERROR");
      }
      if (!response.body) throw new TallyError("INVALID_XML");

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8", { fatal: true });
      let bytes = 0;
      let body = "";
      try {
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          bytes += chunk.value.byteLength;
          if (bytes > maxResponseBytes) throw new TallyError("RESPONSE_TOO_LARGE");
          body += decode(chunk.value);
        }
        return body + decode();
      } finally {
        await reader.cancel().catch(() => undefined);
        reader.releaseLock();
      }

      function decode(chunk?: Uint8Array) {
        try {
          return decoder.decode(chunk, { stream: chunk !== undefined });
        } catch {
          throw new TallyError("INVALID_XML");
        }
      }
    } catch (error) {
      if (error instanceof TallyError) throw error;
      throw new TallyError(signal.aborted ? "TIMEOUT" : "CONNECTION_FAILED");
    }
  };
}
