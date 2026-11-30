import { EntityComponentTypes, ItemStack } from "@minecraft/server";
import { TICK_INTERVAL } from "../config.js";
import { damageEquippedSlot, getEquippedSnapshot, setEquippedSnapshot } from "./gear.js";
import { speak } from "./social.js";

/**
 * Attempt to block incoming frontal melee or projectile damage with an equipped Shield.
 * Returns true if blocked.
 */
export function tryShieldBlock(entity, attacker, damage, cause) {
  if (cause !== "entityAttack" && cause !== "projectile") return false;
  const offhand = getEquippedSnapshot(entity, "Offhand");
  if (!offhand || offhand.typeId !== "minecraft:shield") return false;

  const healthComp = entity.getComponent(EntityComponentTypes.Health);
  if (!healthComp || healthComp.currentValue <= 0) return false;

  let canBlock = cause === "projectile" ? Math.random() < 0.65 : Math.random() < 0.55;
  if (canBlock && attacker && attacker.isValid()) {
    try {
      const view = entity.getViewDirection();
      const dx = attacker.location.x - entity.location.x;
      const dz = attacker.location.z - entity.location.z;
      const len = Math.sqrt(dx * dx + dz * dz);
      if (len > 0.1) {
        const dot = (view.x * dx + view.z * dz) / len;
        if (dot < 0.1) canBlock = false; // struck from behind
      }
    } catch { /* fallback to base roll */ }
  }

  if (!canBlock) return false;

  const refund = Math.max(1, Math.round(damage * 0.75));
  healthComp.setCurrentValue(Math.min(healthComp.effectiveMax, healthComp.currentValue + refund));
  damageEquippedSlot(entity, "Offhand", 1);

  try {
    entity.dimension.playSound("item.shield.block", entity.location);
  } catch { /* ignore */ }
  return true;
}

/**
 * Emergency Totem of Undying activation when HP drops to critical (<= 4 HP) while holding Totem in Offhand.
 */
export function tryTotemSave(entity) {
  const healthComp = entity.getComponent(EntityComponentTypes.Health);
  if (!healthComp || healthComp.currentValue <= 0 || healthComp.currentValue > 4) return false;

  const offhand = getEquippedSnapshot(entity, "Offhand");
  if (!offhand || offhand.typeId !== "minecraft:totem_of_undying") return false;

  setEquippedSnapshot(entity, "Offhand", undefined);
  healthComp.setCurrentValue(Math.min(healthComp.effectiveMax, 10));

  try {
    entity.addEffect("regeneration", 800, { amplifier: 1, showParticles: true });
    entity.addEffect("absorption", 100, { amplifier: 1, showParticles: true });
    entity.addEffect("fire_resistance", 800, { amplifier: 0, showParticles: true });
    entity.dimension.playSound("random.totem", entity.location);
    entity.dimension.spawnParticle("minecraft:totem_particle", {
      x: entity.location.x,
      y: entity.location.y + 1.2,
      z: entity.location.z
    });
  } catch { /* ignore */ }

  speak(entity, "totemUsed", true);
  return true;
}

/**
 * Consume Golden Apple or Healing Potion from 27-slot inventory when HP <= 6.
 */
function tickEmergencyItems(entity) {
  const cd = entity.getDynamicProperty("ai_emerg_cd") ?? 0;
  if (cd > 0) {
    entity.setDynamicProperty("ai_emerg_cd", Math.max(0, cd - TICK_INTERVAL));
    return;
  }

  const healthComp = entity.getComponent(EntityComponentTypes.Health);
  if (!healthComp || healthComp.currentValue <= 0 || healthComp.currentValue > 6) return;

  // Check Totem first if critically low
  if (tryTotemSave(entity)) return;

  const container = entity.getComponent(EntityComponentTypes.Inventory)?.container;
  if (!container) return;

  // Priority 1: Enchanted Golden Apple / Golden Apple
  for (const appleId of ["minecraft:enchanted_golden_apple", "minecraft:golden_apple"]) {
    for (let i = 0; i < container.size; i++) {
      const it = container.getItem(i);
      if (!it || it.typeId !== appleId) continue;

      if (it.amount > 1) {
        it.amount -= 1;
        container.setItem(i, it);
      } else {
        container.setItem(i, undefined);
      }

      const isEnch = appleId === "minecraft:enchanted_golden_apple";
      healthComp.setCurrentValue(Math.min(healthComp.effectiveMax, healthComp.currentValue + 4));
      try {
        entity.addEffect("regeneration", isEnch ? 400 : 100, { amplifier: isEnch ? 3 : 1 });
        entity.addEffect("absorption", 2400, { amplifier: isEnch ? 3 : 0 });
        if (isEnch) {
          entity.addEffect("resistance", 6000, { amplifier: 0 });
          entity.addEffect("fire_resistance", 6000, { amplifier: 0 });
        }
        entity.dimension.playSound("random.eat", entity.location);
      } catch { /* ignore */ }

      entity.setDynamicProperty("ai_emerg_cd", 60);
      return;
    }
  }

  // Priority 2: Potion (instant heal fallback, returns empty glass bottle)
  for (let i = 0; i < container.size; i++) {
    const it = container.getItem(i);
    if (!it || it.typeId !== "minecraft:potion") continue;

    if (it.amount > 1) {
      it.amount -= 1;
      container.setItem(i, it);
    } else {
      container.setItem(i, undefined);
    }
    container.addItem(new ItemStack("minecraft:glass_bottle", 1));
    healthComp.setCurrentValue(Math.min(healthComp.effectiveMax, healthComp.currentValue + 6));
    try {
      entity.dimension.playSound("random.drink", entity.location);
    } catch { /* ignore */ }
    entity.setDynamicProperty("ai_emerg_cd", 60);
    return;
  }
}

function stepAwayFrom(entity, threatLoc, strength = 0.28) {
  const dx = entity.location.x - threatLoc.x;
  const dz = entity.location.z - threatLoc.z;
  const len = Math.sqrt(dx * dx + dz * dz);
  if (len < 0.05) return;
  try {
    const vel = entity.getVelocity();
    if (Math.abs(vel.y) < 0.1) {
      entity.applyImpulse({ x: (dx / len) * strength, y: 0.05, z: (dz / len) * strength });
    }
  } catch { /* ignore */ }
}

/**
 * Tick combat instincts: Emergency Items, Creeper Warning & Retreat, and Archer Kiting.
 */
export function tickCombat(entity) {
  tickEmergencyItems(entity);

  const mode = entity.getDynamicProperty("ai_mode") ?? "follow";
  const isLocked = Boolean(entity.getDynamicProperty("ai_locked"));

  // 1. Creeper Threat Detection & Retreat
  try {
    const creepers = entity.dimension.getEntities({
      type: "minecraft:creeper",
      location: entity.location,
      maxDistance: 5.5
    });
    if (creepers.length > 0) {
      speak(entity, "creeperWarn");
      const nearest = creepers[0];
      const dx = nearest.location.x - entity.location.x;
      const dz = nearest.location.z - entity.location.z;
      if (dx * dx + dz * dz <= 20.25 && mode !== "stay" && !isLocked) {
        stepAwayFrom(entity, nearest.location, 0.34);
        return;
      }
    }
  } catch { /* ignore */ }

  // 2. Archer Kiting: back up if melee monster closes within 4.5 blocks
  if (entity.getDynamicProperty("ai_ranged_active") && mode !== "stay" && !isLocked) {
    try {
      const threats = entity.dimension.getEntities({
        families: ["monster"],
        location: entity.location,
        maxDistance: 4.5
      });
      if (threats.length > 0) {
        stepAwayFrom(entity, threats[0].location, 0.25);
      }
    } catch { /* ignore */ }
  }
}
