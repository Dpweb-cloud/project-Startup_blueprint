<<<<<<< HEAD
# project-Startup_blueprint
project-Startup blueprint hackathon 
=======
# Startup Blueprint Generator Agent — Interactive Chat & Workspace (v3)

A premium local RAG-driven AI agent that turns a single-sentence startup idea into a comprehensive, cited, investor-ready blueprint. Featuring a dual-pane workspace with an interactive chatbot panel on the left, a tabbed document viewer, and investor readiness tracking widgets on the right.

Runs 100% locally on your machine via Ollama and SentenceTransformers (fully offline). Swapping to IBM Granite is a one-file import swap in `backend/app.py`.

---

## Key Features & UI Enhancements

| Component | What it does |
|---|---|
| **Interactive Chat Panel (Left)** | Chat with the agent, ask follow-up questions about your startup idea, clarify government schemes, or query compliance guidelines. Suggested starter pills help you launch instantly. |
| **Blueprint Tabbed Workspace (Right)** | Generated blueprints are automatically parsed into structured, tabbed sections (1 to 11) for fluid navigation, rendering clean formatting, scenarios, and bullet lists. |
| **Section Refinement Loop** | Target and refine a specific weak section (e.g., focus on subscription pricing or bootstrapped financials) inline. Only that card updates, avoiding full LLM regeneration. |
| **Investor Readiness Dashboard** | A custom circular score gauge (0–100) dynamically calculated based on Section 10 gaps, displaying a clickable checklist of startup hurdles you need to resolve before pitching. |
| **Section-Aware Grounded RAG** | Explodes the idea into 6 section-specific vector queries. Checks citations `[source: filename]` and outputs a confidence badge (High/Medium/Low) for every active card. |
| **Offline Vector Indexing** | Built-in text file loader, sentence chunker, and FAISS vector index database. Quick reindexing button directly on the dashboard. |

---

## Folder Structure

```
innovate2.0/
├── data/                        # Local knowledge base (txt/pdfs)
│   ├── govt_schemes_india.txt   # Indian incubation/grants data
│   ├── legal_gst_msme.txt       # Indian compliance, GST, MSME rules
│   └── funding_market_notes.txt # Investment cycles, startup marketing
├── backend/
│   ├── app.py                   # FastAPI API & Static Asset Server
│   ├── rag/
│   │   ├── loader.py            # Document reader & category parser
│   │   ├── chunker.py           # Text sliding-window tokenizer
│   │   ├── embedder.py          # SentenceTransformers (all-MiniLM-L6-v2)
│   │   ├── index.py             # FAISS indexing & metadata filtering
│   │   ├── retriever.py         # Multi-query section retriever
│   │   └── prompt.py            # Strict grounding prompt layout
│   └── llm/
│       ├── ollama_client.py     # Local Ollama client (sanitizes text inputs)
│       └── granite_client.py    # Watsonx.ai drop-in alternative
├── frontend/                    # Dual-pane Client Assets
│   ├── index.html               # Main workspace, marked.js, UI structure
│   ├── style.css                # Premium cyber-dark theme, gauges, shimmers
│   └── app.js                   # State manager, chat socket calls, regex parser
└── requirements.txt             # Python packages list
```

---

## Quick Start

### 1. Prerequisites (Python, C++ Compiler & Ollama)
- **Python**: Recommended version: `>=3.9` and `<=3.12` (Python 3.12 is tested and fully compatible).
- **C++ Compiler (Windows)**: Installing and running compilation-dependent libraries like `faiss-cpu` or `tokenizers` on Windows requires [Microsoft Visual C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) (specifically the Desktop development with C++ workload).
- **Ollama**: Ensure you have [Ollama](https://ollama.com/) installed and running in the background. Pull a model of your choice:
  ```bash
  # For high quality blueprint generation (slower on CPU)
  ollama pull gemma3:12b
  
  # For faster laptop performance (recommended)
  ollama pull llama3.2
  ```

### 2. Start the Backend & Serve the UI
From the project root directory, run:
```bash
# Activate your virtual environment if not already active
.venv\Scripts\activate   # Windows PowerShell

# Start the FastAPI server (contains static routes to serve the UI)
python -m backend.app
```
Uvicorn will launch on `http://127.0.0.1:8000/`.

### 3. Open the Workspace UI
Navigate to **`http://127.0.0.1:8000/`** in your browser.
1. Enter your startup idea in the chat area on the left (or click a suggestion pill).
2. Click **"Generate Full Blueprint"**.
3. Watch the fanned queries run live in the loading skeleton view.
4. Review the generated sections, click the tabs, check off readiness gaps, or refine any individual section using the inline text area.
5. Talk to the Chatbot on the left for any follow-up questions (the model reads your full active blueprint as chat context).

---

## API Documentation

If you want to integrate the backend with external clients:

- **`POST /generate`**: Generates a full blueprint.
  - Request: `{"query": "Idea text", "top_k": 1}`
  - Response: `{"query": "...", "blueprint_markdown": "...", "sources_used": [...], "confidence_by_section": {...}, "sections": {...}}`
- **`POST /refine`**: Regenerates a single section.
  - Request: `{"query": "...", "section": "legal", "instructions": "..."}`
  - Response: `{"section": "...", "content": "..."}`
- **`POST /chat`**: Conversational chat session.
  - Request: `{"messages": [{"role": "user", "content": "..."}], "blueprint_markdown": "..."}`
  - Response: `{"response": "..."}`
- **`POST /reindex`**: Rebuilds the FAISS vector database from `data/`.
- **`GET /health`**: Health liveness state and total vector chunk counts.
- **Swagger Docs**: Available at `http://127.0.0.1:8000/docs`.
>>>>>>> 69218b2d (new project)
