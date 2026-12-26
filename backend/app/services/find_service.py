"""Orchestration service for the FIND engine (POST /api/v1/find)."""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import math
from dataclasses import dataclass
from datetime import UTC, datetime

from app.core.cache import AsyncTTLCache
from app.core.errors import AppError
from app.repositories.search_repository import SearchRepository
from app.schemas.find import (
    FindMeta,
    FindPagination,
    FindRequest,
    FindResponse,
    FindResultItem,
)
from app.schemas.integration_schemas import (
    CandidateExcerpt,
    QueryUnderstandingRequest,
    RelevanceEvaluationRequest,
    TavilyCandidate,
    TavilySearchRequest,
    TavilyTopic,
)
from app.services.find_scoring import (
    FIND_FRESHNESS_TO_TAVILY,
    FIND_ROLE_TO_GEMINI_ROLE,
    ROLE_WEIGHTS,
    classify_source_type,
    compute_score_breakdown,
    evaluate_publication_date,
    evaluate_query_coverage,
    evaluate_trust_score,
)
from app.services.gemini_service import GeminiService
from app.services.tavily_service import TavilyService
from app.utils.time import elapsed_ms, monotonic_seconds
from app.utils.urls import canonicalize_url, extract_domain

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class _CachedFindPayload:
    normalized_query: str
    intent_summary: str
    results: list[FindResultItem]
    degraded_mode: bool
    degraded_reasons: list[str]
    queries_executed: list[str]
    raw_candidates_count: int
    deduplicated_count: int


def _cache_key(request: FindRequest) -> str:
    payload = {
        "query": request.query.lower().strip(),
        "role": request.role,
        "freshness": request.freshness,
        "max_results": request.max_results,
        "include_domains": sorted(request.include_domains),
        "exclude_domains": sorted(request.exclude_domains),
    }
    return hashlib.sha256(json.dumps(payload, sort_keys=True).encode("utf-8")).hexdigest()


def _deduplicate_candidates(candidates: list[TavilyCandidate]) -> list[TavilyCandidate]:
    """Deduplicate by canonical URL, retaining the highest-score metadata."""
    by_canonical: dict[str, TavilyCandidate] = {}
    for candidate in candidates:
        key = canonicalize_url(candidate.url)
        existing = by_canonical.get(key)
        if existing is None:
            by_canonical[key] = candidate
            continue

        # Keep the higher-scoring record, merging missing publication_date if available.
        preferred = candidate if candidate.score > existing.score else existing
        other = existing if preferred is candidate else candidate
        if not preferred.published_date and other.published_date:
            preferred = preferred.model_copy(update={"published_date": other.published_date})
        if len(other.snippet) > len(preferred.snippet):
            preferred = preferred.model_copy(update={"snippet": other.snippet})
        by_canonical[key] = preferred

    return list(by_canonical.values())


def _paginate(
    items: list[FindResultItem],
    page: int,
    page_size: int,
) -> tuple[list[FindResultItem], FindPagination]:
    total = len(items)
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    start = (page - 1) * page_size
    end = start + page_size
    page_items = items[start:end] if start < total else []
    pagination = FindPagination(
        page=page,
        page_size=page_size,
        total_results=total,
        total_pages=total_pages,
        has_next=page < total_pages,
        has_prev=page > 1,
    )
    return page_items, pagination


class FindService:
    """Coordinates Gemini reasoning, Tavily discovery, scoring, caching, and persistence."""

    def __init__(
        self,
        *,
        gemini_service: GeminiService,
        tavily_service: TavilyService,
        search_repository: SearchRepository,
        cache: AsyncTTLCache[_CachedFindPayload],
    ) -> None:
        self._gemini = gemini_service
        self._tavily = tavily_service
        self._repo = search_repository
        self._cache = cache

    async def find(
        self,
        request: FindRequest,
        *,
        request_id: str,
        user_id: str | None = None,
    ) -> FindResponse:
        """Execute the full FIND workflow and return a paginated, ranked response."""
        started_at = monotonic_seconds()
        key = _cache_key(request)

        cached = await self._cache.get(key)
        if cached is not None:
            page_items, pagination = _paginate(cached.results, request.page, request.page_size)
            duration_ms = elapsed_ms(started_at)
            logger.info(
                "FIND cache hit",
                extra={
                    "role": request.role,
                    "freshness": request.freshness,
                    "total_results": pagination.total_results,
                    "duration_ms": duration_ms,
                },
            )
            return FindResponse(
                request_id=request_id,
                query=request.query,
                normalized_query=cached.normalized_query,
                role=request.role,
                freshness=request.freshness,
                intent_summary=cached.intent_summary,
                results=page_items,
                pagination=pagination,
                meta=FindMeta(
                    execution_time_ms=duration_ms,
                    cache_hit=True,
                    degraded_mode=cached.degraded_mode,
                    degraded_reasons=list(cached.degraded_reasons),
                    queries_executed=list(cached.queries_executed),
                    raw_candidates_count=cached.raw_candidates_count,
                    deduplicated_count=cached.deduplicated_count,
                    role_weights=dict(ROLE_WEIGHTS[request.role]),
                ),
            )

        degraded_reasons: list[str] = []
        gemini_role = FIND_ROLE_TO_GEMINI_ROLE[request.role]
        tavily_freshness = FIND_FRESHNESS_TO_TAVILY[request.freshness]
        default_topic: TavilyTopic = "news" if request.role == "news_agent" else "general"

        # Step 2 & 3: Query understanding & search intent expansion via Gemini.
        normalized_query = request.query
        intent_summary = f"Direct search for '{request.query}' tailored for {request.role}."
        search_queries: list[str] = [request.query]
        topic: TavilyTopic = default_topic

        if self._gemini.configured:
            try:
                plan = await self._gemini.understand_query(
                    QueryUnderstandingRequest(
                        query=request.query,
                        role=gemini_role,
                        freshness=tavily_freshness,
                        max_expanded_queries=2,
                    )
                )
                normalized_query = plan.normalized_query.strip() or request.query
                intent_summary = plan.intent_summary.strip() or intent_summary
                topic = plan.recommended_topic
                candidates_q = [normalized_query]
                for extra_q in plan.expanded_queries:
                    cleaned = extra_q.strip()
                    if cleaned and cleaned.lower() not in {q.lower() for q in candidates_q}:
                        candidates_q.append(cleaned)
                search_queries = candidates_q[:2]
            except AppError as exc:
                degraded_reasons.append(f"gemini_query_understanding:{exc.code}")
                logger.warning(
                    "Gemini query understanding unavailable; falling back to raw query",
                    extra={"error_code": exc.code},
                )
        else:
            degraded_reasons.append("gemini_unconfigured")

        # Step 4: Concurrent web discovery via Tavily.
        tavily_tasks = [
            self._tavily.discover(
                TavilySearchRequest(
                    query=q,
                    max_results=request.max_results,
                    topic=topic,
                    search_depth="basic",
                    freshness=tavily_freshness,
                    include_domains=request.include_domains,
                    exclude_domains=request.exclude_domains,
                )
            )
            for q in search_queries
        ]
        search_outcomes = await asyncio.gather(*tavily_tasks, return_exceptions=True)

        raw_candidates: list[TavilyCandidate] = []
        first_error: Exception | None = None
        any_succeeded = False

        for outcome in search_outcomes:
            if isinstance(outcome, BaseException):
                if first_error is None and isinstance(outcome, Exception):
                    first_error = outcome
                logger.warning(
                    "Tavily discovery query failed",
                    extra={"error_type": type(outcome).__name__},
                )
                continue
            any_succeeded = True
            raw_candidates.extend(outcome.results)

        if not any_succeeded:
            # Never fabricate results when discovery fails completely.
            if first_error is not None:
                raise first_error
            raise AppError(
                code="FIND_DISCOVERY_FAILED",
                message="Source discovery failed with no results.",
                status_code=502,
            )

        # Step 5 & 6: Normalize metadata & deduplicate canonical URLs.
        deduplicated = _deduplicate_candidates(raw_candidates)

        # Step 7: Semantic relevance evaluation via Gemini on compact excerpts.
        semantic_scores: dict[str, float] = {}
        explanations: dict[str, str] = {}

        if (
            deduplicated
            and self._gemini.configured
            and "gemini_unconfigured" not in degraded_reasons
        ):
            excerpts = [
                CandidateExcerpt(
                    candidate_id=f"c{idx}",
                    title=cand.title[:280],
                    url=cand.url[:2000],
                    excerpt=(cand.snippet or cand.title)[:1000],
                    published_date=cand.published_date,
                )
                for idx, cand in enumerate(deduplicated[:20])
            ]
            try:
                evaluation = await self._gemini.evaluate_relevance(
                    RelevanceEvaluationRequest(
                        query=normalized_query,
                        role=gemini_role,
                        candidates=excerpts,
                    )
                )
                for assessment in evaluation.assessments:
                    semantic_scores[assessment.candidate_id] = assessment.relevance_score
                    explanations[assessment.candidate_id] = assessment.explanation.strip()
            except AppError as exc:
                degraded_reasons.append(f"gemini_relevance_eval:{exc.code}")
                logger.warning(
                    "Gemini relevance evaluation unavailable; using heuristic fallback",
                    extra={"error_code": exc.code},
                )

        # Step 8, 9 & 10: Credibility, freshness, transparent ranking.
        now = datetime.now(UTC)
        ranked_items: list[FindResultItem] = []

        for idx, cand in enumerate(deduplicated):
            cid = f"c{idx}"
            domain = cand.domain or extract_domain(cand.url)
            source_type = classify_source_type(cand.url, domain)
            pub_date, date_status, freshness_score, date_ver_score = evaluate_publication_date(
                cand.published_date,
                request.freshness,
                now=now,
            )
            trust_score = evaluate_trust_score(cand.url, source_type, date_status)
            coverage = evaluate_query_coverage(normalized_query, cand.title, cand.snippet)

            if cid in semantic_scores:
                semantic_rel = semantic_scores[cid]
                why_it_fits = (
                    explanations[cid]
                    or f"Semantically relevant {source_type} source matching '{normalized_query}'."
                )
            else:
                # Transparent fallback blending Tavily score and lexical query coverage.
                semantic_rel = round(min(1.0, (0.65 * cand.score) + (0.35 * coverage)), 4)
                why_it_fits = (
                    f"{source_type.upper()} source from {domain or 'unknown domain'} "
                    f"(coverage={coverage:.2f}, date_status={date_status})."
                )

            breakdown = compute_score_breakdown(
                role=request.role,
                semantic_relevance=semantic_rel,
                query_coverage=coverage,
                trust_score=trust_score,
                freshness_score=freshness_score,
                date_verification_score=date_ver_score,
            )

            ranked_items.append(
                FindResultItem(
                    title=cand.title,
                    url=cand.url,
                    publication_date=pub_date,
                    date_status=date_status,
                    trust_score=trust_score,
                    relevance_score=breakdown.semantic_relevance,
                    why_it_fits=why_it_fits,
                    source_type=source_type,
                    score_breakdown=breakdown,
                )
            )

        ranked_items.sort(
            key=lambda item: (
                item.score_breakdown.composite_score,
                item.trust_score,
                item.relevance_score,
            ),
            reverse=True,
        )

        # Cache full ranked result set.
        degraded_mode = len(degraded_reasons) > 0
        await self._cache.set(
            key,
            _CachedFindPayload(
                normalized_query=normalized_query,
                intent_summary=intent_summary,
                results=ranked_items,
                degraded_mode=degraded_mode,
                degraded_reasons=degraded_reasons,
                queries_executed=search_queries,
                raw_candidates_count=len(raw_candidates),
                deduplicated_count=len(deduplicated),
            ),
        )

        duration_ms = elapsed_ms(started_at)

        # Step 11: Persist search metadata to Supabase when configured & authenticated.
        search_id, persisted = await self._repo.save_search(
            user_id=user_id,
            query=request.query,
            role=request.role,
            freshness=request.freshness,
            status="degraded" if degraded_mode else "completed",
            execution_time_ms=int(round(duration_ms)),
            results=ranked_items,
        )

        # Step 12: Paginate & return structured JSON.
        page_items, pagination = _paginate(ranked_items, request.page, request.page_size)
        logger.info(
            "FIND search completed",
            extra={
                "role": request.role,
                "freshness": request.freshness,
                "raw_candidates": len(raw_candidates),
                "deduplicated": len(deduplicated),
                "degraded_mode": degraded_mode,
                "persisted": persisted,
                "duration_ms": duration_ms,
            },
        )

        return FindResponse(
            request_id=request_id,
            query=request.query,
            normalized_query=normalized_query,
            role=request.role,
            freshness=request.freshness,
            intent_summary=intent_summary,
            results=page_items,
            pagination=pagination,
            meta=FindMeta(
                execution_time_ms=duration_ms,
                cache_hit=False,
                degraded_mode=degraded_mode,
                degraded_reasons=degraded_reasons,
                search_id=search_id,
                persisted=persisted,
                queries_executed=search_queries,
                raw_candidates_count=len(raw_candidates),
                deduplicated_count=len(deduplicated),
                role_weights=dict(ROLE_WEIGHTS[request.role]),
            ),
        )
