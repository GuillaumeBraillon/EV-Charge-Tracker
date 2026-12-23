import React, { useEffect, useState } from "react";
import { Minus, Plus } from "lucide-react";

interface RangeSliderProps {
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  labelAccessory?: React.ReactNode;
  variant?: "slate" | "emerald" | "blue";
  unit?: string;
}

export const RangeSlider: React.FC<RangeSliderProps> = ({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  label,
  labelAccessory,
  variant = "slate",
  unit = "%",
}) => {
  // Config des couleurs selon la variante
  const styles = {
    slate: {
      container: "bg-slate-50 border-slate-200",
      title: "text-slate-500",
      button: "text-slate-500 hover:text-slate-700 hover:bg-slate-100",
      text: "text-slate-800",
      slider: "accent-slate-600 bg-slate-200",
      border: "border-slate-200",
    },
    emerald: {
      container: "bg-emerald-50/50 border-emerald-100",
      title: "text-emerald-700",
      button: "text-emerald-600 hover:text-emerald-800 hover:bg-emerald-100",
      text: "text-emerald-700",
      slider: "accent-emerald-500 bg-emerald-200",
      border: "border-emerald-200",
    },
    blue: {
      container: "bg-blue-50/50 border-blue-100",
      title: "text-blue-700",
      button: "text-blue-600 hover:text-blue-800 hover:bg-blue-100",
      text: "text-blue-700",
      slider: "accent-blue-500 bg-blue-200",
      border: "border-blue-200",
    },
  };

  const s = styles[variant];
  const [inputValue, setInputValue] = useState(String(value));

  useEffect(() => {
    setInputValue(String(value));
  }, [value]);

  const commitInputValue = (rawValue: string) => {
    const trimmed = rawValue.trim();

    if (trimmed === "") {
      setInputValue(String(value));
      return;
    }

    const parsed = Number(trimmed);
    if (Number.isNaN(parsed)) {
      setInputValue(String(value));
      return;
    }

    const clamped = Math.max(min, Math.min(max, parsed));
    onChange(clamped);
    setInputValue(String(clamped));
  };

  const handleStep = (direction: -1 | 1) => {
    let next = value + step * direction;
    if (step < 5 && next % 5 !== 0) {
      // Smart snap: si on clique sur +/- et qu'on est pas sur un multiple de 5, on s'y aligne
      next = direction === 1 ? Math.ceil(value / 5) * 5 : Math.floor(value / 5) * 5;
      if (next === value) next += 5 * direction;
    }

    next = Math.max(min, Math.min(max, next));
    onChange(next);
    setInputValue(String(next));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextRawValue = e.target.value;
    setInputValue(nextRawValue);
  };

  return (
    <div className={`p-2 rounded-xl border ${s.container}`}>
      <div className={`mb-2 flex items-center gap-2 ${labelAccessory ? "justify-between" : "justify-center"}`}>
        <div className={`text-xs font-bold uppercase tracking-wider ${s.title}`}>{label}</div>
        {labelAccessory && <div className="shrink-0">{labelAccessory}</div>}
      </div>

      {/* Control Row */}
      <div className={`flex items-center justify-between bg-white rounded-lg border p-1 shadow-sm ${s.border}`}>
        <button
          type="button"
          onClick={() => handleStep(-1)}
          aria-label={`Diminuer ${label}`}
          className={`w-10 h-10 flex items-center justify-center rounded-md transition-colors active:scale-95 ${s.button}`}
        >
          <Minus className="w-5 h-5" />
        </button>

        <div className="flex-1 px-2 relative flex justify-center">
          <div className="relative inline-block w-16 text-center">
            <input
              type="number"
              aria-label={`${label} (${unit})`}
              min={min}
              max={max}
              value={inputValue}
              onChange={handleInputChange}
              onBlur={() => commitInputValue(inputValue)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  (e.target as HTMLInputElement).blur();
                }
              }}
              inputMode="numeric"
              className={`w-full text-center font-bold text-xl outline-none bg-transparent ${s.text} appearance-none m-0`}
              style={{ MozAppearance: "textfield" }} // Hide spinners FF
            />
            <span className="absolute top-0.5 -right-3 text-[10px] text-slate-400 font-bold select-none pointer-events-none">{unit}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleStep(1)}
          aria-label={`Augmenter ${label}`}
          className={`w-10 h-10 flex items-center justify-center rounded-md transition-colors active:scale-95 ${s.button}`}
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      {/* Slider Row */}
      <div className="mt-2 px-1">
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            const next = Number(e.target.value);
            onChange(next);
            setInputValue(String(next));
          }}
          className={`w-full h-1.5 rounded-lg appearance-none cursor-pointer ${s.slider}`}
        />
      </div>
    </div>
  );
};
