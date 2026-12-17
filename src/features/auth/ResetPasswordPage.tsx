import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { CheckCircle2 } from "lucide-react";
import { AuthLayout } from "./components/AuthLayout";
import { ResetPasswordForm } from "./components/ResetPasswordForm";
import { ROUTES } from "@/constants/routes";
import { RESET_PASSWORD_TOKEN_KEY } from "@/constants/auth-storage";

/**
 * Set-password link (QA-19): /reset-password#invite=<token>, plus `&app=1`
 * for riders and drivers. The token is in the fragment so it never reaches
 * server logs; store it where the reset form reads it and drop it from the
 * address bar.
 */
const takeInviteToken = (): boolean => {
  if (typeof window === "undefined") return false;
  const match = /(?:^|[#&])invite=([A-Za-z0-9]+)/.exec(window.location.hash);
  if (!match) return false;
  localStorage.setItem(RESET_PASSWORD_TOKEN_KEY, match[1]);
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  return true;
};

/** Rider / driver link: they sign in in the mobile app, not the dashboard. */
const isAppLink = () =>
  typeof window !== "undefined" && /(?:^|[#&])app=1(?:&|$)/.test(window.location.hash);

const ResetPasswordPage = () => {
  const navigate = useNavigate();
  // Read before the effect clears the fragment.
  const [forApp] = useState(isAppLink);
  const [appDone, setAppDone] = useState(false);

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
    if (forApp) setAppDone(true);
    else navigate(ROUTES.login);
  };

  if (appDone) {
    return (
      <AuthLayout>
        <div className="text-center">
          <div className="w-12 h-12 rounded-full bg-accent/10 text-accent flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 size={24} />
          </div>
          <h2 className="text-2xl font-semibold text-ink">Your password is set</h2>
          <p className="text-sm text-ink-3 mt-2">
            Open the LOGISS RIDES app and sign in with your email and the new password.
          </p>
        </div>
      </AuthLayout>
    );
  }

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
