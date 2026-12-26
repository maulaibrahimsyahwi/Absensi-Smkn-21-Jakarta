import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import ConfirmSheet from "../ui/ConfirmSheet";

export interface LogoutConfirmProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function LogoutConfirm({ isOpen, onClose }: LogoutConfirmProps) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleConfirm = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      try {
        sessionStorage.setItem("smkn21_manual_logout", "1");
      } catch {
        // abaikan jika sessionStorage tidak tersedia
      }
      await logout();
      onClose();
      navigate("/login", { replace: true, state: null });
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <ConfirmSheet
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={handleConfirm}
      loading={loggingOut}
      title="Keluar dari akun?"
      confirmLabel="Ya, keluar"
      danger={false}
    >
      <p className="text-slate-600 text-sm">
        Anda perlu masuk kembali untuk membuka portal.
      </p>
    </ConfirmSheet>
  );
}
