export const MAX_PARTY_SIZE = 10;
export const TICK_INTERVAL = 10; // 0.5 seconds (10 ticks) — matches Java 1.9+ fast regen

export const PERSONALITIES = ["brave", "cheerful", "calm"];
export const ROLES = ["vanguard", "archer", "miner", "farmer"];
export const SKIN_COUNT = 6;

export const DEFAULT_NAMES = [
  "Aria", "Kai", "Luna", "Leo", "Mina", "Sora", "Zane", "Nora", "Ren", "Yuna"
];

// Safe food table ONLY (no raw meat, no poisonous or rotten foods)
export const FOOD_STATS = {
  "minecraft:golden_carrot": { hunger: 6, saturation: 14.4 },
  "minecraft:cooked_beef": { hunger: 8, saturation: 12.8 },
  "minecraft:cooked_porkchop": { hunger: 8, saturation: 12.8 },
  "minecraft:rabbit_stew": { hunger: 10, saturation: 12.0 },
  "minecraft:cooked_mutton": { hunger: 6, saturation: 9.6 },
  "minecraft:cooked_salmon": { hunger: 6, saturation: 9.6 },
  "minecraft:golden_apple": { hunger: 4, saturation: 9.6 },
  "minecraft:enchanted_golden_apple": { hunger: 4, saturation: 9.6 },
  "minecraft:cooked_chicken": { hunger: 6, saturation: 7.2 },
  "minecraft:mushroom_stew": { hunger: 6, saturation: 7.2 },
  "minecraft:beetroot_soup": { hunger: 6, saturation: 7.2 },
  "minecraft:cooked_rabbit": { hunger: 5, saturation: 6.0 },
  "minecraft:baked_potato": { hunger: 5, saturation: 6.0 },
  "minecraft:bread": { hunger: 5, saturation: 6.0 },
  "minecraft:cooked_cod": { hunger: 5, saturation: 6.0 },
  "minecraft:pumpkin_pie": { hunger: 8, saturation: 4.8 },
  "minecraft:carrot": { hunger: 3, saturation: 3.6 },
  "minecraft:apple": { hunger: 4, saturation: 2.4 },
  "minecraft:melon_slice": { hunger: 2, saturation: 1.2 },
  "minecraft:beetroot": { hunger: 1, saturation: 1.2 },
  "minecraft:honey_bottle": { hunger: 6, saturation: 1.2 },
  "minecraft:potato": { hunger: 1, saturation: 0.6 },
  "minecraft:dried_kelp": { hunger: 1, saturation: 0.6 },
  "minecraft:cookie": { hunger: 2, saturation: 0.4 },
  "minecraft:sweet_berries": { hunger: 2, saturation: 0.4 },
  "minecraft:glow_berries": { hunger: 2, saturation: 0.4 }
};

export const RECRUIT_ITEMS = new Set([
  "minecraft:emerald",
  ...Object.keys(FOOD_STATS)
]);

// Priority lists (index 0 = highest tier)
export const WEAPON_PRIORITY = [
  "minecraft:netherite_sword",
  "minecraft:diamond_sword",
  "minecraft:iron_sword",
  "minecraft:stone_sword",
  "minecraft:golden_sword",
  "minecraft:wooden_sword",
  "minecraft:netherite_axe",
  "minecraft:diamond_axe",
  "minecraft:iron_axe",
  "minecraft:stone_axe",
  "minecraft:golden_axe",
  "minecraft:wooden_axe"
];

export const ARMOR_SLOTS = {
  Head: [
    "minecraft:netherite_helmet", "minecraft:diamond_helmet", "minecraft:iron_helmet",
    "minecraft:chainmail_helmet", "minecraft:golden_helmet", "minecraft:leather_helmet"
  ],
  Chest: [
    "minecraft:netherite_chestplate", "minecraft:diamond_chestplate", "minecraft:iron_chestplate",
    "minecraft:chainmail_chestplate", "minecraft:golden_chestplate", "minecraft:leather_chestplate"
  ],
  Legs: [
    "minecraft:netherite_leggings", "minecraft:diamond_leggings", "minecraft:iron_leggings",
    "minecraft:chainmail_leggings", "minecraft:golden_leggings", "minecraft:leather_leggings"
  ],
  Feet: [
    "minecraft:netherite_boots", "minecraft:diamond_boots", "minecraft:iron_boots",
    "minecraft:chainmail_boots", "minecraft:golden_boots", "minecraft:leather_boots"
  ],
  Offhand: [
    "minecraft:totem_of_undying", "minecraft:shield"
  ]
};

export const EQUIP_SLOT_MAP = {
  Mainhand: "slot.weapon.mainhand",
  Offhand: "slot.weapon.offhand",
  Head: "slot.armor.head",
  Chest: "slot.armor.chest",
  Legs: "slot.armor.legs",
  Feet: "slot.armor.feet"
};

export const LABELS = {
  th: {
    personality: { brave: "สายลุย", cheerful: "ร่าเริง", calm: "สุขุม" },
    role: { vanguard: "แนวหน้า (Vanguard)", archer: "นักธนู (Archer)", miner: "นักขุด (Miner)", farmer: "ชาวนา (Farmer)" },
    mode: { follow: "เดินตาม", stay: "ยืนรอ", guard: "เฝ้ายาม" },
    mood: { happy: "ร่าเริง", neutral: "ปกติ", upset: "ไม่พอใจ" }
  },
  en: {
    personality: { brave: "Brave", cheerful: "Cheerful", calm: "Calm" },
    role: { vanguard: "Vanguard", archer: "Archer", miner: "Miner", farmer: "Farmer" },
    mode: { follow: "Follow", stay: "Stay", guard: "Guard" },
    mood: { happy: "Happy", neutral: "Neutral", upset: "Upset" }
  }
};
