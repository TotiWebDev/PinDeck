"use client";
import { useEffect } from "react";

/** Turns on the entrance motion once script runs (content is visible without it), then marks parts as they scroll in. */
export function Reveal() {
  useEffect(() => {
    const root = document.querySelector(".site");
    if (!root) return;
    root.classList.add("js");
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -10% 0px" });
    root.querySelectorAll("[data-reveal], .shutter").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return null;
}
