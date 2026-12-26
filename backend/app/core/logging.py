"""Structured JSON logging with request correlation IDs and secret redaction."""

from __future__ import annotations

import json
import logging
import sys
from contextvars import ContextVar
from typing import Any

from app.utils.masking import redact_mapping, redact_string
from app.utils.time import utc_now_iso

request_id_var: ContextVar[str] = ContextVar("request_id", default="-")

_STANDARD_RECORD_ATTRS = frozenset(
    {
        "name",
        "msg",
        "args",
        "levelname",
        "levelno",
        "pathname",
        "filename",
        "module",
        "exc_info",
        "exc_text",
        "stack_info",
        "lineno",
        "funcName",
        "created",
        "msecs",
        "relativeCreated",
        "thread",
        "threadName",
        "processName",
        "process",
        "message",
        "taskName",
    }
)


class SecretRedactionFilter(logging.Filter):
    """Logging filter that scrubs credentials and token patterns from log records."""

    def filter(self, record: logging.LogRecord) -> bool:
        try:
            formatted = record.getMessage()
        except Exception:
            formatted = str(record.msg)
        sanitized = redact_string(formatted)
        if sanitized != formatted:
            record.msg = sanitized
            record.args = ()
        return True


class JsonLogFormatter(logging.Formatter):
    """Emit structured single-line JSON log events."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": utc_now_iso(),
            "level": record.levelname,
            "logger": record.name,
            "message": redact_string(record.getMessage()),
            "request_id": request_id_var.get(),
        }

        extras = {
            key: value
            for key, value in record.__dict__.items()
            if key not in _STANDARD_RECORD_ATTRS and not key.startswith("_")
        }
        if extras:
            payload.update(redact_mapping(extras))

        if record.exc_info:
            payload["exception"] = redact_string(self.formatException(record.exc_info))

        return json.dumps(payload, default=str, ensure_ascii=False)


class PlainLogFormatter(logging.Formatter):
    """Human-readable structured formatter for local development when LOG_JSON=false."""

    def format(self, record: logging.LogRecord) -> str:
        req_id = request_id_var.get()
        base = (
            f"{utc_now_iso()} | {record.levelname:<8} | {req_id} | "
            f"{record.name} | {redact_string(record.getMessage())}"
        )
        if record.exc_info:
            base = f"{base}\n{redact_string(self.formatException(record.exc_info))}"
        return base


def configure_logging(level: str = "INFO", json_logs: bool = True) -> None:
    """Configure application-wide stdout logging with redaction enabled."""
    numeric_level = getattr(logging, level.upper(), logging.INFO)
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonLogFormatter() if json_logs else PlainLogFormatter())
    handler.addFilter(SecretRedactionFilter())

    root_logger = logging.getLogger()
    root_logger.handlers.clear()
    root_logger.setLevel(numeric_level)
    root_logger.addHandler(handler)

    # Reduce noisy third-party loggers while preserving warnings/errors
    for noisy_logger in ("httpx", "httpcore", "uvicorn.access"):
        logging.getLogger(noisy_logger).setLevel(max(numeric_level, logging.WARNING))
