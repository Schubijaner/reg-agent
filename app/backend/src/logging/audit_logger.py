from typing import Any


def build_audit_entry(question: str, hive_name: str, tool_trace: list[dict[str, str]]) -> dict[str, Any]:
    return {
        "question": question,
        "hive_name": hive_name,
        "tool_trace": tool_trace,
    }
