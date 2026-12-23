import type { PeriodPreset } from "../lib/datePeriods";

interface PeriodSelectProps {
  value: PeriodPreset;
  onChange: (value: PeriodPreset) => void;
}

const periods: Array<{ value: PeriodPreset; label: string }> = [
  { value: "today", label: "Hoje" },
  { value: "this_week", label: "Esta Semana" },
  { value: "this_month", label: "Este Mês" },
  { value: "previous_month", label: "Mês Anterior" },
];

export default function PeriodSelect({
  value,
  onChange,
}: PeriodSelectProps) {
  return (
    <label className="flex items-center gap-2 text-sm font-semibold text-oliva-escuro">
      <span>Período</span>
      <select
        className="rounded-lg border border-musgo-suave/40 bg-superficie px-3 py-2 text-sm text-oliva-escuro"
        onChange={(event) =>
          onChange(event.target.value as PeriodPreset)
        }
        value={value}
      >
        {periods.map((period) => (
          <option key={period.value} value={period.value}>
            {period.label}
          </option>
        ))}
      </select>
    </label>
  );
}
