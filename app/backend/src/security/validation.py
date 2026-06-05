from fastapi import HTTPException

MAX_HIVE_SIZE_BYTES = 50 * 1024 * 1024
ALLOWED_HIVE_NAMES = {"ntuser.dat"}


def validate_hive_filename(filename: str) -> None:
    normalized = filename.strip().lower()
    if not normalized:
        raise HTTPException(status_code=400, detail="Missing file name")

    if normalized not in ALLOWED_HIVE_NAMES:
        raise HTTPException(
            status_code=400,
            detail="Only NTUSER.DAT is supported in MVP",
        )


def validate_hive_size(size_bytes: int) -> None:
    if size_bytes <= 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")

    if size_bytes > MAX_HIVE_SIZE_BYTES:
        raise HTTPException(
            status_code=400,
            detail=f"Hive exceeds size limit of {MAX_HIVE_SIZE_BYTES} bytes",
        )


def validate_question(question: str) -> None:
    if not question or not question.strip():
        raise HTTPException(status_code=400, detail="Question must not be empty")
