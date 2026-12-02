const FALLBACK_COLOR = "#94a3b8";

// Preset colors offered for categories and projects
export const COLOR_PALETTE = ["#0071e3", "#f59e0b", "#10b981", "#ec4899", "#0ea5e9", "#8b5cf6", "#f97316", "#14b8a6"];

function normalizeColor(color) {
  if (!color) return FALLBACK_COLOR;
  if (/^#[\da-f]{3}$/i.test(color)) {
    return `#${color.slice(1).split("").map((part) => part + part).join("")}`;
  }
  return /^#[\da-f]{6}$/i.test(color) ? color : FALLBACK_COLOR;
}

export function getCourseColor(course) {
  return normalizeColor(course?.color);
}

const rgbOf = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
const luminance = (rgb) => {
  const [r, g, b] = rgb.map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrastRatio = (a, b) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};
// The page's slate-50, a little darker than white, so a chip that passes here passes on a white card too
const PAGE = [248, 250, 252];
const readable = new Map();

// Text in a color, for a tint of that same color (alpha 0–1 over the page): the color darkened
// toward black, keeping its hue, until it reads at WCAG AA's 4.5:1. Categories can be any color the
// user picks, so the shade is worked out rather than chosen.
export function readableOnTint(color, alpha) {
  const hex = normalizeColor(color);
  const key = `${hex}/${alpha}`;
  if (!readable.has(key)) {
    const rgb = rgbOf(hex);
    const tint = rgb.map((value, index) => value * alpha + PAGE[index] * (1 - alpha));
    let text = rgb;
    for (let darken = 0; darken <= 1 && contrastRatio(text, tint) < 4.5; darken += 0.04) text = rgb.map((value) => value * (1 - darken));
    readable.set(key, `#${text.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`);
  }
  return readable.get(key);
}

export function courseChipStyle(course, completed = false) {
  if (completed) return undefined;
  const color = getCourseColor(course);
  return { backgroundColor: `${color}1f`, color: readableOnTint(color, 0x1f / 255) };
}

export function courseAccentStyle(course) {
  return { borderLeftColor: getCourseColor(course) };
}
