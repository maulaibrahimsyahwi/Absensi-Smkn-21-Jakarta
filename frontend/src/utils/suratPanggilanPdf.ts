/**
 * Generator Soft File PDF (jsPDF) & Cetak A4 Terisolasi untuk
 * Surat Pemanggilan Resmi Orang Tua / Wali Murid SMKN 21 Jakarta.
 *
 * - Soft File PDF: vector Times New Roman + Logo SMKN 21 + garis ganda KOP dinas
 * - Cetak Berkas: menggunakan hidden isolated <iframe> berukuran A4 (tidak pernah
 *   mencetak latar belakang Dashboard/Modal atau terpotong viewport)
 */

import { SCHOOL_PROFILE } from "../constants/schoolProfile";
import { loadSchoolLogoPng, OFFICIAL_INK } from "./officialPdfLayout";

export interface SuratPanggilanPelanggaranItem {
  tanggal_waktu?: string;
  tanggal_waktu_formatted?: string;
  jenis_pelanggaran?: string;
  poin?: number;
}

export interface SuratPanggilanPayload {
  nomorSurat: string;
  tanggalSurat: string;
  siswa: {
    nama: string;
    nis?: string;
    nisn?: string;
    kelas?: string;
  };
  totalPoin: number;
  statusPembinaan: string;
  jadwalHariTanggal: string;
  jadwalWaktu: string;
  jadwalRuangan: string;
  menghadap: string;
  catatanKhusus: string;
  jabatanPenandatangan: string;
  namaPenandatangan: string;
  nipPenandatangan: string;
  includePelanggaranRingkas?: boolean;
  includeTandaTerima?: boolean;
  pelanggaranList?: SuratPanggilanPelanggaranItem[];
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeFilenameSegment(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]+/g, "_");
  let start = 0;
  let end = cleaned.length;
  while (start < end && cleaned[start] === "_") start += 1;
  while (end > start && cleaned[end - 1] === "_") end -= 1;
  return cleaned.slice(start, end).slice(0, 48);
}

function formatPelanggaranDate(item: SuratPanggilanPelanggaranItem): string {
  const raw = item.tanggal_waktu_formatted || item.tanggal_waktu || "";
  if (!raw) return "-";
  const iso = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const dt = new Date(`${iso[1]}-${iso[2]}-${iso[3]}T00:00:00`);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    }
  }
  return raw.slice(0, 16);
}

/**
 * Mengunduh soft file resmi (.pdf) Surat Pemanggilan Orang Tua / Wali dalam format A4 portrait.
 */
export async function downloadSuratPanggilanPdf(
  payload: SuratPanggilanPayload,
): Promise<string> {
  const [{ jsPDF }, logoDataUrl] = await Promise.all([
    import("jspdf"),
    loadSchoolLogoPng(),
  ]);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 20;
  const contentW = pageWidth - marginX * 2; // 170mm
  const rightEdge = pageWidth - marginX;

  // 1. KOP SURAT RESMI + LOGO SMKN 21 JAKARTA
  const logoW = 18;
  const logoH = logoW * 1.1;
  const kopTextCenterX = logoDataUrl
    ? (marginX + logoW + 3 + rightEdge) / 2
    : pageWidth / 2;

  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, "PNG", marginX, 11.5, logoW, logoH);
    } catch {
      // Lanjutkan tanpa logo bila gagal render
    }
  }

  let y = 14.5;
  doc.setTextColor(...OFFICIAL_INK.black);
  doc.setFont("times", "normal");
  doc.setFontSize(10);
  doc.text(SCHOOL_PROFILE.provinsi, kopTextCenterX, y, { align: "center" });
  y += 4.4;

  doc.setFont("times", "bold");
  doc.setFontSize(11);
  doc.text(SCHOOL_PROFILE.dinas, kopTextCenterX, y, { align: "center" });
  y += 4.8;

  doc.setFont("times", "bold");
  doc.setFontSize(14);
  doc.text(SCHOOL_PROFILE.namaResmiKop, kopTextCenterX, y, { align: "center" });
  y += 4.4;

  doc.setFont("times", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...OFFICIAL_INK.muted);
  doc.text(
    `${SCHOOL_PROFILE.alamat} · Telepon: ${SCHOOL_PROFILE.telepon}`,
    kopTextCenterX,
    y,
    { align: "center" },
  );
  y += 3.8;
  doc.text(
    `Pos-el: ${SCHOOL_PROFILE.email} · NPSN: ${SCHOOL_PROFILE.npsn}`,
    kopTextCenterX,
    y,
    { align: "center" },
  );

  // Garis ganda KOP standar Tata Naskah Dinas
  const ruleY = Math.max(y + 3, 11.5 + logoH + 2.5);
  doc.setDrawColor(...OFFICIAL_INK.black);
  doc.setLineWidth(0.9);
  doc.line(marginX, ruleY, rightEdge, ruleY);
  doc.setLineWidth(0.28);
  doc.line(marginX, ruleY + 1.2, rightEdge, ruleY + 1.2);

  // 2. HEADER SURAT (Nomor / Lampiran / Perihal di kiri, Tanggal & Tujuan di kanan)
  y = ruleY + 7.5;
  doc.setTextColor(...OFFICIAL_INK.black);
  doc.setFont("times", "normal");
  doc.setFontSize(10);

  const leftMetaX = marginX;
  const colonX = marginX + 20;
  const valX = marginX + 23;
  const leftValMaxW = 82;
  const rightColX = rightEdge - 60;

  // Tanggal di kanan atas
  doc.text(`Jakarta, ${payload.tanggalSurat}`, rightEdge, y, {
    align: "right",
  });

  // Baris Nomor
  doc.text("Nomor", leftMetaX, y);
  doc.text(":", colonX, y);
  doc.setFont("times", "bold");
  const nomorLines = doc.splitTextToSize(payload.nomorSurat || "-", leftValMaxW);
  doc.text(nomorLines, valX, y);
  let leftY = y + nomorLines.length * 4.5 + 0.5;

  // Baris Lampiran
  doc.setFont("times", "normal");
  doc.text("Lampiran", leftMetaX, leftY);
  doc.text(":", colonX, leftY);
  doc.text("1 (satu) Berkas Rekam Disiplin", valX, leftY);
  leftY += 5;

  // Baris Perihal
  doc.text("Perihal", leftMetaX, leftY);
  doc.text(":", colonX, leftY);
  doc.setFont("times", "bold");
  const perihalText = `Pemanggilan Orang Tua / Wali Murid (${payload.statusPembinaan})`;
  const perihalLines = doc.splitTextToSize(perihalText, leftValMaxW);
  doc.text(perihalLines, valX, leftY);
  // Garis bawah tipis pada baris perihal pertama
  if (perihalLines.length > 0) {
    const firstW = doc.getTextWidth(perihalLines[0]);
    doc.setLineWidth(0.2);
    doc.line(valX, leftY + 0.8, valX + firstW, leftY + 0.8);
  }
  leftY += perihalLines.length * 4.5;

  // Blok Kepada Yth di kanan
  let rightY = y + 6.5;
  doc.setFont("times", "normal");
  doc.setFontSize(10);
  doc.text("Kepada Yth.", rightColX, rightY);
  rightY += 4.6;
  doc.text("Bapak/Ibu Orang Tua/Wali dari:", rightColX, rightY);
  rightY += 4.8;
  doc.setFont("times", "bold");
  const namaTujuanLines = doc.splitTextToSize(payload.siswa.nama || "-", 60);
  doc.text(namaTujuanLines, rightColX, rightY);
  rightY += namaTujuanLines.length * 4.6;
  doc.setFont("times", "normal");
  doc.text("di Tempat", rightColX, rightY);

  // 3. ISI SURAT
  y = Math.max(leftY, rightY) + 7;
  doc.setFont("times", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(...OFFICIAL_INK.black);

  doc.text("Dengan hormat,", marginX, y);
  y += 6;

  const pembuka =
    "Sehubungan dengan evaluasi ketertiban dan kedisiplinan peserta didik di lingkungan SMK Negeri 21 Jakarta, bersama ini kami memberitahukan bahwa putra/putri Bapak/Ibu:";
  const pembukaLines = doc.splitTextToSize(pembuka, contentW);
  doc.text(pembukaLines, marginX, y, { align: "justify", maxWidth: contentW });
  y += pembukaLines.length * 4.8 + 3;

  // Kotak Identitas Siswa (bersih & ramah cetak B&W)
  const boxX = marginX + 4;
  const boxW = contentW - 8;
  const idRows: Array<[string, string, boolean?]> = [
    ["Nama Lengkap", payload.siswa.nama || "-", true],
    [
      "NIS / NISN",
      `${payload.siswa.nis || "-"} / ${payload.siswa.nisn || "-"}`,
    ],
    ["Kelas / Jurusan", payload.siswa.kelas || "-", true],
    [
      "Akumulasi Poin",
      `${payload.totalPoin} Poin (Status: ${payload.statusPembinaan})`,
      true,
    ],
  ];
  const boxH = idRows.length * 5.6 + 6;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.25);
  doc.roundedRect(boxX, y, boxW, boxH, 1.5, 1.5, "FD");

  let rowY = y + 5.2;
  doc.setFontSize(10);
  for (const [label, value, isBold] of idRows) {
    doc.setFont("times", "normal");
    doc.setTextColor(...OFFICIAL_INK.muted);
    doc.text(label, boxX + 4, rowY);
    doc.text(":", boxX + 38, rowY);
    doc.setFont("times", isBold ? "bold" : "normal");
    doc.setTextColor(...OFFICIAL_INK.black);
    doc.text(doc.splitTextToSize(value, boxW - 44)[0] || "-", boxX + 41, rowY);
    rowY += 5.6;
  }
  y += boxH + 4.5;

  // Opsional: Ringkasan Pelanggaran Terbaru (maks 4 item agar pas 1 halaman A4)
  const pelanggaranRingkas =
    payload.includePelanggaranRingkas && payload.pelanggaranList?.length
      ? payload.pelanggaranList.slice(0, 4)
      : [];

  if (pelanggaranRingkas.length > 0) {
    doc.setFont("times", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...OFFICIAL_INK.black);
    doc.text("Ringkasan catatan pelanggaran terbaru:", marginX, y);
    y += 4.5;

    doc.setFont("times", "normal");
    doc.setFontSize(9.2);
    for (let i = 0; i < pelanggaranRingkas.length; i++) {
      const p = pelanggaranRingkas[i];
      const line = `${i + 1}. ${formatPelanggaranDate(p)} — ${p.jenis_pelanggaran || "Pelanggaran tata tertib"} (+${p.poin ?? 0} poin)`;
      const wrapped = doc.splitTextToSize(line, contentW - 6);
      doc.text(wrapped[0], marginX + 4, y);
      y += 4.3;
    }
    y += 2.5;
  }

  // Paragraf undangan pertemuan
  doc.setFont("times", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(...OFFICIAL_INK.black);
  const undangan = `Berdasarkan Buku Saku Tata Tertib Peserta Didik SMK Negeri 21 Jakarta, akumulasi poin tersebut telah mencapai ambang batas tindak lanjut ${payload.statusPembinaan}. Oleh karena itu, kami mengharapkan kehadiran Bapak/Ibu Orang Tua/Wali pada:`;
  const undanganLines = doc.splitTextToSize(undangan, contentW);
  doc.text(undanganLines, marginX, y, { align: "justify", maxWidth: contentW });
  y += undanganLines.length * 4.8 + 3;

  // Rincian Jadwal Pertemuan
  const jadwalRows: Array<[string, string]> = [
    ["Hari / Tanggal", payload.jadwalHariTanggal || "-"],
    ["Pukul", payload.jadwalWaktu || "-"],
    ["Tempat", payload.jadwalRuangan || "-"],
    ["Menghadap", payload.menghadap || "-"],
  ];
  doc.setFontSize(10);
  for (const [label, value] of jadwalRows) {
    doc.setFont("times", "normal");
    doc.setTextColor(...OFFICIAL_INK.dark);
    doc.text(label, marginX + 8, y);
    doc.text(":", marginX + 42, y);
    doc.setFont("times", "bold");
    doc.setTextColor(...OFFICIAL_INK.black);
    const valLines = doc.splitTextToSize(value, contentW - 46);
    doc.text(valLines, marginX + 45, y);
    y += valLines.length * 4.8 + 0.6;
  }
  y += 2.5;

  // Catatan khusus & Penutup
  doc.setFont("times", "normal");
  doc.setFontSize(10.5);
  if (payload.catatanKhusus.trim()) {
    const noteLines = doc.splitTextToSize(
      payload.catatanKhusus.trim(),
      contentW,
    );
    doc.text(noteLines, marginX, y, { align: "justify", maxWidth: contentW });
    y += noteLines.length * 4.8 + 3;
  }

  const penutup =
    "Demikian surat pemanggilan ini kami sampaikan. Atas perhatian, kehadiran, dan kerja sama Bapak/Ibu demi kelancaran pembinaan putra/putri kita, kami ucapkan terima kasih.";
  const penutupLines = doc.splitTextToSize(penutup, contentW);
  doc.text(penutupLines, marginX, y, { align: "justify", maxWidth: contentW });
  y += penutupLines.length * 4.8 + 7;

  // 4. BLOK TANDA TANGAN RESMI (2 KOLOM SEIMBANG: KEPALA SEKOLAH & BK/KESISWAAN)
  const needFooterH = payload.includeTandaTerima ? 66 : 44;
  if (y + needFooterH > pageHeight - 14) {
    doc.addPage();
    y = 22;
  }

  const leftSignX = marginX + 4;
  const rightSignX = rightEdge - 72;

  doc.setFont("times", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...OFFICIAL_INK.black);

  // Kiri: Mengetahui Kepala Sekolah
  doc.text("Mengetahui,", leftSignX, y);
  doc.text(`Kepala ${SCHOOL_PROFILE.nama}`, leftSignX, y + 4.8);

  // Kanan: Penandatangan BK / Kesiswaan
  doc.text(`Jakarta, ${payload.tanggalSurat}`, rightSignX, y);
  const roleLines = doc.splitTextToSize(
    payload.jabatanPenandatangan || "Koordinator BK / Kesiswaan",
    72,
  );
  doc.text(roleLines, rightSignX, y + 4.8);

  const nameY = y + 25;
  // Nama & NIP Kepala Sekolah
  doc.setFont("times", "bold");
  doc.text(SCHOOL_PROFILE.kepsek.nama, leftSignX, nameY);
  const kepsekW = doc.getTextWidth(SCHOOL_PROFILE.kepsek.nama);
  doc.setDrawColor(...OFFICIAL_INK.black);
  doc.setLineWidth(0.25);
  doc.line(leftSignX, nameY + 0.9, leftSignX + kepsekW, nameY + 0.9);
  doc.setFont("times", "normal");
  doc.setFontSize(9.2);
  doc.text(
    `NIP. ${SCHOOL_PROFILE.kepsek.nipFormatted || SCHOOL_PROFILE.kepsek.nip}`,
    leftSignX,
    nameY + 4.8,
  );

  // Nama & NIP BK / Kesiswaan
  const signerName =
    payload.namaPenandatangan.trim() || "Tim Ketertiban & BK SMKN 21";
  doc.setFont("times", "bold");
  doc.setFontSize(10);
  doc.text(signerName, rightSignX, nameY);
  const signerW = doc.getTextWidth(signerName);
  doc.line(rightSignX, nameY + 0.9, rightSignX + signerW, nameY + 0.9);
  if (payload.nipPenandatangan.trim()) {
    doc.setFont("times", "normal");
    doc.setFontSize(9.2);
    doc.text(`NIP. ${payload.nipPenandatangan.trim()}`, rightSignX, nameY + 4.8);
  }

  // 5. OPSIONAL: POTONGAN TANDA TERIMA ORANG TUA / WALI
  if (payload.includeTandaTerima) {
    const slipY = Math.min(pageHeight - 36, nameY + 14);
    doc.setDrawColor(148, 163, 184);
    doc.setLineDashPattern([2, 2], 0);
    doc.setLineWidth(0.25);
    doc.line(marginX, slipY, rightEdge, slipY);
    doc.setLineDashPattern([], 0);

    doc.setFont("times", "bold");
    doc.setFontSize(8.8);
    doc.setTextColor(...OFFICIAL_INK.dark);
    doc.text(
      "TANDA TERIMA SURAT PEMANGGILAN ORANG TUA / WALI",
      marginX,
      slipY + 4.5,
    );

    doc.setFont("times", "normal");
    doc.setFontSize(8.5);
    doc.text(
      `Telah diterima surat pemanggilan nomor ${payload.nomorSurat} atas nama ${payload.siswa.nama} (${payload.siswa.kelas || "-"}).`,
      marginX,
      slipY + 9,
      { maxWidth: contentW },
    );

    doc.text("Diterima tanggal : ________________________", marginX, slipY + 17);
    doc.text(
      "Orang Tua / Wali : ________________________",
      rightEdge,
      slipY + 17,
      { align: "right" },
    );
  }

  // Footer resmi
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.2);
  doc.line(marginX, pageHeight - 13, rightEdge, pageHeight - 13);
  doc.setFont("times", "italic");
  doc.setFontSize(7.8);
  doc.setTextColor(...OFFICIAL_INK.subtle);
  doc.text(
    `Dokumen Administrasi Kesiswaan · ${SCHOOL_PROFILE.nama}`,
    marginX,
    pageHeight - 8.5,
  );
  doc.text("Dokumen Sah Administrasi Sekolah", rightEdge, pageHeight - 8.5, {
    align: "right",
  });

  const safeNis = sanitizeFilenameSegment(payload.siswa.nis || "Siswa");
  const safeNama = sanitizeFilenameSegment(payload.siswa.nama || "SMKN21");
  const filename = `Surat_Pemanggilan_${safeNis}_${safeNama}.pdf`;
  doc.save(filename);
  return filename;
}

/**
 * Mencetak Surat Pemanggilan dalam ukuran A4 bersih melalui hidden isolated <iframe>.
 * Mencegah latar belakang halaman Dashboard/Modal ikut tercetak atau terpotong.
 */
export async function printSuratPanggilanDocument(
  payload: SuratPanggilanPayload,
): Promise<void> {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const logoDataUrl = await loadSchoolLogoPng();

  const pelanggaranRingkas =
    payload.includePelanggaranRingkas && payload.pelanggaranList?.length
      ? payload.pelanggaranList.slice(0, 4)
      : [];

  const pelanggaranHtml =
    pelanggaranRingkas.length > 0
      ? `
      <div class="pelanggaran-box">
        <p class="pelanggaran-title">Ringkasan catatan pelanggaran terbaru:</p>
        <ol class="pelanggaran-list">
          ${pelanggaranRingkas
            .map(
              (p) =>
                `<li>${escapeHtml(formatPelanggaranDate(p))} &mdash; ${escapeHtml(p.jenis_pelanggaran || "Pelanggaran tata tertib")} <strong>(+${escapeHtml(p.poin ?? 0)} poin)</strong></li>`,
            )
            .join("")}
        </ol>
      </div>`
      : "";

  const tandaTerimaHtml = payload.includeTandaTerima
    ? `
      <div class="tanda-terima">
        <p class="tt-title">TANDA TERIMA SURAT PEMANGGILAN ORANG TUA / WALI</p>
        <p class="tt-desc">Telah diterima surat pemanggilan nomor <strong>${escapeHtml(payload.nomorSurat)}</strong> atas nama <strong>${escapeHtml(payload.siswa.nama)}</strong> (${escapeHtml(payload.siswa.kelas || "-")}).</p>
        <div class="tt-row">
          <span>Diterima tanggal : ________________________</span>
          <span>Orang Tua / Wali : ________________________</span>
        </div>
      </div>`
    : "";

  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Surat Pemanggilan - ${escapeHtml(payload.siswa.nama)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 18mm 14mm 18mm;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #fff;
      color: #0f172a;
      font-family: "Times New Roman", Times, Georgia, serif;
      font-size: 11pt;
      line-height: 1.48;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 100%;
      max-width: 174mm;
      margin: 0 auto;
    }
    .kop {
      display: flex;
      align-items: center;
      gap: 14px;
      padding-bottom: 10px;
      border-bottom: 3px solid #0f172a;
      position: relative;
      margin-bottom: 16px;
    }
    .kop::after {
      content: "";
      position: absolute;
      left: 0;
      right: 0;
      bottom: -5px;
      border-bottom: 1px solid #0f172a;
    }
    .kop-logo {
      width: 66px;
      height: auto;
      object-fit: contain;
      flex-shrink: 0;
    }
    .kop-text {
      flex: 1;
      text-align: center;
      padding-right: ${logoDataUrl ? "16px" : "0"};
    }
    .kop-prov { font-size: 10pt; letter-spacing: 0.4px; margin: 0; }
    .kop-dinas { font-size: 11pt; font-weight: 700; letter-spacing: 0.4px; margin: 1px 0 0; }
    .kop-school { font-size: 14.5pt; font-weight: 800; letter-spacing: 0.6px; margin: 2px 0 3px; }
    .kop-addr { font-size: 8.5pt; color: #334155; margin: 0; }
    .meta-grid {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 18px;
      margin: 18px 0 16px;
      font-size: 10.2pt;
    }
    .meta-left { flex: 1; min-width: 0; }
    .meta-left table { border-collapse: collapse; width: 100%; }
    .meta-left td { vertical-align: top; padding: 1.5px 0; }
    .meta-left td.lbl { width: 70px; }
    .meta-left td.sep { width: 12px; text-align: center; }
    .meta-right { width: 215px; flex-shrink: 0; }
    .meta-date { text-align: right; margin: 0 0 8px; }
    .meta-to { margin: 0; line-height: 1.45; }
    .body p { margin: 0 0 10px; text-align: justify; }
    .info-box {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 10px 14px;
      margin: 10px 0 12px;
      font-size: 10.2pt;
    }
    .info-table { width: 100%; border-collapse: collapse; }
    .info-table td { padding: 2px 0; vertical-align: top; }
    .info-table td.lbl { width: 128px; color: #334155; }
    .info-table td.sep { width: 12px; text-align: center; }
    .jadwal-table {
      width: calc(100% - 20px);
      margin: 8px 0 12px 20px;
      border-collapse: collapse;
      font-size: 10.2pt;
    }
    .jadwal-table td { padding: 2px 0; vertical-align: top; }
    .jadwal-table td.lbl { width: 118px; color: #334155; }
    .jadwal-table td.sep { width: 12px; text-align: center; }
    .pelanggaran-box {
      margin: 6px 0 12px;
      font-size: 9.6pt;
    }
    .pelanggaran-title { font-weight: 700; margin: 0 0 4px !important; }
    .pelanggaran-list { margin: 0 0 0 18px; padding: 0; }
    .pelanggaran-list li { margin-bottom: 2px; }
    .sign-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 32px;
      margin-top: 22px;
      font-size: 10.2pt;
      break-inside: avoid;
    }
    .sign-col p { margin: 0; }
    .sign-space { height: 60px; }
    .sign-name { font-weight: 700; text-decoration: underline; }
    .sign-nip { font-size: 9.4pt; color: #334155; margin-top: 2px !important; }
    .tanda-terima {
      margin-top: 22px;
      padding-top: 10px;
      border-top: 1px dashed #94a3b8;
      font-size: 9pt;
      break-inside: avoid;
    }
    .tt-title { font-weight: 700; margin: 0 0 3px; }
    .tt-desc { margin: 0 0 14px; color: #334155; }
    .tt-row { display: flex; justify-content: space-between; gap: 16px; }
    .doc-footer {
      margin-top: 16px;
      padding-top: 6px;
      border-top: 1px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      font-size: 8pt;
      font-style: italic;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="kop">
      ${logoDataUrl ? `<img class="kop-logo" src="${logoDataUrl}" alt="Logo SMKN 21 Jakarta" />` : ""}
      <div class="kop-text">
        <p class="kop-prov">${escapeHtml(SCHOOL_PROFILE.provinsi)}</p>
        <p class="kop-dinas">${escapeHtml(SCHOOL_PROFILE.dinas)}</p>
        <p class="kop-school">${escapeHtml(SCHOOL_PROFILE.namaResmiKop)}</p>
        <p class="kop-addr">${escapeHtml(SCHOOL_PROFILE.alamat)} &bull; Telepon: ${escapeHtml(SCHOOL_PROFILE.telepon)}</p>
        <p class="kop-addr">Pos-el: ${escapeHtml(SCHOOL_PROFILE.email)} &bull; NPSN: ${escapeHtml(SCHOOL_PROFILE.npsn)}</p>
      </div>
    </div>

    <div class="meta-grid">
      <div class="meta-left">
        <table>
          <tr><td class="lbl">Nomor</td><td class="sep">:</td><td><strong>${escapeHtml(payload.nomorSurat)}</strong></td></tr>
          <tr><td class="lbl">Lampiran</td><td class="sep">:</td><td>1 (satu) Berkas Rekam Disiplin</td></tr>
          <tr><td class="lbl">Perihal</td><td class="sep">:</td><td><strong style="text-decoration:underline;">Pemanggilan Orang Tua / Wali Murid (${escapeHtml(payload.statusPembinaan)})</strong></td></tr>
        </table>
      </div>
      <div class="meta-right">
        <p class="meta-date">Jakarta, ${escapeHtml(payload.tanggalSurat)}</p>
        <p class="meta-to">
          Kepada Yth.<br />
          Bapak/Ibu Orang Tua/Wali dari:<br />
          <strong>${escapeHtml(payload.siswa.nama)}</strong><br />
          di Tempat
        </p>
      </div>
    </div>

    <div class="body">
      <p>Dengan hormat,</p>
      <p>Sehubungan dengan evaluasi ketertiban dan kedisiplinan peserta didik di lingkungan SMK Negeri 21 Jakarta, bersama ini kami memberitahukan bahwa putra/putri Bapak/Ibu:</p>

      <div class="info-box">
        <table class="info-table">
          <tr><td class="lbl">Nama Lengkap</td><td class="sep">:</td><td><strong>${escapeHtml(payload.siswa.nama)}</strong></td></tr>
          <tr><td class="lbl">NIS / NISN</td><td class="sep">:</td><td>${escapeHtml(payload.siswa.nis || "-")} / ${escapeHtml(payload.siswa.nisn || "-")}</td></tr>
          <tr><td class="lbl">Kelas / Jurusan</td><td class="sep">:</td><td><strong>${escapeHtml(payload.siswa.kelas || "-")}</strong></td></tr>
          <tr><td class="lbl">Akumulasi Poin</td><td class="sep">:</td><td><strong>${escapeHtml(payload.totalPoin)} Poin (Status: ${escapeHtml(payload.statusPembinaan)})</strong></td></tr>
        </table>
      </div>

      ${pelanggaranHtml}

      <p>Berdasarkan Buku Saku Tata Tertib Peserta Didik SMK Negeri 21 Jakarta, akumulasi poin tersebut telah mencapai ambang batas tindak lanjut <strong>${escapeHtml(payload.statusPembinaan)}</strong>. Oleh karena itu, kami mengharapkan kehadiran Bapak/Ibu Orang Tua/Wali pada:</p>

      <table class="jadwal-table">
        <tr><td class="lbl">Hari / Tanggal</td><td class="sep">:</td><td><strong>${escapeHtml(payload.jadwalHariTanggal)}</strong></td></tr>
        <tr><td class="lbl">Pukul</td><td class="sep">:</td><td><strong>${escapeHtml(payload.jadwalWaktu)}</strong></td></tr>
        <tr><td class="lbl">Tempat</td><td class="sep">:</td><td><strong>${escapeHtml(payload.jadwalRuangan)}</strong></td></tr>
        <tr><td class="lbl">Menghadap</td><td class="sep">:</td><td><strong>${escapeHtml(payload.menghadap)}</strong></td></tr>
      </table>

      ${payload.catatanKhusus.trim() ? `<p>${escapeHtml(payload.catatanKhusus.trim())}</p>` : ""}
      <p>Demikian surat pemanggilan ini kami sampaikan. Atas perhatian, kehadiran, dan kerja sama Bapak/Ibu demi kelancaran pembinaan putra/putri kita, kami ucapkan terima kasih.</p>
    </div>

    <div class="sign-grid">
      <div class="sign-col">
        <p>Mengetahui,</p>
        <p>Kepala ${escapeHtml(SCHOOL_PROFILE.nama)}</p>
        <div class="sign-space"></div>
        <p class="sign-name">${escapeHtml(SCHOOL_PROFILE.kepsek.nama)}</p>
        <p class="sign-nip">NIP. ${escapeHtml(SCHOOL_PROFILE.kepsek.nipFormatted || SCHOOL_PROFILE.kepsek.nip)}</p>
      </div>
      <div class="sign-col">
        <p>Jakarta, ${escapeHtml(payload.tanggalSurat)}</p>
        <p>${escapeHtml(payload.jabatanPenandatangan || "Koordinator BK / Kesiswaan")}</p>
        <div class="sign-space"></div>
        <p class="sign-name">${escapeHtml(payload.namaPenandatangan.trim() || "Tim Ketertiban & BK SMKN 21")}</p>
        ${payload.nipPenandatangan.trim() ? `<p class="sign-nip">NIP. ${escapeHtml(payload.nipPenandatangan.trim())}</p>` : ""}
      </div>
    </div>

    ${tandaTerimaHtml}

    <div class="doc-footer">
      <span>Dokumen Administrasi Kesiswaan &middot; ${escapeHtml(SCHOOL_PROFILE.nama)}</span>
      <span>Dokumen Sah Administrasi Sekolah</span>
    </div>
  </div>
</body>
</html>`;

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.visibility = "hidden";
  document.body.appendChild(iframe);

  const cleanup = () => {
    try {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    } catch {
      // Abaikan bila iframe sudah dihapus
    }
  };

  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };

    iframe.onload = () => {
      const win = iframe.contentWindow;
      if (!win) {
        cleanup();
        finish();
        return;
      }
      win.onafterprint = () => {
        cleanup();
        finish();
      };
      setTimeout(() => {
        try {
          win.focus();
          win.print();
        } finally {
          // Fallback cleanup bila browser tidak memicu onafterprint
          setTimeout(() => {
            cleanup();
            finish();
          }, 1500);
        }
      }, 120);
    };

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
    } else {
      cleanup();
      finish();
    }
  });
}
