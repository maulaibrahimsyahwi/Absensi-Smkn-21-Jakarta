import React from "react";
import DashboardPeriodFilter from "../components/dashboard/DashboardPeriodFilter";
import DashboardAnalyticsCharts from "../components/dashboard/DashboardAnalyticsCharts";
import DashboardPagination from "../components/dashboard/DashboardPagination";
import {
  DashboardCategoryTabs,
  DashboardSubTabBar,
} from "../components/dashboard/DashboardNavigationBar";
import DashboardFilterToolbar from "../components/dashboard/DashboardFilterToolbar";
import DashboardModals from "../components/dashboard/DashboardModals";
import { BULAN_DROPDOWN_OPTIONS } from "../components/dashboard/dashboardTypes";
import RekapSiswaTab from "../components/dashboard/tabs/RekapSiswaTab";
import PresensiHarianTab from "../components/dashboard/tabs/PresensiHarianTab";
import PerpustakaanTab from "../components/dashboard/tabs/PerpustakaanTab";
import VerifikasiIzinTab from "../components/dashboard/tabs/VerifikasiIzinTab";
import IzinPiketTab from "../components/dashboard/tabs/IzinPiketTab";
import ManajemenPiketTab from "../components/dashboard/tabs/ManajemenPiketTab";
import BukuPelanggaranTab from "../components/dashboard/tabs/BukuPelanggaranTab";
import { SkeletonTable } from "../components/common/Skeleton";
import { useDashboardData } from "../hooks/useDashboardData";

export default function Dashboard(): React.JSX.Element {
  const {
    user,
    isPiket,
    isAdmin,
    periodeMode,
    setPeriodeMode,
    selectedBulan,
    setSelectedBulan,
    selectedTahun,
    setSelectedTahun,
    tahunDropdownOptions,
    namaBulanTerpilih,
    periodeLabel,
    activeTab,
    activeCategory,
    handleTabChange,
    handleSelectCategory,
    loading,
    hasAnyTableData,
    showTableSkeleton,
    searchTerm,
    setSearchTerm,
    kelasFilter,
    setKelasFilter,
    statusIzinFilter,
    setStatusIzinFilter,
    perpusTipeFilter,
    handlePerpusTipeFilterChange,
    verifyingId,
    selectedSuratModal,
    setSelectedSuratModal,
    selectedSlipModal,
    setSelectedSlipModal,
    rejectModalItem,
    setRejectModalItem,
    rejectNote,
    setRejectNote,
    showSigModal,
    setShowSigModal,
    isSudinModalOpen,
    setIsSudinModalOpen,
    deletingIzin,
    setDeletingIzin,
    deleteLoading,
    notification,
    setNotification,
    stats,
    siswaPeriode,
    riwayatHarian,
    riwayatPerpus,
    pengajuanList,
    filteredSiswa,
    filteredHarian,
    filteredPerpus,
    perpusCounts,
    filteredPengajuan,
    filteredIzinPiket,
    pendingCount,
    uniqueKelas,
    displayLimit,
    setDisplayLimit,
    currentPage,
    setCurrentPage,
    totalItems,
    totalPages,
    safeCurrentPage,
    startIndex,
    endIndex,
    paginatedSiswa,
    paginatedHarian,
    paginatedPerpus,
    paginatedPengajuan,
    paginatedIzinPiket,
    fetchData,
    handleExport,
    handleVerifikasi,
    handleDeleteIzinPiket,
    executeDeleteIzinPiket,
    handleSaveSignature,
  } = useDashboardData();

  return (
    <div className="mx-auto w-full min-w-0 max-w-8xl space-y-5 sm:space-y-6 px-3.5 py-6 sm:px-6 sm:py-4 lg:px-6">
      {/* 1. Judul & filter periode */}
      <DashboardPeriodFilter
        periodeMode={periodeMode}
        setPeriodeMode={setPeriodeMode}
        selectedBulan={selectedBulan}
        setSelectedBulan={setSelectedBulan}
        selectedTahun={selectedTahun}
        setSelectedTahun={setSelectedTahun}
        bulanDropdownOptions={BULAN_DROPDOWN_OPTIONS}
        tahunDropdownOptions={tahunDropdownOptions}
        namaBulanTerpilih={namaBulanTerpilih}
        loading={loading}
        onRefresh={fetchData}
        onExport={handleExport}
        onOpenSudin={() => setIsSudinModalOpen(true)}
        isPiket={isPiket}
        isAdmin={isAdmin}
      />

      {/* 2. Visualisasi & Ringkasan Kehadiran Terpadu */}
      <DashboardAnalyticsCharts
        stats={stats}
        siswaList={siswaPeriode.daftar || []}
        riwayatHarian={riwayatHarian}
        periodeLabel={periodeLabel}
        isPiket={isPiket}
        loading={loading}
      />

      {/* 3. Kategori utama */}
      <DashboardCategoryTabs
        activeCategory={activeCategory}
        pendingCount={pendingCount}
        onSelectCategory={handleSelectCategory}
      />

      {/* 4. Konten utama */}
      <div
        id="dashboard-table-top"
        className="w-full min-w-0 max-w-full overflow-hidden rounded-[22px] border border-white/95 bg-white shadow-[0_12px_32px_rgba(37,99,235,0.065),0_1px_2px_rgba(15,23,42,0.03)]"
      >
        <DashboardSubTabBar
          activeCategory={activeCategory}
          activeTab={activeTab}
          isPiket={isPiket}
          isAdmin={isAdmin}
          filteredSiswaCount={filteredSiswa.length}
          riwayatHarianCount={riwayatHarian.length}
          riwayatPerpusCount={riwayatPerpus.length}
          pendingCount={pendingCount}
          pengajuanCount={pengajuanList.length}
          filteredIzinPiketCount={filteredIzinPiket.length}
          onTabChange={handleTabChange}
        />

        {/* Tab: Buku Catatan Pelanggaran */}
        {activeTab === "pelanggaran_siswa" && (
          <div className="min-h-[500px] p-3 sm:p-4">
            <BukuPelanggaranTab
              selectedBulan={selectedBulan}
              selectedTahun={selectedTahun}
              periodeMode={periodeMode}
              namaBulanTerpilih={namaBulanTerpilih}
            />
          </div>
        )}

        {/* Tab: Manajemen Guru Piket (khusus admin) */}
        {isAdmin && activeTab === "manajemen_piket" && (
          <div className="min-h-[500px] p-3 sm:p-4">
            <ManajemenPiketTab />
          </div>
        )}

        {/* Tab presensi & perizinan */}
        <div
          className={
            !["pelanggaran_siswa", "manajemen_piket"].includes(activeTab)
              ? "flex min-h-[500px] w-full min-w-0 max-w-full flex-col"
              : "hidden"
          }
        >
          <DashboardFilterToolbar
            activeTab={activeTab}
            searchTerm={searchTerm}
            onSearchTermChange={setSearchTerm}
            statusIzinFilter={statusIzinFilter}
            onStatusIzinFilterChange={setStatusIzinFilter}
            kelasFilter={kelasFilter}
            onKelasFilterChange={setKelasFilter}
            uniqueKelas={uniqueKelas}
          />

          {/* Batas data & navigasi halaman (atas) */}
          <DashboardPagination
            displayLimit={displayLimit}
            setDisplayLimit={setDisplayLimit}
            currentPage={currentPage}
            setCurrentPage={setCurrentPage}
            totalItems={totalItems}
            totalPages={totalPages}
            safeCurrentPage={safeCurrentPage}
            startIndex={startIndex}
            endIndex={endIndex}
          />

          <div className="flex w-full min-w-0 max-w-full flex-1 flex-col">
            {showTableSkeleton ? (
              <div className="min-h-[400px] overflow-hidden">
                <SkeletonTable rows={7} cols={6} />
              </div>
            ) : loading && !hasAnyTableData ? (
              <div className="min-h-[400px]" />
            ) : (
              <>
                {activeTab === "rekap_siswa" && (
                  <RekapSiswaTab
                    filteredSiswa={filteredSiswa}
                    paginatedSiswa={paginatedSiswa}
                    startIndex={startIndex}
                    endIndex={endIndex}
                  />
                )}

                {activeTab === "riwayat_harian" && (
                  <PresensiHarianTab
                    filteredHarian={filteredHarian}
                    paginatedHarian={paginatedHarian}
                    periodeMode={periodeMode}
                    namaBulanTerpilih={namaBulanTerpilih}
                    selectedTahun={selectedTahun}
                    startIndex={startIndex}
                    endIndex={endIndex}
                  />
                )}

                {activeTab === "riwayat_perpus" && (
                  <PerpustakaanTab
                    filteredPerpus={filteredPerpus}
                    paginatedPerpus={paginatedPerpus}
                    periodeMode={periodeMode}
                    selectedBulan={selectedBulan}
                    namaBulanTerpilih={namaBulanTerpilih}
                    selectedTahun={selectedTahun}
                    startIndex={startIndex}
                    endIndex={endIndex}
                    tipeFilter={perpusTipeFilter}
                    onTipeFilterChange={handlePerpusTipeFilterChange}
                    counts={perpusCounts}
                  />
                )}

                {activeTab === "verifikasi_izin" && (
                  <VerifikasiIzinTab
                    filteredPengajuan={filteredPengajuan}
                    paginatedPengajuan={paginatedPengajuan}
                    statusIzinFilter={statusIzinFilter}
                    verifyingId={verifyingId}
                    onVerifikasi={handleVerifikasi}
                    onOpenRejectModal={(item) => setRejectModalItem(item)}
                    onOpenSuratModal={(item) => setSelectedSuratModal(item)}
                    startIndex={startIndex}
                    endIndex={endIndex}
                  />
                )}

                {activeTab === "izin_piket" && (
                  <IzinPiketTab
                    filteredIzinPiket={filteredIzinPiket}
                    paginatedIzinPiket={paginatedIzinPiket}
                    onOpenSlipModal={(item) => setSelectedSlipModal(item)}
                    onDeleteIzin={isAdmin ? handleDeleteIzinPiket : undefined}
                    startIndex={startIndex}
                    endIndex={endIndex}
                  />
                )}
              </>
            )}
          </div>

          {/* Navigasi halaman (bawah) */}
          <DashboardPagination
            displayLimit={displayLimit}
            setDisplayLimit={setDisplayLimit}
            currentPage={currentPage}
            setCurrentPage={setCurrentPage}
            totalItems={totalItems}
            totalPages={totalPages}
            safeCurrentPage={safeCurrentPage}
            startIndex={startIndex}
            endIndex={endIndex}
            variant="footer"
            scrollTargetId="dashboard-table-top"
          />
        </div>
      </div>

      <DashboardModals
        selectedSuratModal={selectedSuratModal}
        onCloseSuratModal={() => setSelectedSuratModal(null)}
        rejectModalItem={rejectModalItem}
        rejectNote={rejectNote}
        onRejectNoteChange={setRejectNote}
        verifyingId={verifyingId}
        onConfirmReject={handleVerifikasi}
        onCloseRejectModal={() => {
          setRejectModalItem(null);
          setRejectNote("");
        }}
        selectedSlipModal={selectedSlipModal}
        onCloseSlipModal={() => setSelectedSlipModal(null)}
        deletingIzin={deletingIzin}
        deleteLoading={deleteLoading}
        onCloseDeleteIzin={() => setDeletingIzin(null)}
        onConfirmDeleteIzin={executeDeleteIzinPiket}
        showSigModal={showSigModal}
        onCloseSigModal={() => setShowSigModal(false)}
        onSaveSignature={handleSaveSignature}
        initialSignature={user?.tanda_tangan}
        signerName={user?.nama || "Guru Piket"}
        isSudinModalOpen={isSudinModalOpen}
        onCloseSudinModal={() => setIsSudinModalOpen(false)}
        notification={notification}
        onCloseNotification={() => setNotification(null)}
      />
    </div>
  );
}
