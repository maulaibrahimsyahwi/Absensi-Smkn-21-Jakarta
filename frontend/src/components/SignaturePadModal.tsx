import { useRef, useState, useEffect } from "react";
import { Loader2 } from "lucide-react";
import Sheet, { SheetBody, SheetFooter, SheetHeader } from "./ui/Sheet";
import Button from "./ui/Button";
import SignaturePad, { SignaturePadHandle } from "./ui/SignaturePad";

export interface SignaturePadModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Boleh asinkron: modal tetap terbuka dan menampilkan galat bila penyimpanan gagal. */
  onSave: (base64PNG: string) => void | Promise<void>;
  title?: string;
  subtitle?: string;
  description?: string;
  signerName?: string;
  initialSignature?: string | null;
  initialImage?: string | null;
}

export default function SignaturePadModal({
  isOpen,
  onClose,
  onSave,
  title = "Tanda tangan digital",
  subtitle,
  description,
  signerName,
  initialSignature = null,
  initialImage = null,
}: SignaturePadModalProps) {
  const sub =
    description ||
    subtitle ||
    (signerName
      ? `Tanda tangan digital untuk ${signerName}`
      : "Goreskan tanda tangan dengan jari atau mouse.");
  const existing = initialSignature || initialImage;
  const sigRef = useRef<SignaturePadHandle>(null);
  const [valid, setValid] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setValid(false);
      setSaving(false);
      setError("");
      sigRef.current?.clear();
    }
  }, [isOpen]);

  const handleSave = async () => {
    const dataUrl = sigRef.current?.toDataURL();
    if (!dataUrl || saving) return;
    setSaving(true);
    setError("");
    try {
      await onSave(dataUrl);
      onClose();
    } catch {
      setError("Tanda tangan belum tersimpan. Periksa koneksi lalu coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet isOpen={isOpen} onClose={onClose} size="md" labelledBy="sig-title">
      <SheetHeader
        id="sig-title"
        title={title}
        subtitle={sub}
        onClose={onClose}
      />
      <SheetBody>
        {existing && (
          <div className="mb-3 flex items-center gap-3 rounded-xl bg-slate-50 p-2.5 text-xs text-slate-600">
            <img
              src={existing}
              alt="Tanda tangan tersimpan saat ini"
              className="h-10 max-w-[7rem] rounded bg-white object-contain"
            />
            <span>
              Tanda tangan tersimpan. Menyimpan yang baru akan menggantinya.
            </span>
          </div>
        )}

        <div className="relative w-full">
          <SignaturePad
            ref={sigRef}
            onChange={setValid}
            className="h-52 sm:h-64"
          />
        </div>

        {!valid && (
          <p className="mt-2 text-xs text-slate-500">
            Goreskan tanda tangan secara lengkap agar tombol simpan aktif.
            <span className="sm:hidden">
              {" "}
              Putar ponsel ke posisi mendatar untuk ruang yang lebih luas.
            </span>
          </p>
        )}

        {error && (
          <p role="alert" className="mt-2 text-sm font-semibold text-rose-600">
            {error}
          </p>
        )}
      </SheetBody>
      <SheetFooter>
        <Button variant="outline" onClick={onClose} disabled={saving}>
          Batal
        </Button>
        <Button
          variant="primary"
          onClick={() => void handleSave()}
          disabled={!valid || saving}
        >
          {saving ? "Menyimpan..." : "Simpan"}
        </Button>
      </SheetFooter>
    </Sheet>
  );
}
