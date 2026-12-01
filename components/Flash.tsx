/** Shows ?error= / ?ok= messages that server actions redirect back with. */
export function Flash({ sp }: { sp: { error?: string; ok?: string } }) {
  if (sp.error) return <p role="alert" className="notice">{sp.error}</p>;
  if (sp.ok) return <p role="status" className="notice ok">{sp.ok}</p>;
  return null;
}
