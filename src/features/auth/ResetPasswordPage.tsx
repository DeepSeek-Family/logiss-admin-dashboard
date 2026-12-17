import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { AuthLayout } from "./components/AuthLayout";
import { ResetPasswordForm } from "./components/ResetPasswordForm";
import { ROUTES } from "@/constants/routes";
import { RESET_PASSWORD_TOKEN_KEY } from "@/constants/auth-storage";

/**
 * Dashboard invitation link (QA-19): /reset-password#invite=<token>. The token
 * is in the fragment so it never reaches server logs; store it where the
 * reset form reads it and drop it from the address bar.
 */
const takeInviteToken = (): boolean => {
  if (typeof window === "undefined") return false;
  const match = /(?:^|[#&])invite=([A-Za-z0-9]+)/.exec(window.location.hash);
  if (!match) return false;
  localStorage.setItem(RESET_PASSWORD_TOKEN_KEY, match[1]);
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  return true;
};

const ResetPasswordPage = () => {
  const navigate = useNavigate();

  // Token from the invitation link, or from the forgot-password verify step.
  useEffect(() => {
    takeInviteToken();
    const token =
      typeof localStorage !== "undefined" ? localStorage.getItem(RESET_PASSWORD_TOKEN_KEY) : null;

    if (!token) {
      toast.error("Please verify your email first.");
      navigate(ROUTES.forgotPassword, { replace: true });
    }
  }, [navigate]);

  const handleSuccess = () => {
    navigate(ROUTES.login);
  };

  const handleBack = () => {
    navigate(ROUTES.login);
  };

  return (
    <AuthLayout>
      <ResetPasswordForm onSuccess={handleSuccess} onBack={handleBack} />
    </AuthLayout>
  );
};

export default ResetPasswordPage;
