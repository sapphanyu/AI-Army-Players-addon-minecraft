import { EntityComponentTypes } from "@minecraft/server";
import { FOOD_STATS, TICK_INTERVAL } from "../config.js";
import { autoEquipGear } from "./gear.js";
import { addFriendship, speak } from "./social.js";

export function initSurvivalStats(entity) {
  if (entity.getDynamicProperty("ai_hunger") === undefined) entity.setDynamicProperty("ai_hunger", 20);
  if (entity.getDynamicProperty("ai_saturation") === undefined) entity.setDynamicProperty("ai_saturation", 5);
  if (entity.getDynamicProperty("ai_exhaustion") === undefined) entity.setDynamicProperty("ai_exhaustion", 0);
  if (entity.getDynamicProperty("ai_regen_ticks") === undefined) entity.setDynamicProperty("ai_regen_ticks", 0);
  if (entity.getDynamicProperty("ai_starve_ticks") === undefined) entity.setDynamicProperty("ai_starve_ticks", 0);
  if (entity.getDynamicProperty("ai_eat_cd") === undefined) entity.setDynamicProperty("ai_eat_cd", 0);
  if (entity.getDynamicProperty("ai_submerged_ticks") === undefined) entity.setDynamicProperty("ai_submerged_ticks", 0);
}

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
 * Eating cooldown & Eating Slowdown management (1.6s = 32 ticks).
 */
function tickEatingState(entity) {
  const eatCd = entity.getDynamicProperty("ai_eat_cd") ?? 0;
  if (eatCd <= 0) return false;

  const next = Math.max(0, eatCd - TICK_INTERVAL);
  entity.setDynamicProperty("ai_eat_cd", next);
  if (next === 0 && !(entity.getDynamicProperty("ai_locked") ?? false)) {
    try {
      entity.triggerEvent("ai_army:stop_eating");
    } catch { /* ignore */ }
  }
  return true;
}

/**
 * Zero-Cheat Strategic Eating (safe foods only).
 */
function tryEatFromInventory(entity, healthComp, hunger) {
  if (tickEatingState(entity)) return false;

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

    const score = isInjured ? stats.saturation * 2 + stats.hunger : stats.hunger + stats.saturation;
    if (score > bestScore) {
      bestScore = score;
      bestSlot = i;
    }
  }

  if (bestSlot === -1) {
    if (hunger <= 6 && Math.random() < 0.12) speak(entity, "noFood");
    return false;
  }

  const foodItem = container.getItem(bestSlot);
  const foodStats = FOOD_STATS[foodItem.typeId];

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
  entity.setDynamicProperty("ai_eat_cd", 32);

  if (!(entity.getDynamicProperty("ai_locked") ?? false)) {
    try {
      entity.triggerEvent("ai_army:start_eating");
    } catch { /* ignore */ }
  }
  try {
    entity.dimension.playSound("random.eat", entity.location);
  } catch { /* ignore */ }

  return true;
}

function tickOxygenWarning(entity) {
  try {
    const headBlock = entity.dimension.getBlock({
      x: Math.floor(entity.location.x),
      y: Math.floor(entity.location.y + 1.5),
      z: Math.floor(entity.location.z)
    });
    const inWater = headBlock && (headBlock.typeId === "minecraft:water" || headBlock.typeId === "minecraft:flowing_water");
    if (inWater) {
      const ticks = (entity.getDynamicProperty("ai_submerged_ticks") ?? 0) + TICK_INTERVAL;
      entity.setDynamicProperty("ai_submerged_ticks", ticks);
      if (ticks >= 160 && ticks <= 320 && Math.random() < 0.25) {
        speak(entity, "lowAir");
      }
    } else {
      entity.setDynamicProperty("ai_submerged_ticks", 0);
    }
  } catch { /* ignore */ }
}

/**
 * Pick up nearby dropped items (<= 2.5 blocks) and walk toward items (<= 10 blocks) when allowed.
 */
function pickupNearbyItems(entity) {
  const mode = entity.getDynamicProperty("ai_mode") ?? "follow";
  const isLocked = entity.getDynamicProperty("ai_locked") ?? false;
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
      } else if (leftover.amount !== itemComp.itemStack.amount) {
        // Partial stack picked up
        try {
          entity.dimension.spawnItem(leftover, itemEnt.location);
          itemEnt.remove();
        } catch { /* ignore */ }
      }
    } else if (distSq < nearestDistSq && container.emptySlotsCount > 0) {
      nearestDistSq = distSq;
      nearestItem = itemEnt;
    }
  }

  if (nearestItem && !isLocked && mode !== "stay") {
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

export function tickInteractionLock(entity) {
  if (!(entity.getDynamicProperty("ai_locked") ?? false)) return;
  const until = entity.getDynamicProperty("ai_lock_until") ?? 0;
  if (Date.now() >= until) {
    entity.setDynamicProperty("ai_locked", false);
    try {
      entity.triggerEvent("ai_army:unlock_movement");
    } catch { /* ignore */ }
  }
}

export function tickSurvival(entity) {
  initSurvivalStats(entity);
  tickInteractionLock(entity);

  const healthComp = entity.getComponent(EntityComponentTypes.Health);
  if (!healthComp || healthComp.currentValue <= 0) return;

  const vel = entity.getVelocity();
  const speedSq = vel.x * vel.x + vel.z * vel.z;
  addExhaustion(entity, speedSq > 0.01 ? 0.08 : 0.02);

  let hunger = entity.getDynamicProperty("ai_hunger") ?? 20;
  let saturation = entity.getDynamicProperty("ai_saturation") ?? 0;

  if (tryEatFromInventory(entity, healthComp, hunger)) {
    hunger = entity.getDynamicProperty("ai_hunger") ?? 20;
    saturation = entity.getDynamicProperty("ai_saturation") ?? 0;
  }

  if (hunger <= 6 && Math.random() < 0.05) {
    speak(entity, "hungry");
  }

  // Java 1.9+ Saturation & Normal Regeneration
  const hp = healthComp.currentValue;
  const maxHp = healthComp.effectiveMax;

  if (hp < maxHp) {
    if (hunger === 20 && saturation > 0) {
      healthComp.setCurrentValue(Math.min(maxHp, hp + 1));
      addExhaustion(entity, 1.5);
      entity.setDynamicProperty("ai_regen_ticks", 0);
    } else if (hunger >= 18) {
      let regenTicks = (entity.getDynamicProperty("ai_regen_ticks") ?? 0) + TICK_INTERVAL;
      if (regenTicks >= 80) {
        regenTicks = 0;
        healthComp.setCurrentValue(Math.min(maxHp, hp + 1));
        addExhaustion(entity, 1.5);
      }
      entity.setDynamicProperty("ai_regen_ticks", regenTicks);
    }
  }

  // Lethal Starvation when hunger == 0
  if (hunger <= 0) {
    let starveTicks = (entity.getDynamicProperty("ai_starve_ticks") ?? 0) + TICK_INTERVAL;
    if (starveTicks >= 80) {
      starveTicks = 0;
      entity.applyDamage(1);
      addFriendship(entity, -1);
    }
    entity.setDynamicProperty("ai_starve_ticks", starveTicks);
  } else {
    entity.setDynamicProperty("ai_starve_ticks", 0);
  }

  if (hp <= 6 && Math.random() < 0.06) {
    speak(entity, "lowHp");
  }

  tickOxygenWarning(entity);
  pickupNearbyItems(entity);
  autoEquipGear(entity);
}
