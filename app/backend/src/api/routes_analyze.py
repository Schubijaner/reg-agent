from pathlib import Path
import logging

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from ..agent.orchestrator import run_analysis
from .schemas import AnalyzeResponse
from ..security.validation import (
    validate_hive_filename,
    validate_hive_size,
    validate_question,
)
from ..security.sandboxing import cleanup_temp_file, save_upload_to_temp_file

router = APIRouter(tags=["analysis"])
logger = logging.getLogger(__name__)


@router.post("/analyze", response_model=AnalyzeResponse)
async def analyze(
    hive_file: UploadFile = File(...),
    question: str = Form(...),
    case_id: str = Form(""),
    investigator: str = Form(""),
    target_system: str = Form(""),
) -> AnalyzeResponse:
    validate_hive_filename(hive_file.filename or "")
    validate_question(question)

    payload = await hive_file.read()
    validate_hive_size(len(payload))

    temp_path: Path | None = None
    try:
        temp_path = save_upload_to_temp_file(hive_file.filename or "upload.hive", payload)
        result = run_analysis(
            hive_path=str(temp_path),
            question=question,
            case_metadata={
                "case_id": case_id.strip(),
                "investigator": investigator.strip(),
                "target_system": target_system.strip(),
            },
        )
        return AnalyzeResponse(**result)
    except HTTPException:
        raise
    except Exception as exc:
        # Log full traceback server-side for debugging
        logger.exception("Analysis failed for uploaded hive: %s", hive_file.filename)
        raise HTTPException(status_code=500, detail=f"Analysis failed: {exc}. See server logs for details") from exc
    finally:
        if temp_path is not None:
            cleanup_temp_file(temp_path)
