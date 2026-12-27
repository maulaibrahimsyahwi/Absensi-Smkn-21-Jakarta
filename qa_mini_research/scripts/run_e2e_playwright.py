"""
Pertemuan 11 — Playwright End-to-End (E2E) System & Integration Test Runner
===========================================================================
Menjalankan pengujian E2E nyata pada browser Chromium headless terhadap:
- Frontend React 19 + Vite 8 (https://127.0.0.1:5173)
- Backend Flask + Isolated SQLite Test DB (http://127.0.0.1:5000 via Vite proxy)

Menghasilkan:
- Rekaman video E2E (.webm) di qa_mini_research/evidence/videos/
- Tangkapan layar bukti pengujian (.png) di qa_mini_research/evidence/screenshots/
- Laporan metrik JSON terstruktur di qa_mini_research/evidence/05_e2e_playwright_results.json
"""

import os
import sys
import json
import time
import glob
import shutil
from datetime import datetime
from playwright.sync_api import sync_playwright

BASE_URL = os.environ.get("E2E_BASE_URL", "https://127.0.0.1:5173")
ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
EVIDENCE_DIR = os.path.join(ROOT_DIR, "evidence")
SCREENSHOT_DIR = os.path.join(EVIDENCE_DIR, "screenshots")
VIDEO_DIR = os.path.join(EVIDENCE_DIR, "videos")

os.makedirs(SCREENSHOT_DIR, exist_ok=True)
os.makedirs(VIDEO_DIR, exist_ok=True)

CHROMIUM_HEADLESS_EXE = os.path.expandvars(
    r"%LOCALAPPDATA%\ms-playwright\chromium_headless_shell-1217\chrome-headless-shell-win64\chrome-headless-shell.exe"
)
CHROMIUM_FULL_EXE = os.path.expandvars(
    r"%LOCALAPPDATA%\ms-playwright\chromium-1217\chrome-win64\chrome.exe"
)


def get_browser_exe():
    if os.path.exists(CHROMIUM_HEADLESS_EXE):
        return CHROMIUM_HEADLESS_EXE
    if os.path.exists(CHROMIUM_FULL_EXE):
        return CHROMIUM_FULL_EXE
    return None


def clear_session(page):
    page.evaluate("() => { localStorage.clear(); sessionStorage.clear(); }")


def run_e2e_suite():
    results = []
    console_errors = []
    page_errors = []
    suite_start = time.time()

    def record(tc_id, name, status, duration_s, detail="", screenshot=None):
        results.append({
            "id": tc_id,
            "scenario": name,
            "status": status,
            "duration_s": round(duration_s, 3),
            "detail": detail,
            "screenshot": screenshot,
        })
        print(f"  [{status}] {tc_id} - {name} ({duration_s:.2f}s) {detail}", flush=True)

    exe = get_browser_exe()
    print(f"[E2E] Launching Chromium ({exe}) against {BASE_URL} ...", flush=True)

    with sync_playwright() as p:
        launch_kwargs = {"headless": True}
        if exe:
            launch_kwargs["executable_path"] = exe
        browser = p.chromium.launch(**launch_kwargs)
        context = browser.new_context(
            ignore_https_errors=True,
            viewport={"width": 1280, "height": 800},
            record_video_dir=VIDEO_DIR,
            record_video_size={"width": 1280, "height": 800},
        )
        page = context.new_page()
        page.set_default_timeout(15000)

        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
        page.on("pageerror", lambda err: page_errors.append(str(err)))

        # ---- E2E-01: Halaman Beranda Publik & Kebijakan Privasi UU PDP ----
        t0 = time.time()
        try:
            page.goto(f"{BASE_URL}/", wait_until="domcontentloaded")
            page.wait_for_selector("body", state="visible")
            page.wait_for_timeout(1400)
            body_text = page.locator("body").inner_text()
            if "SMKN 21" not in body_text and "Presensi" not in body_text:
                raise RuntimeError("Konten utama halaman beranda SMKN 21 tidak ditemukan")
            shot1 = os.path.join(SCREENSHOT_DIR, "01_home_page.png")
            page.screenshot(path=shot1, full_page=False)
            record("E2E-01", "Halaman Beranda Publik SMKN 21 Jakarta", "PASS", time.time() - t0, "Halaman tampil lengkap & responsif", "screenshots/01_home_page.png")
        except Exception as e:
            record("E2E-01", "Halaman Beranda Publik SMKN 21 Jakarta", "FAIL", time.time() - t0, str(e))

        # ---- E2E-02: Kebijakan Privasi Biometrik (UU PDP No. 27/2022) ----
        t0 = time.time()
        try:
            page.goto(f"{BASE_URL}/kebijakan-privasi", wait_until="domcontentloaded")
            page.wait_for_timeout(1200)
            body_text = page.locator("body").inner_text()
            if "Privasi" not in body_text and "PDP" not in body_text and "Biometrik" not in body_text:
                raise RuntimeError("Konten kebijakan privasi biometrik tidak ditemukan")
            shot_pdp = os.path.join(SCREENSHOT_DIR, "02_kebijakan_privasi_pdp.png")
            page.screenshot(path=shot_pdp, full_page=False)
            record("E2E-02", "Halaman Kebijakan Privasi Biometrik (UU PDP)", "PASS", time.time() - t0, "Dokumen kepatuhan privasi dapat diakses publik", "screenshots/02_kebijakan_privasi_pdp.png")
        except Exception as e:
            record("E2E-02", "Halaman Kebijakan Privasi Biometrik (UU PDP)", "FAIL", time.time() - t0, str(e))

        # ---- E2E-03: Login Negatif (Kredensial Salah -> Alert Error) ----
        t0 = time.time()
        try:
            page.goto(f"{BASE_URL}/login", wait_until="domcontentloaded")
            page.wait_for_selector("#username", state="visible")
            page.fill("#username", "20260001")
            page.fill("#password", "PasswordSalah999")
            page.click("button[type='submit']")
            alert = page.locator("[role='alert']")
            alert.wait_for(state="visible", timeout=10000)
            err_text = alert.inner_text()
            if len(err_text) <= 5:
                raise RuntimeError("Pesan alert error login terlalu pendek atau kosong")
            shot2 = os.path.join(SCREENSHOT_DIR, "03_login_invalid_error.png")
            page.screenshot(path=shot2, full_page=False)
            record("E2E-03", "Penolakan Login Kredensial Salah (Negative Test)", "PASS", time.time() - t0, f"Alert: {err_text[:70]}", "screenshots/03_login_invalid_error.png")
        except Exception as e:
            record("E2E-03", "Penolakan Login Kredensial Salah (Negative Test)", "FAIL", time.time() - t0, str(e))

        # ---- E2E-04: Login Siswa Valid -> Portal Siswa & Verifikasi Data ----
        t0 = time.time()
        try:
            page.fill("#username", "20260001")
            page.fill("#password", "SiswaPass!21")
            page.click("button[type='submit']")
            page.wait_for_url("**/portal-siswa**", timeout=12000)
            page.get_by_text("Budi Santoso").first.wait_for(state="visible", timeout=12000)
            page.wait_for_timeout(500)
            body_text = page.locator("body").inner_text()
            if "Budi Santoso" not in body_text or "XI PPLG 1" not in body_text:
                raise RuntimeError("Data identitas siswa pada portal tidak tampil sesuai harapan")
            shot3 = os.path.join(SCREENSHOT_DIR, "04_portal_siswa.png")
            page.screenshot(path=shot3, full_page=False)
            record("E2E-04", "Login Siswa Valid & Rendering Portal Siswa", "PASS", time.time() - t0, f"URL={page.url}", "screenshots/04_portal_siswa.png")
        except Exception as e:
            record("E2E-04", "Login Siswa Valid & Rendering Portal Siswa", "FAIL", time.time() - t0, str(e))

        # ---- E2E-05: Proteksi RBAC UI (Siswa Diblokir dari /portal-admin) ----
        t0 = time.time()
        try:
            page.goto(f"{BASE_URL}/portal-admin", wait_until="domcontentloaded")
            page.wait_for_timeout(1400)
            if "/portal-admin" in page.url:
                raise RuntimeError(f"RBAC gagal! Siswa berhasil membuka {page.url}")
            shot4 = os.path.join(SCREENSHOT_DIR, "05_rbac_siswa_blocked.png")
            page.screenshot(path=shot4, full_page=False)
            record("E2E-05", "Penegakan RBAC Frontend (Siswa Ditolak dari /portal-admin)", "PASS", time.time() - t0, f"Dialihkan aman ke {page.url}", "screenshots/05_rbac_siswa_blocked.png")
        except Exception as e:
            record("E2E-05", "Penegakan RBAC Frontend (Siswa Ditolak dari /portal-admin)", "FAIL", time.time() - t0, str(e))

        # ---- E2E-06: Login Guru Piket -> Portal Piket & Dashboard Monitoring ----
        t0 = time.time()
        try:
            clear_session(page)
            page.goto(f"{BASE_URL}/login", wait_until="domcontentloaded")
            page.wait_for_selector("#username", state="visible")
            page.get_by_role("tab", name="Guru Piket & Admin").click()
            page.fill("#username", "qa_piket")
            page.fill("#password", "PiketPassword!21")
            page.click("button[type='submit']")
            page.wait_for_url("**/portal-piket**", timeout=12000)
            page.wait_for_timeout(1500)
            shot5 = os.path.join(SCREENSHOT_DIR, "06_portal_piket.png")
            page.screenshot(path=shot5, full_page=False)

            # Lanjut ke Dashboard Monitoring Real-Time
            page.goto(f"{BASE_URL}/dashboard", wait_until="domcontentloaded")
            page.wait_for_timeout(1800)
            shot6 = os.path.join(SCREENSHOT_DIR, "07_dashboard_monitoring.png")
            page.screenshot(path=shot6, full_page=False)
            record("E2E-06", "Login Guru Piket -> Portal Piket & Dashboard Monitoring", "PASS", time.time() - t0, f"URL={page.url}", "screenshots/07_dashboard_monitoring.png")
        except Exception as e:
            record("E2E-06", "Login Guru Piket -> Portal Piket & Dashboard Monitoring", "FAIL", time.time() - t0, str(e))

        # ---- E2E-07: Login Administrator -> Portal Admin & Halaman 404 ----
        t0 = time.time()
        try:
            clear_session(page)
            page.goto(f"{BASE_URL}/login", wait_until="domcontentloaded")
            page.wait_for_selector("#username", state="visible")
            page.get_by_role("tab", name="Guru Piket & Admin").click()
            page.fill("#username", "qa_admin")
            page.fill("#password", "AdminPassword!21")
            page.click("button[type='submit']")
            page.wait_for_url("**/portal-admin**", timeout=12000)
            page.wait_for_timeout(1600)
            shot7 = os.path.join(SCREENSHOT_DIR, "08_portal_admin.png")
            page.screenshot(path=shot7, full_page=False)

            # Cek rute tidak dikenal (404 page handling)
            page.goto(f"{BASE_URL}/halaman-tidak-terdaftar-qa", wait_until="domcontentloaded")
            page.wait_for_timeout(1000)
            body_404 = page.locator("body").inner_text()
            if "404" not in body_404 and "tidak ditemukan" not in body_404.lower():
                raise RuntimeError("Halaman fallback 404 tidak tampil sesuai harapan")
            record("E2E-07", "Login Administrator -> Portal Admin & Penanganan Rute 404", "PASS", time.time() - t0, "Portal Admin & NotFound page valid", "screenshots/08_portal_admin.png")
        except Exception as e:
            record("E2E-07", "Login Administrator -> Portal Admin & Penanganan Rute 404", "FAIL", time.time() - t0, str(e))

        video_path = page.video.path() if page.video else None
        context.close()
        browser.close()

    # Rename recorded video to a clean deterministic filename
    final_video_rel = None
    if video_path and os.path.exists(video_path):
        target_video = os.path.join(VIDEO_DIR, "e2e_smkn21_system_test.webm")
        if os.path.exists(target_video):
            os.remove(target_video)
        shutil.move(video_path, target_video)
        final_video_rel = "videos/e2e_smkn21_system_test.webm"

    total_duration = round(time.time() - suite_start, 2)
    passed = sum(1 for r in results if r["status"] == "PASS")
    failed = sum(1 for r in results if r["status"] == "FAIL")

    summary = {
        "executed_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "base_url": BASE_URL,
        "total_scenarios": len(results),
        "passed": passed,
        "failed": failed,
        "pass_rate_pct": round((passed / len(results)) * 100, 1) if results else 0.0,
        "total_duration_s": total_duration,
        "video": final_video_rel,
        "page_errors": page_errors,
        "console_error_count": len(console_errors),
        "console_errors": console_errors,
        "results": results,
    }

    out_json = os.path.join(EVIDENCE_DIR, "05_e2e_playwright_results.json")
    with open(out_json, "w", encoding="utf-8") as fh:
        json.dump(summary, fh, indent=2, ensure_ascii=False)

    print(f"\n[E2E SUMMARY] {passed}/{len(results)} PASSED ({summary['pass_rate_pct']}%) in {total_duration}s | Video: {final_video_rel}", flush=True)
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(run_e2e_suite())
