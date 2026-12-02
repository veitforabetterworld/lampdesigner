import { useEffect, useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { VeitInput, VeitRange, VeitSelect, VeitSwitch, type VeitSelectOption } from "@veit/react-controls";

/**
 * Bausteine des Editors: Regler mit Zahlenfeld (der Regler hat den üblichen Bereich wie im alten Formular, das
 * Zahlenfeld erlaubt alles, was das Schema zulässt), Schalter, Auswahl und aufklappbare Gruppen.
 */

export type NumberFieldProps = {
  label: string;
  hint?: string;
  value: number;
  onChange: (value: number) => void;
  /** Bereich des Reglers. */
  min: number;
  max: number;
  step: number;
  /** Grenzen des Zahlenfelds (Schema); Standard wie der Regler. */
  hardMin?: number;
  hardMax?: number;
  integer?: boolean;
  unit?: string;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function NumberField({ label, hint, value, onChange, min, max, step, hardMin = min, hardMax = max, integer, unit }: NumberFieldProps) {
  const id = useId();
  const [text, setText] = useState(String(value));
  // Fremde Änderungen (Regler, Laden) ins Zahlenfeld übernehmen, ohne die Eingabe beim Tippen zu stören.
  useEffect(() => {
    setText((current) => (Number(current.replace(",", ".")) === value ? current : String(Number(value.toFixed(6)))));
  }, [value]);

  const commit = (raw: string) => {
    setText(raw);
    const parsed = Number(raw.replace(",", "."));
    if (raw.trim() === "" || !Number.isFinite(parsed)) return;
    const next = clamp(integer ? Math.round(parsed) : parsed, hardMin, hardMax);
    if (next !== value) onChange(next);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium" title={hint}>
          {label}
        </label>
        <div className="flex items-center gap-1">
          <div className="w-24">
          <VeitInput
            id={id}
            className="h-8 px-2 text-right text-sm tabular-nums"
            inputMode="decimal"
            value={text}
            onChange={(e) => commit(e.target.value)}
            onBlur={() => setText(String(Number(value.toFixed(6))))}
          />
          </div>
          {unit && <span className="w-6 text-xs text-muted-foreground">{unit}</span>}
        </div>
      </div>
      <VeitRange
        aria-label={label}
        value={clamp(value, min, max)}
        min={min}
        max={max}
        step={step}
        onValueChange={(next) => onChange(integer ? Math.round(next) : next)}
      />
      {hint && <p className="m-0 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function ToggleField({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (value: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex flex-col">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </div>
      <VeitSwitch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

export function SelectField({ label, value, options, onChange }: { label: string; value: string; options: readonly VeitSelectOption[]; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="w-44"><VeitSelect id={id} value={value} options={options} onValueChange={onChange} /></div>
    </div>
  );
}

/** Aufklappbare Gruppe (details/summary), mit Aktionen rechts im Kopf. */
export function Group({
  title,
  subtitle,
  defaultOpen = false,
  actions,
  nested = false,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  defaultOpen?: boolean;
  actions?: ReactNode;
  nested?: boolean;
  children: ReactNode;
}) {
  return (
    <details
      open={defaultOpen}
      className={`group/details rounded-xl border border-border ${nested ? "bg-muted/40" : "bg-card"}`}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-3 select-none">
        <ChevronDown className="size-4 shrink-0 -rotate-90 text-muted-foreground transition group-open/details:rotate-0" aria-hidden />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-semibold">{title}</span>
          {subtitle && <span className="truncate text-xs text-muted-foreground">{subtitle}</span>}
        </span>
        {actions && (
          <span className="flex shrink-0 items-center gap-1" onClick={(e) => e.preventDefault()}>
            {actions}
          </span>
        )}
      </summary>
      <div className="flex flex-col gap-4 px-3.5 pb-4 pt-1">{children}</div>
    </details>
  );
}
