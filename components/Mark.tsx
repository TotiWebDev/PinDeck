export function Mark() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" rx="6" fill="var(--accent)" />
      <rect x="7" y="6" width="9" height="13" rx="1.5" fill="var(--accent-soft)" />
      <rect x="12" y="10" width="9" height="13" rx="1.5" fill="var(--accent-track)" stroke="var(--accent)" />
    </svg>
  );
}
