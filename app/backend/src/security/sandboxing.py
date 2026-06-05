from pathlib import Path
import tempfile


def save_upload_to_temp_file(original_name: str, payload: bytes) -> Path:
    temp_dir = Path(tempfile.mkdtemp(prefix="reg_agent_"))
    target = temp_dir / original_name
    target.write_bytes(payload)
    return target


def cleanup_temp_file(path: Path) -> None:
    if path.exists():
        path.unlink()

    parent = path.parent
    if parent.exists() and parent.name.startswith("reg_agent_"):
        parent.rmdir()
