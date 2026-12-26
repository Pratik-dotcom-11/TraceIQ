"""BeautifulSoup HTML structure, table, chart, and metadata extraction engine."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Any

from bs4 import BeautifulSoup, Tag

from app.schemas.find import DateStatus
from app.schemas.inspect import (
    HeadingNode,
    InspectWarning,
    PageExtractionStatus,
    StoredPageSlice,
)
from app.services.find_scoring import evaluate_publication_date, evaluate_query_coverage

_PAYWALL_MARKERS = (
    "subscribe to continue reading",
    "subscription required",
    "this content is for subscribers",
    "sign in to continue reading",
    "already a subscriber",
    "unlock this article",
    "premium content",
)

_CHART_HINT_RE = re.compile(r"\b(chart|graph|plot|figure|diagram|histogram|bar|line|pie)\b", re.I)
_WHITESPACE_RE = re.compile(r"\s+")


@dataclass(frozen=True)
class ExtractedDocument:
    """Intermediate document extraction result produced by BeautifulSoup."""

    page_title: str | None
    description: str | None
    author: str | None
    publication_date: str | None
    date_status: DateStatus
    language: str | None
    estimated_full_page_tokens: int
    extraction_status: PageExtractionStatus
    heading_hierarchy: list[HeadingNode]
    slices: list[StoredPageSlice]
    warnings: list[InspectWarning]


def _clean_text(text: str) -> str:
    return _WHITESPACE_RE.sub(" ", text).strip()


def _estimate_tokens(text: str) -> int:
    # Calibrated lightweight estimate (~4 chars per token).
    return max(0, (len(text) + 3) // 4)


def _short_desc(text: str, max_len: int = 180) -> str:
    cleaned = _clean_text(text)
    if len(cleaned) <= max_len:
        return cleaned
    return cleaned[: max_len - 3].rstrip() + "..."


def _meta_content(soup: BeautifulSoup, *selectors: tuple[str, str]) -> str | None:
    for attr_name, attr_value in selectors:
        tag = soup.find("meta", attrs={attr_name: attr_value})
        if tag and tag.get("content"):
            val = _clean_text(str(tag["content"]))
            if val:
                return val
    return None


def _parse_json_ld(soup: BeautifulSoup) -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    for script in soup.find_all("script", attrs={"type": re.compile("ld\\+json", re.I)}):
        raw = script.string or script.get_text()
        if not raw or not raw.strip():
            continue
        try:
            data = json.loads(raw)
        except ValueError:
            continue
        if isinstance(data, dict):
            records.append(data)
        elif isinstance(data, list):
            records.extend(item for item in data if isinstance(item, dict))
    return records


def _extract_table_data(table: Tag) -> tuple[str, list[str], list[list[str]], str]:
    caption_tag = table.find("caption")
    caption = _clean_text(caption_tag.get_text()) if caption_tag else ""

    headers: list[str] = []
    rows: list[list[str]] = []

    thead = table.find("thead")
    if thead:
        header_row = thead.find("tr")
        if header_row:
            headers = [
                _clean_text(cell.get_text())
                for cell in header_row.find_all(["th", "td"])
            ]

    for tr in table.find_all("tr"):
        if thead and tr in thead.find_all("tr"):
            continue
        cells = [_clean_text(cell.get_text()) for cell in tr.find_all(["th", "td"])]
        if not any(cells):
            continue
        if not headers and tr.find("th"):
            headers = cells
        else:
            rows.append(cells)

    md_lines: list[str] = []
    if headers:
        md_lines.append("| " + " | ".join(headers) + " |")
        md_lines.append("| " + " | ".join("---" for _ in headers) + " |")
    for row in rows[:50]:
        md_lines.append("| " + " | ".join(row) + " |")
    markdown = "\n".join(md_lines)
    return caption, headers, rows, markdown


def _detect_paywall(soup: BeautifulSoup, json_ld: list[dict[str, Any]], full_text: str) -> bool:
    for item in json_ld:
        accessible = item.get("isAccessibleForFree")
        if accessible is False or str(accessible).lower() == "false":
            return True
    lowered = full_text.lower()
    if any(marker in lowered for marker in _PAYWALL_MARKERS):
        return True
    return bool(soup.find(attrs={"class": re.compile(r"\bpaywall\b", re.I)}))


def _score_relevance(query: str | None, heading: str, text: str) -> float:
    if not query:
        return 0.5
    return evaluate_query_coverage(query, heading, text)


def _parse_embedded_charts(
    soup: BeautifulSoup,
    *,
    query: str | None,
) -> list[StoredPageSlice]:
    """Extract genuinely embedded static JSON chart datasets before script stripping.

    Supports `<script type="application/json" data-chart>` blocks shaped with
    `labels` and `datasets` (Chart.js-style), preserving units and labels verbatim.
    Never fabricates missing series.
    """
    embedded_slices: list[StoredPageSlice] = []
    for script in soup.find_all("script", attrs={"type": re.compile(r"application/json", re.I)}):
        has_chart_attr = (
            script.has_attr("data-chart")
            or script.has_attr("data-chart-json")
            or bool(_CHART_HINT_RE.search(str(script.get("id", ""))))
            or bool(_CHART_HINT_RE.search(" ".join(script.get("class", []))))
        )
        if not has_chart_attr:
            continue
        raw = script.string or script.get_text()
        if not raw or not raw.strip():
            continue
        try:
            payload = json.loads(raw)
        except ValueError:
            continue
        if not isinstance(payload, dict):
            continue

        # Accept either top-level {labels, datasets} or nested {data: {labels, datasets}}
        data_node = payload.get("data") if isinstance(payload.get("data"), dict) else payload
        labels_raw = data_node.get("labels")
        datasets_raw = data_node.get("datasets")
        if not isinstance(labels_raw, list) or not isinstance(datasets_raw, list):
            continue

        chart_type_raw = payload.get("chart_type") or payload.get("type")
        chart_type = _clean_text(str(chart_type_raw)) if chart_type_raw else None
        heading = (
            _clean_text(str(payload.get("title") or payload.get("heading") or ""))
            or _clean_text(str(script.get("data-chart-title", "")))
            or f"Embedded Chart {len(embedded_slices) + 1}"
        )
        unit = _clean_text(str(payload["unit"])) if payload.get("unit") is not None else None
        labels = [str(item) for item in labels_raw]

        normalized_datasets: list[dict[str, Any]] = []
        for ds in datasets_raw:
            if not isinstance(ds, dict):
                continue
            ds_data = ds.get("data")
            if not isinstance(ds_data, list):
                continue
            ds_unit = (
                _clean_text(str(ds["unit"])) if ds.get("unit") is not None else unit
            )
            ds_label = (
                _clean_text(str(ds["label"])) if ds.get("label") is not None else None
            )
            extra_meta = {
                k: v
                for k, v in ds.items()
                if k not in {"label", "data", "unit"}
                and isinstance(v, (str, int, float, bool, type(None)))
            }
            normalized_datasets.append(
                {
                    "label": ds_label,
                    "data": ds_data,
                    "unit": ds_unit,
                    "metadata": extra_meta,
                }
            )

        is_empty = len(labels) == 0 and len(normalized_datasets) == 0
        summary_text = (
            f"{chart_type or 'chart'} with {len(normalized_datasets)} dataset(s) "
            f"across {len(labels)} label(s)"
            if not is_empty
            else "Embedded chart container with empty labels and datasets."
        )
        embedded_slices.append(
            StoredPageSlice(
                slice_id=f"chart_{len(embedded_slices) + 1:03d}",
                heading=heading,
                type="chart",
                position=0,  # Assigned sequentially when appended to page slices.
                short_description=_short_desc(summary_text),
                relevance_score=_score_relevance(
                    query, heading, summary_text + " " + " ".join(labels[:20])
                ),
                extraction_status="extracted",
                content={
                    "element": "embedded_json",
                    "chart_type": chart_type,
                    "unit": unit,
                    "labels": labels,
                    "datasets": normalized_datasets,
                    "structured_data": {
                        "chart_type": chart_type,
                        "unit": unit,
                        "labels": labels,
                        "datasets": normalized_datasets,
                    },
                    "reason": None,
                },
            )
        )
    return embedded_slices


def extract_page(html: str, *, query: str | None = None) -> ExtractedDocument:
    """Parse HTML and extract metadata, outline, sections, tables, charts, and warnings."""
    soup = BeautifulSoup(html, "html.parser")
    json_ld = _parse_json_ld(soup)
    embedded_chart_slices = _parse_embedded_charts(soup, query=query)

    # Metadata extraction (before stripping tags)
    page_title = (
        _meta_content(soup, ("property", "og:title"), ("name", "twitter:title"))
        or (_clean_text(soup.title.get_text()) if soup.title and soup.title.string else None)
    )
    description = _meta_content(
        soup,
        ("name", "description"),
        ("property", "og:description"),
        ("name", "twitter:description"),
    )
    author = _meta_content(
        soup,
        ("name", "author"),
        ("property", "article:author"),
        ("name", "twitter:creator"),
    )
    raw_date = _meta_content(
        soup,
        ("property", "article:published_time"),
        ("name", "publish_date"),
        ("name", "date"),
        ("itemprop", "datePublished"),
    )
    if not raw_date:
        time_tag = soup.find("time", attrs={"datetime": True})
        if time_tag:
            raw_date = str(time_tag["datetime"]).strip()

    for item in json_ld:
        if not author and item.get("author"):
            raw_author = item["author"]
            if isinstance(raw_author, dict):
                author = _clean_text(str(raw_author.get("name", ""))) or None
            elif isinstance(raw_author, str):
                author = _clean_text(raw_author) or None
        if not raw_date and item.get("datePublished"):
            raw_date = str(item["datePublished"]).strip() or None

    publication_date, date_status, _, _ = evaluate_publication_date(raw_date, "all")
    html_tag = soup.find("html")
    language = (
        str(html_tag.get("lang", "")).strip() or None
        if isinstance(html_tag, Tag)
        else None
    )

    # Strip non-content boilerplate while keeping tables, headings, figures, canvases, SVGs
    for tag in soup.find_all(["script", "style", "noscript", "iframe", "nav", "footer", "aside"]):
        tag.decompose()

    root: Tag = soup.find("main") or soup.find("article") or soup.body or soup
    full_text = _clean_text(root.get_text(" ", strip=True))
    estimated_tokens = _estimate_tokens(full_text)

    if not page_title:
        h1 = root.find("h1")
        if h1:
            page_title = _clean_text(h1.get_text()) or None

    warnings: list[InspectWarning] = []
    if date_status in ("missing", "unknown"):
        warnings.append(
            InspectWarning(
                code="missing_publication_date",
                message="Publication date could not be verified from page metadata.",
            )
        )

    paywall_detected = _detect_paywall(soup, json_ld, full_text)
    if paywall_detected:
        warnings.append(
            InspectWarning(
                code="paywall_detected",
                message="Page appears to be paywalled or restricted to subscribers.",
            )
        )

    # Heading hierarchy
    heading_hierarchy: list[HeadingNode] = []
    for h_tag in root.find_all(["h1", "h2", "h3", "h4", "h5", "h6"]):
        text = _clean_text(h_tag.get_text())
        if text:
            heading_hierarchy.append(HeadingNode(level=int(h_tag.name[1]), text=text))

    slices: list[StoredPageSlice] = []
    position = 0
    section_count = 0

    # Section extraction grouped by headings and sibling paragraphs/lists
    headings = root.find_all(["h1", "h2", "h3", "h4", "h5", "h6"])
    if headings:
        for heading_tag in headings:
            heading_text = _clean_text(heading_tag.get_text())
            if not heading_text:
                continue
            paragraphs: list[str] = []
            for sibling in heading_tag.find_next_siblings():
                if not isinstance(sibling, Tag):
                    continue
                if sibling.name in {"h1", "h2", "h3", "h4", "h5", "h6"}:
                    break
                if sibling.name in {"p", "ul", "ol", "blockquote"}:
                    text = _clean_text(sibling.get_text(" ", strip=True))
                    if text:
                        paragraphs.append(text)
            if not paragraphs and heading_tag.parent:
                # Avoid dropping sections that only wrap nested divs directly inside parent
                continue
            section_count += 1
            joined_text = "\n\n".join(paragraphs)
            slice_id = f"section_{section_count:03d}"
            slices.append(
                StoredPageSlice(
                    slice_id=slice_id,
                    heading=heading_text,
                    type="section",
                    position=position,
                    short_description=_short_desc(joined_text or heading_text),
                    relevance_score=_score_relevance(query, heading_text, joined_text),
                    extraction_status="extracted" if paragraphs else "partial",
                    content={
                        "heading": heading_text,
                        "text": joined_text,
                        "tokens_est": _estimate_tokens(joined_text),
                        "paragraph_count": len(paragraphs),
                    },
                )
            )
            position += 1

    # Fallback single section when no heading-delimited sections were built
    if section_count == 0 and full_text:
        section_count = 1
        heading_label = page_title or "Main Content"
        slices.append(
            StoredPageSlice(
                slice_id="section_001",
                heading=heading_label,
                type="section",
                position=position,
                short_description=_short_desc(full_text),
                relevance_score=_score_relevance(query, heading_label, full_text),
                extraction_status="partial" if len(full_text) < 200 else "extracted",
                content={
                    "heading": heading_label,
                    "text": full_text,
                    "tokens_est": estimated_tokens,
                    "paragraph_count": len(root.find_all("p")),
                },
            )
        )
        position += 1

    # Table extraction
    table_count = 0
    for table in root.find_all("table"):
        caption, headers, rows, markdown = _extract_table_data(table)
        if not headers and not rows:
            continue
        table_count += 1
        slice_id = f"table_{table_count:03d}"
        heading_label = caption or f"Table {table_count}"
        preview = (
            f"Columns: {', '.join(headers)} ({len(rows)} row(s))"
            if headers
            else f"{len(rows)} row(s) detected"
        )
        slices.append(
            StoredPageSlice(
                slice_id=slice_id,
                heading=heading_label,
                type="table",
                position=position,
                short_description=_short_desc(preview),
                relevance_score=_score_relevance(query, heading_label, preview + " " + markdown),
                extraction_status="extracted" if headers else "partial",
                content={
                    "caption": caption or None,
                    "headers": headers,
                    "rows": rows,
                    "markdown": markdown,
                    "tokens_est": _estimate_tokens(markdown),
                },
            )
        )
        position += 1

    if table_count == 0:
        warnings.append(
            InspectWarning(
                code="missing_tables",
                message="No structured HTML tables were detected on this page.",
            )
        )

    # Chart metadata detection (HONEST: never claim unavailable chart data is extracted!)
    chart_count = 0
    unavailable_charts = 0

    for embedded_slice in embedded_chart_slices:
        chart_count += 1
        slices.append(
            embedded_slice.model_copy(
                update={
                    "slice_id": f"chart_{chart_count:03d}",
                    "position": position,
                }
            )
        )
        position += 1

    for canvas in root.find_all("canvas"):
        chart_count += 1
        unavailable_charts += 1
        label = (
            _clean_text(str(canvas.get("aria-label", "")))
            or _clean_text(str(canvas.get("id", "")))
            or f"Canvas Chart {chart_count}"
        )
        slices.append(
            StoredPageSlice(
                slice_id=f"chart_{chart_count:03d}",
                heading=label,
                type="chart",
                position=position,
                short_description="Client-side <canvas> chart detected; static data unavailable.",
                relevance_score=_score_relevance(query, label, "chart canvas visualization"),
                extraction_status="unavailable",
                content={
                    "element": "canvas",
                    "structured_data": None,
                    "reason": "client_side_canvas_without_embedded_data",
                },
            )
        )
        position += 1

    for svg in root.find_all("svg"):
        svg_title = _clean_text(svg.find("title").get_text()) if svg.find("title") else ""
        svg_desc = _clean_text(svg.find("desc").get_text()) if svg.find("desc") else ""
        aria = _clean_text(str(svg.get("aria-label", "")))
        classes = " ".join(svg.get("class", []))
        combined_hint = " ".join((svg_title, svg_desc, aria, classes))
        if not _CHART_HINT_RE.search(combined_hint):
            continue
        chart_count += 1
        has_metadata = bool(svg_title or svg_desc)
        if not has_metadata:
            unavailable_charts += 1
        label = svg_title or aria or f"SVG Chart {chart_count}"
        short = svg_desc or (
            "SVG chart metadata detected without full data series."
            if has_metadata
            else "SVG chart element detected; underlying data unavailable."
        )
        slices.append(
            StoredPageSlice(
                slice_id=f"chart_{chart_count:03d}",
                heading=label,
                type="chart",
                position=position,
                short_description=_short_desc(short),
                relevance_score=_score_relevance(query, label, short),
                extraction_status="partial" if has_metadata else "unavailable",
                content={
                    "element": "svg",
                    "title": svg_title or None,
                    "description": svg_desc or None,
                    "structured_data": None,
                    "reason": (
                        "svg_metadata_only"
                        if has_metadata
                        else "svg_without_embedded_series"
                    ),
                },
            )
        )
        position += 1

    for figure in root.find_all("figure"):
        if figure.find("canvas") or figure.find("svg"):
            continue
        figcaption = figure.find("figcaption")
        img = figure.find("img")
        caption_text = _clean_text(figcaption.get_text()) if figcaption else ""
        alt_text = _clean_text(str(img.get("alt", ""))) if img else ""
        if not _CHART_HINT_RE.search(f"{caption_text} {alt_text}"):
            continue
        chart_count += 1
        unavailable_charts += 1
        label = caption_text or alt_text or f"Figure Chart {chart_count}"
        slices.append(
            StoredPageSlice(
                slice_id=f"chart_{chart_count:03d}",
                heading=label,
                type="chart",
                position=position,
                short_description=(
                    "Static image chart detected; numeric series not extracted from raster image."
                ),
                relevance_score=_score_relevance(query, label, f"{caption_text} {alt_text}"),
                extraction_status="unavailable",
                content={
                    "element": "figure_img",
                    "caption": caption_text or None,
                    "alt": alt_text or None,
                    "src": str(img.get("src", "")) if img and img.get("src") else None,
                    "structured_data": None,
                    "reason": "raster_chart_not_extracted",
                },
            )
        )
        position += 1

    if chart_count == 0:
        warnings.append(
            InspectWarning(
                code="missing_charts",
                message="No chart or visualization elements were detected on this page.",
            )
        )
    elif unavailable_charts > 0:
        warnings.append(
            InspectWarning(
                code="chart_data_unavailable",
                message=(
                    f"{unavailable_charts} chart element(s) detected without extractable "
                    "structured data."
                ),
            )
        )

    # Determine overall extraction status honestly
    js_shell = (
        len(full_text) < 120
        and soup.find(id=re.compile(r"^(root|app|__next|__nuxt)$", re.I)) is not None
    )
    if js_shell:
        extraction_status: PageExtractionStatus = "js_required"
        warnings.append(
            InspectWarning(
                code="incomplete_extraction",
                message="Page appears to require client-side JavaScript rendering.",
            )
        )
    elif not full_text:
        extraction_status = "failed"
        warnings.append(
            InspectWarning(
                code="incomplete_extraction",
                message="No readable text content could be extracted from this page.",
            )
        )
    elif paywall_detected or len(full_text) < 120:
        extraction_status = "partial"
        warnings.append(
            InspectWarning(
                code="incomplete_extraction",
                message="Only limited content was available in static HTML.",
            )
        )
    else:
        extraction_status = "extracted"

    return ExtractedDocument(
        page_title=page_title,
        description=description,
        author=author,
        publication_date=publication_date,
        date_status=date_status,
        language=language,
        estimated_full_page_tokens=estimated_tokens,
        extraction_status=extraction_status,
        heading_hierarchy=heading_hierarchy,
        slices=slices,
        warnings=warnings,
    )
