"""Central LLM factory — Nebius Token Factory (OpenAI-compatible), same pattern as StartupIQ."""
import re

from openai import OpenAI

from .config import get_settings


def clean_llm_output(content: str) -> str:
    """Strip thinking blocks (<think>...</think>) and markdown fences."""
    content = re.sub(r"<think>.*?</think>", "", content, flags=re.DOTALL).strip()
    if content.startswith("```"):
        content = content.split("```")[1]
        if content.startswith("json"):
            content = content[4:]
    return content.strip()


def get_sort_client() -> tuple[OpenAI, str]:
    """Client + model for the split/classify sorting call."""
    s = get_settings()
    client = OpenAI(api_key=s.nebius_api_key, base_url=s.nebius_base_url, timeout=60)
    return client, s.nebius_sort_model


def get_chat_client() -> tuple[OpenAI, str]:
    """Client + model for the planning-companion chat."""
    s = get_settings()
    client = OpenAI(api_key=s.nebius_api_key, base_url=s.nebius_base_url, timeout=12)
    return client, s.nebius_chat_model
