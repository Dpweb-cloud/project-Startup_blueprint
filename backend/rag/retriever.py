"""
retriever.py
Takes the user's idea/query and pulls the most relevant chunks
from the vector index.

Innovation vs. v1: instead of one query, we fan out into several
sub-queries (market, funding, legal, competitors) so each blueprint
section gets grounded, on-topic context rather than one generic
top-K pull.
"""
from typing import Dict, List
from .index import VectorIndex
from .chunker import Chunk
from .embedder import embed_query

SECTION_QUERY_TEMPLATES = {
    "market": "market size, target customers and demand for: {idea}",
    "competitors": "competitors and existing players similar to: {idea}",
    "funding": "funding options, grants and investors relevant to: {idea}",
    "govt_scheme": "Indian government schemes and incubation support for: {idea}",
    "legal": "company registration, GST and compliance requirements for: {idea}",
    "revenue": "revenue model and pricing strategy for: {idea}",
}


def retrieve_for_idea(idea: str, index: VectorIndex, top_k: int = 4) -> Dict[str, List[Chunk]]:
    """Run one retrieval pass per blueprint section and return grouped chunks."""
    results: Dict[str, List[Chunk]] = {}
    for section, template in SECTION_QUERY_TEMPLATES.items():
        query = template.format(idea=idea)
        query_vec = embed_query(query)
        category = section if section in ("govt_scheme", "legal", "funding", "market") else None
        chunks = index.search(query_vec, top_k=top_k, category=category)
        if not chunks:
            # fall back to unfiltered search so sections aren't empty
            chunks = index.search(query_vec, top_k=top_k)
        results[section] = chunks
    return results
