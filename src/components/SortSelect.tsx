/** A small "Sort by" dropdown shared by the listing pages. */
export function SortSelect<T extends string>({
  value,
  options,
  onChange,
  className = "",
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <label className={`inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide ${className}`}>
      <span className="whitespace-nowrap text-muted-foreground">Sort by</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="min-w-0 w-full sm:w-auto border border-foreground/20 bg-card py-2.5 pl-3 pr-8 text-[11px] font-bold uppercase tracking-wide sm:py-2 focus:border-foreground focus:outline-none"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
