from __future__ import annotations

import json
import os
from typing import Any



from langchain.tools import tool
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage, ToolMessage
from langgraph.prebuilt import create_react_agent
import re

from ..tools.registry_reader import RegistryReader
from .prompt_templates import SYSTEM_PROMPT


def _create_tools(hive_path: str):
    reader = RegistryReader(hive_path)

    @tool("list_subkeys")
    def list_subkeys(key_path: str) -> str:
        """List subkeys for a given registry key path. Returns JSON with status/data/meta."""
        try:
            subkeys = reader.list_subkeys(key_path)
            return json.dumps({"status": "ok", "data": {"subkeys": subkeys}, "meta": {"key_path": key_path, "count": len(subkeys)}}, ensure_ascii=False)
        except Exception as exc:
            return json.dumps({"status": "error", "data": None, "meta": {"error": str(exc), "key_path": key_path}}, ensure_ascii=False)

    @tool("read_key_values")
    def read_key_values(key_path: str) -> str:
        """Read a key (timestamp, subkeys, values) and return JSON with status/data/meta."""
        try:
            payload = reader.read_key(key_path)
            return json.dumps({"status": "ok", "data": payload, "meta": {"timestamp": payload.get("timestamp"), "value_count": len(payload.get("values", []))}}, ensure_ascii=False)
        except Exception as exc:
            return json.dumps({"status": "error", "data": None, "meta": {"error": str(exc), "key_path": key_path}}, ensure_ascii=False)

    @tool("search_registry")
    def search_registry(query: str = None, **kwargs) -> str:
        """Search registry values by keyword.

        Accepts:
        - plain string in `query`: "usb"
        - JSON string in `query`: keyword=usb, max_results=20
        - keyword/max_results as keyword args (e.g. keyword="usb") — handles accidentally quoted key names too.
        """
        try:
            keyword = ""
            max_results = 20

            # Handle kwargs first (LangChain may pass named args)
            if kwargs:
                for k, v in kwargs.items():
                    keyname = str(k).strip().strip('"')
                    if keyname == "keyword":
                        keyword = str(v).strip()
                    if keyname == "max_results":
                        try:
                            max_results = int(v)
                        except Exception:
                            pass

            # If no keyword from kwargs, try parsing query
            if not keyword and query is not None:
                try:
                    parsed = json.loads(query)
                    if isinstance(parsed, dict):
                        keyword = str(parsed.get("keyword", "")).strip()
                        try:
                            max_results = min(int(parsed.get("max_results", 20)), 50)
                        except Exception:
                            max_results = 20
                    else:
                        keyword = str(query).strip()
                except Exception:
                    keyword = str(query).strip()

            if not keyword:
                return json.dumps({"status": "error", "data": None, "meta": {"error": "keyword cannot be empty"}}, ensure_ascii=False)

            matches = reader.search_values(keyword=keyword, max_results=max_results)
            return json.dumps({"status": "ok", "data": {"matches": matches}, "meta": {"keyword": keyword, "match_count": len(matches)}}, ensure_ascii=False)
        except Exception as exc:
            return json.dumps({"status": "error", "data": None, "meta": {"error": str(exc)}}, ensure_ascii=False)

    @tool("list_recent_files")
    def list_recent_files(max_results: int = 50) -> str:
        """Extract likely opened/recent files from common NTUSER registry paths."""
        try:
            try:
                limit = int(max_results)
            except Exception:
                limit = 50
            limit = max(1, min(limit, 200))

            noise_names = {"MRULISTEX", "MRULIST", "VIEWSTREAM", "NODE_SLOTS", "NODESLOT", "NODESLOTS"}
            path_re = re.compile(r"[A-Za-z]:\\[^:*?\"<>|\r\n]{1,260}")
            unc_re = re.compile(r"\\\\[^\\/:*?\"<>|\r\n]+\\[^:*?\"<>|\r\n]{1,260}")
            file_re = re.compile(r"\b[^\\/:*?\"<>|\r\n]+\.[A-Za-z0-9]{1,6}\b")

            seen: set[str] = set()
            files: list[str] = []
            sources: list[dict[str, Any]] = []

            def add_candidate(value: str) -> None:
                text = value.strip()
                if not text or text in seen:
                    return
                seen.add(text)
                files.append(text)

            def looks_like_file_or_path(value: str) -> bool:
                if not value or len(value) > 260:
                    return False
                if value.upper() in noise_names:
                    return False
                if ":" in value or "\\" in value or "/" in value:
                    return True
                if "." in value and not value.startswith("."):
                    return True
                return False

            def extract_from_text(text: str) -> None:
                for match in path_re.findall(text):
                    add_candidate(match)
                for match in unc_re.findall(text):
                    add_candidate(match)
                for match in file_re.findall(text):
                    add_candidate(match)

            def harvest_key(key_path: str) -> None:
                try:
                    payload = reader.read_key(key_path)
                except Exception as exc:
                    sources.append({"key_path": key_path, "count": 0, "error": str(exc)})
                    return

                values = payload.get("values", []) if isinstance(payload, dict) else []
                for value in values:
                    name = str(value.get("name", "")).strip()
                    if looks_like_file_or_path(name):
                        add_candidate(name)

                    data = value.get("value")
                    if isinstance(data, str) and data:
                        extract_from_text(data)

                    if len(files) >= limit:
                        break

                sources.append({"key_path": key_path, "count": len(values)})

            base_keys = [
                "Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\RecentDocs",
                "Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\ComDlg32\\OpenSavePidlMRU",
                "Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\ComDlg32\\LastVisitedPidlMRU",
                "Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\TypedPaths",
            ]

            for base in base_keys:
                harvest_key(base)
                if len(files) >= limit:
                    break

                try:
                    subkeys = reader.list_subkeys(base)
                except Exception:
                    subkeys = []

                for subkey in subkeys:
                    harvest_key(f"{base}\\{subkey}")
                    if len(files) >= limit:
                        break
                if len(files) >= limit:
                    break

            return json.dumps(
                {
                    "status": "ok",
                    "data": {"files": files[:limit], "sources": sources},
                    "meta": {"total": len(files), "limit": limit},
                },
                ensure_ascii=False,
            )
        except Exception as exc:
            return json.dumps({"status": "error", "data": None, "meta": {"error": str(exc)}}, ensure_ascii=False)

    return [list_subkeys, read_key_values, search_registry, list_recent_files]


def _extract_findings_from_payloads(payloads: list[str]) -> list[dict[str, Any]]:
    findings: list[dict[str, Any]] = []

    for observation in payloads:
        try:
            payload = json.loads(observation)
        except Exception:
            continue

        if not isinstance(payload, dict):
            continue

        # search_registry results: payload['data']['matches']
        matches = payload.get("data", {}).get("matches", []) if isinstance(payload.get("data"), dict) else []
        for match in matches:
            findings.append({
                "artifact": "RegistryValueMatch",
                "item": match.get("value", ""),
                "value_name": match.get("value_name", ""),
                "registry_path": match.get("key_path") or "Unknown",
                "evidence_level": "direct",
                "timestamp": match.get("timestamp") or None,
            })

        # list_recent_files results: payload['data']['files']
        recent_files = payload.get("data", {}).get("files", []) if isinstance(payload.get("data"), dict) else []
        for file_path in recent_files:
            findings.append({
                "artifact": "RecentFile",
                "item": file_path,
                "registry_path": "Derived:list_recent_files",
                "evidence_level": "direct",
                "timestamp": payload.get("meta", {}).get("timestamp") if isinstance(payload.get("meta"), dict) else None,
            })

        # read_key_values results: payload['data']['values']
        values = payload.get("data", {}).get("values", []) if isinstance(payload.get("data"), dict) else []
        for value in values:
            findings.append({
                "artifact": "RegistryValue",
                "item": value.get("value", ""),
                "value_name": value.get("name", ""),
                "value_type": value.get("value_type", ""),
                "registry_path": payload.get("data", {}).get("key_path") or "Unknown",
                "evidence_level": "direct",
                "timestamp": payload.get("data", {}).get("timestamp") or None,
            })

    return findings


def _collect_paths_from_payloads(payloads: list[str]) -> list[str]:
    paths: list[str] = []
    for observation in payloads:
        try:
            payload = json.loads(observation)
        except Exception:
            continue
        if not isinstance(payload, dict):
            continue
        matches = payload.get("data", {}).get("matches", []) if isinstance(payload.get("data"), dict) else []
        for match in matches:
            kp = match.get("key_path") or match.get("key") or None
            if kp:
                paths.append(str(kp))
        key_path = payload.get("data", {}).get("key_path") if isinstance(payload.get("data"), dict) else None
        if key_path:
            paths.append(str(key_path))
        recent_files = payload.get("data", {}).get("files", []) if isinstance(payload.get("data"), dict) else []
        for f in recent_files:
            if isinstance(f, str) and f:
                paths.append(f"file:{f}")
    seen: set[str] = set()
    out: list[str] = []
    for p in paths:
        if p not in seen:
            seen.add(p)
            out.append(p)
    return out


def _build_analyzed_tree(paths: list[str]) -> dict[str, Any] | None:
    if not paths:
        return None
    root = {"name": "root", "children": []}

    def add_parts(parent: dict, parts: list[str], full_path: str, node_type: str, as_folder: bool = False):
        # If there are no more parts and this represents a leaf
        if not parts:
            # For folders we want to increment a count on the parent node rather than list every file
            if as_folder:
                # parent represents the folder node; increment its count
                parent.setdefault("count", 0)
                parent["count"] = parent.get("count", 0) + 1
            else:
                parent.setdefault("children", []).append({"name": full_path.split("\\")[-1] or full_path, "path": full_path, "type": node_type})
            return

        head = parts[0]
        rest = parts[1:]
        # Find existing child with same name (regardless of type for folder grouping)
        for c in parent.get("children", []):
            if c.get("name") == head:
                # If this is the last part and we're treating it as a folder entry, ensure node has 'count'
                if not rest and as_folder:
                    c.setdefault("count", 0)
                    c["count"] = c.get("count", 0) + 1
                    return
                add_parts(c, rest, full_path, node_type, as_folder=as_folder)
                return

        # Create node; if there are more parts create an inner node
        node: dict[str, Any]
        if rest:
            node = {"name": head, "children": [], "type": node_type}
            parent.setdefault("children", []).append(node)
            add_parts(node, rest, full_path, node_type, as_folder=as_folder)
            return
        # Last part
        if as_folder:
            # create a folder node which will track counts of contained files
            node = {"name": head, "type": node_type, "count": 1}
            parent.setdefault("children", []).append(node)
        else:
            node = {"name": head, "path": full_path, "type": node_type}
            parent.setdefault("children", []).append(node)

    for p in paths:
        if p.startswith("file:"):
            file_path = p[len("file:"):]
            # Determine folder parts; if there's a directory, group files under their folder.
            norm = os.path.normpath(file_path)
            dirpath = os.path.dirname(norm)
            if dirpath:
                parts = [part for part in re.split(r"[\\/]+", dirpath) if part]
                # Treat the last node as a folder that accumulates counts instead of listing every file
                add_parts(root, parts, dirpath, "file", as_folder=True)
            else:
                # No directory information available — bucket into a generic RecentFiles node
                add_parts(root, ["RecentFiles"], "RecentFiles", "file", as_folder=True)
        else:
            parts = [part for part in p.split("\\") if part]
            add_parts(root, parts, p, "registry")

    return root


def _is_tool_message(message: Any) -> bool:
    if isinstance(message, ToolMessage):
        return True
    if isinstance(message, dict):
        return message.get("type") == "tool"
    return getattr(message, "type", None) == "tool"


def _get_message_content(message: Any) -> str | None:
    if isinstance(message, dict):
        return message.get("content")
    return getattr(message, "content", None)


def _get_tool_name(message: Any) -> str:
    if isinstance(message, dict):
        return message.get("name") or message.get("tool") or "tool"
    name = getattr(message, "name", None)
    if name:
        return name
    extra = getattr(message, "additional_kwargs", None) or {}
    return extra.get("name") or "tool"


def _extract_tool_payloads(messages: list[Any]) -> list[str]:
    payloads: list[str] = []
    for message in messages:
        if not _is_tool_message(message):
            continue
        content = _get_message_content(message)
        if isinstance(content, str):
            payloads.append(content)
    return payloads


def _build_trace_from_messages(messages: list[Any]) -> list[dict[str, str]]:
    trace: list[dict[str, str]] = []
    for message in messages:
        if not _is_tool_message(message):
            continue
        content = _get_message_content(message)
        tool_name = _get_tool_name(message)
        status = "ok"
        if isinstance(content, str):
            try:
                payload = json.loads(content)
                if isinstance(payload, dict):
                    status = str(payload.get("status", "ok"))
            except Exception:
                pass
        trace.append({
            "tool_name": tool_name,
            "status": status,
            "details": str(content)[:300] if content is not None else "",
        })
    return trace


def _build_question_hints(question: str, hive_path: str) -> str:
    q = (question or "").lower()
    hints: list[str] = []

    hive_name = os.path.basename(hive_path or "").lower()
    if "ntuser" in hive_name:
        hints.append(
            "Hive ist NTUSER.DAT (benutzerspezifisch). Systemweite USB-Nachweise liegen meist in SYSTEM und SOFTWARE."
        )

    if any(token in q for token in ["usb", "stick", "wechseldatentr", "removable", "flash"]):
        hints.extend(
            [
                "USB-Spuren in NTUSER: Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\MountPoints2",
                "Weitere nutzerbezogene Hinweise: Explorer\\TypedPaths, Explorer\\RecentDocs",
                "Dateidialoge: Explorer\\ComDlg32\\OpenSavePidlMRU und Explorer\\ComDlg32\\LastVisitedPidlMRU",
                "Falls keine Treffer: SYSTEM Enum\\USBSTOR, Enum\\USB und MountedDevices pruefen",
            ]
        )

    if any(token in q for token in ["programm", "programme", "app", "anwendung", "gestartet", "ausgefuehrt", "ausgeführt", "run", "startet"]):
        hints.extend(
            [
                "Programmausfuehrung in NTUSER: Explorer\\UserAssist (unter jedem GUID-Subkey der Count-Subkey; Werte sind ROT13)",
                "Weitere Hinweise: Explorer\\RunMRU, Explorer\\RecentDocs",
                "Dateidialoge: Explorer\\ComDlg32\\OpenSavePidlMRU und Explorer\\ComDlg32\\LastVisitedPidlMRU",
                "Windows 10/11: Explorer\\FeatureUsage\\AppSwitched, AppLaunch, ShowJumpView",
                "Autostart-Keys: CurrentVersion\\Run (zeigt Autostart, nicht zwingend Ausfuehrung)",
            ]
        )

    if any(token in q for token in ["geoeffnet", "geoffnet", "opened", "open", "recent", "datei", "dateien", "files"]):
        hints.extend(
            [
                "Nutze list_recent_files fuer eine schnelle Extraktion geoeffneter Dateien",
                "Datei-Hinweise in NTUSER: Explorer\\RecentDocs (inkl. Subkeys nach Dateiendungen)",
                "Dateidialoge: Explorer\\ComDlg32\\OpenSavePidlMRU und Explorer\\ComDlg32\\LastVisitedPidlMRU",
                "Weitere Hinweise: Explorer\\TypedPaths und Explorer\\RunMRU",
                "Dateinamen koennen in Value-Namen oder als Textfragmente in Value-Daten stehen",
            ]
        )

    if hints:
        hints.append("search_registry durchsucht nur Value-Namen und Value-Inhalte, nicht Key-Pfade")

    return "\n".join(f"- {line}" for line in hints)


def _build_system_prompt() -> str:
    return (
        f"{SYSTEM_PROMPT}\n\n"
        "Du bist ein forensischer Registry-Analyst. "
        "Arbeite streng read-only und nutze nur die vorhandenen Tools. "
        "Beantworte die Frage nur auf Basis der Tool-Ergebnisse. "
        "Wenn Daten fehlen, sage das klar.\n\n"
        "ERKUNDUNG:\n"
        "1. Nutze list_subkeys, um die Struktur unbekannter Pfade zu erkunden.\n"
        "2. Nutze read_key_values, um Werte und Metadaten aus interessanten Keys zu lesen.\n"
        "3. Nutze search_registry, um nach Keywords zu suchen, wenn der genaue Pfad unbekannt ist.\n"
        "4. Erkunde systematisch alle relevanten Hive-Abschnitte fuer die gegebene Frage.\n\n"
        "ABSCHLUSS:\n"
        "Gib die Antwort als Klartext ohne JSON aus. Struktur: Befund, Interpretation, Unsicherheiten.\n"
    )


def _build_user_prompt(
    question: str,
    hive_path: str,
    case_metadata: dict[str, str] | None = None,
) -> str:
    case_id = (case_metadata or {}).get("case_id", "")
    investigator = (case_metadata or {}).get("investigator", "")
    target_system = (case_metadata or {}).get("target_system", "")

    hints_block = _build_question_hints(question=question, hive_path=hive_path)
    hints_text = f"HINWEISE:\n{hints_block}\n\n" if hints_block else ""

    return (
        f"{hints_text}"
        f"Fall-ID: {case_id or 'n/a'}\n"
        f"Ermittler: {investigator or 'n/a'}\n"
        f"Zielsystem: {target_system or 'n/a'}\n\n"
        f"Frage: {question}\n"
    )


def run_analysis_agent(
    hive_path: str,
    question: str,
    case_metadata: dict[str, str] | None = None,
) -> dict[str, Any]:
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is not configured")

    model_name = os.getenv("OPENAI_MODEL", "gpt-4o").strip() or "gpt-4o"

    llm = ChatOpenAI(model=model_name, temperature=0)
    tools = _create_tools(hive_path)

    system_prompt = _build_system_prompt()
    user_prompt = _build_user_prompt(question=question, hive_path=hive_path, case_metadata=case_metadata)

    agent = create_react_agent(model=llm, tools=tools)
    try:
        result = agent.invoke({
            "messages": [
                SystemMessage(content=system_prompt),
                HumanMessage(content=user_prompt),
            ]
        })
    except Exception as exc:
        raise RuntimeError(f"Agent invocation failed: {exc}") from exc

    messages = result.get("messages", []) if isinstance(result, dict) else []
    answer_text = ""
    for message in reversed(messages):
        content = _get_message_content(message)
        if isinstance(content, str) and content.strip():
            answer_text = content.strip()
            break
    if not answer_text and result is not None:
        answer_text = str(result).strip()

    tool_payloads = _extract_tool_payloads(messages)
    findings = _extract_findings_from_payloads(tool_payloads)
    tool_trace = _build_trace_from_messages(messages)

    analyzed_paths = _collect_paths_from_payloads(tool_payloads)
    analyzed_tree = _build_analyzed_tree(analyzed_paths)

    return {
        "answer": answer_text or "Keine belastbare Antwort erzeugt.",
        "summary": answer_text[:260] if answer_text else "Keine Zusammenfassung verfügbar.",
        "findings": findings,
        "analyzed_tree": analyzed_tree,
        "reasoning": "Antwort wurde durch einen ReAct-Agenten mit Python-Registry-Explorer-Tools erzeugt.",
        "tool_trace": tool_trace,
        "limitations": [
            "Ergebnisse basieren nur auf den ausgelesenen Hive-Daten.",
            "Ohne Korrelation weiterer Artefakte kann die Sicherheit begrenzt sein.",
        ],
    }
