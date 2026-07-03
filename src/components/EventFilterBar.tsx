import { REGIONS } from "@/lib/searchEventsUtils";

type FilterBarProps = {
  region: string;
  month: string;
  query: string;
  monthOptions: { value: string; label: string }[];
  onRegionChange: (v: string) => void;
  onMonthChange: (v: string) => void;
  onQueryChange: (v: string) => void;
  countLabel: string;
};

export default function EventFilterBar({
  region,
  month,
  query,
  monthOptions,
  onRegionChange,
  onMonthChange,
  onQueryChange,
  countLabel,
}: FilterBarProps) {
  return (
    <div className="space-y-4 rounded-2xl border border-stone-200/80 bg-stone-50/80 p-4 shadow-sm transition-shadow duration-300 hover:shadow-md dark:border-stone-700/80 dark:bg-stone-900/50 dark:hover:shadow-black/20">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="행사명·장소·특징 검색"
          className="input-field w-full"
        />
        <p className="shrink-0 text-sm font-medium text-stone-700 transition-colors dark:text-stone-300">
          {countLabel}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <select
          value={month}
          onChange={(e) => onMonthChange(e.target.value)}
          className="input-field !px-3 !py-1.5"
        >
          {monthOptions.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
        {REGIONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => onRegionChange(r)}
            className={`chip-filter ${
              region === r ? "chip-filter-active" : "chip-filter-inactive"
            }`}
          >
            {r}
          </button>
        ))}
      </div>
    </div>
  );
}
