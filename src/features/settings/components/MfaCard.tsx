import { useState } from "react";
import { ShieldCheck, Loader2, AlertTriangle } from "lucide-react";
import toast from "react-hot-toast";
import { Card, Button } from "@/shared/components/ui";
import {
  useGetMfaStatusQuery,
  useMfaDisableMutation,
  useMfaEnableMutation,
  useMfaRecoveryCodesMutation,
  useMfaSetupMutation,
} from "@/redux/api/mfaApi";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import { groupSecret, RecoveryCodesList } from "@/features/auth/components/MfaStep";

const codeInputClass =
  "w-40 h-10 px-3 text-center font-mono tracking-widest bg-white border border-line rounded-xl text-ink focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none";

/** Phase 3: turn authenticator-app MFA on or off, renew recovery codes. */
export const MfaCard = () => {
  const { data, isLoading } = useGetMfaStatusQuery();
  const status = data?.data;
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [code, setCode] = useState("");
  const [action, setAction] = useState<"disable" | "renew" | null>(null);
  const [start, { isLoading: starting }] = useMfaSetupMutation();
  const [enable, { isLoading: enabling }] = useMfaEnableMutation();
  const [disable, { isLoading: disabling }] = useMfaDisableMutation();
  const [renew, { isLoading: renewing }] = useMfaRecoveryCodesMutation();

  const fail = (err: unknown, fallback: string) => {
    setCode("");
    toast.error(apiErrorMessage(err, fallback));
  };

  const beginSetup = async () => {
    setCodes(null);
    try {
      setSetup((await start().unwrap()).data);
    } catch (err) {
      fail(err, "Could not start MFA setup");
    }
  };

  const confirmSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await enable({ code }).unwrap();
      setSetup(null);
      setCode("");
      setCodes(res.data.recoveryCodes);
      toast.success("MFA is on");
    } catch (err) {
      fail(err, "The code is not correct");
    }
  };

  const confirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (action === "disable") {
        await disable({ code }).unwrap();
        toast.success("MFA is off");
      } else {
        const res = await renew({ code }).unwrap();
        setCodes(res.data.recoveryCodes);
        toast.success("New recovery codes made. The old ones no longer work.");
      }
      setAction(null);
      setCode("");
    } catch (err) {
      fail(err, "The code is not correct");
    }
  };

  const busy = starting || enabling || disabling || renewing;

  return (
    <Card className="p-6">
      <div className="flex items-center gap-3 mb-5">
        <div className="w-9 h-9 bg-accent-light rounded-xl flex items-center justify-center text-accent shrink-0">
          <ShieldCheck size={17} />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">Two-step sign-in (MFA)</p>
          <p className="text-xs text-ink-4 mt-0.5">
            {isLoading
              ? "Loading…"
              : status?.enabled
                ? `On — ${status.recoveryCodesLeft} recovery code${status.recoveryCodesLeft === 1 ? "" : "s"} left`
                : "Off — a code from an authenticator app after your password"}
          </p>
        </div>
      </div>

      {codes && (
        <div className="mb-5 space-y-2">
          <p className="text-xs font-semibold text-ink-3">
            Your recovery codes (shown once). Each signs you in once if you lose your phone.
          </p>
          <RecoveryCodesList codes={codes} />
        </div>
      )}

      {status?.required && !status.enabled && (
        <div className="mb-4 flex items-center gap-2 text-xs font-semibold text-urgent bg-urgent-light/50 p-3 rounded-xl border border-urgent/10">
          <AlertTriangle size={13} /> MFA is required for dashboard accounts.
        </div>
      )}

      {!status?.enabled && !setup && (
        <div className="flex justify-end">
          <Button type="button" variant="primary" disabled={busy || isLoading} onClick={beginSetup}>
            {starting ? <Loader2 size={14} className="animate-spin inline mr-1.5" /> : null}
            Turn on MFA
          </Button>
        </div>
      )}

      {setup && (
        <form onSubmit={confirmSetup} className="space-y-3 text-sm text-ink-3">
          <p>
            Add an account in your authenticator app with this key, then enter the 6-digit code it
            shows.
          </p>
          <div className="p-3 bg-bg border border-line rounded-xl font-mono text-base text-ink break-all">
            {groupSecret(setup.secret)}
          </div>
          <p className="text-xs text-ink-4">
            On a phone:{" "}
            <a
              href={setup.otpauthUrl}
              className="font-semibold text-primary hover:text-primary-dark"
            >
              open it in the app
            </a>
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <input
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="123456"
              className={codeInputClass}
            />
            <Button type="button" variant="outline" onClick={() => setSetup(null)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={busy || code.length !== 6}>
              Confirm
            </Button>
          </div>
        </form>
      )}

      {status?.enabled && !action && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setAction("renew")}>
            New recovery codes
          </Button>
          {!status.required && (
            <Button type="button" variant="outline" onClick={() => setAction("disable")}>
              Turn off MFA
            </Button>
          )}
        </div>
      )}

      {action && (
        <form onSubmit={confirmAction} className="flex flex-wrap items-center justify-end gap-2">
          <span className="text-xs text-ink-3 mr-auto">
            {action === "disable"
              ? "Enter a current code to turn MFA off."
              : "Enter a current code to make new codes."}
          </span>
          <input
            autoFocus
            maxLength={32}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Code"
            className={codeInputClass}
          />
          <Button type="button" variant="outline" onClick={() => setAction(null)} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy || code.trim().length < 6}>
            {action === "disable" ? "Turn off" : "Make new codes"}
          </Button>
        </form>
      )}
    </Card>
  );
};
