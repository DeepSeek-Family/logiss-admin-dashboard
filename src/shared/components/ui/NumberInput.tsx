import { useEffect, useState, type InputHTMLAttributes } from "react";

type NumberInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "onChange"
> & {
  value: number;
  onValueChange: (value: number) => void;
};

/** "05" → "5", "007.5" → "7.5"; keeps "0" and "0.x". */
const stripLeadingZeros = (text: string) => text.replace(/^(-?)0+(?=\d)/, "$1");

/**
 * Number field backed by a number that can still be cleared while typing.
 * A plain controlled `<input type="number" value={0}>` keeps the 0 when the
 * user types ("05") and puts it back when the field is emptied.
 * An empty field reports 0; focusing selects the value so typing replaces it.
 */
export const NumberInput = ({
  value,
  onValueChange,
  onFocus,
  onBlur,
  ...rest
}: NumberInputProps) => {
  const [text, setText] = useState(() => String(value));

  // Outside changes (load, reset) win, unless they only echo what is typed.
  useEffect(() => {
    setText((current) => (Number(current || 0) === value ? current : String(value)));
  }, [value]);

  return (
    <input
      {...rest}
      type="number"
      value={text}
      onFocus={(e) => {
        e.currentTarget.select();
        onFocus?.(e);
      }}
      onChange={(e) => {
        const next = stripLeadingZeros(e.target.value);
        setText(next);
        const parsed = next === "" ? 0 : Number(next);
        if (Number.isFinite(parsed)) onValueChange(parsed);
      }}
      onBlur={(e) => {
        // Leave a cleared field showing the 0 it now stands for.
        if (text === "") setText("0");
        onBlur?.(e);
      }}
    />
  );
};
