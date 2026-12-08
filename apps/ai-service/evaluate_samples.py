"""Evaluate key fields on synthetic invoice PDFs, or save the PDFs for a demo."""

import argparse
import asyncio
import re
from decimal import Decimal, InvalidOperation
from pathlib import Path

from main import provider

SAMPLES = [
    {"supplier_name": "Demo Paper Company", "invoice_number": "DEMO-PAPER-001",
     "invoice_date": "2026-11-20", "taxable_amount": "100.00", "invoice_total": "118.00"},
    {"supplier_name": "Demo Tools Company", "invoice_number": "DEMO-TOOLS-002",
     "invoice_date": "2026-11-22", "taxable_amount": "250.50", "invoice_total": "295.59"},
    {"supplier_name": "Demo Services Company", "invoice_number": "DEMO-UNKNOWN-003",
     "invoice_date": "2026-11-25", "taxable_amount": "80.00", "invoice_total": "94.40"},
]


def sample_pdf(values: dict[str, str]) -> bytes:
    amount = Decimal(values["invoice_total"]) - Decimal(values["taxable_amount"])
    lines = [
        "GST TAX INVOICE", f"Supplier: {values['supplier_name']}", f"Invoice No: {values['invoice_number']}",
        f"Invoice date: {values['invoice_date']}", f"Office supplies | Qty 1 | INR {values['taxable_amount']}",
        f"Taxable amount: INR {values['taxable_amount']}", f"IGST 18%: INR {amount}",
        f"Invoice total: INR {values['invoice_total']}",
    ]
    stream = ("BT /F1 13 Tf 56 780 Td 24 TL " + " T* ".join(f"({line}) Tj" for line in lines) + " ET").encode()
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        f"<< /Length {len(stream)} >>\nstream\n".encode() + stream + b"\nendstream",
    ]
    document = bytearray(b"%PDF-1.4\n")
    offsets = []
    for number, obj in enumerate(objects, 1):
        offsets.append(len(document))
        document.extend(f"{number} 0 obj\n".encode() + obj + b"\nendobj\n")
    xref = len(document)
    document.extend(b"xref\n0 6\n0000000000 65535 f \n")
    for offset in offsets:
        document.extend(f"{offset:010d} 00000 n \n".encode())
    document.extend(f"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    return bytes(document)


def matches(field: str, actual: object, expected: str) -> bool:
    if not isinstance(actual, str):
        return False
    if field in {"taxable_amount", "invoice_total"}:
        try:
            return Decimal(actual) == Decimal(expected)
        except InvalidOperation:
            return False
    return re.sub(r"\s+", " ", actual.strip()).casefold() == expected.casefold()


async def evaluate() -> int:
    model = provider()
    scores = dict.fromkeys(SAMPLES[0], 0)
    failures = 0
    for values in SAMPLES:
        try:
            result = await model.extract(sample_pdf(values), "application/pdf", None)
        except Exception as error:
            print(f"{values['invoice_number']}: extraction failed ({type(error).__name__})")
            failures += 1
            continue
        for field, expected in values.items():
            scores[field] += matches(field, getattr(result, field).value, expected)
    for field, correct in scores.items():
        print(f"{field}: {correct}/{len(SAMPLES)}")
    print(f"Extraction failures: {failures}/{len(SAMPLES)}")
    return int(failures > 0)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write-samples", type=Path)
    args = parser.parse_args()
    if args.write_samples is None:
        raise SystemExit(asyncio.run(evaluate()))
    args.write_samples.mkdir(parents=True, exist_ok=True)
    for sample in SAMPLES:
        (args.write_samples / f"{sample['invoice_number']}.pdf").write_bytes(sample_pdf(sample))
