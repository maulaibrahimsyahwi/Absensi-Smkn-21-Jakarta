#!/usr/bin/env python3
"""
Antigravity PreToolUse Safety Guard — Sistem Absensi SMKN 21 Jakarta.

Melindungi:
1. Berkas rahasia (.env, backend/.env, frontend/.env, .vapid_dev.json, *.pem, *.key, *.pfx, *.p12)
   sambil tetap mengizinkan *.env.example / *.env.sample / *.env.template.
2. Folder cadangan produksi (backend/backups/ & backups/) dari baca-isi/ubah/hapus (UU PDP).
3. Perintah shell destruktif (git reset --hard, git push --force, DROP/TRUNCATE TABLE,
   hapus models_weights / static/uploads) dengan konfirmasi eksplisit (force_ask).

Kontrak Antigravity PreToolUse:
- Membaca JSON (camelCase) dari stdin.
- Menulis JSON strict protojson ke stdout dan selalu exit 0.
- Mendukung --self-test untuk verifikasi lokal tanpa memicu hook.
"""

import json
import os
import re
import subprocess
import sys

READ_TOOLS = {"read_file", "view_file"}
WRITE_TOOLS = {
    "write_file",
    "write_to_file",
    "edit_file",
    "replace_file_content",
    "multi_replace_file_content",
    "delete_file",
}
SHELL_TOOLS = {"run_command"}

ALLOWED_ENV_NAMES = {
    ".env.example",
    ".env.sample",
    ".env.template",
}

SECRET_EXTENSIONS = {".pem", ".key", ".pfx", ".p12"}
IGNORED_VENDOR_SEGMENTS = {"node_modules", "venv", ".venv", "__pycache__", ".git"}

DESTRUCTIVE_GIT_PATTERNS = [
    (re.compile(r"\bgit\s+reset\s+--hard\b", re.IGNORECASE), "git reset --hard"),
    (re.compile(r"\bgit\s+push\b[^\n]*(?:--force\b|--force-with-lease\b|\s-f\b)", re.IGNORECASE), "git push --force"),
    (re.compile(r"\bgit\s+clean\s+-[a-z]*f[a-z]*d|\bgit\s+clean\s+-[a-z]*d[a-z]*f", re.IGNORECASE), "git clean -fd"),
    (re.compile(r"\bgit\s+checkout\s+--\s+\.", re.IGNORECASE), "git checkout -- ."),
    (re.compile(r"\bgit\s+branch\s+-D\b"), "git branch -D"),
]

DESTRUCTIVE_SQL_PATTERNS = [
    (re.compile(r"\bDROP\s+(?:TABLE|DATABASE|SCHEMA)\b", re.IGNORECASE), "DROP TABLE/DATABASE"),
    (re.compile(r"\bTRUNCATE\s+TABLE\b", re.IGNORECASE), "TRUNCATE TABLE"),
]

SHELL_FILE_ACCESS_RE = re.compile(
    r"\b(?:Get-Content|gc|cat|type|more|less|head|tail|Set-Content|sc|Add-Content|Out-File|"
    r"Remove-Item|ri|rm|del|erase|Move-Item|mv|Copy-Item|cp|Clear-Content|git\s+add)\b",
    re.IGNORECASE,
)

SHELL_DESTRUCTIVE_FS_RE = re.compile(
    r"\b(?:Remove-Item|ri|rm|del|erase|rmdir|rd|Clear-Content|Move-Item|mv|Set-Content)\b",
    re.IGNORECASE,
)

# Cocokkan .env atau .env.<suffix> kecuali .example/.sample/.template
SHELL_ENV_TOKEN_RE = re.compile(
    r"(?:^|[\s\"'=/\\])(\.env(?:\.(?!example\b|sample\b|template\b)[a-zA-Z0-9_-]+)?)(?=$|[\s\"';,)])",
    re.IGNORECASE,
)

SHELL_SECRET_FILE_RE = re.compile(
    r"(?:\.vapid_dev\.json\b|(?:^|[\s\"'=/\\])[^\s\"'<>|]+\.(?:pem|key|pfx|p12)(?=$|[\s\"';,)]))",
    re.IGNORECASE,
)

SHELL_BACKUPS_PATH_RE = re.compile(
    r"(?:^|[\s\"'=/\\])(?:backend[/\\])?backups(?:[/\\]|$|\s|\"|')",
    re.IGNORECASE,
)

SHELL_CRITICAL_DIRS_RE = re.compile(
    r"(?:models_weights|static[/\\]uploads)",
    re.IGNORECASE,
)


def _normalize_path(path_str: str) -> str:
    return path_str.replace("\\", "/").strip()


def _path_segments(norm_path: str) -> list[str]:
    return [seg.lower() for seg in norm_path.split("/") if seg]


def _is_vendor_path(norm_path: str) -> bool:
    return any(seg in IGNORED_VENDOR_SEGMENTS for seg in _path_segments(norm_path))


def _is_secret_file(path_str: str) -> tuple[bool, str]:
    norm = _normalize_path(path_str)
    if not norm:
        return False, ""
    base = os.path.basename(norm).lower()

    if base in ALLOWED_ENV_NAMES:
        return False, ""

    if base == ".env" or base.startswith(".env."):
        return True, f"Berkas environment '{base}' dilindungi dari akses agent."

    if base == ".vapid_dev.json":
        return True, "Berkas kunci VAPID '.vapid_dev.json' dilindungi dari akses agent."

    _, ext = os.path.splitext(base)
    if ext in SECRET_EXTENSIONS and not _is_vendor_path(norm):
        return True, f"Berkas sertifikat/kunci privat '{base}' dilindungi dari akses agent."

    return False, ""


def _is_backups_path(path_str: str) -> bool:
    norm = _normalize_path(path_str)
    segs = _path_segments(norm)
    return "backups" in segs and not _is_vendor_path(norm)


def _extract_paths(args: dict) -> list[str]:
    paths: list[str] = []
    for key in ("Path", "path", "TargetFile", "target_file", "AbsolutePath", "FilePath"):
        val = args.get(key)
        if isinstance(val, str) and val.strip():
            paths.append(val)
    return paths


def evaluate(payload: dict) -> dict:
    tool_call = payload.get("toolCall") or {}
    tool_name = str(tool_call.get("name") or "").lower()
    args = tool_call.get("args") or {}
    if not isinstance(args, dict):
        return {"decision": "allow"}

    # 1. File read/write/edit checks
    if tool_name in READ_TOOLS or tool_name in WRITE_TOOLS:
        for p in _extract_paths(args):
            is_secret, reason = _is_secret_file(p)
            if is_secret:
                return {"decision": "deny", "reason": reason}
            if _is_backups_path(p):
                return {
                    "decision": "deny",
                    "reason": (
                        "Folder backend/backups/ berisi arsip backup produksi SMKN 21 (data sensitif UU PDP) "
                        "dan dilindungi dari akses baca/tulis/hapus oleh agent."
                    ),
                }
        return {"decision": "allow"}

    # 2. Shell command checks
    if tool_name in SHELL_TOOLS:
        cmd = str(args.get("CommandLine") or args.get("command") or "")
        if not cmd.strip():
            return {"decision": "allow"}

        # Blokir akses baca/tulis/hapus ke .env atau kunci rahasia lewat shell
        if SHELL_FILE_ACCESS_RE.search(cmd) and SHELL_ENV_TOKEN_RE.search(cmd):
            return {
                "decision": "deny",
                "reason": "Perintah shell yang mengakses berkas .env diblokir oleh kebijakan keamanan proyek.",
            }

        if SHELL_FILE_ACCESS_RE.search(cmd) and SHELL_SECRET_FILE_RE.search(cmd):
            return {
                "decision": "deny",
                "reason": "Perintah shell yang mengakses berkas kunci/sertifikat rahasia diblokir.",
            }

        # Blokir baca-isi atau hapus/ubah pada folder backups/ (izinkan listing nama direktori saja)
        if SHELL_BACKUPS_PATH_RE.search(cmd) and (
            SHELL_DESTRUCTIVE_FS_RE.search(cmd) or SHELL_FILE_ACCESS_RE.search(cmd)
        ):
            return {
                "decision": "deny",
                "reason": "Operasi baca-isi/modifikasi/hapus pada folder backups/ diblokir untuk melindungi data produksi.",
            }

        # Minta konfirmasi eksplisit untuk perintah git destruktif
        for pattern, label in DESTRUCTIVE_GIT_PATTERNS:
            if pattern.search(cmd):
                return {
                    "decision": "force_ask",
                    "reason": f"Perintah git destruktif ({label}) memerlukan konfirmasi eksplisit pengguna.",
                }

        # Minta konfirmasi eksplisit untuk perintah SQL destruktif
        for pattern, label in DESTRUCTIVE_SQL_PATTERNS:
            if pattern.search(cmd):
                return {
                    "decision": "force_ask",
                    "reason": f"Perintah SQL destruktif ({label}) memerlukan konfirmasi eksplisit pengguna.",
                }

        # Minta konfirmasi eksplisit jika menghapus/memindah models_weights atau static/uploads
        if SHELL_DESTRUCTIVE_FS_RE.search(cmd) and SHELL_CRITICAL_DIRS_RE.search(cmd):
            return {
                "decision": "force_ask",
                "reason": "Perintah mengubah/menghapus direktori kritis (models_weights atau static/uploads) memerlukan konfirmasi pengguna.",
            }

    return {"decision": "allow"}


def _run_self_test() -> int:
    cases = [
        # (description, payload, expected_decision)
        (
            "Deny reading root .env",
            {"toolCall": {"name": "read_file", "args": {"Path": "C:/repo/.env"}}},
            "deny",
        ),
        (
            "Deny editing backend/.env",
            {"toolCall": {"name": "edit_file", "args": {"Path": "C:/repo/backend/.env"}}},
            "deny",
        ),
        (
            "Allow reading backend/.env.example",
            {"toolCall": {"name": "read_file", "args": {"Path": "C:/repo/backend/.env.example"}}},
            "allow",
        ),
        (
            "Deny reading .vapid_dev.json",
            {"toolCall": {"name": "read_file", "args": {"Path": "C:/repo/backend/.vapid_dev.json"}}},
            "deny",
        ),
        (
            "Deny writing private .key",
            {"toolCall": {"name": "write_file", "args": {"Path": "C:/repo/cert.key"}}},
            "deny",
        ),
        (
            "Deny reading backup snapshot",
            {"toolCall": {"name": "read_file", "args": {"Path": "C:/repo/backend/backups/absensi_backup_pg.json"}}},
            "deny",
        ),
        (
            "Deny shell cat .env",
            {"toolCall": {"name": "run_command", "args": {"CommandLine": "Get-Content backend/.env"}}},
            "deny",
        ),
        (
            "Allow shell cat .env.example",
            {"toolCall": {"name": "run_command", "args": {"CommandLine": "Get-Content backend/.env.example"}}},
            "allow",
        ),
        (
            "Deny shell delete backups",
            {"toolCall": {"name": "run_command", "args": {"CommandLine": "Remove-Item backend/backups/*.json"}}},
            "deny",
        ),
        (
            "Allow shell list backups directory",
            {"toolCall": {"name": "run_command", "args": {"CommandLine": "Get-ChildItem backend/backups"}}},
            "allow",
        ),
        (
            "Force ask on git reset --hard",
            {"toolCall": {"name": "run_command", "args": {"CommandLine": "git reset --hard HEAD~1"}}},
            "force_ask",
        ),
        (
            "Force ask on DROP TABLE",
            {"toolCall": {"name": "run_command", "args": {"CommandLine": "psql -c 'DROP TABLE siswa;'"}}},
            "force_ask",
        ),
        (
            "Force ask on deleting models_weights",
            {"toolCall": {"name": "run_command", "args": {"CommandLine": "Remove-Item backend/models_weights/face_detection_yunet_2023mar.onnx"}}},
            "force_ask",
        ),
        (
            "Allow normal frontend typecheck & lint",
            {"toolCall": {"name": "run_command", "args": {"CommandLine": "cd frontend; npm run typecheck; npm run lint"}}},
            "allow",
        ),
        (
            "Allow normal pytest run",
            {"toolCall": {"name": "run_command", "args": {"CommandLine": "backend\\venv\\Scripts\\pytest.exe backend\\test_liveness_enhancements.py"}}},
            "allow",
        ),
    ]

    failures = []
    for desc, payload, expected in cases:
        res = evaluate(payload)
        got = res.get("decision")
        if got != expected:
            failures.append(f"FAIL [{desc}]: expected={expected}, got={got} ({res})")

    # End-to-end stdin/stdout protojson subprocess check
    proc = subprocess.run(
        [sys.executable, __file__],
        input=json.dumps(cases[0][1]),
        text=True,
        capture_output=True,
        check=False,
    )
    if proc.returncode != 0:
        failures.append(f"FAIL [subprocess exit]: returncode={proc.returncode}, stderr={proc.stderr}")
    else:
        try:
            parsed = json.loads(proc.stdout.strip())
            allowed_keys = {"decision", "reason", "permissionOverrides", "overwrite"}
            extra_keys = set(parsed.keys()) - allowed_keys
            if parsed.get("decision") != "deny" or extra_keys:
                failures.append(f"FAIL [subprocess protojson]: parsed={parsed}")
        except Exception as exc:
            failures.append(f"FAIL [subprocess JSON parse]: {exc} | raw={proc.stdout!r}")

    if failures:
        for f in failures:
            print(f, file=sys.stderr)
        return 1

    print(f"ALL {len(cases)} CASES + SUBPROCESS PROTOJSON E2E PASSED!")
    return 0


def main() -> int:
    if len(sys.argv) > 1 and sys.argv[1] == "--self-test":
        return _run_self_test()

    try:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw.strip() else {}
        result = evaluate(payload)
    except Exception:
        result = {"decision": "allow"}

    sys.stdout.write(json.dumps(result, ensure_ascii=False))
    sys.stdout.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
