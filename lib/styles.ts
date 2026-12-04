import type { Box } from "./db.ts";

/** Ready-made pin layouts on the 1000 × 1500 canvas. Templates → "Add the built-in styles" saves them as editable templates. */
const TEAL = "#1f4d4a", ROSE = "#c07f86";
const grid = (gap: number): Box[] => [
  { kind: "image", n: 0, x: 0, y: 0, w: 500 - gap / 2, h: 750 - gap / 2 },
  { kind: "image", n: 1, x: 500 + gap / 2, y: 0, w: 500 - gap / 2, h: 750 - gap / 2 },
  { kind: "image", n: 2, x: 0, y: 750 + gap / 2, w: 500 - gap / 2, h: 750 - gap / 2 },
  { kind: "image", n: 3, x: 500 + gap / 2, y: 750 + gap / 2, w: 500 - gap / 2, h: 750 - gap / 2 },
];

export const BUILT_IN: { name: string; boxes: Box[] }[] = [
  {
    name: "Two photos, label",
    boxes: [
      { kind: "image", n: 0, x: 0, y: 0, w: 1000, h: 740 },
      { kind: "image", n: 1, x: 0, y: 760, w: 1000, h: 740 },
      { kind: "panel", x: 140, y: 600, w: 720, h: 420, radius: 80, fill: "#ffffff", shadow: `16px 16px 0 ${TEAL}` },
      { kind: "headline", font: "soft", x: 180, y: 630, w: 640, h: 200, size: 132, min: 64, color: ROSE, weight: 700, align: "center" },
      { kind: "subline", upper: true, x: 180, y: 840, w: 640, h: 110, size: 56, min: 32, color: TEAL, weight: 700, align: "center" },
      { kind: "url", upper: true, x: 180, y: 955, w: 640, h: 44, size: 28, min: 20, color: TEAL, weight: 700, align: "center" },
    ],
  },
  {
    name: "Four photos, label",
    boxes: [
      ...grid(14),
      { kind: "panel", x: 110, y: 560, w: 780, h: 380, radius: 90, fill: "#ffffff", shadow: `16px 16px 0 ${TEAL}` },
      { kind: "headline", font: "soft", x: 150, y: 590, w: 700, h: 320, size: 140, min: 64, color: ROSE, weight: 700, align: "center" },
      { kind: "url", upper: true, x: 60, y: 1410, w: 880, h: 50, size: 30, min: 22, color: "#ffffff", weight: 700, align: "center", spacing: 0.05 },
    ],
  },
  {
    name: "Four photos, sticker",
    boxes: [
      ...grid(0),
      { kind: "panel", x: 80, y: 500, w: 840, h: 500, radius: 60, fill: "#ffffff", shadow: "10px 14px 0 rgba(0,0,0,0.28)" },
      { kind: "subline", x: 120, y: 530, w: 760, h: 80, size: 56, min: 32, color: "#222222", weight: 700, align: "center" },
      { kind: "headline", font: "marker", upper: true, x: 110, y: 615, w: 780, h: 290, size: 128, min: 60, color: "#222222", align: "center" },
      { kind: "url", x: 120, y: 915, w: 760, h: 50, size: 30, min: 22, color: "#8a8a8a", weight: 700, align: "center" },
    ],
  },
  {
    name: "Photo, banner",
    boxes: [
      { kind: "image", n: 0, x: 0, y: 0, w: 1000, h: 1420 },
      { kind: "panel", x: 0, y: 1420, w: 1000, h: 80, fill: "#f4f1ec" },
      { kind: "panel", x: 140, y: 120, w: 720, h: 360, fill: "rgba(255,255,255,0.74)" },
      { kind: "panel", x: 30, y: 0, w: 4, h: 1420, fill: "#ffffff" },
      { kind: "panel", x: 966, y: 0, w: 4, h: 1420, fill: "#ffffff" },
      { kind: "panel", x: 0, y: 30, w: 1000, h: 4, fill: "#ffffff" },
      { kind: "headline", font: "serif", x: 170, y: 140, w: 660, h: 180, size: 136, min: 64, color: "#3d8f95", weight: 700, align: "center" },
      { kind: "subline", upper: true, x: 170, y: 330, w: 660, h: 130, size: 66, min: 34, color: "#12403f", weight: 700, align: "center" },
      { kind: "url", upper: true, x: 60, y: 1438, w: 880, h: 44, size: 30, min: 22, color: TEAL, weight: 700, align: "center", spacing: 0.08 },
    ],
  },
];
