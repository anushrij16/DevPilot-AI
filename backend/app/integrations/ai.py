import logging
from dataclasses import dataclass
from typing import Any, Protocol

from app.core.config import get_settings
from app.schemas import AIOutput, AIProviderName

logger = logging.getLogger(__name__)


class AIProviderError(RuntimeError):
    def __init__(
        self,
        message: str,
        *,
        prompt_tokens: int | None = None,
        completion_tokens: int | None = None,
    ) -> None:
        super().__init__(message)
        self.prompt_tokens = prompt_tokens
        self.completion_tokens = completion_tokens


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
                    response_schema=_gemini_output_schema(types),
                    max_output_tokens=512,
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


def _gemini_output_schema(types: Any) -> Any:
    string = types.Schema(type=types.Type.STRING)
    nullable_string = types.Schema(type=types.Type.STRING, nullable=True)
    nullable_integer = types.Schema(type=types.Type.INTEGER, nullable=True)
    finding = types.Schema(
        type=types.Type.OBJECT,
        properties={
            "title": string,
            "description": string,
            "category": string,
            "severity": string,
            "file_path": nullable_string,
            "line_start": nullable_integer,
            "line_end": nullable_integer,
            "confidence": types.Schema(type=types.Type.NUMBER),
        },
        required=["title", "description", "category", "severity", "confidence"],
    )
    generated_test = types.Schema(
        type=types.Type.OBJECT,
        properties={"file_path": string, "content": string},
        required=["file_path", "content"],
    )
    code_edit = types.Schema(
        type=types.Type.OBJECT,
        properties={
            "file_path": string,
            "line_start": types.Schema(type=types.Type.INTEGER),
            "line_end": types.Schema(type=types.Type.INTEGER),
            "old_text": string,
            "new_text": string,
        },
        required=["file_path", "line_start", "line_end", "old_text", "new_text"],
    )
    return types.Schema(
        type=types.Type.OBJECT,
        properties={
            "summary": string,
            "findings": types.Schema(type=types.Type.ARRAY, items=finding),
            "unified_diff": nullable_string,
            "code_edits": types.Schema(type=types.Type.ARRAY, items=code_edit),
            "no_fix_needed": types.Schema(type=types.Type.BOOLEAN),
            "tests": types.Schema(type=types.Type.ARRAY, items=generated_test),
            "documentation": nullable_string,
            "recommendations": types.Schema(
                type=types.Type.ARRAY,
                items=string,
            ),
            "answer": nullable_string,
        },
        required=["summary"],
    )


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
    import time

    from pydantic import ValidationError

    settings = get_settings()
    attempts = max(0, settings.ai_max_retries) + 1
    last_error: Exception | None = None
    repair_feedback: str | None = None
    prompt_tokens = 0
    completion_tokens = 0
    prompt_usage_complete = True
    completion_usage_complete = True
    for attempt in range(attempts):
        attempt_prompt = user_prompt
        if repair_feedback:
            attempt_prompt = (
                f"{user_prompt}\n\n"
                "The prior response failed local Pydantic validation. The response itself is omitted. "
                f"Validation feedback: {repair_feedback}\n"
                "Return a complete replacement JSON object matching the required structure. "
                "Do not use Markdown fences."
            )
        try:
            response = provider.generate(system_prompt, attempt_prompt, model)
        except AIProviderError as exc:
            last_error = exc
            if exc.prompt_tokens is None:
                prompt_usage_complete = False
            else:
                prompt_tokens += exc.prompt_tokens
            if exc.completion_tokens is None:
                completion_usage_complete = False
            else:
                completion_tokens += exc.completion_tokens
            if attempt + 1 < attempts:
                time.sleep(min(0.25 * (2**attempt), 2))
            continue

        if response.prompt_tokens is None:
            prompt_usage_complete = False
        else:
            prompt_tokens += response.prompt_tokens
        if response.completion_tokens is None:
            completion_usage_complete = False
        else:
            completion_tokens += response.completion_tokens
        try:
            output = AIOutput.model_validate_json(response.text)
            return (
                output,
                prompt_tokens if prompt_usage_complete else None,
                completion_tokens if completion_usage_complete else None,
            )
        except ValidationError as exc:
            last_error = exc
            error_details = [
                f"{'.'.join(str(part) for part in issue['loc'])}: {issue['msg']}"
                for issue in exc.errors(include_input=False, include_context=False)[:8]
            ]
            repair_feedback = "; ".join(error_details)[:1200] or "The response did not match the output contract."
            if attempt + 1 < attempts:
                time.sleep(min(0.25 * (2**attempt), 2))

    if isinstance(last_error, AIProviderError):
        raise AIProviderError(
            str(last_error),
            prompt_tokens=prompt_tokens if prompt_usage_complete else None,
            completion_tokens=completion_tokens if completion_usage_complete else None,
        ) from last_error
    raise AIProviderError(
        "AI provider returned invalid structured output after bounded repair attempts",
        prompt_tokens=prompt_tokens if prompt_usage_complete else None,
        completion_tokens=completion_tokens if completion_usage_complete else None,
    ) from last_error
