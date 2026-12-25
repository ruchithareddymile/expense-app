export const CATEGORIES = [
  "Food",
  "Groceries",
  "Rent",
  "Internet",
  "Utilities",
  "Transport",
  "Shopping",
  "Health",
  "Entertainment",
  "Other",
];

export const API_BASE =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"

// Every category keeps the same colour on every screen. Categories we do not know
// (the ones she typed herself) get one of the extra colours, picked from the name.
const CATEGORY_COLORS = {
  Food: "#f97316",
  Groceries: "#22c55e",
  Rent: "#2563eb",
  Internet: "#06b6d4",
  Utilities: "#eab308",
  Transport: "#8b5cf6",
  Shopping: "#ec4899",
  Health: "#ef4444",
  Entertainment: "#a16207",
  Other: "#94a3b8",
};

const EXTRA_COLORS = [
  "#14b8a6",
  "#84cc16",
  "#d946ef",
  "#0f766e",
  "#be123c",
  "#4d7c0f",
  "#475569",
  "#c2410c",
];

export function categoryColor(name) {
  if (CATEGORY_COLORS[name]) return CATEGORY_COLORS[name];

  let total = 0;
  for (const letter of String(name)) total += letter.charCodeAt(0);
  return EXTRA_COLORS[total % EXTRA_COLORS.length];
}
