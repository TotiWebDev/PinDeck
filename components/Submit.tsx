"use client";
import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

/** Submit button that locks its form while the server works, and shows progress on the button that was clicked. */
export function Submit({ children, pending: label = "Working…", disabled, onClick, ...props }: React.ComponentProps<"button"> & { pending?: string }) {
  const { pending } = useFormStatus();
  const [clicked, setClicked] = useState(false);
  useEffect(() => { if (!pending) setClicked(false); }, [pending]);
  return (
    <button {...props} type="submit" disabled={disabled || pending} aria-busy={pending && clicked} onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) setClicked(true); }}>
      {pending && clicked ? label : children}
    </button>
  );
}
