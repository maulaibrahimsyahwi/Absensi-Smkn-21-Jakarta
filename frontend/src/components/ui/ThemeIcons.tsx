import React from "react";

export interface ThemeIconProps {
  className?: string;
}

/** Ikon beranda rumah/grid biru duotone (Beranda / Ringkasan) */
export function HomeDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M3.5 10.6 11.1 4a1.4 1.4 0 0 1 1.8 0l7.6 6.6a1.1 1.1 0 0 1-.72 1.93H18.5V19a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-6.47H4.22a1.1 1.1 0 0 1-.72-1.93Z"
        fill="#2563EB"
      />
      <rect x="9.6" y="13.2" width="4.8" height="7.8" rx="1.6" fill="#DBEAFE" />
    </svg>
  );
}

/** Ikon topi toga biru solid untuk lencana NIS, Kelas, & Tahun Ajaran */
export function GradCapBadgeIcon({ className = "w-4 h-4" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M12 3.5 2.2 8.2a.8.8 0 0 0 0 1.44L12 14.3l9.8-4.66a.8.8 0 0 0 0-1.44L12 3.5Z"
        fill="#2563EB"
      />
      <path
        d="M6.2 12.2v4.3c0 1.5 2.6 2.8 5.8 2.8s5.8-1.3 5.8-2.8v-4.3L12 15l-5.8-2.8Z"
        fill="#60A5FA"
      />
      <path d="M20.2 10.2v5.2" stroke="#2563EB" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="20.2" cy="16.2" r="1.2" fill="#2563EB" />
    </svg>
  );
}

/** Ikon dokumen lembut untuk tombol pil & Laporan */
export function DocPillIcon({ className = "w-4 h-4" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="4" y="3" width="16" height="18" rx="4" fill="#DBEAFE" />
      <rect x="4" y="3" width="16" height="18" rx="4" stroke="#2563EB" strokeWidth="1.6" />
      <path
        d="M8.2 9h7.6M8.2 12.5h7.6M8.2 16h4.8"
        stroke="#2563EB"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Ikon perisai peringatan rose duotone (Kedisiplinan / Pelanggaran) */
export function ShieldAlertPillIcon({ className = "w-4 h-4" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M12 2.8 4.8 5.6v5.7c0 4.6 3.1 8.3 7.2 9.9 4.1-1.6 7.2-5.3 7.2-9.9V5.6L12 2.8Z"
        fill="#FFE4E6"
        stroke="#E11D48"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M12 8.2v4.3" stroke="#E11D48" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="12" cy="15.5" r="1.05" fill="#E11D48" />
    </svg>
  );
}

/** Ikon kalender centang biru duotone (Status Presensi & Tepat Waktu) */
export function CalendarCheckDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="3" y="5" width="18" height="16" rx="4.5" fill="#2563EB" />
      <path d="M3 9.5h18" stroke="#93C5FD" strokeWidth="1.5" />
      <rect x="7" y="2.5" width="2.4" height="4.5" rx="1.2" fill="#1D4ED8" />
      <rect x="14.6" y="2.5" width="2.4" height="4.5" rx="1.2" fill="#1D4ED8" />
      <path
        d="m8.8 14.6 2.2 2.1 4.3-4.2"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Ikon grafik batang 3-kolom biru bulat (Rekap, Kehadiran & Riwayat) */
export function BarChartDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="3.5" y="12.5" width="4.5" height="8" rx="2" fill="#60A5FA" />
      <rect x="9.75" y="8" width="4.5" height="12.5" rx="2" fill="#3B82F6" />
      <rect x="16" y="3.5" width="4.5" height="17" rx="2" fill="#2563EB" />
    </svg>
  );
}

/** Ikon buku terbuka biru duotone (Buku Saku Kedisiplinan & Perpustakaan) */
export function BookOpenDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M3 6.2A2.2 2.2 0 0 1 5.2 4h4.3A2.5 2.5 0 0 1 12 6.5v13a2 2 0 0 0-2-2H5.2A2.2 2.2 0 0 1 3 15.3V6.2Z"
        fill="#3B82F6"
      />
      <path
        d="M21 6.2A2.2 2.2 0 0 0 18.8 4h-4.3A2.5 2.5 0 0 0 12 6.5v13a2 2 0 0 1 2-2h4.8A2.2 2.2 0 0 0 21 15.3V6.2Z"
        fill="#2563EB"
      />
      <path
        d="M6.2 8.5h3.2M6.2 11.8h3.2M14.6 8.5h3.2M14.6 11.8h3.2"
        stroke="#DBEAFE"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Ikon jam amber bulat solid (Terlambat / Jadwal) */
export function ClockAmberDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <circle cx="12" cy="12" r="9.2" fill="#F59E0B" />
      <circle cx="12" cy="12" r="7.2" fill="#FBBF24" />
      <path
        d="M12 7.5v4.8l3.2 1.9"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Ikon silang biru solid membulat (Sakit) */
export function SakitBlueDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M7.2 7.2 16.8 16.8M16.8 7.2 7.2 16.8"
        stroke="#2563EB"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Ikon kalender ungu solid dengan centang putih (Izin / Menunggu) */
export function IzinPurpleDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="3" y="5" width="18" height="16" rx="4.5" fill="#7C3AED" />
      <path d="M3 9.5h18" stroke="#C4B5FD" strokeWidth="1.5" />
      <rect x="7" y="2.5" width="2.4" height="4.5" rx="1.2" fill="#6D28D9" />
      <rect x="14.6" y="2.5" width="2.4" height="4.5" rx="1.2" fill="#6D28D9" />
      <path
        d="m8.8 14.6 2.2 2.1 4.3-4.2"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Ikon bintang membulat rose solid (Alpa / Konfirmasi) */
export function AlpaRoseDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M11.1 3.8a1 1 0 0 1 1.8 0l2.1 4.2 4.6.7a1 1 0 0 1 .55 1.7l-3.35 3.25.8 4.6a1 1 0 0 1-1.45 1.05L12 17.1l-4.15 2.2a1 1 0 0 1-1.45-1.05l.8-4.6L3.85 10.4a1 1 0 0 1 .55-1.7l4.6-.7 2.1-4.2Z"
        fill="#F43F5E"
      />
    </svg>
  );
}

/** Ikon piala emas lembut (Prestasi & Status Pembinaan) */
export function TrophyGoldDuotoneIcon({ className = "w-4 h-4" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M7 4h10v6a5 5 0 0 1-10 0V4Z"
        fill="#FBBF24"
        stroke="#F59E0B"
        strokeWidth="1.2"
      />
      <path
        d="M7 6H4.8a1.5 1.5 0 0 0-1.5 1.6c.2 2.3 1.5 3.9 3.7 4.2M17 6h2.2a1.5 1.5 0 0 1 1.5 1.6c-.2 2.3-1.5 3.9-3.7 4.2"
        stroke="#F59E0B"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path d="M12 15v4M8.5 20h7" stroke="#D97706" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Ikon kamera solid (Presensi Wajah / Kiosk) */
export function CameraFilledIcon({ className = "w-4 h-4" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M9 4.5h6l1.3 2H19a2.5 2.5 0 0 1 2.5 2.5v8.5A2.5 2.5 0 0 1 19 20H5a2.5 2.5 0 0 1-2.5-2.5V9A2.5 2.5 0 0 1 5 6.5h2.7L9 4.5Z"
        fill="currentColor"
      />
      <circle cx="12" cy="13" r="3.4" fill="#2563EB" />
      <circle cx="12" cy="13" r="1.6" fill="currentColor" />
    </svg>
  );
}

/** Ikon kamera biru duotone untuk menu sidebar/navigasi */
export function CameraDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M8.8 4.8h6.4l1.2 1.9H19a2.5 2.5 0 0 1 2.5 2.5v8.3A2.5 2.5 0 0 1 19 20H5a2.5 2.5 0 0 1-2.5-2.5V9.2A2.5 2.5 0 0 1 5 6.7h2.6l1.2-1.9Z"
        fill="#2563EB"
      />
      <circle cx="12" cy="13.2" r="3.8" fill="#93C5FD" />
      <circle cx="12" cy="13.2" r="1.9" fill="#FFFFFF" />
    </svg>
  );
}

/** Ikon pengguna ganda biru duotone (Data Siswa & Wajah) */
export function UsersDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <circle cx="9.2" cy="8.2" r="3.4" fill="#2563EB" />
      <path
        d="M3.2 18.6c0-2.9 2.6-4.8 6-4.8s6 1.9 6 4.8a1.4 1.4 0 0 1-1.4 1.4H4.6a1.4 1.4 0 0 1-1.4-1.4Z"
        fill="#2563EB"
      />
      <circle cx="16.4" cy="9.2" r="2.5" fill="#60A5FA" />
      <path
        d="M15.8 14.2c2.4.2 4.9 1.6 4.9 4.3a1.4 1.4 0 0 1-1.4 1.4h-3.1"
        fill="#60A5FA"
      />
    </svg>
  );
}

/** Ikon biometrik wajah / sidik jari hijau zamrud duotone (Cakupan Biometrik) */
export function BiometricEmeraldDuotoneIcon({
  className = "w-5 h-5",
}: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="3" y="3" width="18" height="18" rx="5.5" fill="#10B981" />
      <path
        d="M7.5 10V8.8A1.3 1.3 0 0 1 8.8 7.5H10M14 7.5h1.2a1.3 1.3 0 0 1 1.3 1.3V10M16.5 14v1.2a1.3 1.3 0 0 1-1.3 1.3H14M10 16.5H8.8a1.3 1.3 0 0 1-1.3-1.3V14"
        stroke="#FFFFFF"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <circle cx="10.2" cy="11.2" r="1" fill="#FFFFFF" />
      <circle cx="13.8" cy="11.2" r="1" fill="#FFFFFF" />
      <path
        d="M10.2 13.7c.5.6 1.1.9 1.8.9s1.3-.3 1.8-.9"
        stroke="#FFFFFF"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Ikon koper biru duotone (PKL & Logbook / Mitra DUDI) */
export function BriefcaseDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M8.8 6.5V5.2A1.7 1.7 0 0 1 10.5 3.5h3a1.7 1.7 0 0 1 1.7 1.7v1.3"
        stroke="#1D4ED8"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect x="3" y="6.5" width="18" height="13.5" rx="4" fill="#2563EB" />
      <path d="M3 12.2h18" stroke="#93C5FD" strokeWidth="1.5" />
      <rect x="10.2" y="10.8" width="3.6" height="2.8" rx="1" fill="#FFFFFF" />
    </svg>
  );
}

/** Ikon clipboard antrean biru duotone (Meja Guru Piket / Antrean) */
export function ClipboardQueueDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="4" y="4.5" width="16" height="17" rx="4" fill="#2563EB" />
      <rect x="8.5" y="2.5" width="7" height="4" rx="1.8" fill="#1D4ED8" />
      <path
        d="M8.2 11.2h7.6M8.2 15h5.2"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Ikon perisai kontrol gerbang biru duotone (Kontrol Gerbang / Keamanan) */
export function ShieldGateDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M12 2.6 4.4 5.6v5.8c0 4.8 3.2 8.7 7.6 10.3 4.4-1.6 7.6-5.5 7.6-10.3V5.6L12 2.6Z"
        fill="#2563EB"
      />
      <path
        d="m9 12.2 2.1 2.1 4.1-4.2"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Ikon layanan cepat duotone biru (Penanganan Darurat & Kontrol Cepat) */
export function ToolkitDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="3" y="7" width="18" height="13.5" rx="4" fill="#2563EB" />
      <path
        d="M9 7V5.4A1.9 1.9 0 0 1 10.9 3.5h2.2A1.9 1.9 0 0 1 15 5.4V7"
        stroke="#1D4ED8"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M12 11v5.5M9.25 13.75h5.5"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Ikon laptop daring ungu-biru duotone (Mode PJJ) */
export function LaptopPjjDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="4" y="4.5" width="16" height="11.5" rx="2.6" fill="#7C3AED" />
      <rect x="6.2" y="6.7" width="11.6" height="7.1" rx="1.2" fill="#EDE9FE" />
      <path d="M2.5 18.2h19" stroke="#6D28D9" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/** Ikon kalender hari libur rose duotone (Kalender & Libur) */
export function CalendarHolidayDuotoneIcon({
  className = "w-5 h-5",
}: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="3" y="5" width="18" height="16" rx="4.5" fill="#F43F5E" />
      <path d="M3 9.5h18" stroke="#FDA4AF" strokeWidth="1.5" />
      <rect x="7" y="2.5" width="2.4" height="4.5" rx="1.2" fill="#E11D48" />
      <rect x="14.6" y="2.5" width="2.4" height="4.5" rx="1.2" fill="#E11D48" />
      <circle cx="9.2" cy="14.5" r="1.4" fill="#FFFFFF" />
      <circle cx="14.8" cy="14.5" r="1.4" fill="#FFE4E6" />
    </svg>
  );
}

/** Ikon lapisan kelas amber/biru duotone (Kelola Kelas & Jurusan) */
export function LayersClassDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M12 3.5 3.5 8 12 12.5 20.5 8 12 3.5Z"
        fill="#2563EB"
      />
      <path
        d="M3.5 12.2 12 16.7l8.5-4.5"
        stroke="#60A5FA"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M3.5 16.2 12 20.5l8.5-4.3"
        stroke="#93C5FD"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Ikon basis data biru duotone (Cadangan Basis Data) */
export function DatabaseBackupDuotoneIcon({
  className = "w-5 h-5",
}: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <ellipse cx="12" cy="6.2" rx="7.5" ry="3.2" fill="#2563EB" />
      <path
        d="M4.5 6.2v5.4c0 1.8 3.4 3.2 7.5 3.2s7.5-1.4 7.5-3.2V6.2"
        fill="#3B82F6"
      />
      <path
        d="M4.5 11.6v5.8c0 1.8 3.4 3.2 7.5 3.2s7.5-1.4 7.5-3.2v-5.8"
        fill="#60A5FA"
      />
      <ellipse cx="12" cy="6.2" rx="7.5" ry="3.2" fill="#1D4ED8" />
    </svg>
  );
}

/** Ikon penyimpanan / housekeeping duotone */
export function HardDriveCleanDuotoneIcon({
  className = "w-5 h-5",
}: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="3" y="5" width="18" height="14" rx="4" fill="#0EA5E9" />
      <rect x="5" y="13.5" width="14" height="3.5" rx="1.6" fill="#E0F2FE" />
      <circle cx="15.8" cy="15.25" r="1" fill="#0284C7" />
    </svg>
  );
}

/** Ikon dokumen laporan biru duotone (Laporan Sudin / Formulir Izin) */
export function ReportDocDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="4" y="3" width="16" height="18" rx="4" fill="#2563EB" />
      <path
        d="M8.2 9h7.6M8.2 12.8h7.6M8.2 16.4h4.5"
        stroke="#FFFFFF"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Ikon sinyal live hijau/biru duotone (Aliran Presensi Langsung) */
export function LiveFeedDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <circle cx="12" cy="12" r="3" fill="#2563EB" />
      <path
        d="M7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4"
        stroke="#3B82F6"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M4.9 19.1a10 10 0 0 1 0-14.2M19.1 4.9a10 10 0 0 1 0 14.2"
        stroke="#93C5FD"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Ikon cek hijau zamrud duotone (Tepat Waktu / Sistem Normal) */
export function CheckEmeraldDuotoneIcon({
  className = "w-5 h-5",
}: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <circle cx="12" cy="12" r="9.5" fill="#10B981" />
      <path
        d="m8.4 12.2 2.4 2.4 4.9-5"
        stroke="#FFFFFF"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Ikon gembok biru duotone (Kebijakan Privasi & Keamanan) */
export function LockPrivacyDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M7.5 10.2V7.8a4.5 4.5 0 0 1 9 0v2.4"
        stroke="#1D4ED8"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <rect x="4.5" y="10" width="15" height="11" rx="3.8" fill="#2563EB" />
      <circle cx="12" cy="15" r="1.6" fill="#FFFFFF" />
    </svg>
  );
}

/** Ikon tiket / slip izin biru duotone (Slip Terbit Meja Piket) */
export function SlipTicketDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M4.5 5.5A2.5 2.5 0 0 1 7 3h10a2.5 2.5 0 0 1 2.5 2.5v4.1a2.1 2.1 0 0 0 0 4.2v4.7A2.5 2.5 0 0 1 17 21H7a2.5 2.5 0 0 1-2.5-2.5v-4.7a2.1 2.1 0 0 0 0-4.2V5.5Z"
        fill="#2563EB"
      />
      <path
        d="M8.5 9.2h7M8.5 12.8h5M8.5 16.2h3.5"
        stroke="#FFFFFF"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Ikon surat izin menunggu verifikasi ungu duotone (Izin Tunggu / Izin Menunggu) */
export function InboxWaitDuotoneIcon({ className = "w-5 h-5" }: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="3" y="4.5" width="16.5" height="13.5" rx="3.5" fill="#7C3AED" />
      <path
        d="m5.5 7.5 5.75 4.2L17 7.5"
        stroke="#EDE9FE"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="17.5" cy="17" r="4.5" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1.6" />
      <path
        d="M17.5 15v2.1l1.4 1"
        stroke="#FFFFFF"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Ikon papan catatan menunggu konfirmasi rose duotone (Konfirmasi Catatan Kedisiplinan) */
export function ClipboardAlertRoseDuotoneIcon({
  className = "w-5 h-5",
}: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="4" y="4.5" width="16" height="17" rx="4" fill="#F43F5E" />
      <rect x="8.5" y="2.5" width="7" height="3.8" rx="1.6" fill="#BE123C" />
      <path
        d="M12 10v4.2"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="12" cy="17.2" r="1.25" fill="#FFFFFF" />
    </svg>
  );
}

/** Ikon dokumen sakit & izin rose duotone (Sakit dan Izin di Rekap Harian) */
export function SakitIzinRoseDuotoneIcon({
  className = "w-5 h-5",
}: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="4" y="3" width="16" height="18" rx="4" fill="#F43F5E" />
      <path
        d="M12 7.8v5.4M9.3 10.5h5.4"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M8.5 16.4h7"
        stroke="#FFE4E6"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Ikon siswa belum presensi amber duotone (Belum Presensi di Ringkasan Admin) */
export function UserPendingAmberDuotoneIcon({
  className = "w-5 h-5",
}: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <circle cx="10.2" cy="8.2" r="3.6" fill="#F59E0B" />
      <path
        d="M3.5 18.8c.5-3.1 3-5.2 6.7-5.2 2.2 0 4 .7 5.2 2"
        fill="#F59E0B"
      />
      <circle cx="17.5" cy="16.5" r="4.2" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.5" />
      <path
        d="m16 15 3 3m0-3-3 3"
        stroke="#FFFFFF"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Ikon sinyal gerbang normal hijau zamrud duotone (Mode Darurat Jaringan: Normal) */
export function SignalGateEmeraldDuotoneIcon({
  className = "w-5 h-5",
}: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="2.5" y="2.5" width="19" height="19" rx="6" fill="#10B981" />
      <circle cx="12" cy="15.4" r="1.7" fill="#FFFFFF" />
      <path
        d="M8.8 12.6a4.5 4.5 0 0 1 6.4 0"
        stroke="#FFFFFF"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M6.4 10.1a7.9 7.9 0 0 1 11.2 0"
        stroke="#D1FAE5"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Ikon sinyal darurat jaringan amber duotone (Mode Darurat Jaringan: Aktif) */
export function SignalAlertAmberDuotoneIcon({
  className = "w-5 h-5",
}: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="2.5" y="2.5" width="19" height="19" rx="6" fill="#F59E0B" />
      <path
        d="M12 7.2v5.4"
        stroke="#FFFFFF"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <circle cx="12" cy="16.2" r="1.4" fill="#FFFFFF" />
    </svg>
  );
}

/** Ikon dokumen pena biru duotone (Presensi Manual) */
export function EditDocBlueDuotoneIcon({
  className = "w-5 h-5",
}: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <rect x="3.5" y="3" width="15" height="18" rx="4" fill="#2563EB" />
      <path
        d="M7.2 8.5h7.6M7.2 12h5.2"
        stroke="#DBEAFE"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M14.3 18.6 19.6 13.3a1.4 1.4 0 0 1 2 2l-5.3 5.3-2.9.8.9-2.8Z"
        fill="#60A5FA"
        stroke="#FFFFFF"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Ikon kelompok siswa zamrud duotone (Dispensasi Massal) */
export function UsersEmeraldDuotoneIcon({
  className = "w-5 h-5",
}: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <circle cx="9.2" cy="8.2" r="3.4" fill="#10B981" />
      <path
        d="M3.2 18.8c.5-3 2.7-4.8 6-4.8s5.5 1.8 6 4.8"
        fill="#10B981"
      />
      <circle cx="16.4" cy="9.4" r="2.5" fill="#6EE7B7" />
      <path
        d="M15.8 14.4c2.4.3 4.2 1.7 4.7 4.4h-4"
        fill="#6EE7B7"
      />
    </svg>
  );
}

/** Ikon perisai peringatan amber duotone (Pemutihan Force Majeure) */
export function ShieldWarningAmberDuotoneIcon({
  className = "w-5 h-5",
}: ThemeIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M12 2.6 4.4 5.6v5.8c0 4.8 3.2 8.7 7.6 10.3 4.4-1.6 7.6-5.5 7.6-10.3V5.6L12 2.6Z"
        fill="#F59E0B"
      />
      <path
        d="M12 8.2v4.6"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="12" cy="15.8" r="1.25" fill="#FFFFFF" />
    </svg>
  );
}

/** Ilustrasi vektor datar minimalis untuk keadaan kosong Riwayat Pengajuan Izin */
export function EmptyIzinIllustration({
  className = "w-16 h-16",
}: ThemeIconProps) {
  return (
    <svg viewBox="0 0 80 80" fill="none" aria-hidden="true" className={className}>
      <rect x="10" y="14" width="52" height="58" rx="12" fill="#EEF5FF" />
      <rect
        x="16"
        y="10"
        width="48"
        height="58"
        rx="10"
        fill="#FFFFFF"
        stroke="#CBD5E1"
        strokeWidth="1.75"
      />
      <path
        d="M25 25h22M25 34h30M25 43h20"
        stroke="#94A3B8"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <rect x="25" y="51" width="14" height="5" rx="2.5" fill="#DBEAFE" />
      <circle
        cx="58"
        cy="56"
        r="13"
        fill="#2563EB"
        stroke="#FFFFFF"
        strokeWidth="3"
      />
      <path
        d="M58 50.5v6l3.8 2.2"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Ilustrasi vektor datar minimalis untuk antrean piket bersih */
export function EmptyQueueIllustration({
  className = "w-16 h-16",
}: ThemeIconProps) {
  return (
    <svg viewBox="0 0 80 80" fill="none" aria-hidden="true" className={className}>
      <rect x="10" y="14" width="52" height="58" rx="12" fill="#EEF5FF" />
      <rect
        x="16"
        y="10"
        width="48"
        height="58"
        rx="10"
        fill="#FFFFFF"
        stroke="#CBD5E1"
        strokeWidth="1.75"
      />
      <path
        d="M25 25h24M25 34h28M25 43h18"
        stroke="#94A3B8"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle
        cx="58"
        cy="56"
        r="13"
        fill="#10B981"
        stroke="#FFFFFF"
        strokeWidth="3"
      />
      <path
        d="m52.8 56 3.5 3.4 6.9-6.8"
        stroke="#FFFFFF"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
