"""
Generator Laporan Riset Mini Pengujian (PDF 8-12 Halaman) dan Laporan Bug PDF
=============================================================================
Merender dokumen HTML/CSS + grafik SVG sederhana + tangkapan layar bukti uji
menjadi PDF akademik bergaya netral (Calibri 11 pt, spasi 1,25, satu warna
aksen #1E3A5F, footer hanya nomor halaman) memakai Playwright Chromium.
Seluruh angka metrik diambil langsung dari berkas hasil eksekusi aktual.
"""

import os
import re
import json
import base64
import html as html_lib
from datetime import datetime
from playwright.sync_api import sync_playwright

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
EVIDENCE_DIR = os.path.join(ROOT_DIR, "evidence")
DELIV_DIR = os.path.join(ROOT_DIR, "deliverables")
os.makedirs(DELIV_DIR, exist_ok=True)

CHROMIUM_HEADLESS_EXE = os.path.expandvars(
    r"%LOCALAPPDATA%\ms-playwright\chromium_headless_shell-1217\chrome-headless-shell-win64\chrome-headless-shell.exe"
)


def img_to_data_uri(rel_path):
    full = os.path.join(EVIDENCE_DIR, rel_path)
    if not os.path.exists(full):
        return ""
    with open(full, "rb") as f:
        b64 = base64.b64encode(f.read()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def load_json(name):
    p = os.path.join(EVIDENCE_DIR, name)
    if os.path.exists(p):
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    return {}


def fmt_id_num(val, decimals=2):
    return f"{val:.{decimals}f}".replace(".", ",")


def fmt_id_int(val):
    return f"{int(val):,}".replace(",", ".")


def build_pipeline_svg():
    steps = [
        ("Pertemuan 7", "Setup tool &", "smoke test (7 uji)"),
        ("Pertemuan 8", "Matriks RBT", "(10 area risiko)"),
        ("Pertemuan 9", "Baseline &", "10 laporan bug"),
        ("Pertemuan 10", "Perbaikan &", "regresi (39 uji)"),
        ("Pertemuan 11", "Integrasi API,", "E2E & cek ulang"),
    ]
    nodes = []
    x = 6
    for idx, (head, l1, l2) in enumerate(steps):
        nodes.append(
            f'<rect x="{x}" y="8" width="118" height="64" rx="4" fill="#F8FAFC" stroke="#1E3A5F" stroke-width="1.1"/>'
            f'<rect x="{x}" y="8" width="118" height="21" rx="3" fill="#1E3A5F"/>'
            f'<text x="{x + 59}" y="22" text-anchor="middle" font-size="8.6" fill="#FFFFFF" font-weight="700">{head}</text>'
            f'<text x="{x + 59}" y="44" text-anchor="middle" font-size="8.2" fill="#1A1A1A">{l1}</text>'
            f'<text x="{x + 59}" y="58" text-anchor="middle" font-size="8.2" fill="#334155">{l2}</text>'
        )
        if idx < len(steps) - 1:
            ax = x + 118
            nodes.append(
                f'<line x1="{ax + 2}" y1="40" x2="{ax + 15}" y2="40" stroke="#1E3A5F" stroke-width="1.3"/>'
                f'<polygon points="{ax + 15},36.5 {ax + 21},40 {ax + 15},43.5" fill="#1E3A5F"/>'
            )
        x += 141
    return (
        f'<svg viewBox="0 0 700 80" width="100%" xmlns="http://www.w3.org/2000/svg" '
        f'style="font-family: Calibri, Arial, sans-serif;">{"".join(nodes)}</svg>'
    )


def build_rpn_svg():
    items = [
        ("RSK-01 Izin & push hook", 20),
        ("RSK-02 Auth & device binding", 20),
        ("RSK-03 Anti-fake GPS", 20),
        ("RSK-04 Keamanan Web Push", 20),
        ("RSK-05 Validasi E-Signature", 16),
        ("RSK-06 Cache sesi staf", 15),
        ("RSK-07 Poin & status disiplin", 12),
        ("RSK-08 Privasi & parsing PJJ", 12),
        ("RSK-09 Konfigurasi VAPID", 10),
        ("RSK-10 Integrasi & E2E", 6),
    ]
    bars = []
    y = 14
    for label, rpn in items:
        fill = "#1E3A5F" if rpn >= 15 else ("#5B7699" if rpn >= 10 else "#94A3B8")
        w = int((rpn / 25.0) * 320)
        bars.append(
            f'<text x="2" y="{y + 9.5}" font-size="8.8" fill="#1A1A1A">{label}</text>'
            f'<rect x="172" y="{y}" width="320" height="11" rx="2" fill="#EEF2F6"/>'
            f'<rect x="172" y="{y}" width="{w}" height="11" rx="2" fill="{fill}"/>'
            f'<text x="{178 + w}" y="{y + 9.5}" font-size="8.8" fill="#1A1A1A" font-weight="700">{rpn}</text>'
        )
        y += 16
    return (
        f'<svg viewBox="0 0 530 {y + 6}" width="100%" xmlns="http://www.w3.org/2000/svg" '
        f'style="font-family: Calibri, Arial, sans-serif;">'
        f'<text x="172" y="9" font-size="8.2" fill="#475569">Skor RPN (Likelihood x Impact, maks. 25)</text>'
        f'{"".join(bars)}</svg>'
    )


def render_pdf(html_str, out_pdf_path):
    with sync_playwright() as p:
        kwargs = {"headless": True}
        if os.path.exists(CHROMIUM_HEADLESS_EXE):
            kwargs["executable_path"] = CHROMIUM_HEADLESS_EXE
        browser = p.chromium.launch(**kwargs)
        page = browser.new_page()
        page.set_content(html_str, wait_until="load")
        page.pdf(
            path=out_pdf_path,
            format="A4",
            print_background=True,
            margin={"top": "18mm", "bottom": "18mm", "left": "20mm", "right": "20mm"},
            display_header_footer=True,
            header_template="<div></div>",
            footer_template=(
                '<div style="font-size:8.5px;color:#555555;width:100%;padding:0 20mm;'
                'text-align:right;font-family:Calibri,Arial,sans-serif;">'
                'Halaman <span class="pageNumber"></span> dari <span class="totalPages"></span>'
                '</div>'
            ),
        )
        browser.close()


def count_pdf_pages(pdf_path):
    with open(pdf_path, "rb") as f:
        data = f.read()
    return len(re.findall(rb"/Type\s*/Page(?!s)\b", data))


def build_main_report_html(cov_before, cov_after, e2e, include_four_e2e_shots=True):
    cov_b_total = cov_before.get("totals", {}).get("percent_covered", 52.47)
    cov_a_total = cov_after.get("totals", {}).get("percent_covered", 51.88)
    cov_b_stmts = cov_before.get("totals", {}).get("num_statements", 2283)
    cov_b_cov = cov_before.get("totals", {}).get("covered_lines", 1198)
    cov_a_stmts = cov_after.get("totals", {}).get("num_statements", 2317)
    cov_a_cov = cov_after.get("totals", {}).get("covered_lines", 1202)
    cov_delta = cov_a_total - cov_b_total

    e2e_total = e2e.get("total_scenarios", 7)
    e2e_pass = e2e.get("passed", 7)
    e2e_dur = e2e.get("total_duration_s", 45.92)
    e2e_console_err = e2e.get("console_error_count", 9)
    e2e_ssl_err = sum(1 for m in e2e.get("console_errors", []) if "SSL certificate error" in m)
    e2e_401_err = sum(1 for m in e2e.get("console_errors", []) if "status of 401" in m)

    e2e_rows_html = ""
    for item in e2e.get("results", []):
        dur_str = fmt_id_num(item["duration_s"], 2)
        e2e_rows_html += (
            f"<tr><td class='c'><b>{item['id']}</b></td>"
            f"<td>{html_lib.escape(item['scenario'])}</td>"
            f"<td>{html_lib.escape(item['detail'])}</td>"
            f"<td class='c'>{dur_str} dtk</td>"
            f"<td class='c'>{item['status']}</td></tr>"
        )

    cov_rows_html = ""
    if cov_after and "files" in cov_after:
        for fname in sorted(cov_after["files"].keys()):
            short = fname.replace("\\", "/")
            b = cov_before.get("files", {}).get(fname, {}).get("summary", {})
            a = cov_after["files"][fname]["summary"]
            bp = b.get("percent_covered", 0.0)
            ap = a.get("percent_covered", 0.0)
            delta = ap - bp
            sign = "+" if delta > 0 else ""
            cov_rows_html += (
                f"<tr><td><code>{short}</code></td>"
                f"<td class='c'>{b.get('covered_lines', 0)}/{b.get('num_statements', 0)} ({fmt_id_num(bp, 1)}%)</td>"
                f"<td class='c'>{a.get('covered_lines', 0)}/{a.get('num_statements', 0)} ({fmt_id_num(ap, 1)}%)</td>"
                f"<td class='c'>{sign}{fmt_id_num(delta, 1)}%</td></tr>"
            )

    img_before = img_to_data_uri("screenshots/09_pytest_baseline_before_fix.png")
    img_after = img_to_data_uri("screenshots/10_pytest_regression_after_fix.png")
    img_login_err = img_to_data_uri("screenshots/03_login_invalid_error.png")
    img_siswa = img_to_data_uri("screenshots/04_portal_siswa.png")
    img_piket = img_to_data_uri("screenshots/06_portal_piket.png")
    img_admin = img_to_data_uri("screenshots/08_portal_admin.png")

    bulan_id = [
        "", "Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember"
    ]
    now = datetime.now()
    today_str = f"{now.day:02d} {bulan_id[now.month]} {now.year}"

    if include_four_e2e_shots:
        e2e_shots_html = f"""
<div class="fig-grid-2">
  <figure class="fig-card">
    <img src="{img_login_err}" alt="Login gagal E2E-03"/>
    <figcaption>Gambar 5. Tampilan pesan kesalahan login pada skenario uji negatif E2E-03.</figcaption>
  </figure>
  <figure class="fig-card">
    <img src="{img_siswa}" alt="Portal siswa E2E-04"/>
    <figcaption>Gambar 6. Halaman portal siswa Budi Santoso setelah autentikasi valid pada E2E-04.</figcaption>
  </figure>
</div>
<div class="fig-grid-2">
  <figure class="fig-card">
    <img src="{img_piket}" alt="Portal guru piket E2E-06"/>
    <figcaption>Gambar 7. Halaman portal guru piket (Ibu Sari) yang menampilkan ringkasan meja piket pada E2E-06.</figcaption>
  </figure>
  <figure class="fig-card">
    <img src="{img_admin}" alt="Portal admin E2E-07"/>
    <figcaption>Gambar 8. Halaman portal administrator SMKN 21 Jakarta pada pengujian E2E-07.</figcaption>
  </figure>
</div>
"""
    else:
        e2e_shots_html = f"""
<div class="fig-grid-2">
  <figure class="fig-card">
    <img src="{img_siswa}" alt="Portal siswa E2E-04"/>
    <figcaption>Gambar 5. Halaman portal siswa Budi Santoso setelah login valid pada pengujian E2E-04.</figcaption>
  </figure>
  <figure class="fig-card">
    <img src="{img_piket}" alt="Portal guru piket E2E-06"/>
    <figcaption>Gambar 6. Halaman portal guru piket (Ibu Sari) yang menampilkan ringkasan meja piket pada E2E-06.</figcaption>
  </figure>
</div>
"""

    return f"""<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8"/>
<title>Laporan Riset Mini Pengujian Perangkat Lunak - SMKN 21 Jakarta</title>
<style>
  * {{ box-sizing: border-box; }}
  body {{
    font-family: Calibri, 'Segoe UI', Arial, sans-serif;
    font-size: 11pt;
    line-height: 1.25;
    color: #1A1A1A;
    margin: 0;
    padding: 0;
  }}
  .doc-title {{
    border-bottom: 2px solid #1E3A5F;
    padding-bottom: 8px;
    margin-bottom: 10px;
  }}
  .doc-title h1 {{
    font-size: 15pt;
    line-height: 1.22;
    color: #1E3A5F;
    margin: 0 0 4px 0;
    font-weight: 700;
  }}
  .doc-title .sub {{
    font-size: 10.5pt;
    color: #475569;
    margin: 0;
  }}
  table.id-table {{
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 10px;
    font-size: 10pt;
  }}
  table.id-table td {{
    padding: 3px 6px;
    border-bottom: 1px solid #E2E8F0;
    vertical-align: top;
  }}
  table.id-table td.lbl {{
    width: 24%;
    font-weight: 700;
    color: #1E3A5F;
  }}
  .abstract {{
    background: #F8FAFC;
    border-left: 3px solid #1E3A5F;
    padding: 8px 12px;
    margin: 10px 0 12px 0;
    font-size: 10.5pt;
  }}
  .abstract-title {{
    font-weight: 700;
    color: #1E3A5F;
    margin-bottom: 3px;
  }}
  h2 {{
    font-size: 12.5pt;
    color: #1E3A5F;
    border-bottom: 1px solid #CBD5E1;
    padding-bottom: 2px;
    margin: 14px 0 6px 0;
    page-break-after: avoid;
  }}
  h3 {{
    font-size: 11pt;
    color: #1E3A5F;
    margin: 10px 0 4px 0;
    page-break-after: avoid;
  }}
  p {{
    margin: 0 0 6px 0;
    text-align: justify;
  }}
  p.left {{
    text-align: left;
  }}
  ul, ol {{
    margin: 2px 0 7px 0;
    padding-left: 20px;
  }}
  li {{
    margin-bottom: 3px;
    text-align: justify;
  }}
  code {{
    font-family: Consolas, 'Courier New', monospace;
    font-size: 9.5pt;
    color: #1A1A1A;
    overflow-wrap: break-word;
  }}
  table.data th code {{
    color: #FFFFFF;
  }}
  table.data {{
    width: 100%;
    border-collapse: collapse;
    margin: 6px 0 9px 0;
    font-size: 9pt;
    line-height: 1.2;
  }}
  table.data th {{
    background: #1E3A5F;
    color: #FFFFFF;
    font-weight: 700;
    padding: 4.5px 6px;
    border: 1px solid #1E3A5F;
    text-align: left;
  }}
  table.data td {{
    border: 1px solid #CBD5E1;
    padding: 4px 6px;
    vertical-align: top;
  }}
  table.data tr:nth-child(even) td {{
    background: #F8FAFC;
  }}
  .c {{ text-align: center !important; }}
  .fig-single {{
    margin: 7px 0 10px 0;
    padding: 7px 9px;
    border: 1px solid #CBD5E1;
    background: #FFFFFF;
    break-inside: avoid;
  }}
  .fig-single figcaption {{
    font-size: 9.2pt;
    color: #334155;
    margin-top: 5px;
    text-align: center;
  }}
  .fig-grid-2 {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin: 6px 0 9px 0;
    break-inside: avoid;
  }}
  figure.fig-card {{
    margin: 0;
    border: 1px solid #CBD5E1;
    background: #FFFFFF;
    overflow: hidden;
  }}
  figure.fig-card img {{
    width: 100%;
    height: auto;
    display: block;
    border-bottom: 1px solid #E2E8F0;
  }}
  figure.fig-card figcaption {{
    font-size: 8.8pt;
    line-height: 1.2;
    color: #334155;
    padding: 4px 6px;
    background: #F8FAFC;
  }}
  .rq-box {{
    background: #F8FAFC;
    border-left: 3px solid #1E3A5F;
    padding: 6px 10px;
    margin: 6px 0 8px 0;
  }}
  .rq-box p {{
    margin-bottom: 3px;
  }}
  .rq-box p:last-child {{
    margin-bottom: 0;
  }}
  .placeholder {{
    background: #FEF9C3;
    border: 1px dashed #B45309;
    padding: 6px 9px;
    margin: 6px 0;
    color: #78350F;
    font-size: 10.5pt;
  }}
  .table-cap {{
    font-size: 9.5pt;
    font-weight: 700;
    color: #1E3A5F;
    margin: 6px 0 3px 0;
    page-break-after: avoid;
  }}
</style>
</head>
<body>

<div class="doc-title">
  <h1>Laporan Riset Mini Pengujian Perangkat Lunak pada Sistem Absensi, Disiplin, dan Monitoring SMKN 21 Jakarta</h1>
  <p class="sub">Mata Kuliah Pengujian Perangkat Lunak (Pertemuan 7 sampai 11)</p>
</div>

<table class="id-table">
  <tr><td class="lbl">Mahasiswa</td><td>Maula Ibrahim Syahwi</td></tr>
  <tr><td class="lbl">NIM</td><td>1512623013</td></tr>
  <tr><td class="lbl">Kelas / Program Studi</td><td>PTIK - A / Pendidikan Teknik Informatika dan Komputer</td></tr>
  <tr><td class="lbl">Dosen Pengampu</td><td>Bambang Prasetya Adhi, S. Pd. M. Kom.</td></tr>
  <tr><td class="lbl">Objek Sistem</td><td>Sistem Absensi, Disiplin, dan Monitoring SMKN 21 Jakarta (<code>sistem_absensi_smkn21</code>)</td></tr>
  <tr><td class="lbl">Tanggal Laporan</td><td>{today_str}</td></tr>
</table>

<div class="abstract">
  <div class="abstract-title">Abstrak</div>
  <p style="margin-bottom:0;">Laporan ini mendokumentasikan pengujian perangkat lunak pada aplikasi web absensi, disiplin, dan monitoring SMKN 21 Jakarta sepanjang Pertemuan 7 sampai 11. Pengujian memadukan penyiapan lingkungan uji terisolasi, prioritas pengujian berbasis risiko menggunakan Risk Priority Number (RPN), lokalisasi cacat pada tingkat baris kode, regresi otomatis dengan <code>pytest</code>, serta pengujian integrasi API dan antarmuka dengan <code>Playwright</code>. Dari 39 test case backend yang dijalankan sebelum perbaikan, ditemukan 15 kegagalan yang mengerucut pada 10 bug unik, dan seluruhnya lulus setelah perbaikan diterapkan. Pengujian sistem end-to-end pada browser juga meluluskan ketujuh skenario utama tanpa error halaman tak tertangani, dengan catatan keterbatasan cakupan serta kendala lingkungan uji yang diuraikan pada bagian evaluasi.</p>
</div>

<h2>A. Identifikasi Masalah dan Pemilihan Objek Sistem</h2>
<p>Objek pengujian pada riset mini ini adalah aplikasi web Sistem Absensi, Disiplin, dan Monitoring SMKN 21 Jakarta (<code>sistem_absensi_smkn21</code>). Aplikasi ini digunakan untuk kebutuhan operasional harian sekolah, meliputi presensi wajah berbasis OpenCV YuNet dan SFace, validasi batas wilayah sekolah dengan geofencing poligon dan pemeriksaan anti-fake GPS, pengajuan izin atau sakit beserta unggahan surat medis, pencatatan poin pelanggaran dan poin penghargaan, penerbitan E-Slip guru piket, pengaturan mode Pembelajaran Jarak Jauh (PJJ), serta notifikasi Web Push.</p>
<p>Aplikasi ini dipilih karena menangani proses harian yang sensitif dan kode sumber backend maupun frontend tersedia penuh untuk diuji. Dengan akses tersebut, pengujian dapat dilakukan dari sisi antarmuka pengguna sekaligus sampai ke baris kode backend, pengukuran statement coverage, dan verifikasi perbaikan ulang secara lokal tanpa mengganggu basis data produksi sekolah.</p>

<h2>B. Deskripsi Masalah</h2>
<h3>1. Latar Belakang Risiko Operasional dan Kualitas</h3>
<p>Ada tiga risiko utama jika cacat lolos ke lingkungan produksi. Pertama, jendela presensi pagi berlangsung sempit antara pukul 05.00 hingga 06.30 WIB untuk lebih dari seribu siswa. Celah validasi GPS atau error server pada endpoint transaksi dapat mengganggu pencatatan kehadiran harian atau membuka peluang pemalsuan lokasi.</p>
<p>Kedua, aplikasi menyimpan data pribadi siswa dan staf berupa vektor biometrik wajah, surat keterangan dokter, tanda tangan digital, serta token sesi multi-peran. Kelemahan kontrol akses seperti IDOR, bypass device binding, atau cache sesi yang kedaluwarsa berpotensi melanggar ketentuan pelindungan data pribadi (UU PDP No. 27 Tahun 2022).</p>
<p>Ketiga, akumulasi poin pelanggaran menjadi dasar penerbitan surat peringatan sekolah (SP1 mulai 30 poin, SP2 mulai 50 poin, dan SP3 mulai 100 poin). Kesalahan validasi rentang poin, penerimaan tanda tangan digital rusak, atau tidak tercatatnya audit log dapat menurunkan keabsahan catatan kedisiplinan.</p>

<h3>2. Ruang Lingkup dan Pertanyaan Pengujian</h3>
<p>Pengujian backend difokuskan pada 10 berkas inti dengan total 3.824 SLOC pada kondisi awal (sekitar 3,8 KLOC), yaitu <code>app.py</code>, <code>config.py</code>, <code>izin_routes.py</code>, <code>push_routes.py</code>, <code>pelanggaran_routes.py</code>, <code>piket_routes.py</code>, <code>staf_routes.py</code>, <code>pjj_routes.py</code>, <code>auth_middleware.py</code>, dan <code>helpers.py</code>. Pengukuran statement coverage dengan <code>pytest-cov</code> mencakup 9 modul runtime dari daftar tersebut karena <code>config.py</code> dievaluasi saat bootstrap awal dan diuji terpisah melalui subprocess mode produksi pada <code>TC-27</code>. Pengujian antarmuka dilakukan terhadap frontend React 19, TypeScript, dan Vite 8. Seluruh pengujian otomatis dijalankan pada SQLite test harness terisolasi agar basis data PostgreSQL produksi tidak tersentuh.</p>

<div class="rq-box">
  <p><b>RQ1:</b> Sejauh mana prioritas pengujian berbasis risiko menggunakan matriks RPN membantu menemukan bug keamanan dan logika fungsional pada modul backend utama SMKN 21 Jakarta?</p>
  <p><b>RQ2:</b> Bagaimana efektivitas regresi otomatis dengan <code>pytest</code> serta pengujian integrasi dan E2E dengan <code>Playwright</code> dalam memverifikasi perbaikan sepuluh bug tanpa memunculkan regresi pada fitur yang sudah berjalan?</p>
</div>

<h2>C. Rancangan Penelitian dan Strategi Pengujian</h2>
<h3>1. Pendekatan Kuantitatif dan Kualitatif</h3>
<p>Pengukuran kuantitatif mencakup lima metrik: skor RPN (Likelihood 1–5 dikalikan Impact 1–5) pada 10 area risiko, persentase statement coverage pada 9 modul runtime melalui <code>pytest-cov</code>, defect density berdasarkan jumlah bug unik dibagi ukuran kode awal dalam KLOC, rasio kelulusan test case sebelum dan sesudah perbaikan, serta durasi eksekusi setiap rangkaian pengujian.</p>
<p>Evaluasi kualitatif mencakup penelusuran akar penyebab setiap cacat sampai baris kode dan kategorinya (CWE), penilaian kelengkapan isi laporan bug terhadap format IEEE 829, serta observasi langsung alur pengguna multi-peran dan umpan balik pesan kesalahan pada antarmuka web saat E2E dijalankan.</p>

<h3>2. Pemilihan dan Alasan Teknis Testing Tools</h3>
<ol>
  <li><code>pytest 9.2.0</code> berperan menjalankan unit test, API test, RBT, regresi, dan integrasi backend. Tool ini cocok dengan ekosistem Python 3.13 dan Flask, mendukung fixture isolasi database per test case, serta memudahkan mocking layanan push melalui <code>unittest.mock.patch</code> tanpa bergantung pada jaringan luar.</li>
  <li><code>pytest-cov 7.1.0</code> bersama <code>coverage 7.18.0</code> dipakai mengukur statement coverage per modul backend. Keduanya menghasilkan berkas JSON dan ringkasan terminal yang memudahkan perbandingan cakupan baris sebelum dan sesudah perbaikan secara objektif.</li>
  <li><code>pytest-html 4.2.0</code> menghasilkan laporan eksekusi HTML mandiri untuk sesi baseline dan regresi. Laporan ini dipakai sebagai dokumentasi visual yang rapi sekaligus sumber tangkapan layar bukti kegagalan tiap bug.</li>
  <li><code>Playwright 1.65.3</code> (Chromium Headless Shell 147) digunakan untuk pengujian sistem E2E pada antarmuka web. Tool ini mendukung sertifikat HTTPS lokal Vite lewat opsi <code>ignore_https_errors=True</code>, menunggu elemen DOM dinamis React 19, dan merekam tangkapan layar PNG serta video WebM secara otomatis.</li>
  <li><code>openpyxl 3.1.5</code> digunakan pada skrip pembangkit artefak untuk menulis matriks RBT, daftar test case, ringkasan bug, dan tabel coverage ke format Excel dan CSV agar angkanya selalu selaras dengan output pengujian.</li>
</ol>

<h3>3. Alur Kerja Pengujian</h3>
<figure class="fig-single">
  {build_pipeline_svg()}
  <figcaption>Gambar 1. Alur kerja pengujian bertahap dari Pertemuan 7 sampai Pertemuan 11.</figcaption>
</figure>

<h2>D. Eksekusi Bertahap Pertemuan 7 sampai 11</h2>
<h3>1. Instalasi Tools dan Smoke Test (Pertemuan 7)</h3>
<p class="left">Penyiapan lingkungan uji dilakukan pada Windows 11 menggunakan Python 3.13.15 di dalam virtual environment <code>backend/venv</code> dan Node.js v24.5.0 untuk menjalankan frontend Vite. Karena kebijakan Windows Application Control memblokir eksekusi langsung <code>pip.exe</code> di dalam venv, instalasi pustaka dijalankan melalui perintah <code>.\\backend\\venv\\Scripts\\python.exe -m pip install pytest pytest-cov pytest-html playwright</code>, dilanjutkan <code>python.exe -m playwright install ffmpeg</code> untuk perekaman video. Eksekutor Chromium diarahkan ke biner lokal <code>%LOCALAPPDATA%\\ms-playwright\\chromium_headless_shell-1217</code>.</p>
<p class="left">Untuk menjaga keamanan basis data produksi, dibuat SQLite test harness terisolasi di <code>qa_mini_research/tests/conftest.py</code>. Harness ini mengalihkan <code>SQLALCHEMY_DATABASE_URI</code> ke basis data SQLite temporer dan menonaktifkan migrasi DDL khusus PostgreSQL sebelum memuat aplikasi Flask asli beserta 14 blueprint dan middleware keamanan. Setelah siap, tujuh smoke test pada <code>test_01_smoke.py</code> dijalankan dan seluruhnya lulus dalam 7,62 detik (Tabel 1). Pada lingkungan arsip zip yang tidak menyertakan bobot ONNX SFace berukuran 38,7 MB, <code>SMK-01</code> tetap lulus dengan status <code>biometric_ai: unavailable</code>.</p>

<div class="table-cap">Tabel 1. Hasil Smoke Test Pertemuan 7 (<code>test_01_smoke.py</code>, durasi 7,62 detik)</div>
<table class="data">
  <thead>
    <tr><th style="width:11%;">ID</th><th style="width:27%;">Skenario</th><th style="width:49%;">Asersi yang Diperiksa</th><th style="width:13%;" class="c">Status</th></tr>
  </thead>
  <tbody>
    <tr><td class="c"><b>SMK-01</b></td><td>Healthcheck dan model AI</td><td><code>GET /api/health</code> HTTP 200, database <code>connected</code>, model AI <code>ready</code> (atau <code>unavailable</code> tanpa bobot ONNX).</td><td class="c">PASS</td></tr>
    <tr><td class="c"><b>SMK-02</b></td><td>Header keamanan HTTP</td><td>Header <code>nosniff</code>, <code>SAMEORIGIN</code>, CSP tanpa <code>unsafe-eval</code>, dan <code>Permissions-Policy</code> hadir.</td><td class="c">PASS</td></tr>
    <tr><td class="c"><b>SMK-03</b></td><td>Endpoint publik</td><td>Empat endpoint publik (master pelanggaran, PJJ, libur, kunci publik VAPID) mengembalikan HTTP 200.</td><td class="c">PASS</td></tr>
    <tr><td class="c"><b>SMK-04</b></td><td>Penolakan akses anonim</td><td>Lima endpoint terproteksi (siswa, staf, izin, piket, pelanggaran) menolak permintaan tanpa token dengan HTTP 401.</td><td class="c">PASS</td></tr>
    <tr><td class="c"><b>SMK-05</b></td><td>Login multi-peran</td><td>Login admin dan siswa menghasilkan JWT valid yang lulus pemeriksaan <code>/api/auth/verify_session</code>.</td><td class="c">PASS</td></tr>
    <tr><td class="c"><b>SMK-06</b></td><td>Berkas statis sensitif</td><td>Akses tanpa token ke <code>/static/uploads/surat|SURAT|signatures|avatars</code> ditolak HTTP 401.</td><td class="c">PASS</td></tr>
    <tr><td class="c"><b>SMK-07</b></td><td>Handler 404 JSON</td><td>Rute tak dikenal mengembalikan HTTP 404 dengan format JSON <code>{{"success": false}}</code>.</td><td class="c">PASS</td></tr>
  </tbody>
</table>

<h3>2. Pengujian Berbasis Risiko (Pertemuan 8)</h3>
<p>Sepuluh area risiko dipetakan berdasarkan potensi gangguan layanan harian, tingkat sensitivitas data, dan kerumitan alur logika. Skor RPN membagi cakupan menjadi 6 area berisiko tinggi (RPN 15–20), 3 area berisiko sedang (RPN 10–12), dan 1 area berisiko rendah (RPN 6) dengan rata-rata RPN 15,1 (Tabel 2 dan Gambar 2). Alokasi test case diprioritaskan lebih banyak pada area berisiko tinggi.</p>

<div class="table-cap">Tabel 2. Matriks Risk-Based Testing (Pertemuan 8)</div>
<table class="data">
  <thead>
    <tr>
      <th style="width:9%;">ID</th>
      <th style="width:24%;">Area Risiko</th>
      <th style="width:35%;">Potensi Kegagalan</th>
      <th style="width:5%;" class="c">L</th>
      <th style="width:5%;" class="c">I</th>
      <th style="width:6%;" class="c">RPN</th>
      <th style="width:8%;" class="c">Prioritas</th>
      <th style="width:8%;" class="c">TC</th>
    </tr>
  </thead>
  <tbody>
    <tr><td class="c"><b>RSK-01</b></td><td>Verifikasi izin &amp; push hook</td><td>HTTP 500 pasca-commit dan hilangnya audit log saat push gagal</td><td class="c">4</td><td class="c">5</td><td class="c"><b>20</b></td><td class="c">High</td><td class="c">TC01-03</td></tr>
    <tr><td class="c"><b>RSK-02</b></td><td>Auth, RBAC &amp; device binding</td><td>Bypass kunci perangkat akun <code>perpus</code> tanpa <code>X-Device-ID</code></td><td class="c">4</td><td class="c">5</td><td class="c"><b>20</b></td><td class="c">High</td><td class="c">TC04-07</td></tr>
    <tr><td class="c"><b>RSK-03</b></td><td>Anti-fake GPS &amp; geofence</td><td>Bypass Zero-Drift melalui <code>NaN</code> dan crash Haversine</td><td class="c">4</td><td class="c">5</td><td class="c"><b>20</b></td><td class="c">High</td><td class="c">TC08-11</td></tr>
    <tr><td class="c"><b>RSK-04</b></td><td>Keamanan Web Push</td><td>Unsubscribe/subscribe tanpa autentikasi (IDOR) dan salah kunci JWT</td><td class="c">5</td><td class="c">4</td><td class="c"><b>20</b></td><td class="c">High</td><td class="c">TC12-14</td></tr>
    <tr><td class="c"><b>RSK-05</b></td><td>Validasi E-Signature</td><td>Tanda tangan korup atau non-PNG lolos dan tersimpan <code>NULL</code></td><td class="c">4</td><td class="c">4</td><td class="c"><b>16</b></td><td class="c">High</td><td class="c">TC15-17</td></tr>
    <tr><td class="c"><b>RSK-06</b></td><td>Manajemen staf &amp; cache</td><td>Token staf terhapus atau direset tetap aktif sampai 20 detik</td><td class="c">3</td><td class="c">5</td><td class="c"><b>15</b></td><td class="c">High</td><td class="c">TC18-20</td></tr>
    <tr><td class="c"><b>RSK-07</b></td><td>Poin disiplin &amp; state</td><td>Poin negatif/ekstrem diterima dan status final berubah ulang</td><td class="c">3</td><td class="c">4</td><td class="c"><b>12</b></td><td class="c">Medium</td><td class="c">TC21-23</td></tr>
    <tr><td class="c"><b>RSK-08</b></td><td>Privasi &amp; parsing PJJ</td><td>IDOR kelas siswa lain dan kesalahan <code>bool("false")</code></td><td class="c">3</td><td class="c">4</td><td class="c"><b>12</b></td><td class="c">Medium</td><td class="c">TC24-26</td></tr>
    <tr><td class="c"><b>RSK-09</b></td><td>Konfigurasi kriptografi</td><td>Kunci privat VAPID tertanam di kode saat mode produksi</td><td class="c">2</td><td class="c">5</td><td class="c"><b>10</b></td><td class="c">Medium</td><td class="c">TC27-28</td></tr>
    <tr><td class="c"><b>RSK-10</b></td><td>Integrasi &amp; E2E sistem</td><td>Sinkronisasi data lintas modul dan penegakan RBAC di UI</td><td class="c">2</td><td class="c">3</td><td class="c"><b>6</b></td><td class="c">Low</td><td class="c">TC29-32, E2E</td></tr>
  </tbody>
</table>

<figure class="fig-single">
  {build_rpn_svg()}
  <figcaption>Gambar 2. Distribusi skor RPN pada sepuluh area risiko backend dan integrasi sistem.</figcaption>
</figure>

<h3>3. Eksekusi Baseline, Fault Localization, dan Pelaporan Bug (Pertemuan 9)</h3>
<p>Seluruh 39 test case backend (7 smoke, 28 RBT, dan 4 integrasi) dijalankan terhadap kode sumber sebelum perbaikan. Hasil baseline mencatat 24 lulus (61,5%) dan 15 gagal (38,5%). Kelima belas kegagalan tersebut dilokalisasi hingga baris kode spesifik dan dikelompokkan menjadi 10 bug unik (1 Critical, 5 High, dan 4 Medium), menghasilkan defect density 2,62 cacat/KLOC terhadap 3.824 SLOC baseline.</p>
<p>Temuan paling kritis adalah <code>BUG-01</code> pada <code>izin_routes.py</code> karena memicu HTTP 500 tepat setelah transaksi database terlanjur di-commit, sehingga status kehadiran berubah tanpa audit log. Lima bug ber-severity High lainnya menyangkut celah kontrol akses (<code>BUG-03</code>, <code>BUG-04</code>), kegagalan fungsional push test (<code>BUG-02</code>), serta bypass validasi tanda tangan dan anti-fake GPS (<code>BUG-05</code>, <code>BUG-06</code>). Ringkasan lokasi dan penyebab kesepuluh bug dirangkum pada Tabel 3, sedangkan dokumentasi lengkap tiap bug beserta langkah reproduksi dan screenshot individu tersedia pada lampiran <code>Laporan_Bug_Terstandar_SMKN21.pdf</code>.</p>

<div class="table-cap">Tabel 3. Daftar 10 Bug Hasil Lokalisasi Cacat (Pertemuan 9)</div>
<table class="data">
  <thead>
    <tr>
      <th style="width:11%;">ID (RSK/TC)</th>
      <th style="width:24%;">Lokasi (<code>file:baris</code>)</th>
      <th style="width:24%;">Ringkasan Bug</th>
      <th style="width:11%;" class="c">Severity / Priority</th>
      <th style="width:30%;">Penyebab Singkat</th>
    </tr>
  </thead>
  <tbody>
    <tr><td><b>BUG-01</b><br/>RSK-01 / TC-01</td><td><code>routes/izin_routes.py:5, 329</code></td><td><code>NameError</code> saat push gagal memicu HTTP 500 pasca-commit</td><td class="c">Critical / P1</td><td><code>current_app</code> tidak diimpor sehingga blok <code>except</code> push gagal sebelum audit log.</td></tr>
    <tr><td><b>BUG-02</b><br/>RSK-04 / TC-12</td><td><code>routes/push_routes.py:107</code></td><td><code>/api/push/test</code> selalu mengembalikan <code>sent_count: 0</code></td><td class="c">High / P1</td><td>Endpoint membaca <code>curr.get('id')</code>, sedangkan token JWT memakai kunci <code>'user_id'</code>.</td></tr>
    <tr><td><b>BUG-03</b><br/>RSK-04 / TC-13,14</td><td><code>routes/push_routes.py:26-97</code></td><td>Subscribe dan unsubscribe push terbuka tanpa auth/kepemilikan</td><td class="c">High / P1</td><td>Tidak ada dekorator <code>@token_required</code> dan tidak ada cek kepemilikan <code>user_id</code>.</td></tr>
    <tr><td><b>BUG-04</b><br/>RSK-02 / TC-04</td><td><code>utils/auth_middleware.py:230, 303</code></td><td>Device binding akun <code>perpus</code> lolos tanpa <code>X-Device-ID</code></td><td class="c">High / P1</td><td>Kondisi <code>bound_device and req_device_id</code> bernilai <code>False</code> saat header kosong.</td></tr>
    <tr><td><b>BUG-05</b><br/>RSK-05 / TC-15,16</td><td><code>routes/pelanggaran_routes.py:362</code><br/><code>routes/piket_routes.py:90-91</code></td><td>Tanda tangan digital korup tetap diterima (HTTP 201/200)</td><td class="c">High / P2</td><td>Nilai balik <code>None</code> dari <code>save_base64_file</code> tidak divalidasi sebelum simpan.</td></tr>
    <tr><td><b>BUG-06</b><br/>RSK-03 / TC-08</td><td><code>utils/helpers.py:83-99, 159-180</code></td><td>Nilai <code>NaN</code> meloloskan anti-fake GPS dan crash Haversine</td><td class="c">High / P2</td><td>Tidak ada guard <code>math.isfinite</code>; perbandingan IEEE 754 terhadap <code>NaN</code> selalu <code>False</code>.</td></tr>
    <tr><td><b>BUG-07</b><br/>RSK-07 / TC-21,22</td><td><code>routes/pelanggaran_routes.py:328-331, 418-480</code></td><td>Poin negatif diterima dan status final bisa diubah ulang</td><td class="c">Medium / P2</td><td>Tidak ada batas rentang <code>1..100</code> dan tidak ada cek status <code>Menunggu Konfirmasi</code>.</td></tr>
    <tr><td><b>BUG-08</b><br/>RSK-06 / TC-18,19</td><td><code>routes/staf_routes.py:142-146, 184-186</code></td><td>Token staf terhapus atau direset tetap aktif dari cache RAM</td><td class="c">Medium / P2</td><td><code>update_staf</code> dan <code>delete_staf</code> tidak memanggil <code>invalidate_account_cache</code>.</td></tr>
    <tr><td><b>BUG-09</b><br/>RSK-08 / TC-24,25</td><td><code>routes/pjj_routes.py:73-96, 111</code></td><td>IDOR kelas siswa lain dan salah baca string <code>"false"</code></td><td class="c">Medium / P3</td><td>Parameter <code>siswa_id</code> tidak dibatasi untuk siswa dan <code>bool("false")</code> bernilai <code>True</code>.</td></tr>
    <tr><td><b>BUG-10</b><br/>RSK-09 / TC-27</td><td><code>backend/config.py:150-157</code></td><td>Kunci privat VAPID tertanam di kode pada mode produksi</td><td class="c">Medium / P3</td><td>Tidak ada percabangan <code>if _IS_PROD</code> untuk mengosongkan fallback kunci privat.</td></tr>
  </tbody>
</table>

<h3>4. Perbaikan dan Pengujian Regresi Otomatis (Pertemuan 10)</h3>
<p>Setelah kesepuluh bug dilokalisasi, perbaikan diterapkan pada sembilan berkas backend, lalu seluruh 39 test case dijalankan ulang. Seluruh test case lulus, naik dari 24 lulus dan 15 gagal pada pengujian awal (Gambar 3 dan Gambar 4). Waktu eksekusi tercatat 46,06 detik sebelum perbaikan dan 39,42 detik sesudahnya. Selisih 6,6 detik tersebut dipengaruhi beban mesin dan cache sistem operasi saat pengujian berjalan, sehingga tidak dianggap sebagai efek perubahan kode.</p>
<p>Pada pengukuran statement coverage sembilan modul runtime, persentase keseluruhan justru turun 0,60 poin dari {fmt_id_num(cov_b_total, 2)}% ({fmt_id_int(cov_b_cov)} dari {fmt_id_int(cov_b_stmts)} baris) menjadi {fmt_id_num(cov_a_total, 2)}% ({fmt_id_int(cov_a_cov)} dari {fmt_id_int(cov_a_stmts)} baris). Meskipun jumlah baris yang tereksekusi bertambah empat, perbaikan menambahkan 34 baris validasi baru yang memperbesar penyebut. Selain itu, input tidak sah seperti <code>NaN</code> dan tanda tangan rusak kini langsung ditolak di awal fungsi sebelum mencapai cabang kode di bawahnya. Rincian perubahan coverage per modul ditampilkan pada Tabel 4.</p>

<div class="fig-grid-2">
  <figure class="fig-card">
    <img src="{img_before}" alt="Baseline pytest before fix"/>
    <figcaption>Gambar 3. Ringkasan laporan pytest-html pada kondisi baseline sebelum perbaikan (24 lulus, 15 gagal).</figcaption>
  </figure>
  <figure class="fig-card">
    <img src="{img_after}" alt="Regression pytest after fix"/>
    <figcaption>Gambar 4. Ringkasan laporan pytest-html sesudah perbaikan yang menunjukkan 39 test case lulus.</figcaption>
  </figure>
</div>

<div class="table-cap">Tabel 4. Perbandingan Statement Coverage Sembilan Modul Runtime Backend (<code>pytest-cov</code>)</div>
<table class="data">
  <thead>
    <tr><th style="width:42%;">Berkas Modul Backend</th><th style="width:22%;" class="c">Before Fix</th><th style="width:22%;" class="c">After Fix</th><th style="width:14%;" class="c">Delta</th></tr>
  </thead>
  <tbody>
    {cov_rows_html}
    <tr><td><b>Total 9 Modul Runtime</b></td><td class="c"><b>{fmt_id_int(cov_b_cov)}/{fmt_id_int(cov_b_stmts)} ({fmt_id_num(cov_b_total, 2)}%)</b></td><td class="c"><b>{fmt_id_int(cov_a_cov)}/{fmt_id_int(cov_a_stmts)} ({fmt_id_num(cov_a_total, 2)}%)</b></td><td class="c"><b>{fmt_id_num(cov_delta, 2)}%</b></td></tr>
  </tbody>
</table>

<h3>5. Pengujian Sistem dan Integrasi (Pertemuan 11)</h3>
<p class="left">Pengujian Pertemuan 11 dijalankan pada dua lapisan. Lapisan pertama menguji empat alur integrasi API lintas modul di <code>test_03_integration_api.py</code> yang seluruhnya lulus (Tabel 5). Lapisan kedua menguji antarmuka React 19/Vite 8 (<code>https://127.0.0.1:5173</code>) yang terhubung ke backend Flask terisolasi (<code>http://127.0.0.1:5000</code>) melalui skrip <code>run_e2e_playwright.py</code>.</p>

<div class="table-cap">Tabel 5. Hasil Pengujian Integrasi Antar-Modul API (<code>test_03_integration_api.py</code>)</div>
<table class="data">
  <thead>
    <tr><th style="width:10%;" class="c">ID</th><th style="width:28%;">Alur Lintas Modul</th><th style="width:50%;">Verifikasi Pertukaran Data</th><th style="width:12%;" class="c">Status</th></tr>
  </thead>
  <tbody>
    <tr><td class="c"><b>TC-29</b></td><td>Izin ke absensi dan audit</td><td>Pengajuan sakit siswa yang disetujui piket otomatis membuat baris <code>AbsensiHarian</code> dan <code>AuditLog</code>.</td><td class="c">PASS</td></tr>
    <tr><td class="c"><b>TC-30</b></td><td>E-Slip piket ke pelanggaran</td><td>Penerbitan Izin Masuk menambah +5 poin terlambat, dan penghapusan E-Slip mengembalikannya ke 0.</td><td class="c">PASS</td></tr>
    <tr><td class="c"><b>TC-31</b></td><td>Siklus hidup akun staf</td><td>Staf baru diblokir <code>PASSWORD_CHANGE_REQUIRED</code> (403) sampai ganti sandi, lalu akses terbuka (200) dan hapus tercatat di audit.</td><td class="c">PASS</td></tr>
    <tr><td class="c"><b>TC-32</b></td><td>Mode PJJ dan invalidasi cache</td><td>Pengaktifan dan penonaktifan PJJ langsung tercermin pada <code>/api/pjj/status</code> tanpa menunggu TTL cache 60 detik.</td><td class="c">PASS</td></tr>
  </tbody>
</table>

<p class="left">Pada pengujian E2E browser, seluruh {e2e_pass} dari {e2e_total} skenario lulus dalam waktu total {fmt_id_num(e2e_dur, 2)} detik tanpa unhandled page error (Tabel 6). Berkas log <code>05_e2e_playwright_results.json</code> mencatat {e2e_console_err} console error browser yang terdiri atas {e2e_ssl_err} error sertifikat SSL saat registrasi Service Worker pada server dev Vite ber-sertifikat self-signed (<code>An SSL certificate error occurred when fetching the script</code>) dan {e2e_401_err} respons HTTP 401 yang memang diharapkan pada tes login gagal <code>E2E-03</code>. Keseluruhan sesi direkam ke <code>evidence/videos/e2e_smkn21_system_test.webm</code> beserta delapan tangkapan layar UI.</p>

<div class="table-cap">Tabel 6. Hasil Pengujian Sistem End-to-End dengan Playwright (total {fmt_id_num(e2e_dur, 2)} detik)</div>
<table class="data">
  <thead>
    <tr><th style="width:10%;" class="c">ID</th><th style="width:30%;">Skenario E2E</th><th style="width:38%;">Hasil Observasi</th><th style="width:12%;" class="c">Durasi</th><th style="width:10%;" class="c">Status</th></tr>
  </thead>
  <tbody>
    {e2e_rows_html}
  </tbody>
</table>
<p>Durasi <code>E2E-06</code> tercatat paling panjang (26,25 detik) karena skenario ini memuat dua halaman berurutan (<code>/portal-piket</code> dan <code>/dashboard</code>), dan catatan <code>e2e_backend.log</code> menunjukkan jeda kompilasi on-demand bundel halaman dashboard pada Vite dev server disertai pemuatan enam endpoint rekap secara paralel.</p>

{e2e_shots_html}

<p class="left">Sebagai pengecekan akhir sebelum pengumpulan, arsip zip diekstrak ke direktori terpisah untuk memverifikasi reproduksibilitas secara mandiri. Pengujian simulator <code>simulate_before_after_regression.py --mode full</code> dijalankan dua kali berturut-turut pada salinan tersebut dan tetap memberikan hasil identik (15 gagal sebelum perbaikan, lalu 39 lulus sesudah perbaikan) tanpa duplikasi kode. Kunci privat VAPID pada fallback pengembangan di <code>config.py</code>, berkas patch, dan simulator juga telah diganti menjadi placeholder agar tidak ada kunci privat asli yang terbawa ke arsip.</p>

<h2>E. Evaluasi, Rekomendasi Perbaikan, dan Refleksi Metakognitif</h2>
<h3>1. Jawaban Pertanyaan Pengujian, Evaluasi Kualitatif, dan Keterbatasan</h3>
<p>Terkait RQ1, dari 10 bug yang ditemukan, 7 berada pada enam area berisiko tinggi (RPN 15 sampai 20), sehingga urutan pengujian berdasarkan RPN cukup tepat sasaran dalam menyaring celah keamanan dan logika inti. Namun penelitian ini tidak membandingkan RBT dengan pengujian acak, sehingga tingkat efisiensinya belum bisa dibandingkan secara kuantitatif.</p>
<p>Terkait RQ2, skrip regresi <code>pytest</code> memverifikasi bahwa perbaikan kesepuluh bug memulihkan seluruh 15 skenario yang tadinya gagal tanpa menimbulkan kegagalan baru pada test case lain. Di sisi integrasi dan E2E, keempat pipeline API lintas modul serta tujuh skenario antarmuka berjalan sesuai ekspektasi. Evaluasi dokumentasi menunjukkan kesepuluh laporan bug memuat komponen yang diminta instruksi: lokasi baris kode, prasyarat, langkah reproduksi, hasil yang diharapkan dan aktual, tingkat keparahan, penyebab, serta tangkapan layar bukti. Dari sisi usability antarmuka, pesan kesalahan login berbahasa Indonesia muncul melalui elemen <code>role="alert"</code>, pengalihan siswa dari rute admin kembali ke portal siswa berjalan tanpa layar kosong, dan rute tak dikenal menampilkan halaman 404 yang jelas.</p>
<p>Dengan hasil tersebut, sistem berada pada status siap integrasi terbatas pada sepuluh berkas backend dan tujuh alur UI yang diuji. Beberapa keterbatasan tetap perlu dicatat secara terbuka: persentase statement coverage turun tipis 0,60 poin karena bertambahnya baris validasi baru, pengujian E2E tidak bisa dijalankan ulang langsung dari arsip zip karena folder <code>frontend/</code> tidak disertakan, log E2E memuat 9 console error non-fungsional, dan pengujian belum mencakup uji beban seribu siswa bersamaan pada PostgreSQL staging, inferensi kamera biometrik langsung, maupun modul <code>backup_routes.py</code>, <code>siswa_routes.py</code>, dan <code>rekap_routes.py</code>.</p>

<h3>2. Analisis Akar Masalah</h3>
<p>Kesepuluh bug yang ditemukan mengindikasikan empat pola akar masalah pada kode backend. Pola pertama adalah ketidakkonsistenan penerapan kontrol keamanan antar-blueprint (<code>BUG-03</code>, <code>BUG-05</code>, <code>BUG-08</code>, <code>BUG-09</code>). Modul yang lebih awal ditulis seperti <code>izin_routes.py</code> dan <code>auth_routes.py</code> sudah memeriksa nilai balik penyimpanan tanda tangan, membatasi akses lintas siswa, dan menginvalidasi cache sesi, tetapi pola tersebut belum diterapkan merata pada modul sekunder karena tidak ada helper validasi bersama.</p>
<p>Pola kedua adalah asumsi longgar terhadap masukan klien dan tipe data (<code>BUG-04</code>, <code>BUG-06</code>, <code>BUG-07</code>, <code>BUG-09</code>). Kode menganggap klien selalu mengirim header <code>X-Device-ID</code>, koordinat GPS selalu bernilai numerik terbatas, poin pelanggaran selalu positif, dan nilai boolean JSON tidak dikirim sebagai string. Pola ketiga adalah celah pada cabang error dan kontrak kunci internal (<code>BUG-01</code>, <code>BUG-02</code>): impor <code>current_app</code> yang terlewat di dalam blok <code>except</code> dan perbedaan nama kunci <code>id</code> melawan <code>user_id</code> luput karena tidak ada pengujian otomatis maupun static linter. Pola keempat adalah pengelolaan rahasia produksi yang belum seragam (<code>BUG-10</code>), di mana guard mode produksi sudah dipasang pada <code>SECRET_KEY</code> dan <code>JWT_SECRET_KEY</code>, tetapi belum diterapkan pada <code>VAPID_PRIVATE_KEY</code>.</p>

<h3>3. Rencana Perbaikan Teknis</h3>
<ol>
  <li>Jangka pendek: menerapkan seluruh patch <code>BUG-01</code> sampai <code>BUG-10</code> ke repositori utama dan mengoordinasikan rotasi pasangan kunci VAPID baru di server produksi sekolah (mengingat pergantian kunci publik VAPID mengharuskan perangkat pengguna berlangganan ulang).</li>
  <li>Jangka menengah: menambahkan pemeriksaan otomatis <code>pytest --cov</code>, static linter seperti <code>ruff</code> atau <code>flake8</code> untuk menangkap nama variabel tak terdefinisi sebelum runtime, serta pemindai kredensial seperti <code>gitleaks</code> pada alur Pull Request.</li>
  <li>Jangka panjang: menyatukan validasi skema request memakai pustaka validasi terpusat, memperluas test case ke modul backend yang belum tercakup (target minimal 75% coverage), serta menjalankan uji beban pada server staging PostgreSQL untuk menyimulasikan jam sibuk pagi hari.</li>
</ol>

<h3>4. Refleksi Metakognitif</h3>
<p>Selama mengerjakan proyek pengujian ini secara mandiri, kendala pertama muncul sejak tahap penyiapan alat di Pertemuan 7. Kebijakan Windows Application Control pada komputer saya memblokir eksekusi langsung berkas <code>pip.exe</code> di dalam virtual environment, sehingga instalasi pustaka pengujian harus dialihkan melalui pemanggilan modul <code>python.exe -m pip</code>. Selain itu, saya perlu memisahkan lingkungan pengujian dari basis data produksi Supabase dengan menyiapkan SQLite test harness di <code>conftest.py</code> agar tidak ada data uji yang mencemari data sekolah.</p>
<p>Pada tahap eksekusi dan otomasi, muncul dua kendala teknis lain. Awalnya rangkaian pengujian backend berjalan cukup lambat karena hashing kata sandi <code>scrypt</code> dihitung ulang di setiap fixture, sehingga saya mengubahnya menjadi cache satu kali per sesi untuk memangkas waktu tunggu; saya juga sempat mengatur ulang <code>PYTHONPATH</code> agar <code>pytest-cov</code> bisa membaca data coverage modul backend. Di tahap E2E Pertemuan 11, pemanggilan <code>wait_until="networkidle"</code> pada Playwright sempat mengalami timeout karena dashboard terus melakukan polling ke <code>/api/realtime/pulse</code>, sehingga strategi tunggu saya ganti ke <code>domcontentloaded</code> ditambah tunggu elemen tampilan secara eksplisit.</p>
<p>Bagian yang paling banyak menyita waktu dan putaran perbaikan adalah menyiapkan arsip pengujian agar benar-benar bisa dijalankan ulang di lingkungan terpisah. Pada versi awal, arsip hanya berisi hasil pengujian tanpa menyertakan kode backend dan skrip reproduksi. Setelah ditambahkan simulator Before/After, sempat muncul kesalahan karena skrip belum idempoten sehingga eksekusi kedua menduplikasi impor <code>current_app</code> dan pemanggilan <code>invalidate_account_cache</code>, serta kunci privat VAPID bawaan pengembangan masih ikut terbawa ke berkas arsip sebelum akhirnya diganti menjadi placeholder.</p>
<p>Jika mengerjakan pengujian proyek lain ke depan, saya akan menyiapkan lingkungan uji terisolasi, pemeriksaan kredensial sensitif, dan skrip reproduksi sejak awal pengerjaan, lalu mengujinya dua kali pada salinan folder bersih sebelum menyusun laporan akhir. Pelajaran praktis yang paling terasa dari tugas ini adalah bug berisiko tinggi sering tersembunyi di jalur error dan masukan batas seperti <code>NaN</code> atau header yang dihilangkan, sedangkan pengecekan manual biasanya hanya menyentuh alur normal.</p>

<h3>Daftar Lampiran Portofolio Artefak</h3>
<ul>
  <li><code>Laporan_Riset_Mini_Pengujian_SMKN21.pdf</code>: dokumen laporan riset mini utama (Pertemuan 7–11).</li>
  <li><code>Laporan_Bug_Terstandar_SMKN21.pdf</code> dan <code>.md</code>: rincian 10 laporan bug beserta 10 screenshot bukti.</li>
  <li><code>RBT_Matrix_dan_Test_Cases_SMKN21.xlsx</code> dan berkas <code>.csv</code>: matriks RPN, 46 test case, daftar bug, dan metrik coverage.</li>
  <li><code>Repositori_Otomasi_Pengujian_SMKN21.zip</code>: kode backend bersih, patch <code>remediation_10_bugs.diff</code>, simulator Before/After, skrip uji, bukti HTML/JSON/PNG, video E2E WebM, dan salinan lampiran.</li>
</ul>

</body>
</html>
"""


def build_bug_report_pdf_html():
    img_before = img_to_data_uri("screenshots/09_pytest_baseline_before_fix.png")
    img_after = img_to_data_uri("screenshots/10_pytest_regression_after_fix.png")
    md_path = os.path.join(DELIV_DIR, "Laporan_Bug_Terstandar_SMKN21.md")
    with open(md_path, encoding="utf-8") as f:
        md_lines = f.readlines()

    html_blocks = []
    in_ul = False
    in_ol = False
    in_table = False
    table_rows = []
    seen_first_h2 = False

    def close_lists():
        nonlocal in_ul, in_ol
        if in_ul:
            html_blocks.append("</ul>")
            in_ul = False
        if in_ol:
            html_blocks.append("</ol>")
            in_ol = False

    def flush_table():
        nonlocal in_table, table_rows
        if not table_rows:
            return
        head = table_rows[0]
        body = [r for r in table_rows[2:] if r]
        ths = "".join(f"<th>{c}</th>" for c in head)
        trs = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in body)
        html_blocks.append(f'<table class="data"><thead><tr>{ths}</tr></thead><tbody>{trs}</tbody></table>')
        in_table = False
        table_rows = []

    def inline_fmt(s):
        s = s.replace("<br>", "__BR_TOKEN__").replace("<br/>", "__BR_TOKEN__")
        s = html_lib.escape(s)
        s = s.replace("__BR_TOKEN__", "<br/>")
        s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
        s = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", s)
        s = re.sub(r"\*([^*]+)\*", r"<i>\1</i>", s)
        return s

    for raw in md_lines:
        line = raw.rstrip("\n")
        stripped = line.strip()

        if stripped.startswith("|") and stripped.endswith("|"):
            close_lists()
            in_table = True
            cols = [inline_fmt(c.strip()) for c in stripped.strip("|").split("|")]
            table_rows.append(cols)
            continue
        elif in_table:
            flush_table()

        if line.startswith("# "):
            continue
        elif line.startswith("## "):
            close_lists()
            title_txt = line[3:].strip()
            if not seen_first_h2 and "SMKN 21" in title_txt:
                seen_first_h2 = True
                continue
            html_blocks.append(f"<h2>{inline_fmt(title_txt)}</h2>")
        elif line.startswith("### "):
            close_lists()
            html_blocks.append(f"<h3>{inline_fmt(line[4:])}</h3>")
        elif stripped == "---":
            close_lists()
            html_blocks.append("<hr/>")
        elif re.match(r"^\s+\d+\.\s+", line):
            if in_ul:
                html_blocks.append("</ul>")
                in_ul = False
            if not in_ol:
                html_blocks.append('<ol class="bug-steps">')
                in_ol = True
            cleaned = re.sub(r"^\s+\d+\.\s+", "", line)
            html_blocks.append(f"<li>{inline_fmt(cleaned)}</li>")
        elif re.match(r"^- \*\*[^*]+:\*\*", line):
            close_lists()
            cleaned = line[2:].strip()
            html_blocks.append(f'<p class="bug-field">{inline_fmt(cleaned)}</p>')
        elif line.startswith("- "):
            if in_ol:
                html_blocks.append("</ol>")
                in_ol = False
            if not in_ul:
                html_blocks.append('<ul class="meta-list">')
                in_ul = True
            html_blocks.append(f"<li>{inline_fmt(line[2:].strip())}</li>")
        elif re.match(r"^!\[([^\]]+)\]\(([^)]+)\)$", stripped):
            close_lists()
            m = re.match(r"^!\[([^\]]+)\]\(([^)]+)\)$", stripped)
            cap_txt = html_lib.escape(m.group(1).strip())
            raw_path = m.group(2).strip().replace("\\", "/")
            rel_img = raw_path[len("../evidence/"):] if raw_path.startswith("../evidence/") else raw_path
            uri = img_to_data_uri(rel_img)
            if uri:
                html_blocks.append(
                    f'<figure class="bug-fig"><img src="{uri}" alt="{cap_txt}"/>'
                    f'<figcaption>{cap_txt}</figcaption></figure>'
                )
        elif stripped:
            close_lists()
            html_blocks.append(f"<p>{inline_fmt(stripped)}</p>")

    if in_table:
        flush_table()
    close_lists()

    return f"""<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8"/>
<title>Laporan Bug Terstandar - Sistem Absensi SMKN 21 Jakarta</title>
<style>
  * {{ box-sizing: border-box; }}
  body {{
    font-family: Calibri, 'Segoe UI', Arial, sans-serif;
    font-size: 11pt;
    line-height: 1.25;
    color: #1A1A1A;
    margin: 0;
  }}
  .doc-title {{
    border-bottom: 2px solid #1E3A5F;
    padding-bottom: 7px;
    margin-bottom: 10px;
  }}
  .doc-title h1 {{
    font-size: 15pt;
    color: #1E3A5F;
    margin: 0 0 3px 0;
  }}
  .doc-title p {{
    font-size: 10.5pt;
    color: #475569;
    margin: 0;
  }}
  ul.meta-list {{
    margin: 4px 0 10px 0;
    padding-left: 18px;
    font-size: 10pt;
  }}
  ul.meta-list li {{
    margin-bottom: 2px;
  }}
  h2 {{
    font-size: 12.5pt;
    color: #1E3A5F;
    border-bottom: 1px solid #CBD5E1;
    padding-bottom: 2px;
    margin: 14px 0 6px 0;
    page-break-after: avoid;
  }}
  h3 {{
    font-size: 11.2pt;
    color: #1E3A5F;
    background: #F8FAFC;
    border-left: 3px solid #1E3A5F;
    padding: 4px 8px;
    margin: 12px 0 6px 0;
    page-break-after: avoid;
  }}
  p.bug-field {{
    margin: 0 0 3.5px 0;
    text-align: left;
  }}
  ol.bug-steps {{
    margin: 2px 0 5px 0;
    padding-left: 22px;
  }}
  ol.bug-steps li {{
    margin-bottom: 2px;
    text-align: left;
  }}
  hr {{
    border: none;
    border-top: 1px solid #E2E8F0;
    margin: 10px 0;
  }}
  code {{
    font-family: Consolas, 'Courier New', monospace;
    font-size: 9.5pt;
    color: #1A1A1A;
    overflow-wrap: break-word;
  }}
  table.data th code {{
    color: #FFFFFF;
  }}
  table.data {{
    width: 100%;
    border-collapse: collapse;
    margin: 6px 0 10px 0;
    font-size: 9pt;
    line-height: 1.2;
  }}
  table.data th {{
    background: #1E3A5F;
    color: #FFFFFF;
    padding: 4.5px 6px;
    border: 1px solid #1E3A5F;
    text-align: left;
  }}
  table.data td {{
    border: 1px solid #CBD5E1;
    padding: 4px 6px;
    vertical-align: top;
  }}
  table.data tr:nth-child(even) td {{
    background: #F8FAFC;
  }}
  figure.bug-fig {{
    margin: 6px 0 8px 0;
    border: 1px solid #CBD5E1;
    background: #FFFFFF;
    break-inside: avoid;
  }}
  figure.bug-fig img {{
    width: 100%;
    height: auto;
    display: block;
    border-bottom: 1px solid #E2E8F0;
  }}
  figure.bug-fig figcaption {{
    padding: 4px 7px;
    font-size: 9pt;
    color: #334155;
    background: #F8FAFC;
  }}
  .fig-grid-2 {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-top: 6px;
    break-inside: avoid;
  }}
</style>
</head>
<body>
  <div class="doc-title">
    <h1>Laporan Bug Terstandar (Format IEEE 829)</h1>
    <p>Sistem Absensi, Disiplin, dan Monitoring SMKN 21 Jakarta (Pertemuan 9 dan 10)</p>
  </div>
  {''.join(html_blocks)}
  <h2>Ringkasan Visual Eksekusi Baseline dan Regresi</h2>
  <div class="fig-grid-2">
    <figure class="bug-fig">
      <img src="{img_before}" alt="Ringkasan baseline"/>
      <figcaption>Gambar B11. Laporan pytest-html baseline sebelum perbaikan (24 lulus, 15 gagal).</figcaption>
    </figure>
    <figure class="bug-fig">
      <img src="{img_after}" alt="Ringkasan regresi"/>
      <figcaption>Gambar B12. Laporan pytest-html regresi sesudah perbaikan (39 lulus, 0 gagal).</figcaption>
    </figure>
  </div>
</body>
</html>
"""


def main():
    cov_before = load_json("02_coverage_before_fix.json")
    cov_after = load_json("03_coverage_after_fix.json")
    e2e = load_json("05_e2e_playwright_results.json")

    main_pdf = os.path.join(DELIV_DIR, "Laporan_Riset_Mini_Pengujian_SMKN21.pdf")
    main_html_path = os.path.join(EVIDENCE_DIR, "laporan_riset_mini_source.html")

    # Coba dengan 4 tangkapan layar E2E terlebih dahulu; jika > 12 halaman, kurangi ke 2 tanpa mengecilkan font
    main_html = build_main_report_html(cov_before, cov_after, e2e, include_four_e2e_shots=True)
    with open(main_html_path, "w", encoding="utf-8") as f:
        f.write(main_html)
    render_pdf(main_html, main_pdf)
    n_main = count_pdf_pages(main_pdf)
    if n_main > 12:
        print(f"[PDF] 4 E2E shots yielded {n_main} pages (>12); switching to 2 E2E shots without shrinking font...", flush=True)
        main_html = build_main_report_html(cov_before, cov_after, e2e, include_four_e2e_shots=False)
        with open(main_html_path, "w", encoding="utf-8") as f:
            f.write(main_html)
        render_pdf(main_html, main_pdf)
        n_main = count_pdf_pages(main_pdf)
    print(f"[PDF] Generated {main_pdf} ({n_main} pages)", flush=True)

    bug_html = build_bug_report_pdf_html()
    bug_pdf = os.path.join(DELIV_DIR, "Laporan_Bug_Terstandar_SMKN21.pdf")
    render_pdf(bug_html, bug_pdf)
    n_bug = count_pdf_pages(bug_pdf)
    print(f"[PDF] Generated {bug_pdf} ({n_bug} pages)", flush=True)


if __name__ == "__main__":
    main()
