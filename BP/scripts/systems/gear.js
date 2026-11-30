import { EnchantmentTypes, EntityComponentTypes, ItemStack, world } from "@minecraft/server";
import { ARMOR_SLOTS, WEAPON_PRIORITY } from "../config.js";
import { speak } from "./social.js";

export const EQUIP_SLOT_MAP = {
  Mainhand: "slot.weapon.mainhand",
  Offhand: "slot.weapon.offhand",
  Head: "slot.armor.head",
  Chest: "slot.armor.chest",
  Legs: "slot.armor.legs",
  Feet: "slot.armor.feet"
};

/**
 * Serialize an ItemStack into a Gear Snapshot (preserves enchantments, durability, and custom name).
 */
export function snapshotFromItem(item) {
  const durComp = item.getComponent("minecraft:durability");
  const enchComp = item.getComponent("minecraft:enchantable");

  const enchantments = [];
  if (enchComp) {
    try {
      for (const ench of enchComp.getEnchantments()) {
        enchantments.push({ id: ench.type.id, level: ench.level });
      }
    } catch { /* ignore */ }
  }

  return {
    typeId: item.typeId,
    amount: 1,
    damage: durComp ? durComp.damage : 0,
    maxDurability: durComp ? durComp.maxDurability : 0,
    nameTag: item.nameTag ?? undefined,
    enchantments
  };
}

/**
 * Reconstruct an exact ItemStack from a Gear Snapshot.
 */
export function itemFromSnapshot(snap) {
  const item = new ItemStack(snap.typeId, snap.amount ?? 1);
  if (snap.nameTag) {
    item.nameTag = snap.nameTag;
  }
  const durComp = item.getComponent("minecraft:durability");
  if (durComp && typeof snap.damage === "number") {
    durComp.damage = Math.min(durComp.maxDurability - 1, Math.max(0, snap.damage));
  }
  const enchComp = item.getComponent("minecraft:enchantable");
  if (enchComp && Array.isArray(snap.enchantments) && snap.enchantments.length > 0) {
    const toAdd = [];
    for (const e of snap.enchantments) {
      const eType = EnchantmentTypes.get(e.id);
      if (eType) {
        toAdd.push({ type: eType, level: e.level });
      }
    }
    if (toAdd.length > 0) {
      try {
        enchComp.addEnchantments(toAdd);
      } catch { /* ignore incompatible */ }
    }
  }
  return item;
}

export function getEquippedSnapshot(entity, slotKey) {
  const raw = entity.getDynamicProperty(`ai_equip_${slotKey}`);
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function setEquippedSnapshot(entity, slotKey, snap) {
  if (!snap) {
    entity.setDynamicProperty(`ai_equip_${slotKey}`, undefined);
  } else {
    entity.setDynamicProperty(`ai_equip_${slotKey}`, JSON.stringify(snap));
  }
}

function scoreGear(snap, priorityList) {
  const idx = priorityList.indexOf(snap.typeId);
  if (idx === -1) return -1;
  const tierScore = (priorityList.length - idx) * 100;
  const enchScore = (snap.enchantments ?? []).reduce((acc, e) => acc + e.level * 15, 0);
  return tierScore + enchScore;
}

/**
 * Auto-equip or upgrade gear from the companion's 27-slot inventory using Gear Snapshots.
 */
export function autoEquipGear(entity) {
  const invComp = entity.getComponent(EntityComponentTypes.Inventory);
  if (!invComp || !invComp.container) return;
  const container = invComp.container;

  const tryEquipSlot = (slotKey, priorityList) => {
    const bedrockSlot = EQUIP_SLOT_MAP[slotKey];
    if (!bedrockSlot) return;

    const currentSnap = getEquippedSnapshot(entity, slotKey);
    const currentScore = currentSnap ? scoreGear(currentSnap, priorityList) : -1;

    let bestSlot = -1;
    let bestScore = currentScore;
    let bestSnap = undefined;

    for (let i = 0; i < container.size; i++) {
      const item = container.getItem(i);
      if (!item) continue;
      const snap = snapshotFromItem(item);
      const sc = scoreGear(snap, priorityList);
      if (sc > bestScore) {
        bestScore = sc;
        bestSlot = i;
        bestSnap = snap;
      }
    }

    if (bestSlot === -1 || !bestSnap) return;

    // Remove chosen item from inventory first, put old gear back if any
    const chosenItem = container.getItem(bestSlot);
    if (chosenItem.amount > 1) {
      chosenItem.amount -= 1;
      container.setItem(bestSlot, chosenItem);
    } else {
      container.setItem(bestSlot, undefined);
    }

    if (currentSnap) {
      const oldItem = itemFromSnapshot(currentSnap);
      const leftover = container.addItem(oldItem);
      if (leftover) {
        // Inventory full -> restore chosen item and abort swap
        container.addItem(itemFromSnapshot(bestSnap));
        return;
      }
    }

    try {
      entity.runCommand(`replaceitem entity @s ${bedrockSlot} 0 ${bestSnap.typeId}`);
      setEquippedSnapshot(entity, slotKey, bestSnap);
    } catch { /* ignore */ }
  };

  tryEquipSlot("Mainhand", WEAPON_PRIORITY);
  tryEquipSlot("Head", ARMOR_SLOTS.Head);
  tryEquipSlot("Chest", ARMOR_SLOTS.Chest);
  tryEquipSlot("Legs", ARMOR_SLOTS.Legs);
  tryEquipSlot("Feet", ARMOR_SLOTS.Feet);
  tryEquipSlot("Offhand", ARMOR_SLOTS.Offhand);
}

/**
 * Apply real durability loss to an equipped slot in Gear Snapshot (respecting Unbreaking).
 */
export function damageEquippedDurability(entity, slotKey, amount = 1, isArmor = false) {
  const snap = getEquippedSnapshot(entity, slotKey);
  if (!snap || !snap.maxDurability) return;

  const unb = (snap.enchantments ?? []).find((e) => e.id === "unbreaking")?.level ?? 0;
  let actualDamage = 0;
  for (let i = 0; i < amount; i++) {
    const chance = isArmor ? 0.6 + 0.4 / (unb + 1) : 1 / (unb + 1);
    if (Math.random() <= chance) actualDamage++;
  }
  if (actualDamage === 0) return;

  snap.damage += actualDamage;
  if (snap.damage >= snap.maxDurability) {
    const bedrockSlot = EQUIP_SLOT_MAP[slotKey];
    try {
      if (bedrockSlot) entity.runCommand(`replaceitem entity @s ${bedrockSlot} 0 air`);
      entity.dimension.playSound("random.break", entity.location);
    } catch { /* ignore */ }
    setEquippedSnapshot(entity, slotKey, undefined);
    speak(entity, "gearBroken");
  } else {
    setEquippedSnapshot(entity, slotKey, snap);
  }
}

export function getSharpnessBonus(entity) {
  const snap = getEquippedSnapshot(entity, "Mainhand");
  if (!snap) return 0;
  const sharp = (snap.enchantments ?? []).find((e) => e.id === "sharpness")?.level ?? 0;
  return sharp > 0 ? 0.5 * sharp + 0.5 : 0;
}

/**
 * Unequip a single Gear Snapshot back to the owner player.
 */
export function takeEquippedGearToPlayer(entity, slotKey, player) {
  const snap = getEquippedSnapshot(entity, slotKey);
  if (!snap) return { ok: false, reason: "missing" };

  const playerInv = player.getComponent(EntityComponentTypes.Inventory)?.container;
  if (!playerInv) return { ok: false, reason: "no_inv" };

  const item = itemFromSnapshot(snap);
  const leftover = playerInv.addItem(item);
  if (leftover) return { ok: false, reason: "full" };

  const bedrockSlot = EQUIP_SLOT_MAP[slotKey];
  try {
    if (bedrockSlot) entity.runCommand(`replaceitem entity @s ${bedrockSlot} 0 air`);
  } catch { /* ignore */ }
  setEquippedSnapshot(entity, slotKey, undefined);
  return { ok: true, item };
}

/**
 * Drop all equipped Gear Snapshots with exact enchantments & durability on death.
 */
export function dropAllEquippedGear(entity) {
  for (const [slotKey, bedrockSlot] of Object.entries(EQUIP_SLOT_MAP)) {
    const snap = getEquippedSnapshot(entity, slotKey);
    if (!snap) continue;
    try {
      entity.runCommand(`replaceitem entity @s ${bedrockSlot} 0 air`);
      entity.dimension.spawnItem(itemFromSnapshot(snap), entity.location);
    } catch { /* ignore */ }
    setEquippedSnapshot(entity, slotKey, undefined);
  }
}
