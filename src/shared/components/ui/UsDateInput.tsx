import { useEffect, useRef, useState } from "react";
import { Calendar as CalendarIcon } from "lucide-react";
import { formatUsDate, usDateToYmd } from "@/utils/helpers";

export type UsDateInputProps = {
  /** YYYY-MM-DD (what the API gets), or "". */
  value: string;
  onChange: (ymd: string) => void;
  /** YYYY-MM-DD lower bound. */
  min?: string;
  /** YYYY-MM-DD upper bound. */
  max?: string;
  className?: string;
  id?: string;
  required?: boolean;
  disabled?: boolean;
  "aria-invalid"?: boolean;
  "aria-label"?: string;
};

/**
 * Date field that always shows MM/DD/YYYY, whatever the browser language.
 * Typing is sanitized (digits only, slashes added); the value handed back is
 * YYYY-MM-DD, or "" while the text is not a full, real date in [min, max].
 */
export function UsDateInput({
  value,
  onChange,
  min,
  max,
  className = "",
  id,
  required,
  disabled,
  "aria-invalid": ariaInvalid,
  "aria-label": ariaLabel,
}: UsDateInputProps) {
  const [text, setText] = useState(() => formatUsDate(value));
  const pickerRef = useRef<HTMLInputElement>(null);

  // Follow outside changes (picker, reset) without fighting the user's typing.
  useEffect(() => {
    if (usDateToYmd(text) !== value) setText(formatUsDate(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const handleType = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 8);
    let next = digits;
    if (digits.length > 4) next = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    else if (digits.length > 2) next = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    setText(next);
    const ymd = usDateToYmd(next);
    onChange(ymd && (!min || ymd >= min) && (!max || ymd <= max) ? ymd : "");
  };

  const openPicker = () => {
    const el = pickerRef.current;
    if (!el || disabled) return;
    if (typeof el.showPicker === "function") el.showPicker();
    else el.click();
  };

  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        placeholder="MM/DD/YYYY"
        className={className}
        value={text}
        required={required}
        disabled={disabled}
        aria-invalid={ariaInvalid}
        aria-label={ariaLabel}
        onChange={(e) => handleType(e.target.value)}
      />
      <button
        type="button"
        onClick={openPicker}
        disabled={disabled}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3"
        aria-label="Open calendar"
      >
        <CalendarIcon size={16} />
      </button>
      {/* Native picker only for choosing; it is never shown as text. */}
      <input
        ref={pickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute right-3 bottom-0 w-0 h-0 opacity-0 pointer-events-none"
      />
    </div>
  );
}

/** "YYYY-MM-DDTHH:mm" → its date and time parts ("" when missing). */
export const splitDateTime = (value: string): { ymd: string; time: string } => {
  const m = (value || "").match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/);
  return { ymd: m?.[1] ?? "", time: m?.[2] ?? "" };
};

export type UsDateTimeInputProps = {
  /** "YYYY-MM-DDTHH:mm" (the datetime-local format), or "". */
  value: string;
  /** Gets "YYYY-MM-DDTHH:mm" once both parts are set, otherwise "". */
  onChange: (value: string) => void;
  className?: string;
  required?: boolean;
  "aria-label"?: string;
};

/**
 * Replacement for <input type="datetime-local">, whose date part follows the
 * browser language (DD/MM/YYYY outside the US): MM/DD/YYYY date + time field.
 */
export function UsDateTimeInput({
  value,
  onChange,
  className = "",
  required,
  "aria-label": ariaLabel,
}: UsDateTimeInputProps) {
  const [parts, setParts] = useState(() => splitDateTime(value));

  // Outside changes (reset, load) replace the parts; a half-filled draft
  // ("" from us) is kept so the other field is not wiped while typing.
  useEffect(() => {
    if (value) setParts(splitDateTime(value));
    else setParts((p) => (p.ymd && p.time ? { ymd: "", time: "" } : p));
  }, [value]);

  const update = (next: { ymd: string; time: string }) => {
    setParts(next);
    onChange(next.ymd && next.time ? `${next.ymd}T${next.time}` : "");
  };

  return (
    <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2">
      <UsDateInput
        className={className}
        value={parts.ymd}
        required={required}
        aria-label={ariaLabel ? `${ariaLabel} date` : undefined}
        onChange={(ymd) => update({ ...parts, ymd })}
      />
      <input
        type="time"
        className={className}
        value={parts.time}
        required={required}
        aria-label={ariaLabel ? `${ariaLabel} time` : undefined}
        onChange={(e) => update({ ...parts, time: e.target.value })}
      />
    </div>
  );
}
