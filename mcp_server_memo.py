#!/usr/bin/env python3
"""
Memo Project MCP Server
Model Context Protocol server for the Memo GNOME-extension project.

Purpose: token-efficient project access. Instead of pasting large file
contents into the conversation, the agent asks the MCP server for exactly
the part it needs.

Token-economy rules baked in:
  - Files are loaded only on demand (no full-tree pre-load).
  - Every read tool accepts `max_lines` / `offset` so agents can request
    a slice instead of a whole file.
  - Search returns match lines with 1-line context, never full files.
  - Summary tools return structure + counts, never content.
"""

import json
import re
import sys
from pathlib import Path
from typing import Optional

from mcp.server import Server
from mcp.types import (
    CallToolRequest,
    CallToolResult,
    ListToolsResult,
    PaginatedRequestParams,
    TextContent,
    Tool,
)
from mcp.server.models import InitializationOptions

# ---------------------------------------------------------------------------
# Paths (absolute, pinned so the server is portable to this repo)
# ---------------------------------------------------------------------------
PROJECT_ROOT = Path("/home/himisbah/Projects/memo")
DOCS_DIR = PROJECT_ROOT / "docs"
SPECS_DIR = DOCS_DIR / "superpowers" / "specs"

MARKDOWN_EXT = {".md"}
PY_EXT = {".py"}
JS_EXT = {".js"}
ALL_EXT = MARKDOWN_EXT | PY_EXT | JS_EXT

# Token guard: hard cap on characters returned per tool call.
# A single call can never blow the context window (~128k tokens).
MAX_CHARS_PER_CALL = 12_000

# Directory bases we serve for the "list_project_files" tool.
BASE_DIRS = [
    ("docs", DOCS_DIR),
    ("docs/superpowers/specs", SPECS_DIR),
    ("extension", PROJECT_ROOT / "extension"),
    ("bin", PROJECT_ROOT / "bin"),
    ("tests", PROJECT_ROOT / "tests"),
    ("tests/gnome", PROJECT_ROOT / "tests" / "gnome"),
    ("login", PROJECT_ROOT / "login"),
    ("sambutan", PROJECT_ROOT / "sambutan"),
    ("pratinjau", PROJECT_ROOT / "pratinjau"),
    ("superpowers/plans", DOCS_DIR / "superpowers" / "plans"),
]


def _safe_read(path: Path, offset: int = 0, max_lines: Optional[int] = None):
    """Read a file; return (content, total_lines, shown_chars) or None."""
    try:
        with open(path, encoding="utf-8", errors="replace") as fh:
            lines = fh.readlines()
    except (OSError, UnicodeDecodeError):
        return None
    total = len(lines)
    if max_lines is not None:
        end = min(offset + max_lines, total)
        slice_lines = lines[offset:end]
    else:
        slice_lines = lines
    content = "".join(slice_lines)
    if len(content) > MAX_CHARS_PER_CALL:
        content = content[:MAX_CHARS_PER_CALL].rstrip(" \t\n\r") + "\n...[truncated]"
    return content, total, len(content)


def _doc_entry(rel: Path) -> dict:
    """Build a short metadata record for a documentation file."""
    text = rel.read_text(encoding="utf-8", errors="replace")
    first_heading = ""
    first_line = ""
    for line in text.splitlines()[:12]:
        if line.startswith("#"):
            first_heading = line.lstrip("# ").strip()
            break
    for line in text.splitlines()[:20]:
        if line.strip() and not line.startswith("#"):
            first_line = line.strip()[:120]
            break
    status = ""
    for line in text.splitlines()[:40]:
        s = line.strip()
        if s.startswith("Status:") or s.startswith("Diperbarui") or s.startswith("Tanggal:"):
            status = s[:80]
            break
    return {
        "path": rel.relative_to(PROJECT_ROOT).as_posix(),
        "name": rel.name,
        "size": rel.stat().st_size,
        "lines": len(text.splitlines()),
        "heading": first_heading,
        "first_line": first_line,
        "status": status,
    }


def _format_entries(entries: list, kind: str) -> str:
    """Format entries for display. Doc entries have heading/status; file
    entries have path/size/lines only."""
    out = [f"[{kind.upper()} — {len(entries)} items}}]\n"]
    for e in entries:
        if "heading" in e and "status" in e:
            meta = f"{e['heading']} | {e['status']}".strip(" |")
        else:
            meta = ""
        out.append(f"- [{e['path']}] ({e['lines']} lines, {e['size']} B) | {meta}")
    return "\n".join(out)


# ---------------------------------------------------------------------------
# Tool implementations
# ---------------------------------------------------------------------------
def _list_docs(keyword: str):
    results = []
    for rel in sorted(DOCS_DIR.rglob("*")):
        if rel.is_file() and rel.suffix in MARKDOWN_EXT:
            entry = _doc_entry(rel)
            if keyword and keyword.lower() not in (entry["heading"] + entry["first_line"]).lower():
                continue
            results.append(entry)
    results.sort(key=lambda e: (e["path"].count("/"), e["path"]))
    return [TextContent(type="text", text=_format_entries(results, "docs"))]


def _read_doc(path: str, offset: int, max_lines: int):
    file_path = DOCS_DIR / path
    if not file_path.is_file():
        spec_path = SPECS_DIR / path
        if spec_path.is_file():
            file_path = spec_path
        else:
            return [TextContent(type="text", text=f"Not found: docs/{path}")]
    res = _safe_read(file_path, offset=offset, max_lines=max_lines)
    if res is None:
        return [TextContent(type="text", text=f"Could not read: docs/{path}")]
    content, total, char_count = res
    return [
        TextContent(
            type="text",
            text=f"--- docs/{path} (total {total} lines, {char_count} chars shown) ---\n{content}",
        )
    ]


def _search_docs(q: str, context: int, max_results: int):
    try:
        pattern = re.compile(q, re.IGNORECASE)
    except re.error as exc:
        return [TextContent(type="text", text=f"Invalid regex: {exc}")]
    hits = []
    for rel in sorted(DOCS_DIR.rglob("*")):
        if not (rel.is_file() and rel.suffix in MARKDOWN_EXT):
            continue
        text = rel.read_text(encoding="utf-8", errors="replace")
        lines = text.splitlines()
        for i, line in enumerate(lines):
            if pattern.search(line):
                start = max(0, i - context)
                end = min(len(lines), i + context + 1)
                ctx = "\n".join(f"  {n+1}: {lines[n]}" for n in range(start, end))
                hits.append(f"### {rel.relative_to(PROJECT_ROOT).as_posix()}:{i+1}\n{ctx}\n")
                if len(hits) >= max_results:
                    break
        if len(hits) >= max_results:
            break
    if not hits:
        return [TextContent(type="text", text="No matches.")]
    return [TextContent(type="text", text="\n\n".join(hits))]


def _list_project_files(dir_filter: str, ext: str, max_files: int):
    results = []
    dirs_to_walk = [PROJECT_ROOT]
    if dir_filter:
        dp = PROJECT_ROOT / dir_filter
        if dp.is_dir():
            dirs_to_walk = [dp]
    for base in dirs_to_walk:
        for rel in sorted(base.rglob("*")):
            if not rel.is_file():
                continue
            if any(part in ("__pycache__", ".git", "node_modules") for part in rel.parts):
                continue
            if ext and rel.suffix != ext:
                continue
            try:
                with open(rel, encoding="utf-8", errors="replace") as fh:
                    lines = len(fh.readlines())
            except OSError:
                lines = 0
            results.append(
                {"path": rel.relative_to(PROJECT_ROOT).as_posix(), "size": rel.stat().st_size, "lines": lines}
            )
            if len(results) >= max_files:
                break
        if len(results) >= max_files:
            break
    return [TextContent(type="text", text=_format_entries(results, "files"))]


def _read_project_file(path: str, offset: int, max_lines: int):
    file_path = PROJECT_ROOT / path
    if not file_path.is_file():
        return [TextContent(type="text", text=f"Not found: {path}")]
    res = _safe_read(file_path, offset=offset, max_lines=max_lines)
    if res is None:
        return [TextContent(type="text", text=f"Could not read: {path}")]
    content, total, char_count = res
    return [
        TextContent(
            type="text",
            text=f"--- {path} (total {total} lines, {char_count} chars shown) ---\n{content}",
        )
    ]


def _search_project(q: str, dir_filter: str, context: int, max_results: int):
    try:
        pattern = re.compile(q, re.IGNORECASE)
    except re.error as exc:
        return [TextContent(type="text", text=f"Invalid regex: {exc}")]
    hits = []
    bases = [PROJECT_ROOT / dir_filter] if dir_filter else [PROJECT_ROOT]
    for base in bases:
        if not base.is_dir():
            continue
        for rel in sorted(base.rglob("*")):
            if not rel.is_file():
                continue
            if any(part in ("__pycache__", ".git", "node_modules") for part in rel.parts):
                continue
            if rel.suffix not in ALL_EXT:
                continue
            try:
                text = rel.read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
            lines = text.splitlines()
            for i, line in enumerate(lines):
                if pattern.search(line):
                    start = max(0, i - context)
                    end = min(len(lines), i + context + 1)
                    ctx = "\n".join(f"  {n+1}: {lines[n]}" for n in range(start, end))
                    hits.append(f"### {rel.relative_to(PROJECT_ROOT).as_posix()}:{i+1}\n{ctx}\n")
                    if len(hits) >= max_results:
                        break
            if len(hits) >= max_results:
                break
        if len(hits) >= max_results:
            break
    if not hits:
        return [TextContent(type="text", text="No matches.")]
    return [TextContent(type="text", text="\n\n".join(hits))]


def _get_project_summary(include_counts: bool):
    """Return a JSON structure overview: dirs with file counts, docs with headings/status."""
    dirs_summary = []
    for label, d in BASE_DIRS:
        if not d.is_dir():
            continue
        file_count = 0
        for f in d.rglob("*"):
            if f.is_file() and all(p not in f.parts for p in ("__pycache__", ".git", "node_modules")):
                file_count += 1
        dirs_summary.append({"dir": label, "path": d.as_posix(), "file_count": file_count})
    docs_list = []
    for rel in sorted(DOCS_DIR.rglob("*")):
        if rel.is_file() and rel.suffix in MARKDOWN_EXT:
            docs_list.append(_doc_entry(rel))
    payload = {
        "project_root": PROJECT_ROOT.as_posix(),
        "dirs": dirs_summary,
        "docs": docs_list,
    }
    return [TextContent(type="text", text=json.dumps(payload, indent=2, ensure_ascii=False))]


# ---------------------------------------------------------------------------
# MCP tool handlers (wired to the Server)
# ---------------------------------------------------------------------------
async def _list_tools_handler(ctx, params: PaginatedRequestParams | None):
    """Return the list of available tools."""
    tools = [
        Tool(
            name="list_docs",
            description=(
                "List every documentation file under docs/ (incl. superpowers/specs). "
                "Each entry has a short heading + status so you can pick what to read. "
                "Use read_doc to fetch content."
            ),
            inputSchema={
                "type": "object",
                "properties": {
                    "search": {
                        "type": "string",
                        "description": "Optional keyword to filter docs whose heading contains it.",
                    },
                },
            },
        ),
        Tool(
            name="read_doc",
            description=(
                "Read a documentation file. Supports offset + max_lines to keep output "
                "small. Defaults: max_lines=120. Pass max_lines=500 for full."
            ),
            inputSchema={
                "type": "object",
                "properties": {
                    "path": {"type": "string", "description": "Relative path under docs/, e.g. 'arsitektur.md'."},
                    "offset": {"type": "integer", "minimum": 0, "default": 0, "description": "Line offset (0-based)."},
                    "max_lines": {"type": "integer", "minimum": 1, "maximum": 2000, "default": 120},
                },
                "required": ["path"],
            },
        ),
        Tool(
            name="search_docs",
            description=(
                "Search within all docs. Returns matching lines with 1-line context. "
                "Use regex. Results are capped to save tokens."
            ),
            inputSchema={
                "type": "object",
                "properties": {
                    "q": {"type": "string", "description": "Regex pattern to search."},
                    "context": {"type": "integer", "minimum": 0, "maximum": 5, "default": 1},
                    "max_results": {"type": "integer", "minimum": 1, "maximum": 200, "default": 60},
                },
                "required": ["q"],
            },
        ),
        Tool(
            name="list_project_files",
            description=(
                "List files in the project by directory, with sizes and line counts. "
                "Use read_project_file to fetch a specific file, and search to find "
                "function/class names quickly."
            ),
            inputSchema={
                "type": "object",
                "properties": {
                    "dir": {"type": "string", "description": "Subdirectory to list (default: all dirs)."},
                    "ext": {"type": "string", "description": "Filter by extension, e.g. '.py' or '.js'."},
                    "max_files": {"type": "integer", "minimum": 1, "maximum": 500, "default": 200},
                },
            },
        ),
        Tool(
            name="read_project_file",
            description=(
                "Read a file from the project (extension/, bin/, etc.). Supports "
                "offset + max_lines to keep output small. Defaults: max_lines=150."
            ),
            inputSchema={
                "type": "object",
                "properties": {
                    "path": {"type": "string", "description": "Relative path from project root, e.g. 'extension/extension.js'."},
                    "offset": {"type": "integer", "minimum": 0, "default": 0},
                    "max_lines": {"type": "integer", "minimum": 1, "maximum": 2000, "default": 150},
                },
                "required": ["path"],
            },
        ),
        Tool(
            name="search_project",
            description=(
                "Search within project files (excluding __pycache__, node_modules, .git). "
                "Returns matching lines with 1 line of context."
            ),
            inputSchema={
                "type": "object",
                "properties": {
                    "q": {"type": "string", "description": "Regex pattern to search."},
                    "dir": {"type": "string", "description": "Directory to restrict search (default: all)."},
                    "context": {"type": "integer", "minimum": 0, "maximum": 5, "default": 1},
                    "max_results": {"type": "integer", "minimum": 1, "maximum": 200, "default": 80},
                },
                "required": ["q"],
            },
        ),
        Tool(
            name="get_project_summary",
            description=(
                "Return a structure overview: top-level dirs, file counts per dir, "
                "and a list of docs with headings/status. No file content."
            ),
            inputSchema={"type": "object", "properties": {"include_counts": {"type": "boolean", "default": True}}},
        ),
    ]
    return ListToolsResult(tools=tools)


async def _call_tool_handler(ctx, params):
    """Dispatch a tool call to the right implementation."""
    try:
        name = params.name
        arguments = getattr(params, "arguments", None) or {}
    except Exception:
        return [TextContent(type="text", text="Invalid request")]

    try:
        if name == "list_docs":
            return _list_docs(arguments.get("search", ""))
        if name == "read_doc":
            return _read_doc(
                arguments["path"],
                offset=arguments.get("offset", 0),
                max_lines=arguments.get("max_lines", 120),
            )
        if name == "search_docs":
            return _search_docs(arguments["q"], arguments.get("context", 1), arguments.get("max_results", 60))
        if name == "list_project_files":
            return _list_project_files(
                arguments.get("dir", ""),
                arguments.get("ext", ""),
                arguments.get("max_files", 200),
            )
        if name == "read_project_file":
            return _read_project_file(
                arguments["path"],
                offset=arguments.get("offset", 0),
                max_lines=arguments.get("max_lines", 150),
            )
        if name == "search_project":
            return _search_project(arguments["q"], arguments.get("dir", ""), arguments.get("context", 1), arguments.get("max_results", 80))
        if name == "get_project_summary":
            return _get_project_summary(arguments.get("include_counts", True))
    except Exception as exc:
        return [TextContent(type="text", text=f"Error: {exc}")]

    return [TextContent(type="text", text=f"Unknown tool: {name}")]


def main() -> None:
    import asyncio

    app = Server(
        name="memo-project",
        version="1.0.0",
        on_list_tools=_list_tools_handler,
        on_call_tool=_call_tool_handler,
    )

    print("Memo MCP server starting (stdio)", file=sys.stderr)
    asyncio.run(_stdio_run(app))


async def _stdio_run(app: Server) -> None:
    from mcp.server.stdio import stdio_server
    from mcp.server.models import InitializationOptions, ServerCapabilities

    init_options = InitializationOptions(
        server_name=app.name,
        server_version=app.version,
        capabilities=ServerCapabilities(),
    )
    async with stdio_server() as (read_stream, write_stream):
        await app.run(read_stream, write_stream, init_options)


if __name__ == "__main__":
    main()
