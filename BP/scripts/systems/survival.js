import { EntityComponentTypes } from "@minecraft/server";
import { FOOD_STATS, TICK_INTERVAL } from "../config.js";
import { autoEquipAndUpgrade } from "./gear.js";
import { adjustFriendship, speak } from "./social.js";

export function initSurvivalStats(entity) {
  if (entity.getDynamicProperty("ai_hunger") === undefined) entity.setDynamicProperty("ai_hunger", 20);
  if (entity.getDynamicProperty("ai_saturation") === undefined) entity.setDynamicProperty("ai_saturation", 5);
  if (entity.getDynamicProperty("ai_exhaustion") === undefined) entity.setDynamicProperty("ai_exhaustion", 0);
  if (entity.getDynamicProperty("ai_regen_ticks") === undefined) entity.setDynamicProperty("ai_regen_ticks", 0);
  if (entity.getDynamicProperty("ai_starve_ticks") === undefined) entity.setDynamicProperty("ai_starve_ticks", 0);
  if (entity.getDynamicProperty("ai_eat_ticks") === undefined) entity.setDynamicProperty("ai_eat_ticks", 0);
  if (entity.getDynamicProperty("ai_underwater_ticks") === undefined) entity.setDynamicProperty("ai_underwater_ticks", 0);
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

function hasFreeInventorySlot(container) {
  return container.emptySlotsCount > 0;
}

/**
 * Zero-Cheat Strategic Eating with 1.6s (32-tick) Eating Slowdown & sound/particles.
 * Only consumes safe foods from FOOD_STATS (no raw meat or poisonous foods).
 */
function tryEatFromInventory(entity, healthComp, hunger) {
  const eatTicks = entity.getDynamicProperty("ai_eat_ticks") ?? 0;
  if (eatTicks > 0) {
    const next = Math.max(0, eatTicks - TICK_INTERVAL);
    entity.setDynamicProperty("ai_eat_ticks", next);
    if (next === 0 && !entity.getDynamicProperty("ai_locked")) {
      entity.triggerEvent("ai_army:stop_eating");
    }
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

    // Strategic Java Regen: prioritize high saturation when injured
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
  entity.setDynamicProperty("ai_eat_ticks", 30); // ~1.5s eating slowdown

  if (!entity.getDynamicProperty("ai_locked")) {
    entity.triggerEvent("ai_army:start_eating");
  }

  try {
    entity.dimension.playSound("random.eat", entity.location);
    entity.dimension.spawnParticle("minecraft:villager_happy", {
      x: entity.location.x,
      y: entity.location.y + 1.5,
      z: entity.location.z
    });
  } catch { /* ignore visual/sound errors */ }

  adjustFriendship(entity, 1);
  return true;
}

/**
 * Monitor underwater duration and warn Owner before drowning.
 */
function checkUnderwaterWarning(entity) {
  let headBlock;
  try {
    headBlock = entity.dimension.getBlock({
      x: Math.floor(entity.location.x),
      y: Math.floor(entity.location.y + 1.6),
      z: Math.floor(entity.location.z)
    });
  } catch {
    return;
  }

  if (headBlock && headBlock.isLiquid && headBlock.typeId.includes("water")) {
    const uw = (entity.getDynamicProperty("ai_underwater_ticks") ?? 0) + TICK_INTERVAL;
    entity.setDynamicProperty("ai_underwater_ticks", uw);
    if (uw >= 180) {
      // ~9 seconds underwater -> warn Owner!
      speak(entity, "lowAir");
    }
  } else {
    if ((entity.getDynamicProperty("ai_underwater_ticks") ?? 0) > 0) {
      entity.setDynamicProperty("ai_underwater_ticks", 0);
    }
  }
}

/**
 * Collect nearby dropped items within 2.5 blocks, and walk toward items within 10 blocks
 * (only when not Stay, not Interaction-Locked, and inventory has room).
 */
function pickupNearbyItems(entity) {
  const invComp = entity.getComponent(EntityComponentTypes.Inventory);
  if (!invComp || !invComp.container) return;
  const container = invComp.container;
  if (!hasFreeInventorySlot(container)) return;

  const mode = entity.getDynamicProperty("ai_mode") ?? "follow";
  const isLocked = Boolean(entity.getDynamicProperty("ai_locked"));
  const searchDist = mode === "stay" || isLocked ? 2.5 : 10;

  let nearby;
  try {
    nearby = entity.dimension.getEntities({
      type: "minecraft:item",
      location: entity.location,
      maxDistance: searchDist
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

  if (nearestItem && mode !== "stay" && !isLocked) {
    const dx = nearestItem.location.x - entity.location.x;
    const dz = nearestItem.location.z - entity.location.z;
    const len = Math.sqrt(dx * dx + dz * dz);
    if (len > 0.1) {
      const yaw = (Math.atan2(-dx, dz) * 180) / Math.PI;
      try {
        entity.setRotation({ x: 0, y: yaw });
        const vel = entity.getVelocity();
        if (Math.abs(vel.y) < 0.08) {
          entity.applyImpulse({ x: (dx / len) * 0.2, y: 0, z: (dz / len) * 0.2 });
        }
      } catch { /* ignore */ }
    }
  }
}

/**
 * Main survival tick (runs every 10 ticks = 0.5 seconds).
 */
export function tickSurvival(entity) {
  initSurvivalStats(entity);
  const healthComp = entity.getComponent(EntityComponentTypes.Health);
  if (!healthComp || healthComp.currentValue <= 0) return;

  // Release temporary Sneak+Interact lock if expired
  const lockUntil = entity.getDynamicProperty("ai_lock_until") ?? 0;
  if (lockUntil > 0 && Date.now() >= lockUntil) {
    entity.setDynamicProperty("ai_lock_until", 0);
    entity.setDynamicProperty("ai_locked", false);
    entity.triggerEvent("ai_army:unlock_movement");
  }

  // Activity exhaustion
  const vel = entity.getVelocity();
  const speedSq = vel.x * vel.x + vel.z * vel.z;
  addExhaustion(entity, speedSq > 0.01 ? 0.08 : 0.02);

  let hunger = entity.getDynamicProperty("ai_hunger") ?? 20;
  let saturation = entity.getDynamicProperty("ai_saturation") ?? 0;

  // Strategic Eating
  if (tryEatFromInventory(entity, healthComp, hunger)) {
    hunger = entity.getDynamicProperty("ai_hunger") ?? 20;
    saturation = entity.getDynamicProperty("ai_saturation") ?? 0;
  }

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

  // Lethal Starvation when hunger == 0
  if (hunger <= 0) {
    let starveTicks = (entity.getDynamicProperty("ai_starve_ticks") ?? 0) + TICK_INTERVAL;
    if (starveTicks >= 80) {
      starveTicks = 0;
      entity.applyDamage(1);
      adjustFriendship(entity, -1);
    }
    entity.setDynamicProperty("ai_starve_ticks", starveTicks);
  } else {
    entity.setDynamicProperty("ai_starve_ticks", 0);
  }

  if (hp <= 6 && Math.random() < 0.06) {
    speak(entity, "lowHp");
  }

  checkUnderwaterWarning(entity);
  pickupNearbyItems(entity);
  autoEquipAndUpgrade(entity);
}
