export const MAX_PARTY_SIZE = 10;
export const TICK_INTERVAL = 10; // 0.5 seconds (10 ticks) - matches Java fast regen cadence

export const PERSONALITIES = ["brave", "cheerful", "calm"];
export const ROLES = ["vanguard", "archer", "miner", "farmer"];
export const SKIN_COUNT = 6;

export const DEFAULT_NAMES = [
  "Aria", "Kai", "Luna", "Leo", "Mina", "Sora", "Zane", "Nora", "Ren", "Yuna"
];

// Safe food table (no raw meat or poisonous foods): { hunger, saturation }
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
  "minecraft:bread",
  "minecraft:cooked_beef",
  "minecraft:cooked_porkchop",
  "minecraft:apple",
  "minecraft:golden_apple"
]);

export const WEAPON_PRIORITY = [
  "minecraft:netherite_sword",
  "minecraft:diamond_sword",
  "minecraft:iron_sword",
  "minecraft:stone_sword",
  "minecraft:wooden_sword",
  "minecraft:netherite_axe",
  "minecraft:diamond_axe",
  "minecraft:iron_axe",
  "minecraft:stone_axe",
  "minecraft:wooden_axe"
];

export const ARMOR_SLOTS = {
  Head: ["minecraft:netherite_helmet", "minecraft:diamond_helmet", "minecraft:iron_helmet", "minecraft:chainmail_helmet", "minecraft:golden_helmet", "minecraft:leather_helmet"],
  Chest: ["minecraft:netherite_chestplate", "minecraft:diamond_chestplate", "minecraft:iron_chestplate", "minecraft:chainmail_chestplate", "minecraft:golden_chestplate", "minecraft:leather_chestplate"],
  Legs: ["minecraft:netherite_leggings", "minecraft:diamond_leggings", "minecraft:iron_leggings", "minecraft:chainmail_leggings", "minecraft:golden_leggings", "minecraft:leather_leggings"],
  Feet: ["minecraft:netherite_boots", "minecraft:diamond_boots", "minecraft:iron_boots", "minecraft:chainmail_boots", "minecraft:golden_boots", "minecraft:leather_boots"],
  Offhand: ["minecraft:totem_of_undying", "minecraft:shield"]
};

export const LABELS = {
  th: {
    personality: { brave: "สายลุย", cheerful: "ร่าเริง", calm: "สุขุม" },
    role: { vanguard: "แนวหน้า (Vanguard)", archer: "นักธนู (Archer)", miner: "นักขุด (Miner)", farmer: "ชาวนา (Farmer)" },
    mode: { follow: "เดินตาม", stay: "ยืนรอ", guard: "เฝ้ายาม", mine: "ขุดแร่", chop: "ตัดไม้", farm: "ทำฟาร์ม" }
  },
  en: {
    personality: { brave: "Brave", cheerful: "Cheerful", calm: "Calm" },
    role: { vanguard: "Vanguard", archer: "Archer", miner: "Miner", farmer: "Farmer" },
    mode: { follow: "Follow", stay: "Stay", guard: "Guard", mine: "Mine", chop: "Chop", farm: "Farm" }
  }
};

export const ORE_MIN_TIER = {
  "minecraft:coal_ore": 0, "minecraft:deepslate_coal_ore": 0,
  "minecraft:iron_ore": 1, "minecraft:deepslate_iron_ore": 1,
  "minecraft:copper_ore": 1, "minecraft:deepslate_copper_ore": 1,
  "minecraft:lapis_ore": 1, "minecraft:deepslate_lapis_ore": 1,
  "minecraft:gold_ore": 2, "minecraft:deepslate_gold_ore": 2,
  "minecraft:redstone_ore": 2, "minecraft:deepslate_redstone_ore": 2,
  "minecraft:diamond_ore": 2, "minecraft:deepslate_diamond_ore": 2,
  "minecraft:emerald_ore": 2, "minecraft:deepslate_emerald_ore": 2
};

export const PICKAXE_TIER_LEVEL = {
  "minecraft:wooden_pickaxe": 0,
  "minecraft:golden_pickaxe": 0,
  "minecraft:stone_pickaxe": 1,
  "minecraft:iron_pickaxe": 2,
  "minecraft:diamond_pickaxe": 3,
  "minecraft:netherite_pickaxe": 3
};

export const ORE_BLOCKS = new Set(Object.keys(ORE_MIN_TIER));

export const LOG_BLOCKS = new Set([
  "minecraft:oak_log", "minecraft:birch_log", "minecraft:spruce_log",
  "minecraft:jungle_log", "minecraft:acacia_log", "minecraft:dark_oak_log",
  "minecraft:mangrove_log", "minecraft:cherry_log"
]);

export const CROP_REPLANT = {
  "minecraft:wheat": { seed: "minecraft:wheat_seeds", maxAge: 7 },
  "minecraft:carrots": { seed: "minecraft:carrot", maxAge: 7 },
  "minecraft:potatoes": { seed: "minecraft:potato", maxAge: 7 },
  "minecraft:beetroot": { seed: "minecraft:beetroot_seeds", maxAge: 3 }
};

export const PICKAXE_TIERS = [
  "minecraft:netherite_pickaxe", "minecraft:diamond_pickaxe", "minecraft:iron_pickaxe",
  "minecraft:stone_pickaxe", "minecraft:wooden_pickaxe"
];

export const AXE_TIERS = [
  "minecraft:netherite_axe", "minecraft:diamond_axe", "minecraft:iron_axe",
  "minecraft:stone_axe", "minecraft:wooden_axe"
];
