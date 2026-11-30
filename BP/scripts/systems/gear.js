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

function countItemInContainer(container, typeId) {
  let total = 0;
  for (let i = 0; i < container.size; i++) {
    const it = container.getItem(i);
    if (it && it.typeId === typeId) total += it.amount;
  }
  return total;
}

function returnSnapshotToInventory(entity, container, snap) {
  if (!snap) return;
  const oldStack = deserializeItemStack(snap);
  const leftover = container.addItem(oldStack);
  if (leftover) {
    entity.dimension.spawnItem(leftover, entity.location);
  }
}

/**
 * Auto-equip empty slots OR auto-upgrade if a strictly better item is found in 27-slot inventory.
 * Handles Archer Role bow + arrow selection and swaps old Gear Snapshot safely back into inventory.
 */
export function autoEquipAndUpgrade(entity) {
  const invComp = entity.getComponent(EntityComponentTypes.Inventory);
  if (!invComp || !invComp.container) return;
  const container = invComp.container;

  const role = entity.getDynamicProperty("ai_role") ?? "vanguard";
  const arrowCount = countItemInContainer(container, "minecraft:arrow");
  const currentMain = getEquippedSnapshot(entity, "Mainhand");

  let mainhandPriority = WEAPON_PRIORITY;
  const wantsRanged = role === "archer" && arrowCount > 0;

  if (wantsRanged) {
    const hasBowInBag = countItemInContainer(container, "minecraft:bow") > 0;
    const holdingBow = currentMain?.typeId === "minecraft:bow";
    if (holdingBow || hasBowInBag) {
      mainhandPriority = ["minecraft:bow"];
      if (!holdingBow && currentMain) {
        returnSnapshotToInventory(entity, container, currentMain);
        setEquippedSnapshot(entity, "Mainhand", undefined);
      }
    }
  } else {
    // If Archer ran out of arrows or changed Role, stow Bow safely back to inventory so sword equips
    if (currentMain?.typeId === "minecraft:bow") {
      returnSnapshotToInventory(entity, container, currentMain);
      setEquippedSnapshot(entity, "Mainhand", undefined);
      if (role === "archer" && arrowCount === 0) {
        speak(entity, "noArrows");
      }
    }
  }

  const slotConfigs = [
    ["Mainhand", mainhandPriority],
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

      if (currentSnap) {
        returnSnapshotToInventory(entity, container, currentSnap);
      }

      setEquippedSnapshot(entity, slotKey, bestSnap);
    }
  }

  // Sync ranged vs melee AI behavior cleanly
  const finalMain = getEquippedSnapshot(entity, "Mainhand");
  const shouldBeRanged = role === "archer" && arrowCount > 0 && finalMain?.typeId === "minecraft:bow";
  const wasRanged = Boolean(entity.getDynamicProperty("ai_ranged_active"));
  if (shouldBeRanged !== wasRanged) {
    entity.setDynamicProperty("ai_ranged_active", shouldBeRanged);
    entity.triggerEvent(shouldBeRanged ? "ai_army:enable_ranged" : "ai_army:disable_ranged");
  }
}

/**
 * Consume 1 real arrow from Archer's inventory (unless Bow has Infinity) + apply Bow durability.
 */
export function consumeArcherShot(entity) {
  const bowSnap = getEquippedSnapshot(entity, "Mainhand");
  if (!bowSnap || bowSnap.typeId !== "minecraft:bow") return;

  damageEquippedSlot(entity, "Mainhand", 1);

  const hasInfinity = (bowSnap.enchantments ?? []).some((e) => e.id === "infinity");
  if (hasInfinity) return;

  const container = entity.getComponent(EntityComponentTypes.Inventory)?.container;
  if (!container) return;

  for (let i = 0; i < container.size; i++) {
    const it = container.getItem(i);
    if (it && it.typeId === "minecraft:arrow") {
      if (it.amount > 1) {
        it.amount -= 1;
        container.setItem(i, it);
      } else {
        container.setItem(i, undefined);
      }
      return;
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
