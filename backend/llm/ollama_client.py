"""
ollama_client.py
Sends the built messages to a locally running Ollama server and
returns the generated blueprint text. Swap this file for
other_llm_client.py to point at any other OpenAI-compatible server
(LM Studio, etc.) instead — nothing else in the codebase needs to
change (same generate(messages) interface).
"""
import requests
from typing import List, Dict

OLLAMA_URL = "http://localhost:11434/api/chat"
DEFAULT_MODEL = "gemma3:12b"  # matches the model you have pulled/running in Ollama


def sanitize_text(text: str) -> str:
    """Replace non-ASCII unicode characters with ASCII equivalents and strip the rest."""
    replacements = {
        "\u2014": "-",  # em dash
        "\u2013": "-",  # en dash
        "\u201c": '"',  # left double quote
        "\u201d": '"',  # right double quote
        "\u2018": "'",  # left single quote
        "\u2019": "'",  # right single quote
        "\u2022": "*",  # bullet point
    }
    for orig, repl in replacements.items():
        text = text.replace(orig, repl)
    return text.encode("ascii", errors="ignore").decode("ascii")


def generate(messages: List[Dict], model: str = DEFAULT_MODEL, temperature: float = 0.2) -> str:
    sanitized_messages = []
    for msg in messages:
        sanitized_messages.append({
            "role": msg["role"],
            "content": sanitize_text(msg.get("content", ""))
        })
    payload = {
        "model": model,
        "messages": sanitized_messages,
        "stream": False,
        "options": {
            "temperature": temperature,
            "num_ctx": 4096  # Limit context size to speed up generation and save VRAM/RAM
        },
    }
    resp = requests.post(OLLAMA_URL, json=payload, timeout=300)
    resp.raise_for_status()
    data = resp.json()
    return data.get("message", {}).get("content", "")