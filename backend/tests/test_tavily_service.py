"""Unit and mocked integration tests for TavilyService."""

from __future__ import annotations

import json
import os

import httpx
import pytest
import respx
from pydantic import ValidationError

from app.core.config import Settings
from app.core.errors import (
    ProviderAuthError,
    ProviderNotConfiguredError,
    ProviderRateLimitError,
    ProviderResponseError,
    ProviderTimeoutError,
)
from app.schemas.integration_schemas import TavilySearchRequest
from app.services.tavily_service import TavilyService


def _tavily_settings(**overrides) -> Settings:
    defaults = {
        "_env_file": None,
        "app_env": "test",
        "tavily_api_key": "tvly-test-secret-key-123456",
        "tavily_base_url": "https://api.tavily.com",
        "tavily_timeout_seconds": 5.0,
        "tavily_max_retries": 2,
        "tavily_retry_backoff_seconds": 0.0,
    }
    defaults.update(overrides)
    return Settings(**defaults)


@respx.mock
async def test_discover_sends_bearer_auth_filters_and_normalizes_results() -> None:
    route = respx.post("https://api.tavily.com/search").mock(
        return_value=httpx.Response(
            200,
            json={
                "query": "FastAPI release notes",
                "results": [
                    {
                        "url": "https://www.fastapi.tiangolo.com/release-notes/",
                        "title": "Release Notes - FastAPI",
                        "content": "Summary of recent FastAPI releases.",
                        "score": 0.94123,
                        "published_date": "2026-12-01",
                    },
                    {
                        "url": "not-a-valid-url",
                        "title": "Should be ignored",
                        "content": "Bad URL row",
                    },
                ],
            },
        )
    )

    service = TavilyService(_tavily_settings())
    result = await service.discover(
        TavilySearchRequest(
            query="FastAPI release notes",
            topic="general",
            freshness="month",
            include_domains=["https://www.fastapi.tiangolo.com/docs", "github.com"],
            exclude_domains=["reddit.com"],
            max_results=5,
        )
    )

    assert route.called
    sent_request = route.calls[0].request
    assert sent_request.headers["Authorization"] == "Bearer tvly-test-secret-key-123456"
    sent_body = json.loads(sent_request.content.decode("utf-8"))
    assert "api_key" not in sent_body
    assert sent_body["time_range"] == "month"
    assert sent_body["include_domains"] == ["fastapi.tiangolo.com", "github.com"]
    assert sent_body["exclude_domains"] == ["reddit.com"]
    assert sent_body["include_raw_content"] is False

    assert result.total_results == 1
    candidate = result.results[0]
    assert candidate.domain == "fastapi.tiangolo.com"
    assert candidate.score == 0.9412
    assert candidate.published_date == "2026-12-01"


@respx.mock
async def test_tavily_retries_on_503_and_succeeds() -> None:
    route = respx.post("https://api.tavily.com/search").mock(
        side_effect=[
            httpx.Response(503, text="temporarily unavailable"),
            httpx.Response(
                200,
                json={"results": [{"url": "https://example.org", "title": "OK", "content": "Hi"}]},
            ),
        ]
    )

    service = TavilyService(_tavily_settings())
    result = await service.discover(TavilySearchRequest(query="python async"))
    assert route.call_count == 2
    assert result.total_results == 1


@respx.mock
async def test_tavily_rate_limit_exhausted_returns_429_error() -> None:
    route = respx.post("https://api.tavily.com/search").mock(
        return_value=httpx.Response(429, headers={"Retry-After": "1"}, text="rate limited")
    )

    service = TavilyService(_tavily_settings(tavily_max_retries=1, tavily_retry_backoff_seconds=0))
    with pytest.raises(ProviderRateLimitError) as exc_info:
        await service.discover(TavilySearchRequest(query="ai search"))
    assert route.call_count == 2
    assert exc_info.value.code == "TAVILY_RATE_LIMITED"
    assert exc_info.value.headers["Retry-After"] == "1"


@respx.mock
async def test_tavily_auth_error_is_not_retried() -> None:
    route = respx.post("https://api.tavily.com/search").mock(
        return_value=httpx.Response(401, text="invalid tvly-test-secret-key-123456")
    )

    service = TavilyService(_tavily_settings())
    with pytest.raises(ProviderAuthError) as exc_info:
        await service.discover(TavilySearchRequest(query="ai search"))
    assert route.call_count == 1
    assert "tvly-test-secret-key-123456" not in exc_info.value.message


@respx.mock
async def test_tavily_timeout_normalized() -> None:
    route = respx.post("https://api.tavily.com/search").mock(
        side_effect=httpx.ReadTimeout("timed out")
    )

    service = TavilyService(_tavily_settings(tavily_max_retries=1))
    with pytest.raises(ProviderTimeoutError):
        await service.discover(TavilySearchRequest(query="ai search"))
    assert route.call_count == 2


@respx.mock
async def test_tavily_malformed_response_raises_error() -> None:
    respx.post("https://api.tavily.com/search").mock(
        return_value=httpx.Response(200, json={"unexpected": "shape"})
    )

    service = TavilyService(_tavily_settings())
    with pytest.raises(ProviderResponseError):
        await service.discover(TavilySearchRequest(query="ai search"))


def test_tavily_input_validation_rejects_bad_domain_and_empty_query() -> None:
    with pytest.raises(ValidationError):
        TavilySearchRequest(query=" ")
    with pytest.raises(ValidationError):
        TavilySearchRequest(query="valid query", include_domains=["not a domain"])
    with pytest.raises(ValidationError):
        TavilySearchRequest(query="valid query", max_results=50)


async def test_tavily_missing_credentials_raises_not_configured() -> None:
    service = TavilyService(Settings(_env_file=None, tavily_api_key=None))
    with pytest.raises(ProviderNotConfiguredError):
        await service.discover(TavilySearchRequest(query="test"))

    verification = await service.verify_credentials()
    assert verification.configured is False
    assert verification.verified is False


@pytest.mark.live
async def test_tavily_live_credential_verification() -> None:
    if not os.getenv("TAVILY_API_KEY"):
        pytest.skip("TAVILY_API_KEY not set in environment")
    service = TavilyService(Settings())
    verification = await service.verify_credentials()
    assert verification.configured is True
    assert verification.verified is True
