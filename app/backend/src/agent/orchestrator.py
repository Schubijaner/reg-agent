from __future__ import annotations

from typing import Any

from .analysis_agent import run_analysis_agent


def run_analysis(
    hive_path: str,
    question: str,
    case_metadata: dict[str, str] | None = None,
) -> dict[str, Any]:
    return run_analysis_agent(hive_path=hive_path, question=question, case_metadata=case_metadata)
