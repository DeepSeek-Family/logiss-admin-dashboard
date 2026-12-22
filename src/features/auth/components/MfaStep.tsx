import { useEffect, useState } from "react";
import { ShieldCheck, Loader2, KeyRound, Copy, Check } from "lucide-react";
import { actionToast } from "@/shared/feedback/actionToast";
import { Button } from "@/shared/components/ui";
import {
  useMfaEnableMutation,
  useMfaSetupMutation,
  useMfaVerifyMutation,
  type MfaSession,
} from "@/redux/api/mfaApi";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";

/** Groups a base32 secret in fours so it is easy to type into an app. */
export const groupSecret = (secret: string) => secret.replace(/(.{4})/g, "$1 ").trim();

export const RecoveryCodesList = ({ codes }: { codes: string[] }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      actionToast({ key: "mfa-copy", ok: false, title: "Copy failed. Write the codes down instead." });
    }
  };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 p-4 bg-bg border border-line rounded-xl font-mono text-sm text-ink">
        {codes.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
      <button
        type="button"
        onClick={copy}
        className="text-xs font-semibold text-primary hover:text-primary-dark inline-flex items-center gap-1.5"
      >
        {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy codes"}
      </button>
    </div>
  );
};

const CodeInput = ({
  value,
  onChange,
  recovery,
}: {
  value: string;
  onChange: (v: string) => void;
  recovery: boolean;
}) => (
  <input
    autoFocus
    type="text"
    inputMode={recovery ? "text" : "numeric"}
    autoComplete="one-time-code"
    maxLength={recovery ? 32 : 6}
    value={value}
    onChange={(e) => onChange(recovery ? e.target.value : e.target.value.replace(/\D/g, ""))}
    placeholder={recovery ? "xxxxx-xxxxx" : "123456"}
    className="w-full h-12 text-center text-xl font-bold font-mono tracking-widest bg-white border border-line rounded-xl text-ink focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors outline-none"
  />
);

interface MfaStepProps {
  mode: "verify" | "setup";
  mfaToken: string;
  email: string;
  /** The session from the server, handled exactly like a normal login. */
  /** `warnings` are shown as lines inside the one sign-in toast (never a second toast). */
  onSession: (session: MfaSession, message?: string, warnings?: string[]) => void;
  onBack: () => void;
}

/**
 * Phase 3: second login step for dashboard staff. "verify": the code from
 * the authenticator app (or a recovery code). "setup" (MFA required): add
 * the account to an app, confirm a code, save the recovery codes, continue.
 */
export const MfaStep = ({ mode, mfaToken, email, onSession, onBack }: MfaStepProps) => {
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [done, setDone] = useState<{ session: MfaSession; codes: string[] } | null>(null);
  const [verify, { isLoading: verifying }] = useMfaVerifyMutation();
  const [startSetup, { isLoading: starting }] = useMfaSetupMutation();
  const [enable, { isLoading: enabling }] = useMfaEnableMutation();

  useEffect(() => {
    if (mode !== "setup") return;
    startSetup({ mfaToken })
      .unwrap()
      .then((res) => setSetup(res.data))
      .catch((err) =>
        actionToast({
          key: "mfa-setup",
          ok: false,
          title: apiErrorMessage(err, "Could not start MFA setup"),
        }),
      );
  }, [mode, mfaToken, startSetup]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = code.trim();
    if (!value) return;
    try {
      if (mode === "verify") {
        const res = await verify({ mfaToken, code: value }).unwrap();
        const warnings =
          res.data.recoveryCodesLeft != null
            ? [
                `Recovery code used. ${res.data.recoveryCodesLeft} left — make new ones in Settings → Security.`,
              ]
            : [];
        onSession(res.data, res.message, warnings);
      } else {
        const res = await enable({ mfaToken, code: value }).unwrap();
        const { recoveryCodes, ...session } = res.data;
        setDone({ session, codes: recoveryCodes });
      }
    } catch (err) {
      setCode("");
      actionToast({ key: "login", ok: false, title: apiErrorMessage(err, "The code is not correct") });
    }
  };

  const busy = verifying || enabling;

  if (done) {
    return (
      <div className="space-y-6">
        <Header title="Save your recovery codes" subtitle="MFA is on" />
        <p className="text-ink-3 text-sm font-medium">
          Each code signs you in once if you lose your phone. Keep them somewhere safe; they are not
          shown again.
        </p>
        <RecoveryCodesList codes={done.codes} />
        <Button
          type="button"
          variant="primary"
          className="w-full h-12 text-sm"
          onClick={() => onSession(done.session, "MFA is on")}
        >
          I saved them — continue
        </Button>
      </div>
    );
  }

  return (
    <div>
      <Header
        title={mode === "verify" ? "Two-step sign-in" : "Set up two-step sign-in"}
        subtitle={mode === "verify" ? "Authenticator app" : "Required for dashboard accounts"}
      />

      {mode === "setup" && (
        <div className="mb-6 space-y-3 text-sm text-ink-3 font-medium">
          <p>
            1. Open an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…)
            and add an account with this key:
          </p>
          {setup ? (
            <>
              <div className="p-3 bg-bg border border-line rounded-xl font-mono text-base text-ink break-all text-center">
                {groupSecret(setup.secret)}
              </div>
              <p className="text-xs text-ink-4">
                Account: <span className="font-semibold text-ink break-all">{email}</span>. On a
                phone you can also{" "}
                <a
                  href={setup.otpauthUrl}
                  className="font-semibold text-primary hover:text-primary-dark"
                >
                  open it in the app
                </a>
                .
              </p>
            </>
          ) : (
            <div className="flex items-center gap-2 text-ink-4">
              <Loader2 size={14} className="animate-spin" />{" "}
              {starting ? "Preparing…" : "Could not prepare the key."}
            </div>
          )}
          <p>2. Enter the 6-digit code the app shows.</p>
        </div>
      )}

      {mode === "verify" && (
        <p className="text-ink-3 text-sm font-medium mb-6">
          {recovery
            ? "Enter one of your recovery codes. Each code works once."
            : "Enter the 6-digit code from your authenticator app."}
        </p>
      )}

      <form onSubmit={submit} className="space-y-5">
        <CodeInput value={code} onChange={setCode} recovery={recovery} />
        <Button
          type="submit"
          variant="primary"
          disabled={busy || (mode === "setup" && !setup) || (!recovery && code.length !== 6)}
          className="w-full h-12 text-sm flex items-center justify-center"
        >
          {busy ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Checking…
            </>
          ) : mode === "verify" ? (
            "Sign in"
          ) : (
            "Turn on MFA"
          )}
        </Button>
        <div className="flex items-center justify-between text-xs font-semibold">
          <button type="button" onClick={onBack} className="text-ink-3 hover:text-ink">
            Back to sign in
          </button>
          {mode === "verify" && (
            <button
              type="button"
              onClick={() => {
                setRecovery((r) => !r);
                setCode("");
              }}
              className="text-primary hover:text-primary-dark inline-flex items-center gap-1"
            >
              <KeyRound size={12} /> {recovery ? "Use the app code" : "Use a recovery code"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
};

const Header = ({ title, subtitle }: { title: string; subtitle: string }) => (
  <div className="flex items-center gap-3 mb-4">
    <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-accent-light text-accent">
      <ShieldCheck size={20} />
    </div>
    <div>
      <h2 className="text-2xl font-semibold text-ink">{title}</h2>
      <p className="text-xs text-ink-4">{subtitle}</p>
    </div>
  </div>
);
