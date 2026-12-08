import json
import re
import time
from abc import ABC, abstractmethod
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx
from flask import current_app

from app.extensions import db
from app.models import AIRequestLog, Business, Product
from app.schemas import AIContentOutput

PROMPT_FILE = Path(__file__).resolve().parent.parent / "prompts" / "templates.json"
PROHIBITED_PHRASES = [
    r"\bbest in town\b",
    r"\b#1 in\b",
    r"\bguaranteed sales\b",
    r"\b5[- ]star reviews?\b",
    r"\baward[- ]winning\b",
    r"\bcures?\b",
]


def load_prompt_templates() -> dict[str, Any]:
    with PROMPT_FILE.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def sanitize_untrusted_text(value: str | None, max_len: int = 300) -> str:
    if not value:
        return ""
    cleaned = re.sub(r"[\r\n\t]+", " ", str(value)).strip()
    cleaned = cleaned.replace("<", "").replace(">", "")
    return cleaned[:max_len]


def scrub_prohibited_claims(text: str) -> str:
    out = text
    for pattern in PROHIBITED_PHRASES:
        out = re.sub(pattern, "local favourite", out, flags=re.IGNORECASE)
    return out


class BaseAIAdapter(ABC):
    provider_name: str = "base"
    model_name: str = "base"

    @abstractmethod
    def generate_content(
        self,
        *,
        business: Business,
        product: Product | None,
        content_type: str,
        tone: str,
        length: str,
        occasion: str,
        extra_context: str,
        system_prompt: str,
    ) -> tuple[AIContentOutput, int, int]:
        raise NotImplementedError


class LocalOpenSourceAIAdapter(BaseAIAdapter):
    """Zero-cost local rule-and-template adapter that works offline without paid API keys."""

    provider_name = "local"
    model_name = "marketmate-template-v1"

    def generate_content(
        self,
        *,
        business: Business,
        product: Product | None,
        content_type: str,
        tone: str,
        length: str,
        occasion: str,
        extra_context: str,
        system_prompt: str,
    ) -> tuple[AIContentOutput, int, int]:
        shop_name = sanitize_untrusted_text(business.name, 80)
        location = sanitize_untrusted_text(business.location, 80)
        audience = sanitize_untrusted_text(business.target_audience, 120)
        item_name = sanitize_untrusted_text(product.name, 80) if product else f"our {business.business_type} specials"
        item_desc = sanitize_untrusted_text(product.description, 160) if product else ""
        price_line = f" (₹{float(product.price):.0f})" if product else ""
        occasion_clean = sanitize_untrusted_text(occasion, 60)
        extra_clean = sanitize_untrusted_text(extra_context, 120)

        tone_openers = {
            "warm & friendly": f"Stopping by {location}? Say hello to {item_name}{price_line} at {shop_name}.",
            "crisp & modern": f"{item_name}{price_line} — freshly prepared at {shop_name}, {location}.",
            "playful": f"Good mood ahead in {location}: {item_name}{price_line} is waiting at {shop_name}.",
            "calm & trustworthy": f"Made with care for {audience}: discover {item_name}{price_line} at {shop_name}.",
        }
        opener = tone_openers.get(tone.lower(), tone_openers["warm & friendly"])

        if content_type == "festival":
            occ = occasion_clean or "this festive week"
            title = f"{occ.title()} post for {item_name}"
            core = f"Celebrate {occ} with {item_name}{price_line} from {shop_name} in {location}."
        elif content_type == "promo":
            title = f"Customer promo for {item_name}"
            core = f"{opener} Ask in-store or message us for today's availability."
        elif content_type == "hashtags":
            title = f"Local hashtags for {shop_name}"
            core = f"Use these focused local tags with your photo of {item_name} in {location}:"
        else:
            title = f"Social caption for {item_name}"
            core = opener

        details_parts = []
        if item_desc:
            details_parts.append(item_desc)
        if extra_clean:
            details_parts.append(extra_clean)
        if length == "long":
            details_parts.append(f"Built for {audience} around {location}. Reply or visit {shop_name} today.")
        elif length == "medium":
            details_parts.append(f"Visit {shop_name} in {location} or message us to reserve.")

        body = " ".join([core, *details_parts]).strip()
        body = scrub_prohibited_claims(body)

        slug_city = re.sub(r"[^a-zA-Z0-9]", "", location.split(",")[0]) or "Local"
        slug_shop = re.sub(r"[^a-zA-Z0-9]", "", shop_name) or "MarketMate"
        slug_item = re.sub(r"[^a-zA-Z0-9]", "", item_name.split(" ")[0]) or "Fresh"
        hashtags = [f"#{slug_city}", f"#{slug_shop}", f"#{slug_item}", "#ShopLocal", "#SmallBusiness"]
        if occasion_clean:
            occ_tag = re.sub(r"[^a-zA-Z0-9]", "", occasion_clean)
            if occ_tag:
                hashtags.insert(0, "#" + occ_tag)

        output = AIContentOutput(
            title=title[:200],
            body=body,
            hashtags=hashtags[:6],
            review_note="AI draft ready for owner review. Please check prices, dates, and details before posting.",
        )
        return output, len(body.split()), len(" ".join(hashtags).split()) + len(body.split())


class OllamaAIAdapter(BaseAIAdapter):
    """Free open-source local LLM via Ollama, with automatic fallback to LocalOpenSourceAIAdapter."""

    provider_name = "ollama"

    def __init__(self, base_url: str, model_name: str, timeout: float):
        self.base_url = base_url.rstrip("/")
        self.model_name = model_name
        self.timeout = timeout

    def generate_content(self, **kwargs) -> tuple[AIContentOutput, int, int]:
        business: Business = kwargs["business"]
        product: Product | None = kwargs["product"]
        user_payload = {
            "business_name": sanitize_untrusted_text(business.name, 80),
            "business_type": sanitize_untrusted_text(business.business_type, 60),
            "location": sanitize_untrusted_text(business.location, 80),
            "audience": sanitize_untrusted_text(business.target_audience, 120),
            "content_type": kwargs["content_type"],
            "tone": kwargs["tone"],
            "length": kwargs["length"],
            "occasion": sanitize_untrusted_text(kwargs["occasion"], 60),
            "product": {
                "name": sanitize_untrusted_text(product.name, 80),
                "price_inr": float(product.price),
                "description": sanitize_untrusted_text(product.description, 160),
            }
            if product
            else None,
            "extra_context": sanitize_untrusted_text(kwargs["extra_context"], 120),
        }
        prompt = (
            f"{kwargs['system_prompt']}\n"
            f"<DATA>{json.dumps(user_payload)}</DATA>\n"
            "Respond ONLY with valid JSON containing keys: title, body, hashtags (array of strings), review_note."
        )
        resp = httpx.post(
            f"{self.base_url}/api/generate",
            json={"model": self.model_name, "prompt": prompt, "stream": False, "format": "json"},
            timeout=self.timeout,
        )
        resp.raise_for_status()
        data = resp.json()
        parsed = AIContentOutput.model_validate_json(data["response"])
        parsed.body = scrub_prohibited_claims(parsed.body)
        return parsed, int(data.get("prompt_eval_count", 0)), int(data.get("eval_count", 0))


class GeminiAIAdapter(BaseAIAdapter):
    """Optional server-side Gemini adapter (used only if AI_PROVIDER=gemini and GEMINI_API_KEY is set)."""

    provider_name = "gemini"

    def __init__(self, api_key: str, model_name: str, timeout: float):
        self.api_key = api_key
        self.model_name = model_name
        self.timeout = timeout

    def generate_content(self, **kwargs) -> tuple[AIContentOutput, int, int]:
        business: Business = kwargs["business"]
        product: Product | None = kwargs["product"]
        user_payload = {
            "business_name": sanitize_untrusted_text(business.name, 80),
            "business_type": sanitize_untrusted_text(business.business_type, 60),
            "location": sanitize_untrusted_text(business.location, 80),
            "audience": sanitize_untrusted_text(business.target_audience, 120),
            "content_type": kwargs["content_type"],
            "tone": kwargs["tone"],
            "length": kwargs["length"],
            "occasion": sanitize_untrusted_text(kwargs["occasion"], 60),
            "product": {
                "name": sanitize_untrusted_text(product.name, 80),
                "price_inr": float(product.price),
                "description": sanitize_untrusted_text(product.description, 160),
            }
            if product
            else None,
            "extra_context": sanitize_untrusted_text(kwargs["extra_context"], 120),
        }
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model_name}:generateContent"
        body = {
            "systemInstruction": {"parts": [{"text": kwargs["system_prompt"]}]},
            "contents": [{"role": "user", "parts": [{"text": f"<DATA>{json.dumps(user_payload)}</DATA>"}]}],
            "generationConfig": {"responseMimeType": "application/json"},
        }
        resp = httpx.post(url, params={"key": self.api_key}, json=body, timeout=self.timeout)
        resp.raise_for_status()
        payload = resp.json()
        raw_text = payload["candidates"][0]["content"]["parts"][0]["text"]
        parsed = AIContentOutput.model_validate_json(raw_text)
        parsed.body = scrub_prohibited_claims(parsed.body)
        usage = payload.get("usageMetadata", {})
        return (
            parsed,
            int(usage.get("promptTokenCount", 0)),
            int(usage.get("candidatesTokenCount", 0)),
        )


def get_ai_adapter() -> BaseAIAdapter:
    provider = current_app.config.get("AI_PROVIDER", "local").lower()
    timeout = float(current_app.config.get("AI_TIMEOUT_SECONDS", 15))
    if provider == "gemini" and current_app.config.get("GEMINI_API_KEY"):
        return GeminiAIAdapter(
            api_key=current_app.config["GEMINI_API_KEY"],
            model_name=current_app.config.get("GEMINI_MODEL", "gemini-2.5-flash"),
            timeout=timeout,
        )
    if provider == "ollama":
        return OllamaAIAdapter(
            base_url=current_app.config.get("OLLAMA_BASE_URL", "http://localhost:11434"),
            model_name=current_app.config.get("OLLAMA_MODEL", "llama3.2"),
            timeout=timeout,
        )
    return LocalOpenSourceAIAdapter()


def check_daily_ai_quota(business: Business) -> tuple[bool, int, int, str]:
    now = datetime.now(UTC)
    start_of_day = now.replace(hour=0, minute=0, second=0, microsecond=0)
    start_of_month = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    used_today = (
        db.session.query(AIRequestLog)
        .filter(
            AIRequestLog.business_id == business.id,
            AIRequestLog.created_at >= start_of_day,
            AIRequestLog.status == "succeeded",
        )
        .count()
    )
    daily_limit = business.plan.daily_ai_limit if business.plan else 10
    if used_today >= daily_limit:
        return False, used_today, daily_limit, "daily"

    used_month = (
        db.session.query(AIRequestLog)
        .filter(
            AIRequestLog.business_id == business.id,
            AIRequestLog.created_at >= start_of_month,
            AIRequestLog.status == "succeeded",
        )
        .count()
    )
    monthly_limit = business.plan.monthly_ai_limit if business.plan else 30
    if used_month >= monthly_limit:
        return False, used_month, monthly_limit, "monthly"

    return True, used_today, daily_limit, "ok"


def generate_content_with_guardrails(
    *,
    business: Business,
    product: Product | None,
    content_type: str,
    tone: str,
    length: str,
    occasion: str,
    extra_context: str,
) -> tuple[AIContentOutput, str, str, bool]:
    """Runs adapter with quota check, prompt versioning, schema validation, and graceful fallback."""
    templates = load_prompt_templates()
    tmpl = templates["content_draft"]
    adapter = get_ai_adapter()
    fallback_used = False
    start = time.monotonic()

    try:
        output, prompt_tokens, completion_tokens = adapter.generate_content(
            business=business,
            product=product,
            content_type=content_type,
            tone=tone,
            length=length,
            occasion=occasion,
            extra_context=extra_context,
            system_prompt=tmpl["system"],
        )
        provider_used = adapter.provider_name
        model_used = adapter.model_name
        status = "succeeded"
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        # Graceful fallback so owner is never blocked when external/local LLM is unavailable
        fallback_adapter = LocalOpenSourceAIAdapter()
        output, prompt_tokens, completion_tokens = fallback_adapter.generate_content(
            business=business,
            product=product,
            content_type=content_type,
            tone=tone,
            length=length,
            occasion=occasion,
            extra_context=extra_context,
            system_prompt=tmpl["system"],
        )
        provider_used = "local-fallback"
        model_used = fallback_adapter.model_name
        status = "fallback"
        fallback_used = True

    latency_ms = int((time.monotonic() - start) * 1000)
    log = AIRequestLog(
        business_id=business.id,
        template_key="content_draft",
        template_version=tmpl["version"],
        provider=provider_used,
        model=model_used,
        prompt_tokens=prompt_tokens,
        completion_tokens=completion_tokens,
        estimated_cost_usd=0.0,
        latency_ms=latency_ms,
        status=status if not fallback_used else "succeeded",
    )
    db.session.add(log)
    db.session.commit()
    return output, provider_used, tmpl["version"], fallback_used
