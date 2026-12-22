import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { actionToast } from "@/shared/feedback/actionToast";
import { useLoginMutation } from "@/redux/api/authApi";
import { useAppDispatch } from "@/redux/hooks";
import { setCredentials } from "@/redux/slice/authSlice";
import { DEFAULT_FCM_TOKEN, getFcmToken } from "@/config/firebase";
import { REDIRECT_AFTER_LOGIN_KEY } from "@/constants/auth-storage";
import { ROUTES } from "@/constants/routes";
import { AuthLayout } from "./components/AuthLayout";
import { RoleSelector, LoginForm } from "@/features/auth";
import { MfaStep } from "./components/MfaStep";
import type { LoginResponse } from "@/redux/api/authApi";

/**
 * The browser's notification prompt can stay open forever: don't let it hold
 * up the login. Push is optional, so after FCM_WAIT_MS we go on without it.
 */
const FCM_WAIT_MS = 8000;
const fcmTokenOrSkip = () =>
  Promise.race([
    getFcmToken(),
    new Promise<string>((resolve) => setTimeout(() => resolve(DEFAULT_FCM_TOKEN), FCM_WAIT_MS)),
  ]);

const Login = ({ setRole }: { setRole: (role: string | null) => void }) => {
  const [step, setStep] = useState(1);
  const [selectedRole, setSelectedRole] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [login, { isLoading }] = useLoginMutation();
  // True from the click until the dashboard opens (or an error), so the
  // spinner also covers the notification-permission step before the request.
  const [submitting, setSubmitting] = useState(false);
  // Phase 3: password accepted, code (or MFA setup) still needed.
  const [mfa, setMfa] = useState<{ mode: "verify" | "setup"; token: string } | null>(null);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const handleRoleSelect = (role: string) => {
    setSelectedRole(role);
    setEmail("");
    setPassword("");
    setStep(2);
  };

  const getPostLoginDestination = (currentRole: string) => {
    try {
      const savedRedirect = window.sessionStorage.getItem(REDIRECT_AFTER_LOGIN_KEY);
      window.sessionStorage.removeItem(REDIRECT_AFTER_LOGIN_KEY);
      if (
        savedRedirect &&
        savedRedirect.startsWith("/") &&
        !savedRedirect.startsWith("//") &&
        savedRedirect !== ROUTES.login &&
        savedRedirect !== ROUTES.forgotPassword &&
        savedRedirect !== ROUTES.verifyEmail &&
        savedRedirect !== ROUTES.resetPassword
      ) {
        return savedRedirect;
      }
    } catch {
      /* ignore */
    }
    return currentRole === "admin" ? ROUTES.dashboard : ROUTES.operations;
  };

  /** Stores the session and opens the dashboard. False when there is no token. */
  const finishLogin = (response: LoginResponse, warnings?: string[]): boolean => {
    const data = response.data;
    const dataObj =
      typeof data === "object" && data !== null ? (data as Record<string, unknown>) : null;
    const nested =
      dataObj && typeof dataObj.data === "object" && dataObj.data !== null
        ? (dataObj.data as Record<string, unknown>)
        : null;
    const accessToken =
      (typeof data === "string" && data.length > 20 ? data : null) ||
      (dataObj?.accessToken as string | undefined) ||
      (dataObj?.token as string | undefined) ||
      (dataObj?.access_token as string | undefined) ||
      (nested?.accessToken as string | undefined) ||
      (nested?.token as string | undefined) ||
      (nested?.access_token as string | undefined) ||
      response.accessToken ||
      response.token;

    const refreshToken =
      (dataObj?.refreshToken as string | undefined) ||
      (dataObj?.refresh_token as string | undefined) ||
      (nested?.refreshToken as string | undefined) ||
      response.refreshToken;

    const user =
      (dataObj?.user as { role?: string } | undefined) ||
      (nested?.user as { role?: string } | undefined) ||
      (dataObj as { role?: string } | null) ||
      response.user;

    const rawRole =
      (
        user?.role ||
        (dataObj?.role as string | undefined) ||
        response.role ||
        selectedRole ||
        "admin"
      )
        ?.toString()
        ?.toLowerCase() || "admin";
    const loggedInRole = rawRole.includes("dispatch") ? "dispatcher" : "admin";

    if (!accessToken) {
      actionToast({
        key: "login",
        ok: false,
        title: response?.message || "Authentication failed: Server did not return an access token.",
      });
      return false;
    }

    dispatch(
      setCredentials({
        accessToken,
        refreshToken,
        role: loggedInRole,
        user,
      }),
    );
    actionToast({ key: "login", ok: true, title: response.message || "Login successful!", warnings });
    setRole(loggedInRole);

    const destination = getPostLoginDestination(loggedInRole);
    navigate(destination, { replace: true });
    return true;
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return; // ignore a second click while logging in
    setSubmitting(true);
    let navigated = false;
    try {
      const fcmToken = await fcmTokenOrSkip();
      const response = await login({ email, password, fcmToken, deviceToken: fcmToken }).unwrap();
      const step2 =
        response?.data && typeof response.data === "object"
          ? (response.data as {
              mfaToken?: string;
              mfaRequired?: boolean;
              mfaSetupRequired?: boolean;
            })
          : null;
      if (step2?.mfaToken) {
        setPassword("");
        setMfa({ mode: step2.mfaSetupRequired ? "setup" : "verify", token: step2.mfaToken });
        setStep(3);
        return;
      }
      if (response && (response.success || response.data)) {
        navigated = finishLogin(response);
        return;
      } else {
        actionToast({
          key: "login",
          ok: false,
          title: response?.message || "Login failed. Please check your credentials.",
        });
      }
    } catch (err: any) {
      console.warn("API login error:", err);
      let errorMsg = err?.data?.message || err?.data?.errorMessages?.[0]?.message || err?.message;

      if (!errorMsg && (err?.status === "FETCH_ERROR" || err?.error?.includes("Failed to fetch"))) {
        errorMsg = "Cannot connect to server. Connection timed out or server is offline.";
      }

      actionToast({
        key: "login",
        ok: false,
        title: errorMsg || "Login failed. Please check your credentials and try again.",
      });
    } finally {
      // On success the page is leaving: keep the spinner until it does.
      if (!navigated) setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      {step === 1 && <RoleSelector handleRoleSelect={handleRoleSelect} />}

      {step === 3 && mfa && (
        <MfaStep
          mode={mfa.mode}
          mfaToken={mfa.token}
          email={email}
          onSession={(session, message, warnings) =>
            finishLogin(
              { success: true, message: message ?? "Login successful!", data: session },
              warnings,
            )
          }
          onBack={() => {
            setMfa(null);
            setStep(2);
          }}
        />
      )}

      {step === 2 && (
        <LoginForm
          selectedRole={selectedRole || "admin"}
          email={email}
          setEmail={setEmail}
          password={password}
          setPassword={setPassword}
          onSubmit={handleAuth}
          isLoading={submitting || isLoading}
          onBack={() => {
            setEmail("");
            setPassword("");
            setStep(1);
          }}
        />
      )}
    </AuthLayout>
  );
};

export default Login;
