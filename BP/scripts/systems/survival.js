import { EntityComponentTypes, ItemStack } from "@minecraft/server";
import { ARMOR_SLOTS, FOOD_STATS, WEAPON_PRIORITY, TICK_INTERVAL } from "../config.js";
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
 * Ensure survival dynamic properties exist on a companion entity.
 */
export function initSurvivalStats(entity) {
  if (entity.getDynamicProperty("ai_hunger") === undefined) {
    entity.setDynamicProperty("ai_hunger", 20);
  }
  if (entity.getDynamicProperty("ai_saturation") === undefined) {
    entity.setDynamicProperty("ai_saturation", 5);
  }
  if (entity.getDynamicProperty("ai_exhaustion") === undefined) {
    entity.setDynamicProperty("ai_exhaustion", 0);
  }
  if (entity.getDynamicProperty("ai_regen_ticks") === undefined) {
    entity.setDynamicProperty("ai_regen_ticks", 0);
  }
  if (entity.getDynamicProperty("ai_starve_ticks") === undefined) {
    entity.setDynamicProperty("ai_starve_ticks", 0);
  }
  if (entity.getDynamicProperty("ai_eat_cooldown") === undefined) {
    entity.setDynamicProperty("ai_eat_cooldown", 0);
  }
}

/**
 * Add exhaustion; every 4.0 exhaustion drains 1 saturation (or 1 hunger if saturation == 0).
 */
export function addExhaustion(entity, amount) {
  let exhaustion = (entity.getDynamicProperty("ai_exhaustion") ?? 0) + amount;
  let saturation = entity.getDynamicProperty("ai_saturation") ?? 0;
  let hunger = entity.getDynamicProperty("ai_hunger") ?? 20;

  while (exhaustion >= 4.0) {
    exhaustion -= 4.0;
    if (saturation > 0) {
      saturation = Math.max(0, saturation - 1);
    } else {
      hunger = Math.max(0, hunger - 1);
    }
  }

  entity.setDynamicProperty("ai_exhaustion", Number(exhaustion.toFixed(2)));
  entity.setDynamicProperty("ai_saturation", Number(saturation.toFixed(2)));
  entity.setDynamicProperty("ai_hunger", hunger);
}

/**
 * Zero-cheat eating: consumes real food from the companion's own inventory.
 * Strategic Java logic:
 *  - Normal: eats when hunger <= 14
 *  - Injured (hp < 16 && hunger < 20): eats highest-saturation food to trigger Java fast regen!
 */
function tryEatFromInventory(entity, healthComp, hunger) {
  const eatCooldown = entity.getDynamicProperty("ai_eat_cooldown") ?? 0;
  if (eatCooldown > 0) {
    entity.setDynamicProperty("ai_eat_cooldown", Math.max(0, eatCooldown - TICK_INTERVAL));
    return false;
  }

  const isInjured = healthComp.currentValue < 16 && hunger < 20;
  if (hunger > 14 && !isInjured) return false;

  const invComp = entity.getComponent(EntityComponentTypes.Inventory);
  if (!invComp || !invComp.container) return false;
  const container = invComp.container;

  let bestSlot = -1;
  let bestScore = -1;

  for (let i = 0; i < container.size; i++) {
    const item = container.getItem(i);
    if (!item) continue;
    const stats = FOOD_STATS[item.typeId];
    if (!stats) continue;

    // When injured, prioritize saturation for Java fast regen; otherwise prioritize hunger
    const score = isInjured ? stats.saturation * 2 + stats.hunger : stats.hunger + stats.saturation;
    if (score > bestScore) {
      bestScore = score;
      bestSlot = i;
    }
  }

  if (bestSlot === -1) {
    if (hunger <= 6 && Math.random() < 0.15) {
      speak(entity, "noFood");
    }
    return false;
  }

  const foodItem = container.getItem(bestSlot);
  const foodStats = FOOD_STATS[foodItem.typeId];

  // Consume 1 item from inventory
  if (foodItem.amount > 1) {
    foodItem.amount -= 1;
    container.setItem(bestSlot, foodItem);
  } else {
    container.setItem(bestSlot, undefined);
  }

  const newHunger = Math.min(20, hunger + foodStats.hunger);
  const currentSat = entity.getDynamicProperty("ai_saturation") ?? 0;
  const newSat = Math.min(newHunger, currentSat + foodStats.saturation);

  entity.setDynamicProperty("ai_hunger", newHunger);
  entity.setDynamicProperty("ai_saturation", Number(newSat.toFixed(2)));
  entity.setDynamicProperty("ai_eat_cooldown", 32); // 1.6s eating duration

  try {
    entity.dimension.playSound("random.eat", entity.location);
  } catch { /* ignore sound errors */ }

  return true;
}

/**
 * Pick up nearby dropped items within 2.5 blocks, and walk toward items within 10 blocks.
 */
function pickupNearbyItems(entity) {
  const invComp = entity.getComponent(EntityComponentTypes.Inventory);
  if (!invComp || !invComp.container) return;
  const container = invComp.container;

  let nearby;
  try {
    nearby = entity.dimension.getEntities({
      type: "minecraft:item",
      location: entity.location,
      maxDistance: 10
    });
  } catch {
    return;
  }

  let nearestItem = undefined;
  let nearestDistSq = 999;

  for (const itemEnt of nearby) {
    const itemComp = itemEnt.getComponent(EntityComponentTypes.Item);
    if (!itemComp || !itemComp.itemStack) continue;
    const dx = itemEnt.location.x - entity.location.x;
    const dy = itemEnt.location.y - entity.location.y;
    const dz = itemEnt.location.z - entity.location.z;
    const distSq = dx * dx + dy * dy + dz * dz;

    if (distSq <= 6.25) {
      const leftover = container.addItem(itemComp.itemStack);
      if (!leftover) {
        try {
          entity.dimension.playSound("random.pop", entity.location);
          itemEnt.remove();
        } catch { /* ignore */ }
      }
    } else if (distSq < nearestDistSq) {
      nearestDistSq = distSq;
      nearestItem = itemEnt;
    }
  }

  const mode = entity.getDynamicProperty("ai_mode") ?? "follow";
  if (nearestItem && mode !== "stay") {
    const dx = nearestItem.location.x - entity.location.x;
    const dz = nearestItem.location.z - entity.location.z;
    const len = Math.sqrt(dx * dx + dz * dz);
    if (len > 0.1) {
      const yaw = (Math.atan2(-dx, dz) * 180) / Math.PI;
      try {
        entity.setRotation({ x: 0, y: yaw });
        const vel = entity.getVelocity();
        if (Math.abs(vel.y) < 0.08) {
          entity.applyImpulse({ x: (dx / len) * 0.22, y: 0, z: (dz / len) * 0.22 });
        }
      } catch { /* ignore */ }
    }
  }
}
/**
 * Auto-equip the best weapon and armor from the companion's own inventory using replaceitem
 * (works on custom humanoid entities and renders visually via enable_attachables).
 */
function autoEquipGear(entity) {
  const invComp = entity.getComponent(EntityComponentTypes.Inventory);
  if (!invComp || !invComp.container) return;

  const container = invComp.container;

  const equipFromPriority = (slotKey, priorityList) => {
    if (entity.getDynamicProperty(`ai_equip_${slotKey}`)) return;
    const bedrockSlot = EQUIP_SLOT_MAP[slotKey];
    if (!bedrockSlot) return;

    for (const itemId of priorityList) {
      for (let i = 0; i < container.size; i++) {
        const item = container.getItem(i);
        if (item && item.typeId === itemId) {
          try {
            entity.runCommand(`replaceitem entity @s ${bedrockSlot} 0 ${item.typeId}`);
            entity.setDynamicProperty(
              `ai_equip_${slotKey}`,
              JSON.stringify({ typeId: item.typeId, amount: 1 })
            );
            if (item.amount > 1) {
              item.amount -= 1;
              container.setItem(i, item);
            } else {
              container.setItem(i, undefined);
            }
          } catch { /* ignore command errors */ }
          return;
        }
      }
    }
  };

  // Archer Role: equip Bow & enable ranged attack when arrows are in inventory
  const role = entity.getDynamicProperty("ai_role") ?? "vanguard";
  let arrowCount = 0;
  for (let i = 0; i < container.size; i++) {
    const it = container.getItem(i);
    if (it && it.typeId === "minecraft:arrow") arrowCount += it.amount;
  }

  if (role === "archer" && arrowCount > 0) {
    const currentMainRaw = entity.getDynamicProperty("ai_equip_Mainhand");
    const hasBowEquipped = currentMainRaw && currentMainRaw.includes("minecraft:bow");
    if (!hasBowEquipped) {
      // If holding melee weapon, move it back to inventory before equipping bow
      if (currentMainRaw) {
        try {
          const old = JSON.parse(currentMainRaw);
          container.addItem(new ItemStack(old.typeId, 1));
        } catch { /* ignore */ }
        entity.setDynamicProperty("ai_equip_Mainhand", undefined);
      }
      equipFromPriority("Mainhand", ["minecraft:bow"]);
    }
    const nowRaw = entity.getDynamicProperty("ai_equip_Mainhand");
    if (nowRaw && nowRaw.includes("minecraft:bow")) {
      entity.triggerEvent("ai_army:enable_ranged");
    } else {
      entity.triggerEvent("ai_army:disable_ranged");
      equipFromPriority("Mainhand", WEAPON_PRIORITY);
    }
  } else {
    entity.triggerEvent("ai_army:disable_ranged");
    equipFromPriority("Mainhand", WEAPON_PRIORITY);
  }

  equipFromPriority("Head", ARMOR_SLOTS.Head);
  equipFromPriority("Chest", ARMOR_SLOTS.Chest);
  equipFromPriority("Legs", ARMOR_SLOTS.Legs);
  equipFromPriority("Feet", ARMOR_SLOTS.Feet);
  equipFromPriority("Offhand", ARMOR_SLOTS.Offhand);
}

/**
 * Main survival tick (runs every 10 ticks = 0.5 seconds).
 * Implements Java 1.9+ Saturation Regeneration + Hunger + Starvation.
 */
export function tickSurvival(entity) {
  initSurvivalStats(entity);
  const healthComp = entity.getComponent(EntityComponentTypes.Health);
  if (!healthComp || healthComp.currentValue <= 0) return;

  // Passive activity exhaustion
  const vel = entity.getVelocity();
  const speedSq = vel.x * vel.x + vel.z * vel.z;
  const activityExhaustion = speedSq > 0.01 ? 0.08 : 0.02;
  addExhaustion(entity, activityExhaustion);

  let hunger = entity.getDynamicProperty("ai_hunger") ?? 20;
  let saturation = entity.getDynamicProperty("ai_saturation") ?? 0;

  // Try eating from own inventory
  if (tryEatFromInventory(entity, healthComp, hunger)) {
    hunger = entity.getDynamicProperty("ai_hunger") ?? 20;
    saturation = entity.getDynamicProperty("ai_saturation") ?? 0;
  }

  // Warn owner if hungry
  if (hunger <= 6 && Math.random() < 0.05) {
    speak(entity, "hungry");
  }

  // Java 1.9+ Health Regeneration
  const hp = healthComp.currentValue;
  const maxHp = healthComp.effectiveMax;

  if (hp < maxHp) {
    if (hunger === 20 && saturation > 0) {
      // Fast Saturation Regen: 1 HP every 0.5s (10 ticks)
      healthComp.setCurrentValue(Math.min(maxHp, hp + 1));
      addExhaustion(entity, 1.5);
      entity.setDynamicProperty("ai_regen_ticks", 0);
    } else if (hunger >= 18) {
      // Normal Regen: 1 HP every 4s (80 ticks)
      let regenTicks = (entity.getDynamicProperty("ai_regen_ticks") ?? 0) + TICK_INTERVAL;
      if (regenTicks >= 80) {
        regenTicks = 0;
        healthComp.setCurrentValue(Math.min(maxHp, hp + 1));
        addExhaustion(entity, 1.5);
      }
      entity.setDynamicProperty("ai_regen_ticks", regenTicks);
    }
  }

  // Starvation when hunger == 0
  if (hunger <= 0) {
    let starveTicks = (entity.getDynamicProperty("ai_starve_ticks") ?? 0) + TICK_INTERVAL;
    if (starveTicks >= 80) {
      starveTicks = 0;
      entity.applyDamage(1);
    }
    entity.setDynamicProperty("ai_starve_ticks", starveTicks);
  } else {
    entity.setDynamicProperty("ai_starve_ticks", 0);
  }

  // Low HP warning
  if (hp <= 6 && Math.random() < 0.06) {
    speak(entity, "lowHp");
  }

  // Pick up nearby dropped items & auto-equip weapon/armor from inventory
  pickupNearbyItems(entity);
  autoEquipGear(entity);
}
