# TraceIQ MCP Server — Integration Guide

The **TraceIQ MCP Server** wraps TraceIQ's existing backend services (`FindService`, `InspectService`, and `OpenService`) using the official **Model Context Protocol (MCP) Python SDK** (`mcp`). No search, ranking, SSRF, or extraction logic is duplicated.

> **Compatibility note:** Not every AI agent platform or LLM SDK supports MCP natively. Some clients consume MCP directly (e.g., Claude-compatible MCP hosts), while others (e.g., custom Gemini or Python pipelines) connect through an MCP client session or adapter bridge.

---

## Exposed Tools

| Tool | Arguments | Purpose |
| :--- | :--- | :--- |
| `find` | `query`, `role` (default `"general_agent"`), `freshness` (default `"all"`) | Discovers and ranks trustworthy sources via Gemini + Tavily. Returns scores, dates, and `why_it_fits` without full HTML. |
| `inspect` | `url`, `query` (optional) | Safely fetches an HTML page (SSRF-guarded, robots-respecting) and lists heading hierarchy, warnings, and addressable `slice_id`s. |
| `open` | `url`, `slice_id` | Retrieves ONLY the requested section, table, or chart from an inspected snapshot with `source_url`, `content_hash`, `snapshot_id`, and `retrieval_timestamp`. |

All tool outputs return structured JSON with `"ok": true` on success or `"ok": false, "error": { "code", "message", "details" }` on validation errors, timeouts, SSRF blocks, expired snapshots, or upstream failures.

---

## 1. Local Connection (`stdio`)

Recommended for local desktop MCP hosts and local Python agents. Ensure real credentials are set in `backend/.env` (never hardcode secrets in client configs).

```powershell
# From repository root (Windows PowerShell)
Set-Location backend
.\.venv\Scripts\python -m app.mcp_server.server --transport stdio
```

```bash
# macOS / Linux
cd backend
./.venv/bin/python -m app.mcp_server.server --transport stdio
```

---

## 2. Remote Connection (`streamable-http` or `sse`)

Remote transports **fail closed**: you must configure either `MCP_AUTH_TOKEN` or `SUPABASE_JWT_SECRET` in `backend/.env`. All requests except `/health` require:

```http
Authorization: Bearer <MCP_AUTH_TOKEN or valid Supabase JWT>
```

Start the remote server:

```powershell
Set-Location backend
.\.venv\Scripts\python -m app.mcp_server.server --transport streamable-http --host 127.0.0.1 --port 8001
```

Health check (public, reveals no secrets):

```bash
curl http://127.0.0.1:8001/health
```

> Deploy behind HTTPS (TLS termination) in production and rotate `MCP_AUTH_TOKEN` regularly.

---

## 3. Claude-Compatible MCP Clients

Add the server to your MCP client's configuration JSON (e.g., `claude_desktop_config.json` or any host using the standard `mcpServers` schema):

```json
{
  "mcpServers": {
    "traceiq": {
      "command": "C:\\path\\to\\TraceIQ\\backend\\.venv\\Scripts\\python.exe",
      "args": ["-m", "app.mcp_server.server", "--transport", "stdio"],
      "cwd": "C:\\path\\to\\TraceIQ\\backend"
    }
  }
}
```

Replace the `command` and `cwd` paths with your local checkout path. Environment variables are loaded from `backend/.env` automatically.

---

## 4. Gemini-Based Agents (MCP-Compatible Bridge)

When integrating with **Google Gemini (`google-genai`)**, connect an MCP client session alongside the Gemini client so your orchestration loop forwards MCP tool declarations and executes returned tool calls via `session.call_tool(...)`:

```python
import asyncio
import os
from google import genai
from google.genai import types
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def run_gemini_with_traceiq(prompt: str) -> None:
    server = StdioServerParameters(
        command="python",
        args=["-m", "app.mcp_server.server", "--transport", "stdio"],
        cwd="backend",
    )
    gemini_client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])

    async with stdio_client(server) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            mcp_tools = await session.list_tools()

            declarations = [
                types.FunctionDeclaration(
                    name=tool.name,
                    description=tool.description or "",
                    parameters=tool.inputSchema,
                )
                for tool in mcp_tools.tools
            ]

            response = await gemini_client.aio.models.generate_content(
                model=os.getenv("GEMINI_MODEL", "gemini-helium"),
                contents=prompt,
                config=types.GenerateContentConfig(
                    tools=[types.Tool(function_declarations=declarations)]
                ),
            )
            print(response.text)

            for call in response.function_calls or []:
                tool_result = await session.call_tool(call.name, dict(call.args or {}))
                print(f"Tool {call.name} result:", tool_result.content)


asyncio.run(run_gemini_with_traceiq("Find and inspect PostgreSQL 17 vacuum memory notes."))
```

---

## 5. Custom Python Agent (`stdio`)

```python
import asyncio
import json
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def main() -> None:
    server = StdioServerParameters(
        command="python",
        args=["-m", "app.mcp_server.server", "--transport", "stdio"],
        cwd="backend",
    )
    async with stdio_client(server) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()

            # 1. FIND
            found = await session.call_tool(
                "find",
                {"query": "PostgreSQL 17 release notes", "role": "coding_agent", "freshness": "all"},
            )
            found_data = json.loads(found.content[0].text)
            top_url = found_data["results"][0]["url"]

            # 2. INSPECT
            inspected = await session.call_tool(
                "inspect",
                {"url": top_url, "query": "vacuum memory"},
            )
            inspected_data = json.loads(inspected.content[0].text)
            first_slice_id = inspected_data["slices"][0]["slice_id"]

            # 3. OPEN
            evidence = await session.call_tool(
                "open",
                {"url": top_url, "slice_id": first_slice_id},
            )
            print(evidence.content[0].text)


asyncio.run(main())
```

---

## Security & Operational Guarantees

- **Zero duplicated logic:** Calls `FindService`, `InspectService`, and `OpenService` directly.
- **SSRF protection:** Inherits `SafeHttpFetcher` (blocks private/loopback/link-local IPs, enforces redirects, content-type, byte limit, and `robots.txt`).
- **Timeouts:** Every tool call is wrapped with `asyncio.wait_for(..., timeout=MCP_TOOL_TIMEOUT_SECONDS)`.
- **Remote auth:** Constant-time `MCP_AUTH_TOKEN` verification or full Supabase JWT validation (`exp`, `aud`, `sub`).
- **Usage logging:** Emits structured logs containing `mcp_tool`, `status`, `request_id`, `duration_ms`, and `slice_id` (never logging secrets or API keys).
