import React, { Suspense, useEffect } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  useLocation,
} from "react-router-dom";
import Navbar from "./components/Navbar";
import { AuthProvider } from "./context/AuthContext";
import { NavigationHistoryProvider } from "./context/NavigationHistoryContext";
import ProtectedRoute from "./components/ProtectedRoute";

// Lazy-loaded page components for route-level code splitting
const Home = React.lazy(() => import("./pages/Home"));
const AbsensiHarian = React.lazy(() => import("./pages/AbsensiHarian"));
const AbsensiPerpus = React.lazy(() => import("./pages/AbsensiPerpus"));
const Dashboard = React.lazy(() => import("./pages/Dashboard"));
const RegistrasiSiswa = React.lazy(() => import("./pages/RegistrasiSiswa"));
const PengajuanIzin = React.lazy(() => import("./pages/PengajuanIzin"));
const GuruPiket = React.lazy(() => import("./pages/GuruPiket"));
const Login = React.lazy(() => import("./pages/Login"));
const PortalSiswa = React.lazy(() => import("./pages/PortalSiswa"));
const PortalPiket = React.lazy(() => import("./pages/PortalPiket"));
const PortalAdmin = React.lazy(() => import("./pages/PortalAdmin"));
const CatatPelanggaran = React.lazy(() => import("./pages/CatatPelanggaran"));
const HalamanLibur = React.lazy(() => import("./pages/HalamanLibur"));
const KebijakanPrivasi = React.lazy(() => import("./pages/KebijakanPrivasi"));
const PklSiswa = React.lazy(() => import("./pages/PklSiswa"));
const ManajemenPkl = React.lazy(() => import("./pages/ManajemenPkl"));
const NotFound = React.lazy(() => import("./pages/NotFound"));

import RouteAwareSkeleton from "./components/common/Skeleton";
import OfflineBanner from "./components/common/OfflineBanner";
import PwaInstallPrompt from "./components/common/PwaInstallPrompt";
import BottomNav from "./components/BottomNav";
import IdleLockScreen from "./components/common/IdleLockScreen";
import ModalSessionConflict from "./components/common/ModalSessionConflict";
import OnboardingGate from "./components/OnboardingGate";
import ErrorBoundary from "./components/common/ErrorBoundary";
import { FULLSCREEN_ROUTES, NO_BOTTOM_NAV_ROUTES } from "./utils/navVisibility";
import { useAuth } from "./context/AuthContext";

function AppLayout() {
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const isKioskMode = FULLSCREEN_ROUTES.includes(location.pathname);
  const isLoginRoute = location.pathname === "/login";
  const isPortalAdminRoute = location.pathname === "/portal-admin";
  const isPortalSiswaRoute = location.pathname === "/portal-siswa";
  const isPortalPiketRoute = location.pathname === "/portal-piket";
  const hideNavbar =
    isKioskMode ||
    isLoginRoute ||
    isPortalAdminRoute ||
    isPortalSiswaRoute ||
    isPortalPiketRoute;
  const showBottomNav =
    isAuthenticated && !NO_BOTTOM_NAV_ROUTES.includes(location.pathname);

  useEffect(() => {
    const htmlEl = document.documentElement;
    if (isKioskMode) {
      htmlEl.classList.add("kiosk-fullscreen");
    } else {
      htmlEl.classList.remove("kiosk-fullscreen");
    }
    if (isLoginRoute) {
      htmlEl.classList.add("login-fit");
    } else {
      htmlEl.classList.remove("login-fit");
    }
    return () => {
      htmlEl.classList.remove("kiosk-fullscreen");
      htmlEl.classList.remove("login-fit");
    };
  }, [isKioskMode, isLoginRoute]);

  return (
    <div
      className={`font-sans ${
        isKioskMode
          ? "fixed inset-0 h-dvh w-full overflow-hidden bg-[#F5F8FF]"
          : "flex min-h-dvh w-full max-w-full min-w-0 flex-col overflow-x-clip bg-[#F3F7FF] text-[#172554]"
      }`}
    >
      <OnboardingGate />
      <IdleLockScreen />
      <ModalSessionConflict />
      <OfflineBanner />
      {!hideNavbar && <Navbar />}

      <main
        className={
          isKioskMode
            ? "h-full w-full overflow-hidden"
            : `flex w-full max-w-full min-w-0 flex-1 flex-col overflow-x-clip ${
                showBottomNav
                  ? isPortalAdminRoute
                    ? "pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-0"
                    : "pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-6"
                  : isLoginRoute
                    ? ""
                    : "pb-6"
              }`
        }
      >
        <div
          key={location.pathname}
          className="flex w-full max-w-full min-w-0 flex-1 flex-col animate-in fade-in duration-300"
        >
          <ErrorBoundary resetKey={location.pathname} fullscreen={!isKioskMode}>
            <Suspense fallback={<RouteAwareSkeleton />}>
              <Routes>
                {/* Rute Publik Terbatas */}
                <Route path="/" element={<Home />} />
                <Route path="/login" element={<Login />} />
                <Route
                  path="/kebijakan-privasi"
                  element={<KebijakanPrivasi />}
                />

                {/* Rute Presensi & Perpustakaan (Wajib Login: Siswa, Piket, Admin; Siswa Wajib Biometrik) */}
                <Route
                  path="/harian"
                  element={
                    <ProtectedRoute
                      allowedRoles={["siswa", "piket", "admin"]}
                      requireBiometric={true}
                    >
                      <AbsensiHarian />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/perpus"
                  element={
                    <ProtectedRoute allowedRoles={["piket", "admin", "perpus"]}>
                      <AbsensiPerpus />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/perpus/absensi"
                  element={
                    <ProtectedRoute allowedRoles={["piket", "admin", "perpus"]}>
                      <AbsensiPerpus />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/perpus/kiosk"
                  element={
                    <ProtectedRoute allowedRoles={["piket", "admin", "perpus"]}>
                      <AbsensiPerpus />
                    </ProtectedRoute>
                  }
                />

                {/* Rute Terproteksi Khusus Siswa */}
                <Route
                  path="/portal-siswa"
                  element={
                    <ProtectedRoute allowedRoles={["siswa"]}>
                      <PortalSiswa />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/pkl"
                  element={
                    <ProtectedRoute
                      allowedRoles={["siswa"]}
                      requireBiometric={true}
                    >
                      <PklSiswa />
                    </ProtectedRoute>
                  }
                />

                {/* Rute Terproteksi Pengajuan Izin (Siswa, Piket, Admin; Siswa Wajib Biometrik) */}
                <Route
                  path="/izin"
                  element={
                    <ProtectedRoute
                      allowedRoles={["siswa", "piket", "admin"]}
                      requireBiometric={true}
                    >
                      <PengajuanIzin />
                    </ProtectedRoute>
                  }
                />

                {/* Rute Pencatatan & Pengakuan Pelanggaran (Siswa Mandiri, Guru Piket, Admin) */}
                <Route
                  path="/pelanggaran"
                  element={
                    <ProtectedRoute
                      allowedRoles={["siswa", "piket", "admin"]}
                      requireBiometric={true}
                    >
                      <CatatPelanggaran />
                    </ProtectedRoute>
                  }
                />

                {/* Rute Terproteksi Guru Piket & Admin */}
                <Route
                  path="/portal-piket"
                  element={
                    <ProtectedRoute allowedRoles={["piket", "admin"]}>
                      <PortalPiket />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/piket"
                  element={
                    <ProtectedRoute allowedRoles={["piket", "admin"]}>
                      <GuruPiket />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute allowedRoles={["admin", "piket"]}>
                      <Dashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/manajemen-pkl"
                  element={
                    <ProtectedRoute allowedRoles={["admin", "piket"]}>
                      <ManajemenPkl />
                    </ProtectedRoute>
                  }
                />

                {/* Rute Terproteksi KHUSUS ADMIN (Manajemen Data & Biometrik Seluruh Siswa) */}
                <Route
                  path="/portal-admin"
                  element={
                    <ProtectedRoute allowedRoles={["admin"]}>
                      <PortalAdmin />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/registrasi"
                  element={
                    <ProtectedRoute allowedRoles={["admin"]}>
                      <RegistrasiSiswa />
                    </ProtectedRoute>
                  }
                />

                {/* Rute Khusus Pengumuman Libur Sekolah (Siswa & Guru Piket) */}
                <Route
                  path="/libur"
                  element={
                    <ProtectedRoute
                      allowedRoles={["siswa", "piket"]}
                      allowOnHoliday={true}
                    >
                      <HalamanLibur />
                    </ProtectedRoute>
                  }
                />

                {/* Rute Catch-All 404 Not Found */}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>

      {showBottomNav && <BottomNav />}
      {!hideNavbar && <PwaInstallPrompt />}
    </div>
  );
}

export default function App() {
  return (
    <Router>
      <AuthProvider>
        <NavigationHistoryProvider>
          <AppLayout />
        </NavigationHistoryProvider>
      </AuthProvider>
    </Router>
  );
}
