import { useEffect, useRef, useState } from "react";
import { UsDateTimeInput } from "./UsDateInput";

export const INLINE_EDIT_INPUT_CLASS =
  "bg-transparent border border-transparent hover:bg-bg/70 focus:bg-white focus:ring-2 focus:ring-primary/15 rounded-lg px-1.5 py-1 text-xs font-medium text-ink outline-none transition-colors cursor-pointer";

const to24HourTime = (value?: string): string => {
  if (!value) return "";
  const normalizedValue = String(value).trim();
  if (/^\d{2}:\d{2}$/.test(normalizedValue)) return normalizedValue;
  const match = normalizedValue.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return "";
  let hours = Number.parseInt(match[1], 10);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === "PM" && hours !== 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;
  return `${String(hours).padStart(2, "0")}:${match[2]}`;
};

const to12HourTime = (value?: string): string => {
  if (!value) return "";
  const match = String(value).match(/^(\d{1,2}):(\d{2})/);
  if (!match) return String(value);
  let hours = Number.parseInt(match[1], 10);
  const meridiem = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${hours}:${match[2]} ${meridiem}`;
};

interface InlineTimeInputProps {
  value?: string;
  onCommit: (value: string) => void;
  className?: string;
  ariaLabel?: string;
  /** Read-only (e.g. a closed trip); `title` says why. */
  disabled?: boolean;
  title?: string;
}

const DISABLED_INLINE_CLASS = " cursor-not-allowed opacity-60";

export const InlineTimeInput = ({
  value,
  onCommit,
  className = "",
  ariaLabel,
  disabled = false,
  title,
}: InlineTimeInputProps) => (
  <input
    type="time"
    value={to24HourTime(value)}
    aria-label={ariaLabel}
    disabled={disabled}
    title={title}
    onClick={(event) => event.stopPropagation()}
    onChange={(event) => onCommit(event.target.value ? to12HourTime(event.target.value) : "")}
    className={`${INLINE_EDIT_INPUT_CLASS} w-[118px] ${className}${disabled ? DISABLED_INLINE_CLASS : ""}`}
  />
);

interface InlineTextInputProps {
  value?: string;
  onCommit: (value: string) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

export const InlineTextInput = ({
  value,
  onCommit,
  placeholder,
  className = "",
  ariaLabel,
}: InlineTextInputProps) => {
  const [draftValue, setDraftValue] = useState(value ?? "");

  useEffect(() => setDraftValue(value ?? ""), [value]);

  return (
    <input
      type="text"
      value={draftValue}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onClick={(event) => event.stopPropagation()}
      onChange={(event) => setDraftValue(event.target.value)}
      onBlur={() => {
        if (draftValue !== (value ?? "")) onCommit(draftValue);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          setDraftValue(value ?? "");
          event.currentTarget.blur();
        }
      }}
      className={`${INLINE_EDIT_INPUT_CLASS} placeholder:text-ink-4/60 ${className}`}
    />
  );
};

// "2026-11-23 09:05:00" | ISO -> "2026-11-23T09:05" for <input type="datetime-local">.
const toDateTimeLocal = (value?: string): string => {
  if (!value) return "";
  const m = String(value)
    .trim()
    .match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/);
  return m ? `${m[1]}T${m[2]}` : "";
};

interface InlineDateTimeInputProps {
  /** Stored as "yyyy-MM-dd HH:mm:ss". */
  value?: string;
  /** Receives "yyyy-MM-dd HH:mm:ss", or "" when cleared. */
  onCommit: (value: string) => void;
  className?: string;
  ariaLabel?: string;
  /** Read-only (e.g. a closed trip); `title` says why. */
  disabled?: boolean;
  title?: string;
}

/**
 * Date + time editor for trip timestamps. Saves once on blur / Enter instead of
 * on every keystroke, so editing the hour and minute is a single update.
 */
export const InlineDateTimeInput = ({
  value,
  onCommit,
  className = "",
  ariaLabel,
  disabled = false,
  title,
}: InlineDateTimeInputProps) => {
  const initial = toDateTimeLocal(value);
  const [draftValue, setDraftValue] = useState(initial);
  const cancelled = useRef(false);

  useEffect(() => setDraftValue(toDateTimeLocal(value)), [value]);

  // Date (MM/DD/YYYY) and time are two fields: save when focus leaves both.
  const handleBlur = (event: React.FocusEvent<HTMLDivElement>) => {
    const box = event.currentTarget;
    if (box.contains(event.relatedTarget as Node | null)) return;
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    if (draftValue === initial) return;
    if (!draftValue) {
      // Half-typed date or time: keep the saved value. Clear only when both
      // fields were emptied on purpose.
      const allEmpty = Array.from(box.querySelectorAll("input:not([aria-hidden])")).every(
        (el) => !(el as HTMLInputElement).value,
      );
      if (!allEmpty) {
        setDraftValue(initial);
        return;
      }
    }
    onCommit(draftValue ? `${draftValue.replace("T", " ")}:00` : "");
  };

  return (
    <div
      className={`w-[230px] ${className}${disabled ? DISABLED_INLINE_CLASS : ""}`}
      title={title}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onBlur={handleBlur}
      onKeyDown={(event) => {
        const target = event.target as HTMLElement;
        if (event.key === "Enter") target.blur();
        if (event.key === "Escape") {
          cancelled.current = true;
          setDraftValue(initial);
          target.blur();
        }
      }}
    >
      {/* A disabled fieldset disables the date and the time field. */}
      <fieldset disabled={disabled} className="contents">
        <UsDateTimeInput
          value={draftValue}
          aria-label={ariaLabel}
          onChange={setDraftValue}
          className={`${INLINE_EDIT_INPUT_CLASS} w-full`}
        />
      </fieldset>
    </div>
  );
};
