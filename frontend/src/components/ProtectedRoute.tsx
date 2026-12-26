import React, { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { RouteAwareSkeleton } from "./common/Skeleton";
import { UserRole } from "../types";

export interface ProtectedRouteProps {
  allowedRoles?: Array<UserRole | string>;
  requireBiometric?: boolean;
  allowOnHoliday?: boolean;
  children: ReactNode;
}

/**
 * Route Guard Component
 * Memastikan pengguna telah terautentikasi dan memiliki role yang sesuai.
 */
export default function ProtectedRoute({
  allowedRoles,
  requireBiometric = false,
  allowOnHoliday = false,
  children,
}: ProtectedRouteProps) {
  const { user, role, isAuthenticated, todayStatus, initializing } = useAuth();
  const location = useLocation();

  // 0. Tunggu validasi inisialisasi sesi awal selesai agar tidak terjadi redirect instan saat refresh
  if (initializing) {
    return <RouteAwareSkeleton />;
  }

  // 1. Jika belum login, alihkan ke halaman login
  if (!isAuthenticated || !user) {
    let isManualLogout = false;
    try {
      if (sessionStorage.getItem("smkn21_manual_logout") === "1") {
        isManualLogout = true;
        sessionStorage.removeItem("smkn21_manual_logout");
      }
    } catch {
      // abaikan error storage
    }
    return isManualLogout ? (
      <Navigate to="/login" replace />
    ) : (
      <Navigate to="/login" state={{ from: location }} replace />
    );
  }

  // 2. Proteksi Hari Libur untuk Akun Siswa & Guru Piket
  const isSchoolHoliday = todayStatus && !(todayStatus as { is_school_day?: boolean }).is_school_day;

  if (
    (role === "siswa" || role === "piket") &&
    isSchoolHoliday &&
    !allowOnHoliday &&
    location.pathname !== "/libur"
  ) {
    return <Navigate to="/libur" replace />;
  }

  // 3. Khusus Admin: tidak boleh diarahkan atau tertahan di /libur, selalu langsung ke /portal-admin
  if (role === "admin" && location.pathname === "/libur") {
    return <Navigate to="/portal-admin" replace />;
  }

  // Jika pengguna siswa/piket berada di /libur tapi hari ini sekolah aktif
  if (
    location.pathname === "/libur" &&
    todayStatus &&
    (todayStatus as { is_school_day?: boolean }).is_school_day
  ) {
    if (role === "siswa") return <Navigate to="/portal-siswa" replace />;
    if (role === "piket") return <Navigate to="/portal-piket" replace />;
    if (role === "perpus") return <Navigate to="/perpus" replace />;
  }

  // 4. Jika ada pembatasan role dan role pengguna tidak diizinkan
  if (
    allowedRoles &&
    Array.isArray(allowedRoles) &&
    role &&
    !allowedRoles.includes(role)
  ) {
    // Alihkan petugas perpustakaan langsung ke Absensi Perpustakaan
    if (role === "perpus") {
      return <Navigate to="/perpus" replace />;
    }
    // Alihkan siswa ke Portal Siswa (atau /libur jika sedang libur)
    if (role === "siswa") {
      return (
        <Navigate to={isSchoolHoliday ? "/libur" : "/portal-siswa"} replace />
      );
    }
    // Alihkan guru piket ke Beranda Guru Piket (atau /libur jika sedang libur)
    if (role === "piket") {
      return (
        <Navigate to={isSchoolHoliday ? "/libur" : "/portal-piket"} replace />
      );
    }
    // Alihkan admin ke Beranda Admin
    if (role === "admin") {
      return <Navigate to="/portal-admin" replace />;
    }
    // Default fallback
    return <Navigate to="/" replace />;
  }

  // 5. Khusus Siswa: Wajib memiliki data biometrik wajah resmi untuk mengakses fitur operasional
  // Pengecualian: Siswa dengan dispensasi medis biometrik aktif (cedera/perban wajah) diperbolehkan masuk
  const isMedicalExempt = Boolean(
    user?.is_medical_exempt ||
    (user?.medical_exemption_until && new Date(user.medical_exemption_until + 'T23:59:59') >= new Date())
  );

  if (role === "siswa" && requireBiometric && !user?.terdaftar && !isMedicalExempt) {
    return (
      <Navigate
        to="/portal-siswa"
        state={{
          biometricLocked: true,
          from: location.pathname,
        }}
        replace
      />
    );
  }

  // 6. Izin akses diberikan
  return <>{children}</>;
}
