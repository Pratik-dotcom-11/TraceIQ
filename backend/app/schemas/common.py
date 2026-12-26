"""Standard API response and error envelope schemas."""

from __future__ import annotations

from typing import Any, Generic, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class ErrorDetail(BaseModel):
    """Structured error payload inside the unified error envelope."""

    code: str = Field(..., description="Stable machine-readable error code")
    message: str = Field(..., description="Safe human-readable error message")
    details: dict[str, Any] = Field(default_factory=dict)
    request_id: str = Field(..., description="Trace identifier for this request")


class ErrorEnvelope(BaseModel):
    """Unified JSON error envelope returned for all 4xx/5xx API responses."""

    error: ErrorDetail


class APIResponse(BaseModel, Generic[T]):
    """Standard success envelope for endpoints returning typed payloads."""

    status: str = "ok"
    data: T
    meta: dict[str, Any] = Field(default_factory=dict)
    request_id: str = Field(..., description="Trace identifier for this request")
