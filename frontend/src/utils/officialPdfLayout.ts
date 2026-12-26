import type { UserOptions } from "jspdf-autotable";
import logoSMKN21Url from "../assets/Logo SMKN21.webp";
import { SCHOOL_PROFILE } from "../constants/schoolProfile";

/**
 * Modul tata letak laporan PDF resmi mengikuti format Tata Naskah Dinas
 * Pemprov DKI Jakarta / SMK Negeri 21 Jakarta:
 * - Font Times (resmi naskah dinas)
 * - Kop surat dengan Logo SMKN 21 Jakarta + garis ganda klasik
 * - Tabel grid netral (ramah cetak hitam-putih maupun warna, tanpa header warna-warni)
 * - Blok pengesahan Kepala Sekolah & Petugas di akhir laporan
 * - Footer halus bernomor halaman di setiap halaman
 */

export const PDF_MARGIN_X = 14;

export const OFFICIAL_INK = {
  black: [17, 24, 39] as [number, number, number],
  dark: [31, 41, 55] as [number, number, number],
  muted: [75, 85, 99] as [number, number, number],
  subtle: [107, 114, 128] as [number, number, number],
  border: [75, 85, 99] as [number, number, number],
  headerFill: [236, 240, 244] as [number, number, number],
  footFill: [241, 245, 249] as [number, number, number],
  zebraFill: [250, 251, 252] as [number, number, number],
};

let cachedLogoDataUrl: string | null | undefined = undefined;

/**
 * Mengonversi aset WebP Logo SMKN 21 menjadi PNG data URL (di-cache di memori)
 * agar selalu kompatibel dengan jsPDF.addImage di semua browser.
 */
export async function loadSchoolLogoPng(): Promise<string | null> {
  if (cachedLogoDataUrl !== undefined) return cachedLogoDataUrl;
  if (typeof window === "undefined" || typeof document === "undefined") {
    cachedLogoDataUrl = null;
    return null;
  }
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Logo gagal dimuat"));
      el.src = logoSMKN21Url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || 320;
    canvas.height = img.naturalHeight || 354;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      cachedLogoDataUrl = null;
      return null;
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    cachedLogoDataUrl = canvas.toDataURL("image/png");
    return cachedLogoDataUrl;
  } catch {
    cachedLogoDataUrl = null;
    return null;
  }
}

export function formatTanggalJakarta(date: Date = new Date()): string {
  return `Jakarta, ${date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  })}`;
}

export function formatWibTimestamp(date: Date = new Date()): string {
  const tgl = date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
  const jam = date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  });
  return `${tgl}, ${jam} WIB`;
}

export interface OfficialKopOptions {
  /** Baris tambahan di bawah DINAS PENDIDIKAN (mis. Suku Dinas Pendidikan). */
  sudinLine?: string;
  /** Override nama/alamat/NPSN bila berasal dari API (mis. laporan Sudin). */
  pemerintah?: string;
  dinas?: string;
  sekolah?: string;
  alamat?: string;
  npsn?: string;
  telepon?: string;
  /** Judul utama dokumen (huruf kapital). */
  title: string;
  /** Subjudul opsional tepat di bawah judul. */
  subtitle?: string;
  /** Baris metadata kiri–kanan di atas tabel. */
  metaLeft?: string;
  metaRight?: string;
  /** Data URL PNG logo sekolah (dari loadSchoolLogoPng). */
  logoDataUrl?: string | null;
}

/**
 * Menggambar KOP Surat Resmi SMKN 21 Jakarta, garis ganda, judul dokumen,
 * dan baris metadata. Mengembalikan koordinat Y awal untuk tabel berikutnya.
 */
export function drawOfficialHeader(
  doc: any,
  opts: OfficialKopOptions,
): number {
  const pageWidth: number = doc.internal.pageSize.getWidth();
  const marginX = PDF_MARGIN_X;

  const hasSudin = Boolean(opts.sudinLine);
  const logoW = hasSudin ? 18.5 : 17;
  const logoH = logoW * 1.1; // rasio asli Logo SMKN21 (320x354)

  // Geser sedikit titik tengah teks pada portrait agar tidak menabrak logo di kiri
  const isPortrait = pageWidth < 230;
  const textCenterX =
    opts.logoDataUrl && isPortrait
      ? (marginX + logoW + 3 + (pageWidth - marginX)) / 2
      : pageWidth / 2;

  if (opts.logoDataUrl) {
    try {
      doc.addImage(
        opts.logoDataUrl,
        "PNG",
        marginX + 1,
        hasSudin ? 10.5 : 10,
        logoW,
        logoH,
      );
    } catch {
      // Abaikan bila image gagal ditambahkan
    }
  }

  let y = 12.5;
  doc.setTextColor(...OFFICIAL_INK.black);

  doc.setFont("times", "normal");
  doc.setFontSize(10);
  doc.text(opts.pemerintah || SCHOOL_PROFILE.provinsi, textCenterX, y, {
    align: "center",
  });
  y += 4.3;

  doc.setFont("times", "bold");
  doc.setFontSize(10.5);
  doc.text(opts.dinas || SCHOOL_PROFILE.dinas, textCenterX, y, {
    align: "center",
  });
  y += 4.3;

  if (opts.sudinLine) {
    doc.setFont("times", "bold");
    doc.setFontSize(10);
    doc.text(opts.sudinLine, textCenterX, y, { align: "center" });
    y += 4.5;
  }

  doc.setFont("times", "bold");
  doc.setFontSize(13);
  doc.text(
    opts.sekolah || `SEKOLAH MENENGAH KEJURUAN (${SCHOOL_PROFILE.namaResmiKop})`,
    textCenterX,
    y,
    { align: "center" },
  );
  y += 4.3;

  const alamatLine =
    opts.alamat ||
    `${SCHOOL_PROFILE.alamat} · Telp. ${opts.telepon || SCHOOL_PROFILE.telepon}`;
  const npsnLine = `NPSN: ${opts.npsn || SCHOOL_PROFILE.npsn}   |   Pos-el: ${SCHOOL_PROFILE.email}`;

  doc.setFont("times", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(...OFFICIAL_INK.muted);
  doc.text(alamatLine, textCenterX, y, { align: "center" });
  y += 3.6;
  doc.text(npsnLine, textCenterX, y, { align: "center" });

  // Garis KOP ganda standar tata naskah dinas
  const ruleY = Math.max(y + 2.8, (hasSudin ? 10.5 : 10) + logoH + 2);
  doc.setDrawColor(...OFFICIAL_INK.black);
  doc.setLineWidth(0.85);
  doc.line(marginX, ruleY, pageWidth - marginX, ruleY);
  doc.setLineWidth(0.25);
  doc.line(marginX, ruleY + 1.1, pageWidth - marginX, ruleY + 1.1);

  // Judul Dokumen Resmi
  let titleY = ruleY + 7.5;
  doc.setFont("times", "bold");
  doc.setFontSize(11.5);
  doc.setTextColor(...OFFICIAL_INK.black);
  doc.text(opts.title.toUpperCase(), pageWidth / 2, titleY, {
    align: "center",
  });

  if (opts.subtitle) {
    titleY += 4.6;
    doc.setFont("times", "normal");
    doc.setFontSize(9.2);
    doc.setTextColor(...OFFICIAL_INK.dark);
    doc.text(opts.subtitle, pageWidth / 2, titleY, { align: "center" });
  }

  // Metadata kiri & kanan
  let nextY = titleY + 5.5;
  if (opts.metaLeft || opts.metaRight) {
    doc.setFont("times", "normal");
    doc.setFontSize(8.8);
    doc.setTextColor(...OFFICIAL_INK.dark);
    if (opts.metaLeft) {
      doc.text(opts.metaLeft, marginX, nextY);
    }
    if (opts.metaRight) {
      doc.text(opts.metaRight, pageWidth - marginX, nextY, { align: "right" });
    }
    nextY += 3;
  }

  return nextY;
}

/**
 * Opsi default jspdf-autotable bergaya naskah dinas formal:
 * border grid tipis hitam/abu gelap, header abu sangat terang berteks hitam tebal,
 * ramah cetak B&W maupun warna.
 */
export function getOfficialTableOptions(
  overrides: UserOptions = {},
): UserOptions {
  const {
    styles,
    headStyles,
    footStyles,
    alternateRowStyles,
    margin,
    ...rest
  } = overrides;
  const baseMargin = { left: PDF_MARGIN_X, right: PDF_MARGIN_X, bottom: 20 };
  const mergedMargin =
    margin && typeof margin === "object"
      ? { ...baseMargin, ...margin }
      : margin ?? baseMargin;
  return {
    theme: "grid",
    ...rest,
    margin: mergedMargin,
    styles: {
      font: "times",
      fontSize: 8.5,
      textColor: OFFICIAL_INK.dark,
      lineColor: OFFICIAL_INK.border,
      lineWidth: 0.2,
      cellPadding: { top: 2, right: 2.2, bottom: 2, left: 2.2 },
      valign: "middle",
      overflow: "linebreak",
      ...(styles || {}),
    },
    headStyles: {
      font: "times",
      fillColor: OFFICIAL_INK.headerFill,
      textColor: OFFICIAL_INK.black,
      fontStyle: "bold",
      fontSize: 8.5,
      halign: "center",
      valign: "middle",
      lineColor: OFFICIAL_INK.border,
      lineWidth: 0.25,
      cellPadding: { top: 2.4, right: 2.2, bottom: 2.4, left: 2.2 },
      ...(headStyles || {}),
    },
    footStyles: {
      font: "times",
      fillColor: OFFICIAL_INK.footFill,
      textColor: OFFICIAL_INK.black,
      fontStyle: "bold",
      fontSize: 8.5,
      lineColor: OFFICIAL_INK.border,
      lineWidth: 0.25,
      cellPadding: { top: 2.2, right: 2.2, bottom: 2.2, left: 2.2 },
      ...(footStyles || {}),
    },
    alternateRowStyles: {
      fillColor: OFFICIAL_INK.zebraFill,
      ...(alternateRowStyles || {}),
    },
  };
}

export interface OfficialSignatureOptions {
  /** Y terakhir setelah tabel selesai (otomatis pindah halaman bila ruang < 42mm). */
  afterY: number;
  leftTitleTop?: string;
  leftRole?: string;
  leftName?: string;
  leftNip?: string;
  rightDateLine?: string;
  rightRole?: string;
  rightName?: string;
  rightSubline?: string;
}

/**
 * Menggambar Blok Pengesahan (Tanda Tangan) 2 kolom resmi di akhir dokumen.
 */
export function drawOfficialSignatureBlock(
  doc: any,
  opts: OfficialSignatureOptions,
): void {
  const pageWidth: number = doc.internal.pageSize.getWidth();
  const pageHeight: number = doc.internal.pageSize.getHeight();
  const neededHeight = 42;

  let signY = opts.afterY + 9;
  if (signY + neededHeight > pageHeight - 16) {
    doc.addPage();
    signY = 20;
  }

  const leftX = pageWidth < 230 ? 22 : 30;
  const rightX = pageWidth < 230 ? pageWidth - 78 : pageWidth - 88;

  const leftTop = opts.leftTitleTop ?? "Mengetahui,";
  const leftRole = opts.leftRole ?? `Kepala ${SCHOOL_PROFILE.nama}`;
  const leftName = opts.leftName ?? SCHOOL_PROFILE.kepsek.nama;
  const leftNip =
    opts.leftNip !== undefined
      ? opts.leftNip
      : `NIP. ${SCHOOL_PROFILE.kepsek.nipFormatted}`;

  const rightDate = opts.rightDateLine ?? formatTanggalJakarta();
  const rightRole = opts.rightRole ?? "Petugas Pengelola Presensi,";
  const rightName = opts.rightName ?? "______________________________";
  const rightSubline = opts.rightSubline ?? SCHOOL_PROFILE.nama;

  doc.setTextColor(...OFFICIAL_INK.black);
  doc.setFont("times", "normal");
  doc.setFontSize(9.5);

  // Kolom Kiri (Kepala Sekolah)
  doc.text(leftTop, leftX, signY);
  doc.text(leftRole, leftX, signY + 4.8);

  const nameY = signY + 24.5;
  doc.setFont("times", "bold");
  doc.text(leftName, leftX, nameY);
  // Garis bawah nama pejabat (standar naskah dinas)
  const leftNameW = doc.getTextWidth(leftName);
  doc.setDrawColor(...OFFICIAL_INK.black);
  doc.setLineWidth(0.25);
  doc.line(leftX, nameY + 0.9, leftX + leftNameW, nameY + 0.9);

  if (leftNip) {
    doc.setFont("times", "normal");
    doc.setFontSize(9);
    doc.text(leftNip, leftX, nameY + 4.8);
  }

  // Kolom Kanan (Petugas / Penanggung Jawab)
  doc.setFont("times", "normal");
  doc.setFontSize(9.5);
  doc.text(rightDate, rightX, signY);
  doc.text(rightRole, rightX, signY + 4.8);

  const isBlankLine = rightName.startsWith("_");
  doc.setFont("times", isBlankLine ? "normal" : "bold");
  doc.text(rightName, rightX, nameY);
  if (!isBlankLine) {
    const rightNameW = doc.getTextWidth(rightName);
    doc.line(rightX, nameY + 0.9, rightX + rightNameW, nameY + 0.9);
  }

  if (rightSubline) {
    doc.setFont("times", "normal");
    doc.setFontSize(9);
    doc.text(rightSubline, rightX, nameY + 4.8);
  }
}

/**
 * Menerapkan footer resmi tipis bernomor halaman di seluruh halaman dokumen.
 */
export function applyOfficialPageFooters(
  doc: any,
  documentLabel: string,
  printedAt?: string,
): void {
  const totalPages: number = doc.internal.getNumberOfPages();
  const pageWidth: number = doc.internal.pageSize.getWidth();
  const pageHeight: number = doc.internal.pageSize.getHeight();
  const stamp = printedAt || formatWibTimestamp();

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(190, 196, 204);
    doc.setLineWidth(0.2);
    doc.line(PDF_MARGIN_X, pageHeight - 13, pageWidth - PDF_MARGIN_X, pageHeight - 13);

    doc.setFont("times", "italic");
    doc.setFontSize(7.8);
    doc.setTextColor(...OFFICIAL_INK.subtle);
    doc.text(
      `${SCHOOL_PROFILE.nama} — ${documentLabel} · Dicetak ${stamp}`,
      PDF_MARGIN_X,
      pageHeight - 8.5,
    );

    doc.setFont("times", "normal");
    doc.text(
      `Halaman ${p} dari ${totalPages}`,
      pageWidth - PDF_MARGIN_X,
      pageHeight - 8.5,
      { align: "right" },
    );
  }
}
