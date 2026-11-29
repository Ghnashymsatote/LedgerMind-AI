"use client";

import { useId, useRef, useState } from "react";
import { FileText, LoaderCircle, UploadCloud, X } from "lucide-react";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { Input } from "./input";

export function FileUpload({ label, accept, hint, value, onChange, validate, disabled, uploading, invalid }: {
  label: string;
  accept: string;
  hint: string;
  value?: File;
  onChange(file: File | undefined): void;
  validate(file: File): string | undefined;
  disabled?: boolean;
  uploading?: boolean;
  invalid?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string>();
  const id = useId();

  function choose(files: FileList | null) {
    if (!files?.length || disabled) return;
    const file = files[0];
    const issue = files.length === 1 ? validate(file) : "Choose one file.";
    setError(issue);
    if (!issue) onChange(file);
  }

  return (
    <div className="space-y-2">
      <div
        className={cn("relative grid min-h-43 place-items-center rounded-lg border border-dashed bg-muted/30 p-5 text-center",
          dragging && "border-primary bg-accent", (invalid || error) && "border-destructive")}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = disabled ? "none" : "copy";
        }}
        onDragEnter={(event) => {
          event.preventDefault();
          if (!event.dataTransfer.types.includes("Files") || disabled) return;
          dragDepth.current += 1;
          setDragging(true);
        }}
        onDragLeave={() => {
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (!dragDepth.current) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          dragDepth.current = 0;
          setDragging(false);
          choose(event.dataTransfer.files);
        }}
      >
        <div className="space-y-2">
          <div className="mx-auto grid size-9 place-items-center rounded-lg border bg-card text-muted-foreground"><UploadCloud className="size-4" /></div>
          <p className="text-sm font-medium">Drag and drop a file here</p>
          <p id={id} className="text-xs text-muted-foreground">{hint}</p>
          <Input ref={input} type="file" accept={accept} aria-label={label} aria-describedby={id}
            aria-invalid={Boolean(invalid || error)} tabIndex={-1} disabled={disabled} className="sr-only top-0 left-0 size-px"
            onChange={(event) => {
              choose(event.currentTarget.files);
              event.currentTarget.value = "";
            }} />
          <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => input.current?.click()}>Browse files</Button>
        </div>
      </div>
      {value && (
        <div className="flex min-w-0 items-center gap-3 rounded-lg border px-3 py-2.5">
          {uploading ? <LoaderCircle className="size-4 shrink-0 animate-spin text-primary motion-reduce:animate-none" /> : <FileText className="size-4 shrink-0 text-muted-foreground" />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium" title={value.name}>{value.name}</p>
            <p className="text-xs tabular-nums text-muted-foreground">{new Intl.NumberFormat("en", { style: "unit", unit: "kilobyte", maximumFractionDigits: 1 }).format(value.size / 1000)}</p>
          </div>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove file" disabled={disabled}
            onClick={() => { onChange(undefined); setError(undefined); }}><X /></Button>
        </div>
      )}
      {uploading && <p role="status" className="text-xs text-muted-foreground">Uploading and processing the invoice...</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
