import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  COUNTRIES,
  DEFAULT_COUNTRY_ISO,
  findCountry,
  splitPhone,
} from "@/shared/utils/countries";

interface PhoneInputProps {
  /** Full number as `+<country code><number>` (or "" when empty). */
  value: string;
  onChange: (value: string) => void;
  id?: string;
  /** Classes for the outer box; match the form's other inputs. */
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  invalid?: boolean;
}

/**
 * Phone field: pick the country (all countries, with dial code) first, then
 * type only the rest of the number. `onChange` always gets the full
 * `+<code><number>` string, so `normalizeContact` keeps working as before.
 */
export const PhoneInput = ({
  value,
  onChange,
  id,
  className = "",
  placeholder = "Phone number",
  disabled,
  required,
  invalid,
}: PhoneInputProps) => {
  const initial = splitPhone(value);
  const [iso, setIso] = useState(initial?.iso ?? DEFAULT_COUNTRY_ISO);
  const [national, setNational] = useState(
    initial?.national ?? String(value || "").replace(/\D/g, ""),
  );
  const lastEmitted = useRef(value);

  const compose = (countryIso: string, digits: string) =>
    digits ? `+${findCountry(countryIso).dialCode}${digits}` : "";

  // The parent changed the value (form reset, profile loaded): parse it again.
  useEffect(() => {
    if (value === lastEmitted.current) return;
    lastEmitted.current = value;
    const parsed = splitPhone(value, iso);
    if (parsed) {
      setIso(parsed.iso);
      setNational(parsed.national);
    } else {
      setNational(String(value || "").replace(/\D/g, ""));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const emit = (countryIso: string, digits: string) => {
    const next = compose(countryIso, digits);
    lastEmitted.current = next;
    onChange(next);
  };

  const handleNumber = (raw: string) => {
    // A full international number was pasted: take the country from it.
    if (raw.trim().startsWith("+")) {
      const parsed = splitPhone(raw, iso);
      if (parsed) {
        setIso(parsed.iso);
        setNational(parsed.national);
        emit(parsed.iso, parsed.national);
        return;
      }
    }
    let digits = raw.replace(/\D/g, "");
    // Local trunk prefix ("0" in 017…, 07…) is not part of the international
    // number. Italy keeps its leading 0.
    if (findCountry(iso).dialCode !== "39") digits = digits.replace(/^0+/, "");
    setNational(digits);
    emit(iso, digits);
  };

  const handleCountry = (nextIso: string) => {
    setIso(nextIso);
    emit(nextIso, national);
  };

  const country = findCountry(iso);

  return (
    <div
      className={`flex items-stretch overflow-hidden ${
        invalid ? "border-urgent" : ""
      } ${className}`}
    >
      <label className="relative flex items-center gap-1 pl-3 pr-2 border-r border-line-2 shrink-0 cursor-pointer text-sm font-semibold text-ink">
        <span>{country.iso}</span>
        <span className="text-ink-3">+{country.dialCode}</span>
        <ChevronDown size={14} className="text-ink-4" />
        <select
          aria-label="Country code"
          value={iso}
          disabled={disabled}
          onChange={(e) => handleCountry(e.target.value)}
          className="absolute inset-0 opacity-0 cursor-pointer"
        >
          {COUNTRIES.map((c) => (
            <option key={c.iso} value={c.iso}>
              {c.name} (+{c.dialCode})
            </option>
          ))}
        </select>
      </label>
      <input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        value={national}
        onChange={(e) => handleNumber(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        aria-invalid={invalid || undefined}
        className="flex-1 min-w-0 bg-transparent px-3 py-3 text-sm text-ink outline-none"
      />
    </div>
  );
};
