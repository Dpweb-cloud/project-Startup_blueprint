"""
other_llm_client.py
Generic client for ANY OpenAI-compatible endpoint — no IBM/watsonx
dependency required. Use this when you want to swap away from Ollama
to something else (LM Studio's server mode, a cloud model, another
local runtime, etc.) without changing any other code.

Same generate(messages) interface as ollama_client.py, so app.py only
ever needs this one-line change:

    from backend.llm import ollama_client as llm_client
    # becomes
    from backend.llm import other_llm_client as llm_client

Works out of the box with:
  - LM Studio server mode      -> base_url http://localhost:1234/v1
  - Ollama's OpenAI-compat API -> base_url http://localhost:11434/v1
  - Any other OpenAI-compatible host (set env vars, see below)

Config via environment variables (all optional, sensible local defaults):
  LLM_BASE_URL   default: http://localhost:1234/v1   (LM Studio default port)
  LLM_MODEL      default: local-model
  LLM_API_KEY    default: "not-needed"   (most local servers ignore this)
"""
import os
import requests
from typing import List, Dict

BASE_URL = os.environ.get("LLM_BASE_URL", "http://localhost:1234/v1")
DEFAULT_MODEL = os.environ.get("LLM_MODEL", "local-model")
API_KEY = os.environ.get("LLM_API_KEY", "not-needed")


def generate(messages: List[Dict], model: str = None, temperature: float = 0.2) -> str:
    url = f"{BASE_URL.rstrip('/')}/chat/completions"
    payload = {
        "model": model or DEFAULT_MODEL,
        "messages": messages,
        "temperature": temperature,
    }
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {API_KEY}",
    }
    resp = requests.post(url, json=payload, headers=headers, timeout=300)
    resp.raise_for_status()
    data = resp.json()
    return data["choices"][0]["message"]["content"]