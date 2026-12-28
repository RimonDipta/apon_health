'use client';

interface TooltipPayloadItem {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  currency?: boolean;
}

export function ChartTooltip({
  active,
  payload,
  label,
  currency = false,
}: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="rounded-xl border border-border-subtle bg-surface px-3 py-2 text-xs shadow-sm">
      {label && (
        <p className="mb-1 font-semibold text-ink">{label}</p>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const val = Number(entry.value ?? 0);
          const formatted = currency
            ? `BDT ${val.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}`
            : val.toLocaleString('en-US');

          return (
            <div
              key={entry.dataKey ?? idx}
              className="flex items-center justify-between gap-4"
            >
              <span className="flex items-center gap-1.5 text-ink-secondary">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: entry.color ?? '#1E4D40' }}
                />
                {entry.name}
              </span>
              <span className="font-semibold tabular-nums text-ink">
                {formatted}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
