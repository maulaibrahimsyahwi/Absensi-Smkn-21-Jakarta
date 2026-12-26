"""
Pengemas Arsip ZIP Repositori Otomasi Pengujian & Bukti (Reproducible Deliverable)
==================================================================================
Mengemas:
1. Folder backend/ yang bersih (tanpa .env, venv/, backups/, logs/, static/uploads/,
   *.db, __pycache__, bobot biner ONNX 38MB, dan skrip uji lama non-terisolasi)
   sehingga dosen dapat mengekstrak & langsung menjalankan ulang pytest.
2. Folder qa_mini_research/ lengkap: patches/remediation_10_bugs.diff, tests/,
   scripts/ (termasuk simulate_before_after_regression.py yang idempoten), evidence/
   (HTML, JSON, screenshot PNG, 10 screenshot per-bug BUG-01..BUG-10, video .webm),
   README.md, serta seluruh berkas deliverables (.pdf, .xlsx, .csv, .md) terbaru.
"""

import os
import zipfile

QA_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PROJECT_ROOT = os.path.abspath(os.path.join(QA_ROOT, ".."))
BACKEND_DIR = os.path.join(PROJECT_ROOT, "backend")
DELIV_DIR = os.path.join(QA_ROOT, "deliverables")
ZIP_PATH = os.path.join(DELIV_DIR, "Repositori_Otomasi_Pengujian_SMKN21.zip")

ARCHIVE_PREFIX = "sistem_absensi_smkn21_qa"

GLOBAL_EXCLUDE_DIRS = {"__pycache__", ".pytest_cache", ".mypy_cache", ".venv", "venv"}
BACKEND_EXCLUDE_DIRS = GLOBAL_EXCLUDE_DIRS | {
    "backups",
    "logs",
    "static",
    "tools",
}
BACKEND_EXCLUDE_FILES = {
    ".env",
    "sistem_absensi.db",
    "face_recognition_sface_2021dec.onnx",  # 38.7 MB binary weight excluded to keep ZIP lightweight
}
BACKEND_EXCLUDE_PREFIXES = ("test_", "verify_")
EXCLUDE_EXTS = {".pyc", ".pyo", ".db", ".sqlite", ".log"}

QA_INCLUDE_DIRS = ["patches", "tests", "scripts", "evidence"]
QA_INCLUDE_FILES = ["README.md"]
QA_EXCLUDE_NAMES = GLOBAL_EXCLUDE_DIRS | {"e2e_backend.log", "e2e_frontend.log"}


def build_zip():
    os.makedirs(DELIV_DIR, exist_ok=True)
    file_count = 0

    with zipfile.ZipFile(ZIP_PATH, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        # 1. Clean backend/ source code (reproducible without secrets or production DB)
        for root, dirs, files in os.walk(BACKEND_DIR):
            dirs[:] = [d for d in dirs if d not in BACKEND_EXCLUDE_DIRS]
            for f in files:
                ext = os.path.splitext(f)[1].lower()
                if (
                    f in BACKEND_EXCLUDE_FILES
                    or ext in EXCLUDE_EXTS
                    or f.startswith(BACKEND_EXCLUDE_PREFIXES)
                ):
                    continue
                full = os.path.join(root, f)
                rel = os.path.relpath(full, PROJECT_ROOT)
                zf.write(full, arcname=os.path.join(ARCHIVE_PREFIX, rel))
                file_count += 1

        # 2. qa_mini_research/ README, patches, tests, scripts, evidence
        for fname in QA_INCLUDE_FILES:
            full = os.path.join(QA_ROOT, fname)
            if os.path.exists(full):
                zf.write(full, arcname=os.path.join(ARCHIVE_PREFIX, "qa_mini_research", fname))
                file_count += 1

        for dname in QA_INCLUDE_DIRS:
            base = os.path.join(QA_ROOT, dname)
            if not os.path.exists(base):
                continue
            for root, dirs, files in os.walk(base):
                dirs[:] = [d for d in dirs if d not in QA_EXCLUDE_NAMES]
                for f in files:
                    if f in QA_EXCLUDE_NAMES or os.path.splitext(f)[1].lower() in EXCLUDE_EXTS:
                        continue
                    full = os.path.join(root, f)
                    rel = os.path.relpath(full, QA_ROOT)
                    zf.write(full, arcname=os.path.join(ARCHIVE_PREFIX, "qa_mini_research", rel))
                    file_count += 1

        # 3. Updated deliverables (including final PDF, Bug Report PDF/MD, Excel, CSV)
        for extra in [
            "Laporan_Riset_Mini_Pengujian_SMKN21.pdf",
            "Laporan_Bug_Terstandar_SMKN21.pdf",
            "Laporan_Bug_Terstandar_SMKN21.md",
            "RBT_Matrix_dan_Test_Cases_SMKN21.xlsx",
            "RBT_Matrix_SMKN21.csv",
            "Test_Cases_SMKN21.csv",
            "Bug_Reports_Summary_SMKN21.csv",
        ]:
            full = os.path.join(DELIV_DIR, extra)
            if os.path.exists(full):
                zf.write(full, arcname=os.path.join(ARCHIVE_PREFIX, "qa_mini_research", "deliverables", extra))
                file_count += 1

    size_mb = os.path.getsize(ZIP_PATH) / (1024 * 1024)
    print(f"[ZIP] Created {ZIP_PATH} ({file_count} files, {size_mb:.2f} MB)")


if __name__ == "__main__":
    build_zip()
