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
      { kind: "panel", x: 140, y: 560, w: 720, h: 460, radius: 80, fill: "#ffffff", shadow: `16px 16px 0 ${TEAL}` },
      { kind: "subline", font: "poppins", upper: true, x: 180, y: 590, w: 640, h: 110, size: 52, min: 30, color: TEAL, weight: 700, align: "center", spacing: 0.03 },
      { kind: "headline", font: "bubble", x: 170, y: 700, w: 660, h: 190, size: 162, min: 60, color: ROSE, align: "center" },
      { kind: "tagline", font: "poppins", x: 180, y: 890, w: 640, h: 60, size: 48, min: 28, color: TEAL, weight: 700, align: "center" },
      { kind: "url", font: "poppins", upper: true, x: 180, y: 955, w: 640, h: 44, size: 26, min: 20, color: "#8a8a8a", weight: 700, align: "center", spacing: 0.06 },
    ],
  },
  {
    name: "Four photos, label",
    boxes: [
      ...grid(14),
      { kind: "panel", x: 110, y: 540, w: 780, h: 420, radius: 90, fill: "#fdf2f4", shadow: `16px 16px 0 ${TEAL}` },
      { kind: "text", font: "poppins", text: "Travel Tips", upper: true, x: 150, y: 570, w: 700, h: 50, size: 34, min: 22, color: ROSE, weight: 700, align: "center", spacing: 0.12 },
      { kind: "headline", font: "bubble", upper: true, x: 140, y: 625, w: 720, h: 230, size: 175, min: 60, color: "#ffffff", stroke: 8, strokeColor: TEAL, align: "center", spacing: 0.02 },
      { kind: "tagline", font: "poppins", x: 150, y: 860, w: 700, h: 70, size: 54, min: 30, color: TEAL, weight: 700, align: "center" },
      { kind: "url", font: "poppins", upper: true, x: 60, y: 1410, w: 880, h: 50, size: 30, min: 22, color: "#ffffff", weight: 700, align: "center", spacing: 0.05, stroke: 1, strokeColor: TEAL },
    ],
  },
  {
    name: "Four photos, sticker",
    boxes: [
      ...grid(0),
      { kind: "panel", x: 80, y: 500, w: 840, h: 500, radius: 60, fill: "#ffffff", shadow: "10px 14px 0 rgba(0,0,0,0.28)" },
      { kind: "subline", font: "poppins", x: 120, y: 530, w: 760, h: 80, size: 56, min: 32, color: "#222222", weight: 700, align: "center" },
      { kind: "headline", font: "bubble", upper: true, x: 110, y: 615, w: 780, h: 230, size: 160, min: 60, color: "#e8c26a", stroke: 7, strokeColor: "#222222", align: "center" },
      { kind: "tagline", font: "poppins", x: 120, y: 845, w: 760, h: 80, size: 64, min: 34, color: ROSE, align: "center" },
      { kind: "url", font: "poppins", x: 120, y: 930, w: 760, h: 50, size: 30, min: 22, color: "#8a8a8a", weight: 700, align: "center" },
    ],
  },
  {
    name: "Photo, banner",
    boxes: [
      { kind: "image", n: 0, x: 0, y: 0, w: 1000, h: 1420 },
      { kind: "panel", x: 0, y: 1420, w: 1000, h: 80, fill: "#f4f1ec" },
      { kind: "panel", x: 140, y: 120, w: 720, h: 400, fill: "rgba(255,255,255,0.78)" },
      { kind: "panel", x: 30, y: 0, w: 4, h: 1420, fill: "#ffffff" },
      { kind: "panel", x: 966, y: 0, w: 4, h: 1420, fill: "#ffffff" },
      { kind: "panel", x: 0, y: 30, w: 1000, h: 4, fill: "#ffffff" },
      { kind: "tagline", font: "poppins", upper: true, x: 170, y: 145, w: 660, h: 56, size: 40, min: 24, color: "#12403f", weight: 700, align: "center", spacing: 0.12 },
      { kind: "headline", font: "bubble", x: 160, y: 200, w: 680, h: 190, size: 170, min: 64, color: "#3d8f95", align: "center" },
      { kind: "subline", font: "poppins", upper: true, x: 170, y: 395, w: 660, h: 110, size: 56, min: 30, color: "#12403f", weight: 700, align: "center" },
      { kind: "url", font: "poppins", upper: true, x: 60, y: 1438, w: 880, h: 44, size: 30, min: 22, color: TEAL, weight: 700, align: "center", spacing: 0.08 },
    ],
  },
  {
    name: "Three photos, sticker",
    boxes: [
      { kind: "panel", x: 0, y: 0, w: 1000, h: 1500, fill: "#1c1c1c" },
      { kind: "image", n: 0, x: 0, y: 0, w: 1000, h: 745 },
      { kind: "image", n: 1, x: 0, y: 755, w: 495, h: 745 },
      { kind: "image", n: 2, x: 505, y: 755, w: 495, h: 745 },
      { kind: "panel", x: 190, y: 540, w: 620, h: 390, radius: 50, fill: "#faf6f0" },
      { kind: "text", font: "poppins", text: "Travel Guide", x: 230, y: 560, w: 540, h: 46, size: 34, min: 22, color: "#8a8580", weight: 700, align: "center" },
      { kind: "subline", font: "poppins", x: 220, y: 606, w: 560, h: 96, size: 78, min: 34, color: "#2b2b2b", weight: 700, align: "center" },
      { kind: "headline", font: "bubble", upper: true, x: 200, y: 700, w: 600, h: 150, size: 175, min: 60, color: "#f2b8cc", stroke: 8, strokeColor: "#2b2b2b", align: "center", spacing: 0.02 },
      { kind: "tagline", font: "poppins", x: 230, y: 850, w: 540, h: 66, size: 58, min: 30, color: "#2b2b2b", weight: 700, align: "center" },
      { kind: "url", font: "poppins", x: 270, y: 1440, w: 500, h: 40, size: 26, min: 20, color: "#ffffff", align: "left", stroke: 1, strokeColor: "#1c1c1c" },
    ],
  },
  {
    name: "Photo, script banner",
    boxes: [
      { kind: "image", n: 0, x: 0, y: 0, w: 1000, h: 1500 },
      { kind: "panel", x: 65, y: 100, w: 870, h: 390, fill: "rgba(255,255,255,0.88)" },
      { kind: "subline", font: "poppins", upper: true, x: 110, y: 125, w: 780, h: 70, size: 50, min: 28, color: "#12403f", weight: 700, align: "left", spacing: 0.04 },
      { kind: "headline", font: "bubble", x: 100, y: 190, w: 800, h: 220, size: 250, min: 72, color: "#4aa3b5", align: "center" },
      { kind: "tagline", font: "poppins", upper: true, x: 110, y: 410, w: 780, h: 60, size: 46, min: 26, color: "#12403f", weight: 700, align: "right", spacing: 0.04 },
      { kind: "panel", x: 0, y: 1420, w: 1000, h: 80, fill: "rgba(255,255,255,0.85)" },
      { kind: "url", font: "poppins", upper: true, x: 60, y: 1438, w: 880, h: 44, size: 32, min: 22, color: "#12403f", weight: 700, align: "center", spacing: 0.06 },
    ],
  },
  {
    name: "Four photos, script label",
    boxes: [
      { kind: "panel", x: 0, y: 0, w: 1000, h: 1500, fill: "#ffffff" },
      ...grid(12),
      { kind: "panel", x: 170, y: 560, w: 660, h: 260, radius: 70, fill: "#ffffff", shadow: "0 0 0 6px #12403f" },
      { kind: "subline", font: "poppins", upper: true, x: 210, y: 590, w: 580, h: 200, size: 72, min: 34, color: "#12403f", weight: 700, align: "center" },
      { kind: "headline", font: "bubble", x: 60, y: 790, w: 880, h: 200, size: 188, min: 64, color: "#b07f8a", stroke: 9, strokeColor: "#ffffff", align: "center" },
      { kind: "url", font: "poppins", upper: true, x: 60, y: 1420, w: 880, h: 50, size: 30, min: 22, color: "#ffffff", weight: 700, align: "center", spacing: 0.08, stroke: 1, strokeColor: "#12403f" },
    ],
  },
];
