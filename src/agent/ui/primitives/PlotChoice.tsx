/** Compact, keyboard-accessible alternatives for mutually exclusive modes. */
export function PlotChoice<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: readonly { id: T; label: string }[];
  onChange: (id: T) => void;
}) {
  return (
    <select className="gis-plot-choice" aria-label={label} value={value}
      onChange={(event) => onChange(event.currentTarget.value as T)}>
      {options.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
    </select>
  );
}
