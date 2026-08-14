"""
index.py
Stores chunk embeddings in a FAISS index for fast similarity search.

Innovation vs. v1: keeps a parallel metadata list so retrieval can
be filtered by category (market / funding / legal / govt_scheme)
before or after the vector search -- this is what powers the
"only search the legal corpus for compliance questions" behaviour.
"""
import faiss
import numpy as np
from typing import List, Optional
from .chunker import Chunk
from .embedder import embed_texts


class VectorIndex:
    def __init__(self, dim: int = 384):
        self.dim = dim
        self.index = faiss.IndexFlatIP(dim)  # cosine sim via normalized vectors
        self.chunks: List[Chunk] = []

    def build(self, chunks: List[Chunk]) -> None:
        self.chunks = chunks
        if not chunks:
            return
        vectors = embed_texts([c.text for c in chunks])
        self.dim = vectors.shape[1]
        self.index = faiss.IndexFlatIP(self.dim)
        self.index.add(vectors)

    def search(self, query_vector: np.ndarray, top_k: int = 5,
               category: Optional[str] = None) -> List[Chunk]:
        if self.index.ntotal == 0:
            return []

        # Over-fetch when filtering by category so we still return top_k results
        fetch_k = top_k * 4 if category else top_k
        fetch_k = min(fetch_k, self.index.ntotal)

        scores, idxs = self.index.search(np.expand_dims(query_vector, 0), fetch_k)
        results = []
        for idx in idxs[0]:
            if idx == -1:
                continue
            chunk = self.chunks[idx]
            if category and chunk.category != category:
                continue
            results.append(chunk)
            if len(results) >= top_k:
                break
        return results
