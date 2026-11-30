import { useRef, useState } from "react";

interface NumericInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  unit?: string | null;
  disabled?: boolean;
  placeholder?: string;
}

export default function NumericInput({
  value,
  onChange,
  onSubmit,
  unit,
  disabled = false,
  placeholder = "Enter your answer…",
}: NumericInputProps) {
  const [touched, setTouched] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const isInvalid = touched && value !== "" && isNaN(Number(value));

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !disabled && value.trim() !== "") {
      onSubmit();
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-stretch gap-0">
        <input
          ref={inputRef}
          type="text"
          inputMode="decimal"
          value={value}
          onChange={e => { onChange(e.target.value); setTouched(true); }}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={placeholder}
          autoFocus
          className={`flex-1 bg-[#070B14] border-2 rounded-l-xl px-4 py-3 text-white text-lg font-mono
            placeholder:text-[#4A5568] outline-none transition-colors disabled:opacity-50
            ${isInvalid
              ? "border-red-500/60 focus:border-red-500"
              : "border-[#1B2331] focus:border-[#D1A84B]/60"
            }`}
        />
        {unit && (
          <div className="bg-[#1B2331] border-2 border-l-0 border-[#1B2331] rounded-r-xl px-4 py-3 flex items-center text-[#8A9BB0] font-medium text-sm whitespace-nowrap">
            {unit}
          </div>
        )}
      </div>
      {isInvalid && (
        <p className="text-red-400 text-xs">Please enter a valid number (e.g. 1.5 or 42).</p>
      )}
    </div>
  );
}
