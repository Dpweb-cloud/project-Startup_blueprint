"""
app.py
FastAPI entry point for the Startup Blueprint Generator Agent.

Endpoints:
  POST /generate          -> full blueprint from an idea
  POST /refine             -> regenerate a single section with extra instructions
  POST /reindex             -> rebuild the vector index from data/
  GET  /health              -> liveness check
  GET  /sections             -> list the blueprint sections the agent produces

Innovations over the original single-shot design:
  - Index is built once at startup and cached in memory (fast repeat queries)
  - /refine lets the frontend regenerate just one section (e.g. "Budget")
    instead of the whole blueprint — much cheaper and faster iteration
  - Confidence section is parsed back out of the LLM response so the
    frontend can render a per-section confidence badge
"""
from __future__ import annotations

import re
from pathlib import Path
from typing import Optional

from fastapi import FastAPI
from fastapi.responses import HTMLResponse, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from backend.rag.loader import load_documents
from backend.rag.chunker import chunk_documents
from backend.rag.index import VectorIndex
from backend.rag.retriever import retrieve_for_idea, SECTION_QUERY_TEMPLATES
from backend.rag.prompt import build_messages, SYSTEM_PROMPT
from backend.llm import ollama_client as llm_client
# To move to IBM Granite: swap the import above for
# from backend.llm import granite_client as llm_client

app = FastAPI(title="Startup Blueprint Generator Agent")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_index = VectorIndex()


class GenerateRequest(BaseModel):
    query: str
    top_k: int = 4
    model: Optional[str] = None


class RefineRequest(BaseModel):
    query: str
    section: str
    instructions: str
    top_k: int = 4
    model: Optional[str] = None


class ChatRequest(BaseModel):
    messages: list[dict]
    blueprint_markdown: Optional[str] = None
    model: Optional[str] = None


@app.on_event("startup")
def _build_index_on_startup():
    docs = load_documents("data")
    chunks = chunk_documents(docs)
    _index.build(chunks)
    print(f"[startup] indexed {len(chunks)} chunks from {len(docs)} documents")


@app.get("/health")
def health():
    return {"status": "ok", "indexed_chunks": len(_index.chunks)}


@app.get("/sections")
def sections():
    return {"sections": list(SECTION_QUERY_TEMPLATES.keys())}


@app.post("/reindex")
def reindex():
    docs = load_documents("data")
    chunks = chunk_documents(docs)
    _index.build(chunks)
    return {"status": "reindexed", "chunks": len(chunks), "documents": len(docs)}


def _parse_sections(markdown_text: str) -> dict:
    """Split the generated blueprint markdown into separate sections."""
    sections = {}
    parts = re.split(r"^##\s+", markdown_text, flags=re.MULTILINE)
    for part in parts:
        part = part.strip()
        if not part:
            continue
        lines = part.split("\n", 1)
        header_line = lines[0].strip()
        content = lines[1].strip() if len(lines) > 1 else ""
        
        m = re.match(r"^(\d+)\.\s*(.*)", header_line)
        if m:
            sec_num = m.group(1)
            sec_title = m.group(2).strip()
            sections[f"{sec_num}. {sec_title}"] = content
        else:
            sections[header_line] = content
    return sections


def _extract_confidence(blueprint_text: str) -> dict:
    """Pull a rough per-section confidence map out of section 11 of the response."""
    confidence = {}
    match = re.search(r"## 11\. Confidence.*", blueprint_text, re.DOTALL)
    if not match:
        return confidence
    block = match.group(0)
    for line in block.splitlines():
        m = re.match(r"[-*]?\s*([\w &/]+):\s*(High|Medium|Low)", line.strip(), re.IGNORECASE)
        if m:
            confidence[m.group(1).strip()] = m.group(2).capitalize()
    return confidence


@app.post("/generate")
def generate(req: GenerateRequest):
    retrieved = retrieve_for_idea(req.query, _index, top_k=req.top_k)
    messages = build_messages(req.query, retrieved)
    kwargs = {"model": req.model} if req.model else {}
    blueprint = llm_client.generate(messages, **kwargs)

    sources_used = sorted({
        chunk.source
        for chunks in retrieved.values()
        for chunk in chunks
    })

    return {
        "query": req.query,
        "blueprint_markdown": blueprint,
        "sources_used": sources_used,
        "confidence_by_section": _extract_confidence(blueprint),
        "sections": _parse_sections(blueprint),
    }


@app.post("/refine")
def refine(req: RefineRequest):
    """Regenerate a single blueprint section with extra user instructions,
    without re-running the whole pipeline."""
    retrieved = retrieve_for_idea(req.query, _index, top_k=req.top_k)
    section_chunks = retrieved.get(req.section, [])

    focused_messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {
            "role": "user",
            "content": (
                f"STARTUP IDEA:\n{req.query}\n\n"
                f"Regenerate ONLY the '{req.section}' section of the blueprint. "
                f"Extra instructions from the founder: {req.instructions}\n\n"
                f"### CONTEXT\n" + "\n\n".join(c.text for c in section_chunks)
            ),
        },
    ]
    kwargs = {"model": req.model} if req.model else {}
    result = llm_client.generate(focused_messages, **kwargs)
    return {"section": req.section, "content": result}


@app.post("/chat")
def chat(req: ChatRequest):
    """Conversational endpoint for follow-up questions."""
    system_content = (
        "You are the Startup Blueprint Generator Agent. You are helping the founder "
        "refine and understand their startup plan based on their idea and the generated blueprint.\n\n"
    )
    if req.blueprint_markdown:
        system_content += f"CURRENT BLUEPRINT:\n{req.blueprint_markdown}\n\n"
    
    system_content += (
        "Answer the user's questions in a helpful, concise, and business-focused manner. "
        "Provide concrete advice and references back to the blueprint sections when appropriate."
    )

    ollama_messages = [{"role": "system", "content": system_content}]
    
    for msg in req.messages:
        if msg.get("role") in ("user", "assistant", "system"):
            ollama_messages.append({
                "role": msg["role"],
                "content": msg.get("content", "")
            })
    
    kwargs = {"model": req.model} if req.model else {}
    response_text = llm_client.generate(ollama_messages, **kwargs)
    return {"response": response_text}


@app.get("/", response_class=HTMLResponse)
def get_index():
    index_path = Path("frontend/index.html")
    if not index_path.exists():
        return HTMLResponse("index.html not found. Place index.html inside a 'frontend/' directory.", status_code=404)
    return HTMLResponse(content=index_path.read_text(encoding="utf-8"))


@app.get("/style.css")
def get_css():
    css_path = Path("frontend/style.css")
    if not css_path.exists():
        return Response("style.css not found", status_code=404)
    return Response(content=css_path.read_text(encoding="utf-8"), media_type="text/css")


@app.get("/app.js")
def get_js():
    js_path = Path("frontend/app.js")
    if not js_path.exists():
        return Response("app.js not found", status_code=404)
    return Response(content=js_path.read_text(encoding="utf-8"), media_type="application/javascript")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.app:app", host="0.0.0.0", port=8000, reload=True)
