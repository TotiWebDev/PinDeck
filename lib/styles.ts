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
  {
    name: "Three photos, sticker",
    boxes: [
      { kind: "panel", x: 0, y: 0, w: 1000, h: 1500, fill: "#1c1c1c" },
      { kind: "image", n: 0, x: 0, y: 0, w: 1000, h: 745 },
      { kind: "image", n: 1, x: 0, y: 755, w: 495, h: 745 },
      { kind: "image", n: 2, x: 505, y: 755, w: 495, h: 745 },
      { kind: "panel", x: 200, y: 560, w: 600, h: 340, radius: 50, fill: "#faf6f0" },
      { kind: "subline", x: 230, y: 585, w: 540, h: 90, size: 60, min: 32, color: "#2b2b2b", weight: 700, align: "center" },
      { kind: "headline", font: "marker", upper: true, x: 220, y: 680, w: 560, h: 200, size: 120, min: 56, color: "#c2527f", align: "center" },
      { kind: "url", x: 270, y: 1440, w: 500, h: 40, size: 26, min: 20, color: "#ffffff", weight: 700, align: "left" },
    ],
  },
  {
    name: "Photo, script banner",
    boxes: [
      { kind: "image", n: 0, x: 0, y: 0, w: 1000, h: 1500 },
      { kind: "panel", x: 65, y: 100, w: 870, h: 390, fill: "rgba(255,255,255,0.9)" },
      { kind: "subline", upper: true, x: 110, y: 130, w: 780, h: 70, size: 50, min: 30, color: "#12403f", weight: 700, align: "left", spacing: 0.04 },
      { kind: "headline", font: "serif", x: 110, y: 210, w: 780, h: 250, size: 170, min: 72, color: "#4aa3b5", weight: 700, align: "center" },
      { kind: "panel", x: 0, y: 1420, w: 1000, h: 80, fill: "rgba(255,255,255,0.85)" },
      { kind: "url", upper: true, x: 60, y: 1438, w: 880, h: 44, size: 32, min: 22, color: "#12403f", weight: 700, align: "center", spacing: 0.06 },
    ],
  },
  {
    name: "Four photos, script label",
    boxes: [
      { kind: "panel", x: 0, y: 0, w: 1000, h: 1500, fill: "#ffffff" },
      ...grid(12),
      { kind: "panel", x: 140, y: 600, w: 720, h: 380, radius: 70, fill: "#ffffff", shadow: "10px 10px 0 #12403f" },
      { kind: "subline", upper: true, x: 165, y: 630, w: 670, h: 140, size: 56, min: 34, color: "#12403f", weight: 700, align: "center" },
      { kind: "headline", font: "serif", x: 170, y: 780, w: 660, h: 180, size: 120, min: 56, color: "#a8707d", weight: 700, align: "center" },
      { kind: "url", upper: true, x: 60, y: 1420, w: 880, h: 50, size: 30, min: 22, color: "#ffffff", weight: 700, align: "center", spacing: 0.08 },
    ],
  },
];
