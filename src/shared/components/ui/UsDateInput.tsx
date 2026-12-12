import { useEffect, useRef, useState } from "react";
import { Calendar as CalendarIcon } from "lucide-react";
import { formatUsDate, usDateToYmd } from "@/utils/helpers";

export type UsDateInputProps = {
  /** YYYY-MM-DD (what the API gets), or "". */
  value: string;
  onChange: (ymd: string) => void;
  /** YYYY-MM-DD lower bound. */
  min?: string;
  className?: string;
};

/**
 * Date field that always shows MM/DD/YYYY, whatever the browser language.
 * Typing is sanitized (digits only, slashes added); the value handed back is
 * YYYY-MM-DD, or "" while the text is not a full, real date.
 */
export function UsDateInput({ value, onChange, min, className = "" }: UsDateInputProps) {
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
    onChange(ymd && (!min || ymd >= min) ? ymd : "");
  };

  const openPicker = () => {
    const el = pickerRef.current;
    if (!el) return;
    if (typeof el.showPicker === "function") el.showPicker();
    else el.click();
  };

  return (
    <div className="relative">
      <input
        type="text"
        inputMode="numeric"
        placeholder="MM/DD/YYYY"
        className={className}
        value={text}
        onChange={(e) => handleType(e.target.value)}
      />
      <button
        type="button"
        onClick={openPicker}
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
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute right-3 bottom-0 w-0 h-0 opacity-0 pointer-events-none"
      />
    </div>
  );
}
