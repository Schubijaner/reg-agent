from typing import Any

from Registry import Registry


class RegistryReader:
    def __init__(self, hive_path: str) -> None:
        self._registry = Registry.Registry(hive_path)

    @staticmethod
    def _normalize_path(key_path: str) -> str:
        path = (key_path or "").strip().strip("\\")
        if not path:
            return ""

        upper = path.upper()
        if upper.startswith("ROOT\\"):
            path = path[5:]
            upper = path.upper()

        for prefix in ("HKEY_CURRENT_USER\\", "HKCU\\"):
            if upper.startswith(prefix):
                path = path[len(prefix):]
                upper = path.upper()
                break
        if upper in ("HKEY_CURRENT_USER", "HKCU"):
            return ""

        for prefix in ("HKEY_USERS\\", "HKU\\"):
            if upper.startswith(prefix):
                path = path[len(prefix):]
                parts = path.split("\\")
                if parts and (parts[0].upper().startswith("S-1-") or parts[0].upper() == ".DEFAULT"):
                    path = "\\".join(parts[1:])
                upper = path.upper()
                break
        if upper in ("HKEY_USERS", "HKU"):
            return ""

        for prefix in ("HKEY_LOCAL_MACHINE\\", "HKLM\\"):
            if upper.startswith(prefix):
                path = path[len(prefix):]
                upper = path.upper()
                for hive_prefix in ("SOFTWARE\\", "SYSTEM\\", "SAM\\", "SECURITY\\", "DEFAULT\\"):
                    if upper.startswith(hive_prefix):
                        path = path[len(hive_prefix):]
                        break
                break
        if upper in ("HKEY_LOCAL_MACHINE", "HKLM"):
            return ""

        return path.strip("\\")

    def _open_key(self, key_path: str):
        normalized = self._normalize_path(key_path)
        if not normalized:
            return self._registry.root()
        return self._registry.open(normalized)

    @staticmethod
    def _serialize_value(value: Any) -> Any:
        if isinstance(value, bytes):
            try:
                text = value.decode("utf-16le", errors="ignore").replace("\x00", "").strip()
                return text or value.hex()
            except Exception:
                return value.hex()

        if isinstance(value, (list, tuple)):
            return [RegistryReader._serialize_value(item) for item in value]

        return value

    def key_exists(self, key_path: str) -> bool:
        try:
            self._open_key(key_path)
            return True
        except Registry.RegistryKeyNotFoundException:
            return False

    def list_values(self, key_path: str) -> list[dict[str, Any]]:
        key = self._open_key(key_path)
        values: list[dict[str, Any]] = []
        for value in key.values():
            values.append(
                {
                    "name": value.name(),
                    "value_type": value.value_type(),
                    "value": self._serialize_value(value.value()),
                }
            )
        return values

    def list_subkeys(self, key_path: str) -> list[str]:
        key = self._open_key(key_path)
        return [subkey.name() for subkey in key.subkeys()]

    def read_key(self, key_path: str) -> dict[str, Any]:
        key = self._open_key(key_path)
        return {
            "key_path": key.path(),
            "timestamp": key.timestamp().isoformat() if key.timestamp() else None,
            "subkeys": [subkey.name() for subkey in key.subkeys()],
            "values": self.list_values(key_path),
        }

    def search_values(self, keyword: str, max_results: int = 20, max_keys: int = 5000) -> list[dict[str, str]]:
        normalized = keyword.lower().strip()
        if not normalized:
            return []

        matches: list[dict[str, str]] = []
        keys_checked = 0
        stack = [self._registry.root()]

        while stack and keys_checked < max_keys and len(matches) < max_results:
            current = stack.pop()
            keys_checked += 1

            for value in current.values():
                serialized = self._serialize_value(value.value())
                rendered = str(serialized)
                if normalized in rendered.lower() or normalized in value.name().lower():
                    matches.append(
                        {
                            "key_path": current.path(),
                            "value_name": value.name(),
                            "value": rendered,
                            "timestamp": current.timestamp().isoformat() if current.timestamp() else "",
                        }
                    )
                    if len(matches) >= max_results:
                        break

            if len(matches) >= max_results:
                break

            for subkey in current.subkeys():
                stack.append(subkey)

        return matches
