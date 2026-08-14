"""
loader.py
Reads raw source documents (PDF / TXT / MD) from the data/ folder
and converts them into plain-text records the rest of the pipeline
can chunk and embed.

Innovation vs. v1: each record now carries structured metadata
(source name, category, last_updated) so later stages can do
category-aware retrieval and citation.
"""
import os
from pathlib import Path
from dataclasses import dataclass, field
from typing import List
from pypdf import PdfReader


@dataclass
class RawDocument:
    text: str
    source: str
    category: str = "general"
    metadata: dict = field(default_factory=dict)


CATEGORY_HINTS = {
    "funding": "funding",
    "scheme": "govt_scheme",
    "gst": "legal",
    "msme": "legal",
    "competitor": "market",
    "market": "market",
}


def _guess_category(filename: str) -> str:
    lower = filename.lower()
    for hint, category in CATEGORY_HINTS.items():
        if hint in lower:
            return category
    return "general"


def load_pdf(path: Path) -> str:
    reader = PdfReader(str(path))
    return "\n".join(page.extract_text() or "" for page in reader.pages)


def load_text(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="ignore")


def load_documents(data_dir: str = "data") -> List[RawDocument]:
    """Walk data_dir and return a RawDocument per file found."""
    docs: List[RawDocument] = []
    data_path = Path(data_dir)
    if not data_path.exists():
        return docs

    for path in data_path.rglob("*"):
        if not path.is_file():
            continue
        if path.suffix.lower() == ".pdf":
            text = load_pdf(path)
        elif path.suffix.lower() in (".txt", ".md"):
            text = load_text(path)
        else:
            continue

        if not text.strip():
            continue

        docs.append(
            RawDocument(
                text=text,
                source=path.name,
                category=_guess_category(path.name),
                metadata={"path": str(path)},
            )
        )
    return docs


if __name__ == "__main__":
    for d in load_documents():
        print(d.source, d.category, len(d.text), "chars")
