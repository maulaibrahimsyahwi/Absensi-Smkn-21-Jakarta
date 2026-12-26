import { getStatusPembinaan } from "../data/pelanggaranData";
import {
  applyOfficialPageFooters,
  drawOfficialHeader,
  drawOfficialSignatureBlock,
  formatWibTimestamp,
  getOfficialTableOptions,
  loadSchoolLogoPng,
} from "./officialPdfLayout";

export interface PeriodeInfo {
  periodeMode?: string;
  namaBulanTerpilih?: string;
  selectedTahun?: string | number;
}

export interface ExportDatasets {
  filteredSiswa?: Array<Record<string, any>>;
  filteredHarian?: Array<Record<string, any>>;
  filteredPerpus?: Array<Record<string, any>>;
  filteredPengajuan?: Array<Record<string, any>>;
  filteredIzinPiket?: Array<Record<string, any>>;
  filteredPelanggaran?: Array<Record<string, any>>;
  records?: Array<Record<string, any>>;
  stafList?: Array<Record<string, any>>;
  [key: string]: any;
}

/**
 * Sanitizer pencegah CSV Formula Injection (Excel command execution)
 */
export const csvSafe = (val: unknown): string | number => {
  if (typeof val === "number") return val;
  if (val === null || val === undefined) return "";
  const str = String(val);
  // Blokir formula Excel/CSV termasuk bila diawali spasi/tab/newline (AUD-16)
  if (/^[\s]*([=+@\t\r\n]|-(?!\d+(\.\d+)?$))/.test(str)) {
    return `'${str}`;
  }
  return str;
};

/**
 * Utilitas ekspor data rekapitulasi ke format spreadsheet (XLSX, XLS, atau CSV).
 * Menggunakan dynamic import XLSX untuk menghemat ukuran bundle awal.
 */
export async function exportSpreadsheet(
  format = "xlsx",
  activeTab: string,
  datasets: ExportDatasets,
  periodeInfo: PeriodeInfo,
): Promise<void> {
  const {
    filteredSiswa = [],
    filteredHarian = [],
    filteredPerpus = [],
    filteredPengajuan = [],
    filteredIzinPiket = [],
  } = datasets;
  const { periodeMode, namaBulanTerpilih, selectedTahun } = periodeInfo;

  let headers: string[] = [];
  let rows: Array<Array<string | number>> = [];
  const periodeTag =
    periodeMode === "bulan"
      ? `${namaBulanTerpilih}_${selectedTahun}`
      : `Tahun_${selectedTahun}`;
  let filename = "";
  let sheetName = "Rekap Data";

  if (activeTab === "rekap_siswa") {
    sheetName = "Rekap Siswa";
    filename = `rekap_kehadiran_${periodeTag}`;
    headers = [
      "No",
      "NIS",
      "Nama Siswa",
      "Kelas",
      "Tepat Waktu",
      "Terlambat",
      "Sakit",
      "Izin",
      "Alpa",
      "Total Hadir",
      "Kunjungan Perpus",
      "Status Aktivitas",
    ];
    rows = filteredSiswa.map((item, index) => [
      index + 1,
      item.nis,
      item.nama,
      item.kelas,
      item.tepat_waktu,
      item.terlambat,
      item.sakit || 0,
      item.izin || 0,
      item.alpa || 0,
      item.total_hadir,
      item.kunjungan_perpus,
      item.total_hadir > 0 ? "Aktif Presensi" : "Nir-Kehadiran",
    ]);
  } else if (activeTab === "riwayat_harian") {
    sheetName = "Presensi Harian";
    filename = `riwayat_presensi_harian_${periodeTag}`;
    headers = [
      "No",
      "Waktu Presensi",
      "NIS",
      "Nama Siswa",
      "Kelas",
      "Status Kehadiran",
    ];
    rows = filteredHarian.map((item, index) => [
      index + 1,
      item.waktu,
      item.nis || "-",
      item.nama,
      item.kelas,
      item.status,
    ]);
  } else if (activeTab === "riwayat_perpus") {
    sheetName = "Kunjungan Perpus";
    filename = `riwayat_perpustakaan_${periodeTag}`;
    headers = [
      "No",
      "Waktu Kunjungan",
      "Kategori",
      "NIS / Kontak",
      "Nama Pengunjung",
      "Kelas / Asal Instansi",
      "Tujuan / Keperluan",
    ];
    rows = filteredPerpus.map((item, index) => {
      const isTamu = item.tipe_pengunjung === "tamu" || item.siswa_id == null;
      return [
        index + 1,
        item.waktu,
        isTamu ? "Tamu Sekolah" : "Anggota Sekolah",
        isTamu ? item.kontak_tamu || "-" : item.nis || "-",
        item.nama,
        isTamu
          ? item.status_instansi || item.kelas || "Tamu Sekolah"
          : item.kelas,
        item.keperluan,
      ];
    });
  } else if (activeTab === "verifikasi_izin") {
    sheetName = "Verifikasi Izin";
    filename = `pengajuan_izin_sakit_${periodeTag}`;
    headers = [
      "No",
      "Waktu Pengajuan",
      "NIS",
      "Nama Siswa",
      "Kelas",
      "Jenis",
      "Tanggal Mulai",
      "Tanggal Selesai",
      "Alasan",
      "Status Verifikasi",
      "Catatan Guru",
      "Latitude",
      "Longitude",
      "Tautan Google Maps",
    ];
    rows = filteredPengajuan.map((item, index) => [
      index + 1,
      item.created_at,
      item.nis,
      item.nama,
      item.kelas,
      item.jenis,
      item.tanggal_mulai,
      item.tanggal_selesai,
      item.alasan,
      item.status_pengajuan,
      item.catatan_guru || "-",
      item.latitude || "-",
      item.longitude || "-",
      item.latitude && item.longitude
        ? `https://www.google.com/maps?q=${item.latitude},${item.longitude}`
        : "-",
    ]);
  } else if (activeTab === "izin_piket") {
    sheetName = "Izin Meja Piket";
    filename = `izin_meja_piket_${periodeTag}`;
    headers = [
      "No",
      "Waktu Diterbitkan",
      "NIS",
      "Nama Siswa",
      "Kelas",
      "Keperluan",
      "Jam Ke-",
      "Hari",
      "Tanggal",
      "Alasan",
      "Petugas Piket",
    ];
    rows = filteredIzinPiket.map((item, index) => [
      index + 1,
      item.created_at,
      item.nis,
      item.nama,
      item.kelas,
      item.tipe,
      item.jam_ke,
      item.hari,
      item.tanggal_formatted || item.tanggal,
      item.alasan,
      item.petugas_piket,
    ]);
  } else if (activeTab === "pelanggaran_siswa") {
    sheetName = "Catatan Pelanggaran";
    filename = `buku_catatan_pelanggaran_${periodeTag}`;
    headers = [
      "No",
      "Waktu Kejadian",
      "NIS",
      "Nama Siswa",
      "Kelas",
      "Kategori",
      "Jenis Pelanggaran",
      "Poin",
      "Guru Penegur",
      "Keterangan",
    ];
    const rawList = datasets.filteredPelanggaran || datasets.records || [];
    const dataList = rawList.filter(
      (item) =>
        item.status_verifikasi !== "Menunggu Konfirmasi" &&
        item.status !== "Menunggu Konfirmasi",
    );
    rows = dataList.map((item, index) => [
      index + 1,
      item.tanggal_waktu_formatted || item.tanggal_waktu,
      item.nis,
      item.nama_siswa || item.nama,
      item.kelas,
      item.kategori || "Pelanggaran",
      item.jenis_pelanggaran,
      item.poin,
      item.nama_penanggung_jawab || "-",
      item.keterangan || "-",
    ]);
  } else if (activeTab === "manajemen_piket") {
    sheetName = "Daftar Staf";
    filename = `daftar_staf_guru_piket_${periodeTag}`;
    headers = [
      "No",
      "Username",
      "Nama Lengkap",
      "Role / Wewenang",
      "Tanda Tangan Digital",
    ];
    const staf = datasets.stafList || [];
    rows = staf.map((item, index) => [
      index + 1,
      item.username,
      item.nama,
      item.role === "admin" ? "Administrator" : "Guru Piket",
      item.has_signature ? "Tersedia" : "Belum Ada",
    ]);
  }

  try {
    const XLSX = await import("xlsx");
    const sanitizedRows =
      format === "csv" ? rows.map((r) => r.map((c) => csvSafe(c))) : rows;
    const worksheetData = [headers, ...sanitizedRows];
    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);

    // Auto-width kolom agar tampilan di Microsoft Excel rapi
    const colWidths = headers.map((h, colIdx) => {
      const maxLen = Math.max(
        h.length,
        ...rows.map((r) => String(r[colIdx] ?? "").length),
      );
      return { wch: Math.min(Math.max(maxLen + 3, 10), 40) };
    });
    worksheet["!cols"] = colWidths;

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

    const bookType = (format === "xls" ? "biff8" : format) as any;
    XLSX.writeFile(workbook, `${filename}.${format}`, { bookType });
  } catch (err) {
    console.error("Gagal mengekspor data spreadsheet:", err);
  }
}

/**
 * Utilitas ekspor data rekapitulasi ke format PDF resmi bertema SMKN 21 Jakarta.
 * Menggunakan dynamic import jsPDF dan jspdf-autotable.
 */
export async function exportPdf(
  activeTab: string,
  datasets: ExportDatasets,
  periodeInfo: PeriodeInfo,
): Promise<void> {
  const {
    filteredSiswa = [],
    filteredHarian = [],
    filteredPerpus = [],
    filteredPengajuan = [],
    filteredIzinPiket = [],
  } = datasets;
  const { periodeMode, namaBulanTerpilih, selectedTahun } = periodeInfo;

  const periodeLabel =
    periodeMode === "bulan"
      ? `${namaBulanTerpilih} ${selectedTahun}`
      : `Tahun ${selectedTahun}`;
  const periodeTag =
    periodeMode === "bulan"
      ? `${namaBulanTerpilih}_${selectedTahun}`
      : `Tahun_${selectedTahun}`;

  let title = "";
  let orientation: "portrait" | "landscape" = "portrait";
  let headers: string[] = [];
  let rows: Array<Array<string | number>> = [];
  let filename = "";

  if (activeTab === "rekap_siswa") {
    title = "LAPORAN REKAPITULASI KEHADIRAN SISWA";
    orientation = "landscape";
    filename = `rekap_kehadiran_${periodeTag}.pdf`;
    headers = [
      "No",
      "NIS",
      "Nama Siswa",
      "Kelas",
      "Tepat Waktu",
      "Terlambat",
      "Sakit",
      "Izin",
      "Alpa",
      "Total Hadir",
      "Perpus",
      "Status",
    ];
    rows = filteredSiswa.map((item, index) => [
      index + 1,
      item.nis,
      item.nama,
      item.kelas,
      item.tepat_waktu,
      item.terlambat,
      item.sakit || 0,
      item.izin || 0,
      item.alpa || 0,
      item.total_hadir,
      item.kunjungan_perpus,
      item.total_hadir > 0 ? "Aktif" : "Nir-Hadir",
    ]);
  } else if (activeTab === "riwayat_harian") {
    title = "LOG RIWAYAT PRESENSI HARIAN SISWA";
    orientation = "portrait";
    filename = `riwayat_presensi_harian_${periodeTag}.pdf`;
    headers = ["No", "Waktu Presensi", "NIS", "Nama Siswa", "Kelas", "Status"];
    rows = filteredHarian.map((item, index) => [
      index + 1,
      item.waktu,
      item.nis || "-",
      item.nama,
      item.kelas,
      item.status,
    ]);
  } else if (activeTab === "riwayat_perpus") {
    title = "LOG KUNJUNGAN PERPUSTAKAAN SEKOLAH";
    orientation = "landscape";
    filename = `riwayat_perpustakaan_${periodeTag}.pdf`;
    headers = [
      "No",
      "Waktu Kunjungan",
      "Kategori",
      "NIS / Kontak",
      "Nama Pengunjung",
      "Kelas / Asal Instansi",
      "Tujuan / Keperluan",
    ];
    rows = filteredPerpus.map((item, index) => {
      const isTamu = item.tipe_pengunjung === "tamu" || item.siswa_id == null;
      return [
        index + 1,
        item.waktu,
        isTamu ? "Tamu Sekolah" : "Anggota Sekolah",
        isTamu ? item.kontak_tamu || "-" : item.nis || "-",
        item.nama,
        isTamu
          ? item.status_instansi || item.kelas || "Tamu Sekolah"
          : item.kelas,
        item.keperluan,
      ];
    });
  } else if (activeTab === "verifikasi_izin") {
    title = "LOG PENGAJUAN SURAT IZIN & SAKIT";
    orientation = "landscape";
    filename = `pengajuan_izin_sakit_${periodeTag}.pdf`;
    headers = [
      "No",
      "Tgl Pengajuan",
      "NIS",
      "Nama Siswa",
      "Kelas",
      "Jenis",
      "Tgl Mulai",
      "Tgl Selesai",
      "Alasan",
      "Status",
    ];
    rows = filteredPengajuan.map((item, index) => [
      index + 1,
      item.created_at ? String(item.created_at).substring(0, 16) : "-",
      item.nis,
      item.nama,
      item.kelas,
      item.jenis,
      item.tanggal_mulai,
      item.tanggal_selesai,
      item.alasan,
      item.status_pengajuan,
    ]);
  } else if (activeTab === "izin_piket") {
    title = "LOG SURAT IZIN MEJA PIKET (MASUK / MENINGGALKAN KELAS)";
    orientation = "landscape";
    filename = `izin_meja_piket_${periodeTag}.pdf`;
    headers = [
      "No",
      "Waktu",
      "NIS",
      "Nama Siswa",
      "Kelas",
      "Keperluan",
      "Jam Ke-",
      "Hari / Tanggal",
      "Alasan",
      "Petugas Piket",
    ];
    rows = filteredIzinPiket.map((item, index) => [
      index + 1,
      item.created_at ? String(item.created_at).substring(0, 16) : "-",
      item.nis,
      item.nama,
      item.kelas,
      item.tipe,
      item.jam_ke,
      `${item.hari}, ${item.tanggal_formatted || item.tanggal}`,
      item.alasan,
      item.petugas_piket,
    ]);
  } else if (activeTab === "pelanggaran_siswa") {
    title = "BUKU CATATAN PELANGGARAN SISWA/I SMKN 21 JAKARTA";
    orientation = "landscape";
    filename = `buku_catatan_pelanggaran_${periodeTag}.pdf`;
    headers = [
      "No",
      "Waktu Kejadian",
      "NIS",
      "Nama Siswa",
      "Kelas",
      "Kategori",
      "Jenis Pelanggaran",
      "Poin",
      "Guru Penegur",
      "Keterangan",
    ];
    const rawList = datasets.filteredPelanggaran || datasets.records || [];
    const dataList = rawList.filter(
      (item) =>
        item.status_verifikasi !== "Menunggu Konfirmasi" &&
        item.status !== "Menunggu Konfirmasi",
    );
    rows = dataList.map((item, index) => [
      index + 1,
      item.tanggal_waktu_formatted ||
        (item.tanggal_waktu
          ? String(item.tanggal_waktu).substring(0, 16)
          : "-"),
      item.nis,
      item.nama_siswa || item.nama,
      item.kelas,
      item.kategori || "Pelanggaran",
      item.jenis_pelanggaran,
      `${item.poin} Poin`,
      item.nama_penanggung_jawab || "-",
      item.keterangan || "-",
    ]);
  } else if (activeTab === "manajemen_piket") {
    title = "DAFTAR STAF & GURU PIKET SMKN 21 JAKARTA";
    orientation = "portrait";
    filename = `daftar_staf_guru_piket_${periodeTag}.pdf`;
    headers = [
      "No",
      "Username",
      "Nama Lengkap",
      "Role / Wewenang",
      "Status TTD",
    ];
    const staf = datasets.stafList || [];
    rows = staf.map((item, index) => [
      index + 1,
      item.username,
      item.nama,
      item.role === "admin" ? "Administrator" : "Guru Piket",
      item.has_signature ? "Tersedia" : "Belum Ada",
    ]);
  }

  try {
    const [{ default: jsPDF }, { default: autoTable }, logoDataUrl] =
      await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
        loadSchoolLogoPng(),
      ]);

    const doc = new jsPDF({
      orientation,
      unit: "mm",
      format: "a4",
    });

    const printedAt = formatWibTimestamp();
    const startY = drawOfficialHeader(doc, {
      title,
      subtitle: `Periode Rekapitulasi: ${periodeLabel}`,
      metaLeft: `Jumlah Data: ${rows.length.toLocaleString("id-ID")} baris`,
      metaRight: `${printedAt}`,
      logoDataUrl,
    });

    // Penjajaran kolom & baris jumlah khusus per jenis laporan
    let columnStyles: Record<number, Record<string, any>> = {
      0: { halign: "center", cellWidth: 10 },
    };
    let footRows: Array<Array<string | number>> | undefined = undefined;

    if (activeTab === "rekap_siswa") {
      columnStyles = {
        0: { halign: "center", cellWidth: 9 },
        1: { halign: "center", cellWidth: 22 },
        2: { halign: "left" },
        3: { halign: "center", cellWidth: 22 },
        4: { halign: "center", cellWidth: 17 },
        5: { halign: "center", cellWidth: 17 },
        6: { halign: "center", cellWidth: 14 },
        7: { halign: "center", cellWidth: 14 },
        8: { halign: "center", cellWidth: 14 },
        9: { halign: "center", cellWidth: 18, fontStyle: "bold" },
        10: { halign: "center", cellWidth: 15 },
        11: { halign: "center", cellWidth: 20 },
      };
      if (filteredSiswa.length > 0) {
        const sum = (key: string) =>
          filteredSiswa.reduce((acc, it) => acc + (Number(it[key]) || 0), 0);
        footRows = [
          [
            "",
            "",
            "JUMLAH KESELURUHAN",
            `${filteredSiswa.length} siswa`,
            sum("tepat_waktu"),
            sum("terlambat"),
            sum("sakit"),
            sum("izin"),
            sum("alpa"),
            sum("total_hadir"),
            sum("kunjungan_perpus"),
            "-",
          ],
        ];
      }
    } else if (activeTab === "riwayat_harian") {
      columnStyles = {
        0: { halign: "center", cellWidth: 10 },
        1: { halign: "center", cellWidth: 34 },
        2: { halign: "center", cellWidth: 24 },
        3: { halign: "left" },
        4: { halign: "center", cellWidth: 24 },
        5: { halign: "center", cellWidth: 28 },
      };
    } else if (activeTab === "manajemen_piket") {
      columnStyles = {
        0: { halign: "center", cellWidth: 10 },
        1: { halign: "left", cellWidth: 34 },
        2: { halign: "left" },
        3: { halign: "center", cellWidth: 34 },
        4: { halign: "center", cellWidth: 28 },
      };
    } else if (activeTab === "pelanggaran_siswa") {
      columnStyles = {
        0: { halign: "center", cellWidth: 9 },
        1: { halign: "center", cellWidth: 28 },
        2: { halign: "center", cellWidth: 20 },
        4: { halign: "center", cellWidth: 20 },
        5: { halign: "center", cellWidth: 22 },
        7: { halign: "center", cellWidth: 17, fontStyle: "bold" },
      };
    }

    const tableBody =
      rows.length > 0
        ? rows
        : [
            [
              {
                content: "Tidak ada data tercatat pada periode ini.",
                colSpan: headers.length,
                styles: {
                  halign: "center" as const,
                  fontStyle: "italic" as const,
                },
              },
            ],
          ];

    autoTable(
      doc,
      getOfficialTableOptions({
        startY,
        head: [headers],
        body: tableBody,
        ...(footRows
          ? {
              foot: footRows,
              showFoot: "lastPage",
              footStyles: { halign: "center" },
              didParseCell: (hookData) => {
                if (
                  hookData.section === "foot" &&
                  hookData.column.index === 2
                ) {
                  hookData.cell.styles.halign = "left";
                }
              },
            }
          : {}),
        columnStyles,
        styles: {
          fontSize: orientation === "landscape" ? 8 : 8.5,
        },
        headStyles: {
          fontSize: orientation === "landscape" ? 8 : 8.5,
        },
      }),
    );

    const lastY = (doc as any).lastAutoTable?.finalY ?? startY + 20;
    const rightRole =
      activeTab === "riwayat_perpus"
        ? "Petugas Perpustakaan,"
        : activeTab === "izin_piket" || activeTab === "pelanggaran_siswa"
          ? "Guru Piket / Bid. Kesiswaan,"
          : "Petugas Pengelola Presensi,";

    drawOfficialSignatureBlock(doc, {
      afterY: lastY,
      rightRole,
    });

    applyOfficialPageFooters(doc, title, printedAt);

    doc.save(filename);
  } catch (err) {
    console.error("Gagal mengekspor data PDF:", err);
  }
}

export interface PelanggaranDirectOptions {
  format?: string;
  subTab?: string;
  records?: Array<Record<string, any>>;
  rekapData?: {
    daftar_siswa?: Array<Record<string, any>>;
    rekap_siswa?: Array<Record<string, any>>;
    [key: string]: any;
  } | null;
  periodeLabel?: string;
}

/**
 * Ekspor langsung untuk Buku Catatan Pelanggaran (Riwayat Transaksi & Rekap Poin Siswa).
 * Menggunakan dynamic import jsPDF & XLSX.
 */
export async function exportPelanggaranDirect({
  format = "pdf",
  subTab = "riwayat",
  records = [],
  rekapData = null,
  periodeLabel = "Semua Periode",
}: PelanggaranDirectOptions): Promise<void> {
  const isRekapPoin = subTab === "rekap_poin";
  const title = isRekapPoin
    ? "REKAPITULASI AKUMULASI POIN KEDISIPLINAN SISWA SMKN 21"
    : "BUKU CATATAN PELANGGARAN SISWA/I SMKN 21 JAKARTA";
  const filename = isRekapPoin
    ? `rekap_akumulasi_poin_siswa_${new Date().toISOString().slice(0, 10)}`
    : `buku_catatan_pelanggaran_${new Date().toISOString().slice(0, 10)}`;

  let headers: string[] = [];
  let rows: Array<Array<string | number>> = [];

  if (isRekapPoin) {
    headers = [
      "No",
      "NIS",
      "Nama Siswa",
      "Kelas",
      "Jumlah Pelanggaran",
      "Total Poin",
      "Status Pembinaan",
    ];
    const list = rekapData?.daftar_siswa || rekapData?.rekap_siswa || [];
    rows = list.map((item, index) => {
      const poin = item.poin_bersih ?? item.total_poin ?? 0;
      return [
        index + 1,
        item.nis || "-",
        item.nama_siswa || item.nama,
        item.kelas || "-",
        item.jumlah_pelanggaran || 0,
        `${poin} Poin`,
        getStatusPembinaan(poin).status,
      ];
    });
  } else {
    headers = [
      "No",
      "Waktu Kejadian",
      "NIS",
      "Nama Siswa",
      "Kelas",
      "Kategori",
      "Jenis Pelanggaran",
      "Poin",
      "Guru Penegur",
      "Keterangan",
    ];
    const validRecords = records.filter(
      (item) =>
        item.status_verifikasi !== "Menunggu Konfirmasi" &&
        item.status !== "Menunggu Konfirmasi",
    );
    rows = validRecords.map((item, index) => [
      index + 1,
      item.tanggal_waktu_formatted || item.tanggal_waktu || "-",
      item.nis || "-",
      item.nama_siswa || item.nama || "-",
      item.kelas || "-",
      item.kategori || "Pelanggaran",
      item.jenis_pelanggaran || "-",
      `${item.poin} Poin`,
      item.nama_penanggung_jawab || "-",
      item.keterangan || "-",
    ]);
  }

  if (format === "pdf") {
    try {
      const [{ default: jsPDF }, { default: autoTable }, logoDataUrl] =
        await Promise.all([
          import("jspdf"),
          import("jspdf-autotable"),
          loadSchoolLogoPng(),
        ]);

      const doc = new jsPDF({
        orientation: isRekapPoin ? "portrait" : "landscape",
        unit: "mm",
        format: "a4",
      });

      const printedAt = formatWibTimestamp();
      const startY = drawOfficialHeader(doc, {
        title,
        subtitle: `Periode / Kategori: ${periodeLabel}`,
        metaLeft: `Jumlah Data: ${rows.length.toLocaleString("id-ID")} catatan`,
        metaRight: `${printedAt}`,
        logoDataUrl,
      });

      const columnStyles: Record<number, Record<string, any>> = isRekapPoin
        ? {
            0: { halign: "center", cellWidth: 10 },
            1: { halign: "center", cellWidth: 22 },
            2: { halign: "left" },
            3: { halign: "center", cellWidth: 22 },
            4: { halign: "center", cellWidth: 24 },
            5: { halign: "center", cellWidth: 22, fontStyle: "bold" },
            6: { halign: "left", cellWidth: 42 },
          }
        : {
            0: { halign: "center", cellWidth: 9 },
            1: { halign: "center", cellWidth: 28 },
            2: { halign: "center", cellWidth: 20 },
            4: { halign: "center", cellWidth: 20 },
            5: { halign: "center", cellWidth: 22 },
            7: { halign: "center", cellWidth: 17, fontStyle: "bold" },
          };

      const tableBody =
        rows.length > 0
          ? rows
          : [
              [
                {
                  content: "Tidak ada catatan kedisiplinan pada periode ini.",
                  colSpan: headers.length,
                  styles: {
                    halign: "center" as const,
                    fontStyle: "italic" as const,
                  },
                },
              ],
            ];

      autoTable(
        doc,
        getOfficialTableOptions({
          startY,
          head: [headers],
          body: tableBody,
          columnStyles,
          styles: { fontSize: isRekapPoin ? 8.5 : 8 },
          headStyles: { fontSize: isRekapPoin ? 8.5 : 8 },
        }),
      );

      const lastY = (doc as any).lastAutoTable?.finalY ?? startY + 20;
      drawOfficialSignatureBlock(doc, {
        afterY: lastY,
        rightRole: "Wakil Kepala Sekolah Bid. Kesiswaan,",
      });

      applyOfficialPageFooters(doc, title, printedAt);

      doc.save(`${filename}.pdf`);
    } catch (err) {
      console.error("Gagal mengekspor PDF Pelanggaran:", err);
    }
  } else {
    try {
      const XLSX = await import("xlsx");
      const sanitizedRows =
        format === "csv" ? rows.map((r) => r.map((c) => csvSafe(c))) : rows;
      const worksheetData = [headers, ...sanitizedRows];
      const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
      const colWidths = headers.map((h, colIdx) => {
        const maxLen = Math.max(
          h.length,
          ...rows.map((r) => String(r[colIdx] ?? "").length),
        );
        return { wch: Math.min(Math.max(maxLen + 3, 10), 40) };
      });
      worksheet["!cols"] = colWidths;
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(
        workbook,
        worksheet,
        isRekapPoin ? "Rekap Poin" : "Catatan Pelanggaran",
      );
      const bookType = (format === "xls" ? "biff8" : format) as any;
      XLSX.writeFile(workbook, `${filename}.${format}`, { bookType });
    } catch (err) {
      console.error("Gagal mengekspor Spreadsheet Pelanggaran:", err);
    }
  }
}
