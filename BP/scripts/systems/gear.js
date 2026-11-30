import { EnchantmentType, EntityComponentTypes, ItemStack } from "@minecraft/server";
import { ARMOR_SLOTS, EQUIP_SLOT_MAP, WEAPON_PRIORITY } from "../config.js";
import { speak } from "./social.js";

/**
 * Serialize an ItemStack into a JSON-safe Gear Snapshot (ADR-0002).
 * Preserves typeId, durability damage, custom nameTag, and enchantments.
 */
export function serializeItemStack(item) {
  const durComp = item.getComponent("minecraft:durability");
  const enchComp = item.getComponent("minecraft:enchantable");

  const enchantments = [];
  if (enchComp) {
    try {
      for (const e of enchComp.getEnchantments()) {
        enchantments.push({ id: e.type.id, level: e.level });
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
 * Reconstruct an exact ItemStack from a Gear Snapshot (including durability & enchantments).
 */
export function deserializeItemStack(snapshot) {
  const stack = new ItemStack(snapshot.typeId, snapshot.amount ?? 1);
  if (snapshot.nameTag) {
    stack.nameTag = snapshot.nameTag;
  }

  const durComp = stack.getComponent("minecraft:durability");
  if (durComp && typeof snapshot.damage === "number") {
    durComp.damage = Math.max(0, Math.min(durComp.maxDurability - 1, snapshot.damage));
  }

  const enchComp = stack.getComponent("minecraft:enchantable");
  if (enchComp && Array.isArray(snapshot.enchantments)) {
    for (const e of snapshot.enchantments) {
      try {
        enchComp.addEnchantment({ type: new EnchantmentType(e.id), level: e.level });
      } catch { /* skip incompatible/unknown enchant */ }
    }
  }
  return stack;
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

export function setEquippedSnapshot(entity, slotKey, snapshot) {
  const bedrockSlot = EQUIP_SLOT_MAP[slotKey];
  if (!bedrockSlot) return;

  if (!snapshot) {
    try {
      entity.runCommand(`replaceitem entity @s ${bedrockSlot} 0 air`);
    } catch { /* ignore */ }
    entity.setDynamicProperty(`ai_equip_${slotKey}`, undefined);
    return;
  }

  try {
    entity.runCommand(`replaceitem entity @s ${bedrockSlot} 0 ${snapshot.typeId}`);
    entity.setDynamicProperty(`ai_equip_${slotKey}`, JSON.stringify(snapshot));
  } catch { /* ignore */ }
}

/**
 * Score an item for auto-equip / auto-upgrade comparisons.
 * Higher score = better tier + enchantments.
 */
function scoreGear(snapshot, priorityList) {
  const idx = priorityList.indexOf(snapshot.typeId);
  if (idx === -1) return -1;
  const tierScore = (priorityList.length - idx) * 100;
  const enchScore = (snapshot.enchantments ?? []).reduce((acc, e) => acc + e.level * 12, 0);
  return tierScore + enchScore;
}

/**
 * Auto-equip empty slots OR auto-upgrade if a strictly better item is found in 27-slot inventory.
 * Swaps old equipped Gear Snapshot safely back into the 27-slot inventory.
 */
export function autoEquipAndUpgrade(entity) {
  const invComp = entity.getComponent(EntityComponentTypes.Inventory);
  if (!invComp || !invComp.container) return;
  const container = invComp.container;

  const slotConfigs = [
    ["Mainhand", WEAPON_PRIORITY],
    ["Head", ARMOR_SLOTS.Head],
    ["Chest", ARMOR_SLOTS.Chest],
    ["Legs", ARMOR_SLOTS.Legs],
    ["Feet", ARMOR_SLOTS.Feet],
    ["Offhand", ARMOR_SLOTS.Offhand]
  ];

  for (const [slotKey, priorityList] of slotConfigs) {
    const currentSnap = getEquippedSnapshot(entity, slotKey);
    const currentScore = currentSnap ? scoreGear(currentSnap, priorityList) : -1;

    let bestIdx = -1;
    let bestSnap = undefined;
    let bestScore = currentScore;

    for (let i = 0; i < container.size; i++) {
      const item = container.getItem(i);
      if (!item || !priorityList.includes(item.typeId)) continue;
      const snap = serializeItemStack(item);
      const sc = scoreGear(snap, priorityList);
      if (sc > bestScore) {
        bestScore = sc;
        bestIdx = i;
        bestSnap = snap;
      }
    }

    if (bestIdx !== -1 && bestSnap) {
      const item = container.getItem(bestIdx);
      if (item.amount > 1) {
        item.amount -= 1;
        container.setItem(bestIdx, item);
      } else {
        container.setItem(bestIdx, undefined);
      }

      // Return previously equipped item (with original enchants/durability!) back to inventory
      if (currentSnap) {
        const oldStack = deserializeItemStack(currentSnap);
        const leftover = container.addItem(oldStack);
        if (leftover) {
          entity.dimension.spawnItem(leftover, entity.location);
        }
      }

      setEquippedSnapshot(entity, slotKey, bestSnap);
    }
  }
}

/**
 * Reduce real durability of an equipped Gear Snapshot, respecting Unbreaking enchantment.
 * Breaks item permanently if durability reaches maxDurability.
 */
export function damageEquippedSlot(entity, slotKey, amount = 1) {
  const snap = getEquippedSnapshot(entity, slotKey);
  if (!snap || !snap.maxDurability || snap.maxDurability <= 0) return;

  const unbreaking = (snap.enchantments ?? []).find((e) => e.id === "unbreaking")?.level ?? 0;
  const isArmor = slotKey === "Head" || slotKey === "Chest" || slotKey === "Legs" || slotKey === "Feet";

  let actualDamage = 0;
  for (let i = 0; i < amount; i++) {
    const chance = isArmor ? 0.6 + 0.4 / (unbreaking + 1) : 1 / (unbreaking + 1);
    if (Math.random() <= chance) actualDamage++;
  }
  if (actualDamage === 0) return;

  snap.damage += actualDamage;
  if (snap.damage >= snap.maxDurability) {
    setEquippedSnapshot(entity, slotKey, undefined);
    try {
      entity.dimension.playSound("random.break", entity.location);
    } catch { /* ignore */ }
    speak(entity, "gearBroken", true);
  } else {
    entity.setDynamicProperty(`ai_equip_${slotKey}`, JSON.stringify(snap));
  }
}

/**
 * Return exact reconstructed ItemStack from equipped slot to player inventory.
 */
export function unequipSlotToPlayer(entity, slotKey, player) {
  const snap = getEquippedSnapshot(entity, slotKey);
  if (!snap) return { ok: false, reason: "empty" };

  const playerInv = player.getComponent(EntityComponentTypes.Inventory)?.container;
  if (!playerInv) return { ok: false, reason: "no_inv" };

  const stack = deserializeItemStack(snap);
  const leftover = playerInv.addItem(stack);
  if (leftover) {
    return { ok: false, reason: "full" };
  }

  setEquippedSnapshot(entity, slotKey, undefined);
  return { ok: true, item: stack, snapshot: snap };
}

/**
 * Drop 100% of equipped gear on Permadeath with full Enchantment & Durability restoration.
 */
export function dropAllEquippedGear(entity) {
  for (const slotKey of Object.keys(EQUIP_SLOT_MAP)) {
    const snap = getEquippedSnapshot(entity, slotKey);
    if (!snap) continue;
    try {
      const stack = deserializeItemStack(snap);
      entity.dimension.spawnItem(stack, entity.location);
      setEquippedSnapshot(entity, slotKey, undefined);
    } catch { /* ignore */ }
  }
}

/**
 * Extra melee damage bonus from Sharpness enchantment on Mainhand Gear Snapshot.
 */
export function getSharpnessBonus(entity) {
  const snap = getEquippedSnapshot(entity, "Mainhand");
  if (!snap) return 0;
  const sharp = (snap.enchantments ?? []).find((e) => e.id === "sharpness")?.level ?? 0;
  return sharp > 0 ? 0.5 * sharp + 0.5 : 0;
}
