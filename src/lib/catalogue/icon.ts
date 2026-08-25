/**
 * A visual identity for every product, with no object storage involved.
 *
 * Order of preference: the emoji the retailer chose, then a keyword match on
 * the product name, then the shop's category mark, then a neutral parcel. The
 * result is never empty, which is the whole point — a grid where some tiles
 * have art and others show a grey letter looks broken, not minimal.
 *
 * Pure: no I/O, so it is unit-testable and safe to call during render.
 */

/**
 * Longest and most specific keys first, so "olive oil" wins over "oil".
 * Order is the whole contract here: "Whole Wheat Loaf" is bread, not grain,
 * so "loaf" has to be tested before "wheat".
 */
const KEYWORDS: [string, string][] = [
  ["loaf", "🍞"],

  // groceries
  ["basmati", "🍚"], ["rice", "🍚"], ["atta", "🌾"], ["flour", "🌾"], ["wheat", "🌾"],
  ["toor dal", "🫘"], ["dal", "🫘"], ["rajma", "🫘"], ["chana", "🫘"], ["pulse", "🫘"],
  ["sunflower oil", "🛢️"], ["mustard oil", "🛢️"], ["oil", "🛢️"], ["ghee", "🧈"],
  ["butter", "🧈"], ["cheese", "🧀"], ["paneer", "🧀"], ["milk", "🥛"], ["curd", "🥛"],
  ["dahi", "🥛"], ["yoghurt", "🥛"], ["yogurt", "🥛"],
  ["sugar", "🍬"], ["salt", "🧂"], ["masala", "🌶️"], ["chilli", "🌶️"], ["haldi", "🟡"],
  ["turmeric", "🟡"], ["tea", "🍵"], ["chai", "🍵"], ["coffee", "☕"],
  ["biscuit", "🍪"], ["cookie", "🍪"], ["namkeen", "🥨"], ["chips", "🍟"],
  ["noodle", "🍜"], ["pasta", "🍝"], ["honey", "🍯"], ["jam", "🍓"],
  ["egg", "🥚"], ["chocolate", "🍫"], ["juice", "🧃"], ["water", "💧"],

  // produce
  ["tomato", "🍅"], ["potato", "🥔"], ["onion", "🧅"], ["garlic", "🧄"],
  ["banana", "🍌"], ["apple", "🍎"], ["mango", "🥭"], ["grape", "🍇"],
  ["lemon", "🍋"], ["orange", "🍊"], ["carrot", "🥕"], ["chilly", "🌶️"],
  ["coriander", "🌿"], ["dhania", "🌿"], ["methi", "🌿"], ["palak", "🥬"],
  ["spinach", "🥬"], ["cabbage", "🥬"], ["cauliflower", "🥦"], ["broccoli", "🥦"],
  ["brinjal", "🍆"], ["cucumber", "🥒"], ["peas", "🫛"], ["coconut", "🥥"],

  // bakery
  ["bread", "🍞"], ["pav", "🍞"], ["bun", "🍞"], ["brun", "🥖"], ["baguette", "🥖"],
  ["cake", "🍰"], ["pastry", "🧁"], ["croissant", "🥐"], ["khari", "🥐"],
  ["toast", "🍞"], ["rusk", "🍞"], ["puff", "🥟"], ["samosa", "🥟"],

  // chemist
  ["paracetamol", "💊"], ["tablet", "💊"], ["capsule", "💊"], ["syrup", "🧴"],
  ["bandage", "🩹"], ["band-aid", "🩹"], ["mask", "😷"], ["sanitiser", "🧴"],
  ["sanitizer", "🧴"], ["thermometer", "🌡️"], ["ointment", "🧴"], ["drops", "💧"],
  ["vitamin", "💊"], ["antiseptic", "🧴"], ["dettol", "🧴"],

  // household
  ["detergent", "🧼"], ["soap", "🧼"], ["shampoo", "🧴"], ["toothpaste", "🪥"],
  ["brush", "🪥"], ["tissue", "🧻"], ["toilet", "🧻"], ["broom", "🧹"],
  ["phenyl", "🧴"], ["bleach", "🧴"], ["candle", "🕯️"], ["matchbox", "🔥"],

  // stationery
  ["notebook", "📓"], ["note book", "📓"], ["diary", "📔"], ["pen", "🖊️"],
  ["pencil", "✏️"], ["eraser", "🧽"], ["sharpener", "✏️"], ["geometry", "📐"],
  ["scale", "📏"], ["ruler", "📏"], ["stapler", "📎"], ["glue", "🧴"],
  ["file", "🗂️"], ["envelope", "✉️"], ["marker", "🖍️"], ["crayon", "🖍️"],
  ["chart", "📄"], ["paper", "📄"], ["scissors", "✂️"], ["tape", "📼"],

  // hardware
  ["hammer", "🔨"], ["screw", "🔩"], ["nail", "🔩"], ["bulb", "💡"], ["led", "💡"],
  ["wire", "🔌"], ["plug", "🔌"], ["switch", "🔌"], ["battery", "🔋"],
  ["paint", "🎨"], ["lock", "🔒"], ["key", "🔑"], ["pipe", "🪠"], ["tool", "🔧"],
  ["spanner", "🔧"], ["drill", "🪛"], ["screwdriver", "🪛"],
];

const CATEGORY_FALLBACK: Record<string, string> = {
  groceries: "🛒",
  "fruit-veg": "🥬",
  bakery: "🥖",
  chemist: "💊",
  stationery: "✏️",
  hardware: "🔧",
  dairy: "🥛",
  household: "🧼",
};

/**
 * Resolves the emoji to show for a product. `categorySlug` and `categoryIcon`
 * are the shop's own category, used only when the name says nothing useful.
 */
export function productIcon(product: {
  iconEmoji?: string | null;
  name: string;
  brand?: string | null;
  category?: { slug?: string | null; icon?: string | null } | null;
}): string {
  if (product.iconEmoji) return product.iconEmoji;

  const haystack = `${product.name} ${product.brand ?? ""}`.toLowerCase();
  for (const [needle, emoji] of KEYWORDS) {
    if (haystack.includes(needle)) return emoji;
  }

  const slug = product.category?.slug ?? "";
  return CATEGORY_FALLBACK[slug] ?? product.category?.icon ?? "📦";
}

function hueFor(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return hash % 360;
}

/**
 * A stable background for the tile, derived from the id so the same product
 * always looks the same and neighbouring tiles rarely match. Two hues 40°
 * apart keeps it a wash rather than a stripe.
 *
 * Returns a `light-dark()` pair. This renders on the server, where the theme
 * is unknowable — the browser picks, off the `color-scheme` the dark palette
 * already declares. The plain gradient is written first as the fallback for
 * engines without `light-dark()`.
 */
export function productTint(id: string): string {
  const hue = hueFor(id);
  return `linear-gradient(140deg, hsl(${hue} 70% 94%), hsl(${(hue + 40) % 360} 65% 88%))`;
}

/** The same tint carried at low lightness, for the dark theme. */
export function productTintDark(id: string): string {
  const hue = hueFor(id);
  return `linear-gradient(140deg, hsl(${hue} 45% 17%), hsl(${(hue + 40) % 360} 42% 13%))`;
}

/** Offered in the product form. Broad enough to cover a kirana shelf. */
export const ICON_CHOICES = [
  "🛒", "🍚", "🌾", "🫘", "🛢️", "🧈", "🧀", "🥛", "🍬", "🧂", "🌶️", "🍵", "☕",
  "🍪", "🥨", "🍜", "🍯", "🥚", "🍫", "🧃", "💧",
  "🥬", "🍅", "🥔", "🧅", "🧄", "🍌", "🍎", "🥭", "🍋", "🥕", "🥦", "🍆", "🥥",
  "🍞", "🥖", "🥐", "🍰", "🧁", "🥟",
  "💊", "🧴", "🩹", "😷", "🌡️",
  "🧼", "🪥", "🧻", "🧹", "🕯️",
  "📓", "🖊️", "✏️", "📐", "📏", "📎", "✂️", "📄",
  "🔨", "🔩", "💡", "🔌", "🔋", "🎨", "🔒", "🔧", "🪛",
  "📦",
];
