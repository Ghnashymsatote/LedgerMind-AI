"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api/api-error";
import { validateInvoiceFile } from "../schemas/upload.schema";
import type { Invoice } from "../types/invoice.types";
import { useUploadInvoice } from "./use-upload-invoice";

export const bulkInvoiceLimit = 20;
const concurrency = 2;

type UploadState =
  | { status: "ready" | "uploading" }
  | { status: "invalid" | "failed"; message: string }
  | { status: "uploaded"; invoice: Invoice };

type Entry = { id: number; file: File } & UploadState;

export function useBulkInvoiceUpload(userId: string, maxBytes: number) {
  const { mutateAsync } = useUploadInvoice(userId);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [selectionError, setSelectionError] = useState<string>();
  const [working, setWorking] = useState(false);
  const [started, setStarted] = useState(false);
  const active = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function selectFiles(files: File[]) {
    if (active.current) return;
    if (files.length > bulkInvoiceLimit) {
      setSelectionError(`Choose up to ${bulkInvoiceLimit} files per batch.`);
      return;
    }
    setSelectionError(undefined);
    setStarted(false);
    setEntries(files.map((file, id) => {
      const message = validateInvoiceFile(file, maxBytes);
      return message ? { id, file, status: "invalid", message } : { id, file, status: "ready" };
    }));
  }

  async function run(supplierId: string, files: Entry[]) {
    if (active.current || !files.length) return;
    active.current = true;
    setStarted(true);
    setWorking(true);
    let next = 0;
    let sessionExpired = false;

    function update(entry: Entry, state: UploadState) {
      if (mounted.current) setEntries((current) =>
        current.map((row) => row.id === entry.id ? { id: entry.id, file: entry.file, ...state } : row));
    }

    async function consume() {
      while (mounted.current && !sessionExpired && next < files.length) {
        const entry = files[next++];
        update(entry, { status: "uploading" });
        try {
          const invoice = await mutateAsync({ supplierId, file: entry.file });
          update(entry, { status: "uploaded", invoice });
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) sessionExpired = true;
          const message = error instanceof Error ? error.message : "Upload failed.";
          const uncertain = !(error instanceof ApiError) || error.status === undefined || error.status >= 500;
          update(entry, {
            status: "failed",
            message: uncertain ? `${message} Check the invoice list before retrying.` : message,
          });
        }
      }
    }

    try {
      await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, consume));
    } finally {
      active.current = false;
      if (mounted.current) setWorking(false);
    }
  }

  return {
    entries, selectionError, started, working, selectFiles,
    upload: (supplierId: string) => run(supplierId, entries.filter(({ status }) => status === "ready")),
    retry: (supplierId: string, id: number) => run(supplierId,
      entries.filter((entry) => entry.id === id && entry.status === "failed")),
  };
}
