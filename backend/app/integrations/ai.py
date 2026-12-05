import logging
from dataclasses import dataclass
from typing import Protocol

from app.core.config import get_settings
from app.schemas import AIOutput, AIProviderName

logger = logging.getLogger(__name__)


class AIProviderError(RuntimeError):
    pass


@dataclass(frozen=True)
class ProviderResponse:
    text: str
    prompt_tokens: int | None
    completion_tokens: int | None


class AIProvider(Protocol):
    def generate(self, system_prompt: str, user_prompt: str, model: str) -> ProviderResponse: ...


class OpenAIProvider:
    def __init__(self) -> None:
        settings = get_settings()
        if not settings.openai_api_key:
            raise AIProviderError("OpenAI API key is not configured on the backend")
        self.api_key = settings.openai_api_key
        self.timeout = settings.ai_request_timeout_seconds

    def generate(self, system_prompt: str, user_prompt: str, model: str) -> ProviderResponse:
        try:
            from openai import OpenAI

            client = OpenAI(api_key=self.api_key, timeout=self.timeout, max_retries=0)
            response = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                response_format={"type": "json_object"},
            )
            text = response.choices[0].message.content
            if not text:
                raise AIProviderError("OpenAI returned an empty response")
            usage = response.usage
            return ProviderResponse(
                text=text,
                prompt_tokens=usage.prompt_tokens if usage else None,
                completion_tokens=usage.completion_tokens if usage else None,
            )
        except AIProviderError:
            raise
        except Exception as exc:
            logger.warning("OpenAI request failed (%s)", type(exc).__name__)
            raise AIProviderError("OpenAI request failed; verify backend configuration and retry") from exc


class GeminiProvider:
    def __init__(self) -> None:
        settings = get_settings()
        if not settings.gemini_api_key:
            raise AIProviderError("Gemini API key is not configured on the backend")
        self.api_key = settings.gemini_api_key
        self.timeout = settings.ai_request_timeout_seconds

    def generate(self, system_prompt: str, user_prompt: str, model: str) -> ProviderResponse:
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(
                api_key=self.api_key,
                http_options=types.HttpOptions(timeout=self.timeout * 1000),
            )
            response = client.models.generate_content(
                model=model,
                contents=user_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    response_mime_type="application/json",
                    response_schema=AIOutput,
                ),
            )
            text = response.text
            if not text:
                raise AIProviderError("Gemini returned an empty response")
            usage = response.usage_metadata
            return ProviderResponse(
                text=text,
                prompt_tokens=getattr(usage, "prompt_token_count", None),
                completion_tokens=getattr(usage, "candidates_token_count", None),
            )
        except AIProviderError:
            raise
        except Exception as exc:
            logger.warning("Gemini request failed (%s)", type(exc).__name__)
            raise AIProviderError("Gemini request failed; verify backend configuration and retry") from exc


def provider_is_configured(provider: AIProviderName) -> bool:
    settings = get_settings()
    return bool(settings.openai_api_key if provider == AIProviderName.OPENAI else settings.gemini_api_key)


def default_model(provider: AIProviderName) -> str:
    settings = get_settings()
    if provider == AIProviderName.OPENAI:
        return settings.ai_model or settings.openai_model or "gpt-4o-mini"
    return settings.ai_model or settings.gemini_model


def get_provider(provider: AIProviderName) -> AIProvider:
    if provider == AIProviderName.OPENAI:
        return OpenAIProvider()
    return GeminiProvider()


def generate_with_retries(
    provider: AIProvider,
    system_prompt: str,
    user_prompt: str,
    model: str,
) -> tuple[AIOutput, int | None, int | None]:
    import json
    import time

    from pydantic import ValidationError

    settings = get_settings()
    attempts = max(0, settings.ai_max_retries) + 1
    last_error: Exception | None = None
    for attempt in range(attempts):
        try:
            response = provider.generate(system_prompt, user_prompt, model)
            output = AIOutput.model_validate(json.loads(response.text))
            return output, response.prompt_tokens, response.completion_tokens
        except (json.JSONDecodeError, ValidationError, AIProviderError) as exc:
            last_error = exc
            if attempt + 1 < attempts:
                time.sleep(min(0.25 * (2**attempt), 2))
    if isinstance(last_error, AIProviderError):
        raise last_error
    raise AIProviderError("AI provider returned invalid structured output after retries") from last_error
