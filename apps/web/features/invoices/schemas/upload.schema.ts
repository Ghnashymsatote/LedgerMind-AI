import { z } from "zod";

const invoiceTypes = ["application/pdf", "image/png", "image/jpeg"];
export const invoiceFileAccept = ".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg";

export function validateInvoiceFile(file: File, maxBytes: number) {
  if (!file.size) return "Select a nonempty file.";
  if (file.size > maxBytes) return "The invoice file exceeds the upload size limit.";
  const supported = file.type && file.type !== "application/octet-stream"
    ? invoiceTypes.includes(file.type)
    : /\.(pdf|png|jpe?g)$/i.test(file.name);
  if (!supported) return "Choose a PDF, PNG, or JPEG file.";
}

export function uploadSchema(maxBytes: number) {
  return z.object({
    supplierId: z.uuid("Select a supplier."),
    file: z.custom<File>((value) => typeof File !== "undefined" && value instanceof File,
      "Select one PDF, PNG, or JPEG file.").superRefine((file, context) => {
      if (!(file instanceof File)) return;
      const error = validateInvoiceFile(file, maxBytes);
      if (error) context.addIssue({ code: "custom", message: error });
    }),
  });
}
