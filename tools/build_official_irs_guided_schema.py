#!/usr/bin/env python3
"""Build a field-level guided schema for every captured fillable IRS PDF.

This tool never marks a form professionally approved or filed. It combines official
AcroForm metadata with page geometry to create a reviewable staff/professional
workspace. Layout-derived labels remain explicitly marked for human verification.
"""
from __future__ import annotations

import hashlib
import json
import re
from datetime import date
from pathlib import Path
from typing import Any

import fitz
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
ASSET_ROOT = ROOT / "assets" / "official-forms"
OUTPUT = ASSET_ROOT / "official-irs-guided-schema.json"

SOURCES = [
    ("individual", ASSET_ROOT / "irs-individual-income-tax"),
    ("resolution", ASSET_ROOT / "irs-tax-debt-resolution"),
]

CURATED_FORMS = {
    "1040", "SCHEDULE-EIC", "8880", "9465", "433-F", "2848", "8821",
    "843", "9423", "12153", "1040-X",
}

SIGNATURE_RE = re.compile(r"\b(signature|sign here|signed|date signed|spouse.?s signature|taxpayer.?s signature)\b", re.I)
GOVERNMENT_RE = re.compile(r"\b(irs use only|for official use|do not write|office use only|accepted by|approved by|rejected by|irs employee|revenue officer|appeals officer)\b", re.I)
PREPARER_RE = re.compile(r"\b(paid preparer|preparer.?s|ptin|firm.?s ein|third party designee|representative signature|caf no)\b", re.I)
SENSITIVE_RE = re.compile(r"\b(social security|ssn|itin|ein|taxpayer identification|tin\b|bank|routing|account number|date of birth|dob|credit card|debit card)\b", re.I)
MONEY_RE = re.compile(r"\b(amount|income|expense|balance|payment|tax|refund|wages|interest|dividends|dollars?|value|cost|total)\b", re.I)
DATE_RE = re.compile(r"\b(date|year beginning|year ending|mm\s*/?\s*dd|yyyy|tax period)\b", re.I)
PHONE_RE = re.compile(r"\b(phone|telephone|fax)\b", re.I)
EMAIL_RE = re.compile(r"\bemail\b", re.I)
ADDRESS_RE = re.compile(r"\b(address|street|city|state|zip|postal|country|province|county)\b", re.I)


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def clean_text(value: Any, max_len: int = 500) -> str:
    text = re.sub(r"\s+", " ", str(value or "")).strip()
    return text[:max_len]


def full_field_name(annotation: Any) -> str:
    parts: list[str] = []
    current = annotation
    seen: set[int] = set()
    while current is not None and id(current) not in seen:
        seen.add(id(current))
        token = current.get("/T")
        if token:
            parts.append(str(token))
        parent = current.get("/Parent")
        current = parent.get_object() if hasattr(parent, "get_object") else parent
    return ".".join(reversed(parts))


def normalize_type(field_type: str, raw_type: str | None) -> str:
    value = (field_type or "").lower()
    raw = str(raw_type or "")
    if value in {"text", "checkbox", "radio", "choice", "dropdown", "optionlist", "signature", "button"}:
        return value
    if raw == "/Tx":
        return "text"
    if raw == "/Sig":
        return "signature"
    if raw == "/Ch":
        return "choice"
    if raw == "/Btn":
        return "checkbox"
    return "other"


def page_words(document: fitz.Document, page_index: int) -> list[tuple]:
    return document[page_index].get_text("words")


def layout_label(document: fitz.Document, page_index: int, rect_pdf: list[float]) -> str:
    page = document[page_index]
    height = page.rect.height
    x0, y0, x1, y1 = [float(v) for v in rect_pdf]
    top, bottom = height - y1, height - y0
    words = page_words(document, page_index)

    # Prefer the nearest line immediately above the widget and overlapping it.
    above = []
    for word in words:
        wx0, wy0, wx1, wy1, text, *_ = word
        overlap = max(0.0, min(x1, wx1) - max(x0, wx0))
        if overlap > 0 and wy1 <= top + 2 and 0 <= top - wy1 <= 28:
            above.append(word)
    if above:
        nearest_bottom = max(w[3] for w in above)
        line = sorted([w for w in above if abs(w[3] - nearest_bottom) < 3.5], key=lambda w: w[0])
        label = clean_text(" ".join(w[4] for w in line), 260)
        if len(label) >= 3:
            return label

    # For checkboxes and compact controls, nearby text to the right is often the label.
    right = []
    for word in words:
        wx0, wy0, wx1, wy1, text, *_ = word
        vertical_overlap = max(0.0, min(bottom, wy1) - max(top, wy0))
        if vertical_overlap > 0 and wx0 >= x1 - 2 and 0 <= wx0 - x1 <= 170:
            right.append(word)
    if right:
        nearest_x = min(w[0] for w in right)
        line = sorted([w for w in right if w[0] - nearest_x <= 165], key=lambda w: w[0])[:14]
        label = clean_text(" ".join(w[4] for w in line), 260)
        if len(label) >= 3:
            return label

    # Last fallback: text immediately to the left on the same row.
    left = []
    for word in words:
        wx0, wy0, wx1, wy1, text, *_ = word
        vertical_overlap = max(0.0, min(bottom, wy1) - max(top, wy0))
        if vertical_overlap > 0 and wx1 <= x0 + 2 and 0 <= x0 - wx1 <= 180:
            left.append(word)
    if left:
        line = sorted(left, key=lambda w: w[0])[-12:]
        label = clean_text(" ".join(w[4] for w in line), 260)
        if len(label) >= 3:
            return label
    return ""


def input_kind(label: str, field_type: str) -> str:
    if field_type in {"checkbox", "radio"}:
        return field_type
    if field_type in {"choice", "dropdown", "optionlist"}:
        return "choice"
    if SENSITIVE_RE.search(label):
        return "sensitive_text"
    if MONEY_RE.search(label):
        return "money"
    if DATE_RE.search(label):
        return "date_or_tax_period"
    if PHONE_RE.search(label):
        return "phone"
    if EMAIL_RE.search(label):
        return "email"
    if ADDRESS_RE.search(label):
        return "address_text"
    return "text"


def document_title(manifest_doc: dict[str, Any]) -> str:
    return clean_text(manifest_doc.get("pdfTitle") or manifest_doc.get("pdfSubject") or manifest_doc.get("filename"), 220)


def build_document_schema(category: str, base: Path, manifest_doc: dict[str, Any], inventory_doc: dict[str, Any]) -> dict[str, Any] | None:
    filename = inventory_doc.get("filename")
    if not filename or not inventory_doc.get("fields"):
        return None
    pdf_path = base / filename
    if not pdf_path.exists():
        return None

    reader = PdfReader(str(pdf_path))
    fitz_doc = fitz.open(str(pdf_path))
    annotation_map: dict[str, dict[str, Any]] = {}
    for page_index, page in enumerate(reader.pages):
        annotations = page.get("/Annots")
        annotations = annotations.get_object() if hasattr(annotations, "get_object") else (annotations or [])
        for ref in list(annotations):
            annotation = ref.get_object()
            name = full_field_name(annotation)
            rect = annotation.get("/Rect")
            if name and rect:
                parent = annotation.get("/Parent")
                parent = parent.get_object() if hasattr(parent, "get_object") else parent
                alternate = annotation.get("/TU") or (parent and parent.get("/TU")) or ""
                raw_type = annotation.get("/FT") or (parent and parent.get("/FT")) or ""
                annotation_map[name] = {
                    "page": page_index + 1,
                    "rect": [round(float(v), 3) for v in rect],
                    "alternateName": clean_text(alternate),
                    "rawType": str(raw_type),
                    "maxLength": int(annotation.get("/MaxLen") or (parent and parent.get("/MaxLen")) or 0) or None,
                }

    fields: list[dict[str, Any]] = []
    label_sources = {"official_metadata": 0, "layout_heuristic": 0, "technical_name": 0}
    for item in inventory_doc.get("fields", []):
        name = item.get("name") or ""
        annotation = annotation_map.get(name, {})
        field_type = normalize_type(item.get("fieldType") or "", item.get("rawType") or annotation.get("rawType"))
        if field_type == "other":
            continue
        official_label = clean_text(item.get("alternateName") or annotation.get("alternateName"))
        page_no = annotation.get("page") or item.get("page")
        rect = annotation.get("rect")
        label = official_label
        label_source = "official_metadata"
        if not label and page_no and rect:
            label = layout_label(fitz_doc, int(page_no) - 1, rect)
            label_source = "layout_heuristic"
        if not label:
            label = clean_text(item.get("plainEnglishLabel") or name.split(".")[-1], 220)
            label_source = "technical_name"
        label_sources[label_source] += 1
        combined = f"{name} {label}"
        is_signature = field_type == "signature" or bool(SIGNATURE_RE.search(combined))
        is_government = bool(GOVERNMENT_RE.search(combined))
        is_preparer = bool(PREPARER_RE.search(combined))
        is_sensitive = bool(SENSITIVE_RE.search(combined))
        editable = field_type in {"text", "checkbox", "radio", "choice", "dropdown", "optionlist"}
        safe_for_guided = editable and not is_signature and not is_government and not is_preparer
        fields.append({
            "name": name,
            "fieldType": field_type,
            "inputKind": input_kind(label, field_type),
            "label": label,
            "labelSource": label_source,
            "humanVerificationRequired": label_source != "official_metadata",
            "page": page_no,
            "rect": rect,
            "sensitive": is_sensitive,
            "signatureField": is_signature,
            "governmentOnly": is_government,
            "preparerOrRepresentativeOnly": is_preparer,
            "editableInGuidedWorkspace": safe_for_guided,
            "maxLength": annotation.get("maxLength") if field_type == "text" else None,
        })

    form_number = str(manifest_doc.get("formNumber") or "").strip()
    language = str(manifest_doc.get("language") or inventory_doc.get("language") or "en").lower()
    key = f"{category}-{re.sub(r'[^A-Za-z0-9]+', '-', form_number).strip('-').lower()}-{language}"
    editable_fields = [f for f in fields if f["editableInGuidedWorkspace"]]
    meaningful_labels = [f for f in editable_fields if f["labelSource"] != "technical_name"]
    label_coverage = round((len(meaningful_labels) / len(editable_fields) * 100), 1) if editable_fields else 0
    if form_number in CURATED_FORMS:
        customer_level = "curated_guided_plus_official_workspace"
    elif label_coverage >= 85:
        customer_level = "official_label_guided_professional_review"
    elif label_coverage >= 45:
        customer_level = "professional_assisted_layout_guidance"
    else:
        customer_level = "staff_professional_technical_workspace"

    return {
        "key": key,
        "category": category,
        "formNumber": form_number,
        "language": language,
        "title": document_title(manifest_doc),
        "filename": filename,
        "relativePath": str(pdf_path.relative_to(ROOT)).replace("\\", "/"),
        "sha256": sha256(pdf_path),
        "manifestSha256": manifest_doc.get("sha256") or "",
        "checksumMatchesManifest": sha256(pdf_path) == (manifest_doc.get("sha256") or sha256(pdf_path)),
        "pageCount": len(reader.pages),
        "fieldCount": len(fields),
        "editableFieldCount": len(editable_fields),
        "labelCoveragePercent": label_coverage,
        "labelSources": label_sources,
        "customerGuidanceLevel": customer_level,
        "technicalOfficialDraftEngineReady": bool(editable_fields),
        "professionalReviewRequired": True,
        "ownerReleaseRequired": True,
        "signaturesAlwaysBlankInDraft": True,
        "governmentFieldsAlwaysBlankInDraft": True,
        "sourceStatus": manifest_doc.get("sourceVerificationStatus") or "owner_attested_current_irs_download_2026-07",
        "revisionOrTaxYear": manifest_doc.get("revisionOrTaxYearFromPdfMetadata") or manifest_doc.get("pdfTitle") or "",
        "fields": fields,
    }


def main() -> None:
    all_forms: list[dict[str, Any]] = []
    for category, base in SOURCES:
        manifest = json.loads((base / "manifest.json").read_text(encoding="utf-8"))
        inventory = json.loads((base / "field-inventory.json").read_text(encoding="utf-8"))
        manifest_by_filename = {doc.get("filename"): doc for doc in manifest.get("forms", [])}
        for form_number, docs in inventory.get("forms", {}).items():
            for inventory_doc in docs:
                manifest_doc = manifest_by_filename.get(inventory_doc.get("filename"), {
                    "formNumber": form_number,
                    "filename": inventory_doc.get("filename"),
                    "language": inventory_doc.get("language") or "en",
                    "sha256": inventory_doc.get("sha256") or "",
                })
                result = build_document_schema(category, base, manifest_doc, inventory_doc)
                if result:
                    all_forms.append(result)

    all_forms.sort(key=lambda item: (item["category"], item["formNumber"], item["language"]))
    payload = {
        "version": "0.1.82",
        "generatedAt": str(date.today()),
        "purpose": "Field-level guided and professional official-IRS-PDF workspace. This evidence does not equal professional approval, filing, or agency acceptance.",
        "sourceAttestation": "Roger stated that the packaged IRS PDFs were downloaded from IRS.gov during the week of July 6, 2026 and are the newest versions then available.",
        "policy": {
            "draftWatermark": "DRAFT — NOT FILED — PROFESSIONAL REVIEW REQUIRED",
            "signatureFields": "always blank in generated review drafts",
            "governmentOnlyFields": "always blank",
            "preparerFields": "blocked unless separately enabled for an authenticated qualified reviewer",
            "realUserMode": "fail closed until controlled paid-pilot security, storage, review, and owner gates pass",
        },
        "summary": {
            "fillableDocuments": len(all_forms),
            "totalFields": sum(item["fieldCount"] for item in all_forms),
            "editableFields": sum(item["editableFieldCount"] for item in all_forms),
            "checksumMatched": sum(1 for item in all_forms if item["checksumMatchesManifest"]),
            "customerGuidanceLevels": {},
        },
        "forms": all_forms,
    }
    for form in all_forms:
        level = form["customerGuidanceLevel"]
        payload["summary"]["customerGuidanceLevels"][level] = payload["summary"]["customerGuidanceLevels"].get(level, 0) + 1
    OUTPUT.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps(payload["summary"], indent=2))
    print(OUTPUT)


if __name__ == "__main__":
    main()
