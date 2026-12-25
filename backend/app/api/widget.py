import hashlib
import hmac
import json
import os
import re

from fastapi import APIRouter, Header, HTTPException, Request, status

from ..cache.response_cache import ResponseCache
from ..monitoring.logger import get_logger
from ..monitoring.metrics import MetricsCollector
from ..monitoring.timer import RequestTimer
from ..schemas.response import AnswerResponse
from ..schemas.widget import WidgetQuestionRequest
from ..security.security_pipeline import SecurityPipeline
from ..services.answer_service import answer_question
from .dependencies import limiter


router = APIRouter(tags=["Widget"])

# Dedicated in-memory cache and metrics for public widget requests.
widget_cache = ResponseCache(ttl_seconds=300)
widget_metrics = MetricsCollector()
logger = get_logger("studymate-widget-api")


def _normalize_origin(origin: str) -> str:
    return origin.strip().rstrip("/").lower()


def _deduplicate_sources(raw_sources: object) -> list[dict]:
    """Normalize and deduplicate source objects while preserving order."""
    if not isinstance(raw_sources, list):
        return []

    deduped: list[dict] = []
    seen: set[tuple[str, str]] = set()

    for item in raw_sources:
        if not isinstance(item, dict):
            continue

        raw_source = item.get("source")
        if raw_source is None:
            continue
        source_text = re.split(r"[/\\]", str(raw_source).strip().strip("\"'"))[-1].strip()
        if not source_text:
            continue

        raw_page = item.get("page")
        if isinstance(raw_page, bool) or raw_page is None:
            page_value: int | str = "Unknown"
        elif isinstance(raw_page, int):
            page_value = raw_page
        else:
            page_text = re.sub(
                r"^(?:pages?|p\.)\s*",
                "",
                str(raw_page).strip(),
                flags=re.IGNORECASE,
            ).strip()
            if page_text.isdigit():
                page_value = int(page_text)
            else:
                page_value = page_text or "Unknown"

        key = (source_text.lower(), str(page_value).lower())
        if key not in seen:
            deduped.append({"source": source_text, "page": page_value})
            seen.add(key)

    return deduped


def _load_widget_clients() -> dict[str, dict]:
    raw_config = os.getenv("WIDGET_CLIENTS_JSON", "").strip()

    if not raw_config:
        return {}

    try:
        parsed = json.loads(raw_config)
    except json.JSONDecodeError as error:
        logger.error("WIDGET_CLIENTS_JSON contains invalid JSON.")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Widget service is not configured correctly.",
        ) from error

    if not isinstance(parsed, dict):
        logger.error("WIDGET_CLIENTS_JSON must be a JSON object.")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Widget service is not configured correctly.",
        )

    return parsed


def _resolve_widget_client(
    widget_key: str | None,
    origin: str | None,
) -> tuple[str, str]:
    """
    Resolve a public widget key and request Origin into a server-side
    (cache_scope, owner_user_id) tuple. Never trusts browser-supplied IDs.
    """
    if not widget_key or not widget_key.strip():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Widget access denied.",
        )

    provided_key = widget_key.strip()
    clients = _load_widget_clients()

    matched_entry = None
    for configured_key, entry in clients.items():
        if isinstance(configured_key, str) and hmac.compare_digest(
            provided_key,
            configured_key,
        ):
            matched_entry = entry

    if not isinstance(matched_entry, dict):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Widget access denied.",
        )

    if matched_entry.get("enabled") is not True:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Widget access denied.",
        )

    raw_allowed_origins = matched_entry.get("allowed_origins")
    if not isinstance(raw_allowed_origins, list) or not raw_allowed_origins:
        logger.error("Widget client entry has missing or invalid allowed_origins.")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Widget service is not configured correctly.",
        )

    allowed_origins = {
        _normalize_origin(item)
        for item in raw_allowed_origins
        if isinstance(item, str)
        and item.strip()
        and item.strip() != "*"
    }

    if not origin or _normalize_origin(origin) not in allowed_origins:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Origin is not allowed for this widget.",
        )

    owner_user_id = matched_entry.get("owner_user_id")
    if not isinstance(owner_user_id, str) or not owner_user_id.strip():
        logger.error("Widget client entry is missing owner_user_id.")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Widget service is not configured correctly.",
        )

    resolved_owner_id = owner_user_id.strip()
    cache_scope = hashlib.sha256(
        f"widget:{resolved_owner_id}".encode("utf-8")
    ).hexdigest()

    return cache_scope, resolved_owner_id


@router.post("/widget/ask", response_model=AnswerResponse)
@limiter.limit("5/minute")
def widget_ask_question(
    request: Request,
    question_request: WidgetQuestionRequest,
    x_widget_key: str | None = Header(default=None, alias="X-Widget-Key"),
):
    """
    Public, read-only question-answering endpoint for the embeddable widget.
    Resolves the knowledge base owner strictly on the server from X-Widget-Key.
    """
    error_occurred = False
    cache_hit = False

    with RequestTimer() as timer:
        try:
            # Step 1: Resolve public widget key and verify Origin server-side.
            cache_scope, owner_user_id = _resolve_widget_client(
                widget_key=x_widget_key,
                origin=request.headers.get("origin"),
            )

            # Step 2: Validate and clean visitor input.
            try:
                cleaned_question, input_warnings = (
                    SecurityPipeline.process_input(question_request.question)
                )
            except ValueError as error:
                error_occurred = True
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Question could not be processed. Please rephrase your question.",
                ) from error

            # Step 3: Check dedicated widget cache.
            cached_result = widget_cache.get(
                query=cleaned_question,
                user_id=cache_scope,
            )

            if cached_result is not None:
                cache_hit = True
                return AnswerResponse(**cached_result)

            # Step 4: Reuse the existing RAG pipeline with server-resolved owner ID.
            try:
                result = answer_question(
                    question=cleaned_question,
                    user_id=owner_user_id,
                )
            except ValueError as error:
                error_occurred = True
                if "no pdf" in str(error).lower():
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail="No documents are available for this assistant yet.",
                    ) from error

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Question could not be processed. Please try again.",
                ) from error

            # Step 5: Validate and mask output PII.
            cleaned_answer, output_warnings = SecurityPipeline.process_output(
                result.get("answer", "")
            )

            # Step 6: Log only non-sensitive warning counts.
            if input_warnings or output_warnings:
                logger.warning(
                    "Widget security validation triggered",
                    extra={
                        "extra_data": {
                            "warning_count": len(input_warnings)
                            + len(output_warnings),
                        }
                    },
                )

            # Step 7: Build and cache the safe response payload.
            final_result = AnswerResponse(
                answer=cleaned_answer,
                sources=_deduplicate_sources(result.get("sources", [])),
            )

            widget_cache.set(
                query=cleaned_question,
                user_id=cache_scope,
                response=final_result.model_dump(),
            )

            return final_result

        except HTTPException:
            error_occurred = True
            raise

        except Exception as error:
            error_occurred = True
            logger.exception("Widget answer generation failed")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to generate an answer. Please try again later.",
            ) from error

        finally:
            widget_metrics.record_request(
                latency_ms=timer.elapsed_ms,
                error=error_occurred,
                cache_hit=cache_hit,
            )

            logger.info(
                "Widget ask request completed",
                extra={
                    "extra_data": {
                        "latency_ms": round(timer.elapsed_ms, 2),
                        "cache_hit": cache_hit,
                        "error": error_occurred,
                    }
                },
            )
