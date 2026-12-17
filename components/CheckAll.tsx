"use client";

/** Header checkbox that ticks every row checkbox belonging to the form `form` (rows use the form="…" attribute). */
export function CheckAll({ form }: { form: string }) {
  return <input type="checkbox" aria-label="Tick all pins" onChange={(e) => document.querySelectorAll<HTMLInputElement>(`input[name="ids"][form="${form}"]`).forEach((c) => { c.checked = e.target.checked; })} />;
}
