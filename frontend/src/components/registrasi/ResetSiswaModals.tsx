import React from "react";
import ConfirmSheet from "../ui/ConfirmSheet";
import Sheet, { SheetBody, SheetFooter, SheetHeader } from "../ui/Sheet";
import Button from "../ui/Button";
import InlineAlert from "../ui/InlineAlert";
import { Camera, AlertCircle } from "lucide-react";
import { Siswa } from "../../types/siswa";

export interface ResetSiswaModalsProps {
  resettingPasswordSiswa: Siswa | null;
  setResettingPasswordSiswa: (s: Siswa | null) => void;
  handleResetPasswordConfirm: () => void;
  resettingFaceSiswa: Siswa | null;
  setResettingFaceSiswa: (s: Siswa | null) => void;
  handleResetFaceConfirm: (thenReRecord?: boolean) => void;
  resettingSignatureSiswa: Siswa | null;
  setResettingSignatureSiswa: (s: Siswa | null) => void;
  handleResetSignatureConfirm: () => void;
  resetting2faSiswa?: Siswa | null;
  setResetting2faSiswa?: (s: Siswa | null) => void;
  handleReset2faConfirm?: () => void;
  loading: boolean;
}

type Kind = "password" | "signature" | "2fa";

const META: Record<
  Kind,
  {
    title: string;
    confirm: string;
    danger: boolean;
    body: (s: Siswa) => React.ReactNode;
  }
> = {
  password: {
    title: "Reset kata sandi siswa?",
    confirm: "Ya, reset",
    danger: false,
    body: (s) => (
      <div className="space-y-3">
        <p>
          Kata sandi untuk <b>{s.nama}</b> ({s.kelas}) akan dikembalikan ke
          default awal (<span className="font-mono font-bold">{s.nis}</span>).
        </p>
        <InlineAlert type="warning">
          NIS bukan rahasia. Siswa akan diwajibkan mengganti kata sandi baru
          saat pertama kali masuk ke portal.
        </InlineAlert>
      </div>
    ),
  },
  signature: {
    title: "Reset tanda tangan digital?",
    confirm: "Ya, reset TTD",
    danger: false,
    body: (s) => (
      <div className="space-y-3">
        <p>
          Tanda tangan digital milik <b>{s.nama}</b> akan dihapus. Siswa dapat
          membuat tanda tangan baru saat membuka portal atau mengajukan surat
          izin.
        </p>
      </div>
    ),
  },
  "2fa": {
    title: "Reset autentikasi 2FA?",
    confirm: "Ya, reset 2FA",
    danger: true,
    body: (s) => (
      <div className="space-y-3">
        <p>
          Autentikasi dua faktor (2FA) untuk akun <b>{s.nama}</b> akan
          dinonaktifkan (berguna jika siswa kehilangan HP atau ganti perangkat).
        </p>
        <InlineAlert type="warning">
          Pastikan Anda telah memverifikasi identitas fisik siswa secara
          langsung sebelum melakukan reset.
        </InlineAlert>
      </div>
    ),
  },
};

export default function ResetSiswaModals(p: ResetSiswaModalsProps) {
  // Modal Khusus Reset & Pembaruan Biometrik Wajah
  if (p.resettingFaceSiswa) {
    const s = p.resettingFaceSiswa;
    return (
      <Sheet
        isOpen={true}
        onClose={() => p.setResettingFaceSiswa(null)}
        size="md"
        labelledBy="reset-face-modal-title"
      >
        <div className="flex min-h-0 flex-1 flex-col">
          <SheetHeader
            id="reset-face-modal-title"
            title="Reset / Perbarui Biometrik Wajah?"
            subtitle={`${s.nama} (${s.nis} • ${s.kelas})`}
            onClose={() => p.setResettingFaceSiswa(null)}
          />
          <SheetBody>
            <div className="space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
              <p>
                Seluruh data sampel dan vektor biometrik wajah milik{" "}
                <b>{s.nama}</b> akan dihapus dari sistem absensi.
              </p>

              <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl space-y-2">
                <p className="font-bold text-blue-900 flex items-center gap-1.5 text-xs sm:text-sm">
                  <Camera className="w-4 h-4 text-blue-600" />
                  Ingin memperbarui dengan biometrik wajah terbaru?
                </p>
                <p className="text-xs text-blue-800 leading-relaxed">
                  Pilih <b>&ldquo;Reset &amp; Rekam Wajah Baru&rdquo;</b> untuk
                  menghapus data lama dan langsung mengaktifkan kamera formulir
                  perekaman ulang wajah untuk siswa ini.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-500 leading-relaxed">
                💡 <b>Tips Cepat:</b> Anda juga dapat langsung klik tombol{" "}
                <b>&ldquo;Rekam Ulang&rdquo;</b> di tabel daftar siswa tanpa
                perlu mereset data terlebih dahulu jika hanya ingin memperbarui
                wajah siswa.
              </div>
            </div>
          </SheetBody>
          <SheetFooter>
            <Button
              variant="outline"
              onClick={() => p.setResettingFaceSiswa(null)}
              disabled={p.loading}
            >
              Batal
            </Button>
            <Button
              variant="outline"
              onClick={() => p.handleResetFaceConfirm(false)}
              loading={p.loading}
              className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200"
            >
              Hanya Reset (Kosongkan)
            </Button>
            <Button
              variant="primary"
              onClick={() => p.handleResetFaceConfirm(true)}
              loading={p.loading}
              icon={<Camera className="w-4 h-4" />}
            >
              Reset &amp; Rekam Wajah Baru
            </Button>
          </SheetFooter>
        </div>
      </Sheet>
    );
  }

  const active: {
    kind: Kind;
    siswa: Siswa;
    close: () => void;
    confirm: () => void;
  } | null = p.resettingPasswordSiswa
    ? {
        kind: "password",
        siswa: p.resettingPasswordSiswa,
        close: () => p.setResettingPasswordSiswa(null),
        confirm: p.handleResetPasswordConfirm,
      }
    : p.resettingSignatureSiswa
      ? {
          kind: "signature",
          siswa: p.resettingSignatureSiswa,
          close: () => p.setResettingSignatureSiswa(null),
          confirm: p.handleResetSignatureConfirm,
        }
      : p.resetting2faSiswa
        ? {
            kind: "2fa",
            siswa: p.resetting2faSiswa,
            close: () => p.setResetting2faSiswa?.(null),
            confirm: () => p.handleReset2faConfirm?.(),
          }
        : null;

  if (!active) return null;
  const m = META[active.kind];

  return (
    <ConfirmSheet
      isOpen={true}
      onClose={active.close}
      onConfirm={active.confirm}
      loading={p.loading}
      title={m.title}
      confirmLabel={m.confirm}
      danger={m.danger}
    >
      {m.body(active.siswa)}
    </ConfirmSheet>
  );
}
