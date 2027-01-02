/** What the person can wear. Change these to change what there is to choose. */

export const HAIRSTYLES = ["short", "spiky", "curly", "long", "bunches", "mohawk"] as const;
export type Hairstyle = (typeof HAIRSTYLES)[number];

const CLOTHES = ["#e8553d", "#f5a623", "#ffd84d", "#4fb35c", "#3a8fd6", "#2c4a6e", "#9a5fc9", "#f27bb0", "#f4f1e8"];

export const COLORS = {
  hair: ["#2b211e", "#5b3424", "#a8612f", "#e9b949", "#d9542b", "#4a90d9", "#57b86b", "#f27bb0", "#9a5fc9"],
  top: CLOTHES,
  trousers: CLOTHES,
  shoes: CLOTHES,
};
export type Part = keyof typeof COLORS;
export const PARTS = Object.keys(COLORS) as Part[];

export type Look = { style: Hairstyle } & Record<Part, string>;

const FIRST_LOOK: Look = {
  style: "short",
  hair: "#5b3424",
  top: "#e8553d",
  trousers: "#2c4a6e",
  shoes: "#f4f1e8",
};
const KEY = "gogo-look";

/** The look chosen last time, leaving out anything that is no longer offered. */
export function loadLook(): Look {
  const look = { ...FIRST_LOOK };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Look>;
    if (saved.style && HAIRSTYLES.includes(saved.style)) look.style = saved.style;
    for (const part of PARTS) {
      const color = saved[part];
      if (color && COLORS[part].includes(color)) look[part] = color;
    }
  } catch {
    // Storage can be unavailable; the first look will do.
  }
  return look;
}

export function saveLook(look: Look) {
  try {
    localStorage.setItem(KEY, JSON.stringify(look));
  } catch {
    // The choice just won't be remembered.
  }
}
