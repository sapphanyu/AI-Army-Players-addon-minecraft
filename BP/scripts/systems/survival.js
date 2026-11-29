import { EquipmentSlot, EntityComponentTypes } from "@minecraft/server";
import { ARMOR_SLOTS, FOOD_STATS, WEAPON_PRIORITY, TICK_INTERVAL } from "../config.js";
import { speak } from "./social.js";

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
 * Auto-equip the best weapon and armor from the companion's own inventory if slots are empty.
 */
function autoEquipGear(entity) {
  const equipComp = entity.getComponent(EntityComponentTypes.Equippable);
  const invComp = entity.getComponent(EntityComponentTypes.Inventory);
  if (!equipComp || !invComp || !invComp.container) return;

  const container = invComp.container;

  const equipFromPriority = (slotEnum, priorityList) => {
    if (equipComp.getEquipment(slotEnum)) return;
    for (const itemId of priorityList) {
      for (let i = 0; i < container.size; i++) {
        const item = container.getItem(i);
        if (item && item.typeId === itemId) {
          equipComp.setEquipment(slotEnum, item);
          container.setItem(i, undefined);
          return;
        }
      }
    }
  };

  equipFromPriority(EquipmentSlot.Mainhand, WEAPON_PRIORITY);
  equipFromPriority(EquipmentSlot.Head, ARMOR_SLOTS.Head);
  equipFromPriority(EquipmentSlot.Chest, ARMOR_SLOTS.Chest);
  equipFromPriority(EquipmentSlot.Legs, ARMOR_SLOTS.Legs);
  equipFromPriority(EquipmentSlot.Feet, ARMOR_SLOTS.Feet);
  equipFromPriority(EquipmentSlot.Offhand, ARMOR_SLOTS.Offhand);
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

  // Auto-equip weapon and armor from inventory
  autoEquipGear(entity);
}
