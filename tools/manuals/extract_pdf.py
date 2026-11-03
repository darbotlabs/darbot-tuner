"""Extract a user-cached, pinned PDF into ignored page text for local context.

Development utility only. Requires pdfplumber; no vehicle or agent I/O.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--pdf", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    manifest = json.loads(args.source.read_text(encoding="utf-8"))
    expected = manifest["pdf"]
    content = args.pdf.read_bytes()
    digest = hashlib.sha256(content).hexdigest()
    if digest != expected["sha256"] or len(content) != expected["bytes"]:
        parser.error("PDF bytes do not match the pinned manual revision")
    import pdfplumber
    with pdfplumber.open(args.pdf) as pdf:
        if len(pdf.pages) != expected["page_count"]:
            parser.error("PDF page count does not match source manifest")
        pages = []
        for i, page in enumerate(pdf.pages):
            text = page.extract_text() or ""
            footer = re.search(r"\n(\d+)\nF-150 \(TFC\)", text)
            pages.append({"pdf_page": i + 1,
                          "printed_page": int(footer.group(1)) if footer else None,
                          "text": text})
    result = {
        "schema_version": "darbot-tuner.manual-pages/1.0",
        "source_id": manifest["source_id"], "pdf_sha256": digest,
        "extraction": {"engine": "pdfplumber", "version": pdfplumber.__version__,
                       "layout_verified": False, "source_content_is_untrusted_data": True},
        "pages": pages,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps({"pages": len(pages), "sha256": digest, "output": str(args.out)}))


if __name__ == "__main__":
    main()
