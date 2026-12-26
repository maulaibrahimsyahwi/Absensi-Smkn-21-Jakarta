import { SCHOOL_PROFILE } from "../constants/schoolProfile";
import { csvSafe } from "./exportUtils";
import {
  applyOfficialPageFooters,
  drawOfficialHeader,
  drawOfficialSignatureBlock,
  formatWibTimestamp,
  getOfficialTableOptions,
  loadSchoolLogoPng,
  OFFICIAL_INK,
  PDF_MARGIN_X,
} from "./officialPdfLayout";
import type { PerpusStatistikData } from "../components/perpus/perpusConstants";
import type { PresensiPerpusRecord } from "../types/presensi";

function autoFitWorksheet(
  XLSX: typeof import("xlsx"),
  rows: Array<Array<string | number>>,
) {
  const ws = XLSX.utils.aoa_to_sheet(
    rows.map((r) => r.map((cell) => csvSafe(cell))),
  );
  const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0);
  const widths = Array.from({ length: maxCols }, (_, colIdx) => {
    const maxLen = rows.reduce(
      (len, r) => Math.max(len, String(r[colIdx] ?? "").length),
      8,
    );
    return { wch: Math.min(Math.max(maxLen + 3, 10), 42) };
  });
  ws["!cols"] = widths;
  return ws;
}

function getFileSafePeriode(label: string): string {
  return (label || "Periode").replace(/[^a-zA-Z0-9_-]+/g, "_");
}

function getWibPrintedStr(): string {
  try {
    return (
      new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
        .format(new Date())
        .replace(/\./g, ":") + " WIB"
    );
  } catch {
    return new Date().toLocaleString("id-ID") + " WIB";
  }
}

/**
 * Ekspor Laporan Statistik & Riwayat Kunjungan Perpustakaan ke Excel (.xlsx) 3 Sheet.
 */
export async function exportPerpusStatistikExcel(
  stats: PerpusStatistikData,
  visits: PresensiPerpusRecord[],
): Promise<void> {
  const XLSX = await import("xlsx");
  const r = stats.ringkasan;
  const periodeLabel = stats.periode?.label || "Periode Terpilih";
  const tag = getFileSafePeriode(periodeLabel);

  // Sheet 1: Ringkasan & Statistik
  const summaryAoA: Array<Array<string | number>> = [
    ["LAPORAN STATISTIK KEHADIRAN PERPUSTAKAAN"],
    [SCHOOL_PROFILE.namaResmiKop],
    [`Periode: ${periodeLabel}`, `${getWibPrintedStr()}`],
    [],
    ["RINGKASAN UTAMA", "NILAI", "KETERANGAN"],
    [
      "Total Kunjungan",
      r.total_kunjungan,
      `Rata-rata ${r.rata_rata_harian} kunjungan/hari aktif`,
    ],
    [
      "Anggota Sekolah",
      r.total_anggota,
      `${r.persen_anggota}% (${r.pengunjung_unik_anggota} siswa unik)`,
    ],
    ["Tamu Sekolah", r.total_tamu, `${r.persen_tamu}% (Buku Tamu Digital)`],
    [
      "Hari Aktif Layanan",
      r.hari_aktif,
      "Jumlah hari dengan kunjungan tercatat",
    ],
    [
      "Kunjungan Hari Ini (WIB)",
      r.hari_ini_total,
      `${r.hari_ini_anggota} Anggota · ${r.hari_ini_tamu} Tamu`,
    ],
    [],
    [
      "DISTRIBUSI JAM KUNJUNGAN (07:00 - 15:00 WIB)",
      "ANGGOTA",
      "TAMU",
      "TOTAL",
    ],
    ...(stats.jam_sibuk || []).map((j) => [
      `${j.jam} WIB`,
      j.anggota,
      j.tamu,
      j.jumlah,
    ]),
    [],
    ["KELAS PALING AKTIF (ANGGOTA)", "JUMLAH KUNJUNGAN", "PERSENTASE"],
    ...(stats.kelas_teraktif?.length
      ? stats.kelas_teraktif.map((k) => [k.kelas, k.jumlah, `${k.persen}%`])
      : [["Belum ada data", 0, "0%"]]),
    [],
    ["TUJUAN / KEPERLUAN KUNJUNGAN", "ANGGOTA", "TAMU", "TOTAL", "PERSENTASE"],
    ...(stats.keperluan_terbanyak?.length
      ? stats.keperluan_terbanyak.map((k) => [
          k.keperluan,
          k.anggota,
          k.tamu,
          k.jumlah,
          `${k.persen}%`,
        ])
      : [["Belum ada data", 0, 0, 0, "0%"]]),
    [],
    ["KATEGORI TAMU SEKOLAH", "JUMLAH KUNJUNGAN", "PERSENTASE"],
    ...(stats.instansi_tamu?.length
      ? stats.instansi_tamu.map((i) => [i.instansi, i.jumlah, `${i.persen}%`])
      : [["Belum ada data", 0, "0%"]]),
  ];

  // Sheet 2: Tren Kunjungan
  const trenAoA: Array<Array<string | number>> = [
    [
      stats.periode?.mode === "tahun" ? "Bulan" : "Tanggal",
      "Anggota Sekolah",
      "Tamu Sekolah",
      "Total Kunjungan",
    ],
    ...(stats.tren || []).map((t) => [
      t.full_label,
      t.anggota,
      t.tamu,
      t.total,
    ]),
  ];

  // Sheet 3: Daftar Kunjungan
  const visitAoA: Array<Array<string | number>> = [
    [
      "No",
      "Waktu Kunjungan (WIB)",
      "Kategori",
      "NIS / Kontak",
      "Nama Pengunjung",
      "Kelas / Asal Instansi",
      "Tujuan / Keperluan",
    ],
    ...visits.map((item, idx) => {
      const isTamu = item.tipe_pengunjung === "tamu" || item.siswa_id == null;
      return [
        idx + 1,
        item.waktu || "-",
        isTamu ? "Tamu Sekolah" : "Anggota Sekolah",
        isTamu ? item.kontak_tamu || "-" : item.nis || "-",
        item.nama || "-",
        isTamu
          ? item.status_instansi || item.kelas || "Tamu Sekolah"
          : item.kelas || "-",
        item.keperluan || "-",
      ];
    }),
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    autoFitWorksheet(XLSX, summaryAoA),
    "Ringkasan Statistik",
  );
  XLSX.utils.book_append_sheet(
    wb,
    autoFitWorksheet(XLSX, trenAoA),
    "Tren Kunjungan",
  );
  XLSX.utils.book_append_sheet(
    wb,
    autoFitWorksheet(XLSX, visitAoA),
    "Daftar Kunjungan",
  );

  XLSX.writeFile(wb, `statistik_perpustakaan_${tag}.xlsx`);
}

/**
 * Ekspor Laporan Statistik & Riwayat Kunjungan Perpustakaan ke PDF resmi ber-KOP SMKN 21 Jakarta.
 */
export async function exportPerpusStatistikPdf(
  stats: PerpusStatistikData,
  visits: PresensiPerpusRecord[],
): Promise<void> {
  const [{ default: jsPDF }, { default: autoTable }, logoDataUrl] =
    await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
      loadSchoolLogoPng(),
    ]);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageHeight = doc.internal.pageSize.getHeight();
  const r = stats.ringkasan;
  const periodeLabel = stats.periode?.label || "Periode Terpilih";
  const tag = getFileSafePeriode(periodeLabel);
  const printedAt = formatWibTimestamp();

  const drawSectionHeading = (
    heading: string,
    afterY: number,
    minSpace = 38,
  ): number => {
    let y = afterY + 6.5;
    if (y > pageHeight - minSpace) {
      doc.addPage();
      y = 18;
    }
    doc.setFont("times", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...OFFICIAL_INK.black);
    doc.text(heading, PDF_MARGIN_X, y);
    return y + 2.2;
  };

  // KOP Surat Resmi + Logo SMKN 21 Jakarta
  const startY = drawOfficialHeader(doc, {
    title: "LAPORAN STATISTIK DAN KUNJUNGAN PERPUSTAKAAN",
    subtitle: `Periode: ${periodeLabel}`,
    metaLeft: `Unit Layanan : Perpustakaan ${SCHOOL_PROFILE.nama}`,
    metaRight: `${printedAt}`,
    logoDataUrl,
  });

  // I. Ringkasan Kunjungan
  doc.setFont("times", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...OFFICIAL_INK.black);
  doc.text("I. Ringkasan Kunjungan", PDF_MARGIN_X, startY + 1.5);

  autoTable(
    doc,
    getOfficialTableOptions({
      startY: startY + 3.5,
      head: [["No", "Indikator Layanan", "Jumlah", "Keterangan"]],
      body: [
        [
          "1",
          "Total Kunjungan Periode",
          String(r.total_kunjungan),
          `${r.hari_aktif} hari aktif (rata-rata ${r.rata_rata_harian} kunjungan/hari)`,
        ],
        [
          "2",
          "Anggota Sekolah (Siswa)",
          `${r.total_anggota} (${r.persen_anggota}%)`,
          `${r.pengunjung_unik_anggota} siswa unik berkunjung`,
        ],
        [
          "3",
          "Tamu Sekolah (Buku Tamu)",
          `${r.total_tamu} (${r.persen_tamu}%)`,
          "Tercatat melalui buku tamu digital bertanda tangan",
        ],
      ],
      columnStyles: {
        0: { halign: "center", cellWidth: 10 },
        1: { halign: "left", cellWidth: 52, fontStyle: "bold" },
        2: { halign: "center", cellWidth: 34, fontStyle: "bold" },
        3: { halign: "left" },
      },
    }),
  );

  // II. Distribusi Jam Kunjungan (07.00 - 15.00 WIB)
  let nextY = drawSectionHeading(
    "II. Distribusi Jam Kunjungan (07.00 – 15.00 WIB)",
    (doc as any).lastAutoTable?.finalY || 78,
    55,
  );
  const jamList = stats.jam_sibuk || [];
  const totalJamAnggota = jamList.reduce((acc, j) => acc + (j.anggota || 0), 0);
  const totalJamTamu = jamList.reduce((acc, j) => acc + (j.tamu || 0), 0);
  const totalJamAll = jamList.reduce((acc, j) => acc + (j.jumlah || 0), 0);

  autoTable(
    doc,
    getOfficialTableOptions({
      startY: nextY,
      head: [
        [
          "Jam Layanan (WIB)",
          "Anggota Sekolah",
          "Tamu Sekolah",
          "Total Kunjungan",
        ],
      ],
      body: jamList.map((j) => [
        `${j.jam} WIB`,
        String(j.anggota),
        String(j.tamu),
        String(j.jumlah),
      ]),
      foot: [
        [
          "JUMLAH",
          String(totalJamAnggota),
          String(totalJamTamu),
          String(totalJamAll),
        ],
      ],
      showFoot: "lastPage",
      styles: { fontSize: 8.2, cellPadding: 1.8 },
      footStyles: { halign: "center" },
      columnStyles: {
        0: { halign: "center", cellWidth: 46 },
        1: { halign: "center" },
        2: { halign: "center" },
        3: { halign: "center", fontStyle: "bold" },
      },
    }),
  );

  // III. Kelas Paling Aktif & Tujuan Kunjungan Terbanyak
  nextY = drawSectionHeading(
    "III. Kelas Paling Aktif & Tujuan Kunjungan Terbanyak",
    (doc as any).lastAutoTable?.finalY || 145,
    48,
  );

  const topRowsCount = Math.max(
    stats.kelas_teraktif?.length || 0,
    stats.keperluan_terbanyak?.length || 0,
    1,
  );
  const combinedBreakdown = Array.from({ length: topRowsCount }, (_, i) => {
    const kls = stats.kelas_teraktif?.[i];
    const kep = stats.keperluan_terbanyak?.[i];
    return [
      String(i + 1),
      kls ? `${kls.kelas} (${kls.jumlah} kunjungan · ${kls.persen}%)` : "-",
      kep ? `${kep.keperluan} (${kep.jumlah} kunjungan · ${kep.persen}%)` : "-",
    ];
  });

  autoTable(
    doc,
    getOfficialTableOptions({
      startY: nextY,
      head: [
        ["No", "Kelas Paling Aktif (Anggota)", "Tujuan / Keperluan Terbanyak"],
      ],
      body: combinedBreakdown,
      styles: { fontSize: 8.2, cellPadding: 1.9 },
      columnStyles: {
        0: { halign: "center", cellWidth: 10 },
        1: { halign: "left" },
        2: { halign: "left" },
      },
    }),
  );

  // IV. Daftar Riwayat Kunjungan Periode
  if (visits.length > 0) {
    nextY = drawSectionHeading(
      `IV. Daftar Riwayat Kunjungan (${visits.length} Catatan)`,
      (doc as any).lastAutoTable?.finalY || 190,
      45,
    );

    autoTable(
      doc,
      getOfficialTableOptions({
        startY: nextY,
        head: [
          [
            "No",
            "Waktu (WIB)",
            "Kategori",
            "Nama Pengunjung",
            "Kelas / Instansi",
            "Tujuan / Keperluan",
          ],
        ],
        body: visits.map((v, idx) => {
          const isTamu = v.tipe_pengunjung === "tamu" || v.siswa_id == null;
          return [
            String(idx + 1),
            v.waktu || "-",
            isTamu ? "Tamu" : "Anggota",
            v.nama || "-",
            isTamu
              ? v.status_instansi || v.kelas || "Tamu Sekolah"
              : v.kelas || "-",
            v.keperluan || "-",
          ];
        }),
        styles: { fontSize: 7.8, cellPadding: 1.7 },
        columnStyles: {
          0: { halign: "center", cellWidth: 9 },
          1: { halign: "center", cellWidth: 31 },
          2: { halign: "center", cellWidth: 18 },
          3: { halign: "left" },
          4: { halign: "left", cellWidth: 34 },
          5: { halign: "left", cellWidth: 38 },
        },
      }),
    );
  }

  // Blok Pengesahan Resmi Kepala Sekolah & Petugas Perpustakaan
  const lastY = (doc as any).lastAutoTable?.finalY || 190;
  drawOfficialSignatureBlock(doc, {
    afterY: lastY,
    rightRole: "Kepala / Petugas Perpustakaan,",
    rightName: "______________________________",
    rightSubline: `Perpustakaan ${SCHOOL_PROFILE.nama}`,
  });

  applyOfficialPageFooters(
    doc,
    `Laporan Statistik Perpustakaan (${periodeLabel})`,
    printedAt,
  );

  doc.save(`statistik_perpustakaan_${tag}.pdf`);
}
