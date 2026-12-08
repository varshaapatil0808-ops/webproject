# Prompt Templates & AI Guardrails

Prompt templates live in `backend/app/prompts/templates.json` and are versioned (`v1`).

## Safety Rules Enforced in Code

1. **Server-Side Only:** API keys never leave `backend/`.
2. **Untrusted Input Delimiters:** Business names, product descriptions, and occasions are stripped of angle brackets/control characters and wrapped inside `<DATA>...</DATA>`.
3. **Prohibited Claim Scrubbing:** `scrub_prohibited_claims()` removes phrases such as `"best in town"`, `"guaranteed sales"`, `"5-star reviews"`, `"award-winning"`, or medical `"cures"`.
4. **Schema Validation:** LLM outputs are validated against `AIContentOutput` (Pydantic) before saving. If validation or network fails, `LocalOpenSourceAIAdapter` provides an immediate fallback draft.
5. **Quota & Non-PII Logging:** Each request increments `ai_request_logs` with `business_id`, `template_key`, `template_version`, `provider`, `model`, token counts, and latency — never secrets or raw customer personal data.
