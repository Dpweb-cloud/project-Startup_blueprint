"""
chunker.py
Breaks loaded documents into overlapping chunks sized for the
embedding model's context window, while preserving the source
metadata on every chunk (needed for citations later).
"""
from dataclasses import dataclass
from typing import List
from .loader import RawDocument


@dataclass
class Chunk:
    text: str
    source: str
    category: str
    chunk_id: str


def chunk_text(text: str, chunk_size: int = 800, overlap: int = 150) -> List[str]:
    """Simple word-based sliding window chunker."""
    words = text.split()
    if not words:
        return []

    chunks = []
    step = max(chunk_size - overlap, 1)
    for start in range(0, len(words), step):
        piece = words[start:start + chunk_size]
        if not piece:
            break
        chunks.append(" ".join(piece))
        if start + chunk_size >= len(words):
            break
    return chunks


def chunk_documents(docs: List[RawDocument], chunk_size: int = 800, overlap: int = 150) -> List[Chunk]:
    all_chunks: List[Chunk] = []
    for doc in docs:
        pieces = chunk_text(doc.text, chunk_size, overlap)
        for i, piece in enumerate(pieces):
            all_chunks.append(
                Chunk(
                    text=piece,
                    source=doc.source,
                    category=doc.category,
                    chunk_id=f"{doc.source}::{i}",
                )
            )
    return all_chunks
