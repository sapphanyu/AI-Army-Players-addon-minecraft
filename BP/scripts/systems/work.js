import { EntityComponentTypes, world } from "@minecraft/server";
import {
  AXE_TIERS,
  CROP_REPLANT,
  LOG_BLOCKS,
  ORE_BLOCKS,
  ORE_MIN_TIER,
  PICKAXE_TIERS,
  PICKAXE_TIER_LEVEL,
  TICK_INTERVAL
} from "../config.js";
import { damageToolInSlot, syncWithTeamChest, trySelfCraft } from "./economy.js";
import { addExhaustion } from "./survival.js";

export function getSkillLevel(entity, skill) {
  const xp = entity.getDynamicProperty(`ai_xp_${skill}`) ?? 0;
  return Math.min(10, 1 + Math.floor(xp / 20));
}

export function addSkillXp(entity, skill, amount) {
  const prevLvl = getSkillLevel(entity, skill);
  const xp = (entity.getDynamicProperty(`ai_xp_${skill}`) ?? 0) + amount;
  entity.setDynamicProperty(`ai_xp_${skill}`, xp);
  const nextLvl = getSkillLevel(entity, skill);
  if (nextLvl > prevLvl) {
    const ownerId = entity.getDynamicProperty("ai_owner");
    const owner = world.getAllPlayers().find((p) => p.id === ownerId);
    if (owner) {
      owner.sendMessage(`§a[${entity.nameTag}]§r ทักษะ §e${skill}§r อัปเป็น Lv.${nextLvl}!`);
    }
  }
}

function findBestToolSlot(container, tierList) {
  for (const id of tierList) {
    for (let i = 0; i < container.size; i++) {
      const it = container.getItem(i);
      if (it && it.typeId === id) return i;
    }
  }
  return -1;
}

function scanBlocks(dim, center, rx, ryMin, ryMax, rz, predicate) {
  const cx = Math.floor(center.x);
  const cy = Math.floor(center.y);
  const cz = Math.floor(center.z);
  for (let dy = ryMin; dy <= ryMax; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      for (let dz = -rz; dz <= rz; dz++) {
        try {
          const b = dim.getBlock({ x: cx + dx, y: cy + dy, z: cz + dz });
          if (b && predicate(b)) return b;
        } catch { /* unloaded */ }
      }
    }
  }
  return undefined;
}

function isExposedBlock(dim, block) {
  const { x, y, z } = block.location;
  const offsets = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1]
  ];
  for (const [dx, dy, dz] of offsets) {
    try {
      const nb = dim.getBlock({ x: x + dx, y: y + dy, z: z + dz });
      if (nb && (nb.isAir || nb.isLiquid)) return true;
    } catch { /* ignore */ }
  }
  return false;
}

function swingArm(entity) {
  try {
    entity.playAnimation("animation.humanoid.attack.rotations");
  } catch { /* ignore */ }
}

function getWorkCooldown(entity, skill, matchingRole) {
  const lvl = getSkillLevel(entity, skill);
  const role = entity.getDynamicProperty("ai_role") ?? "vanguard";
  let cd = Math.max(15, 42 - lvl * 3);
  if (role === matchingRole) cd = Math.max(12, Math.floor(cd * 0.75));
  return cd;
}

/**
 * Tick Mine / Chop / Farm work modes + Team Chest sync + Night Bed check.
 */
export function tickWorkAndBase(entity) {
  const mode = entity.getDynamicProperty("ai_mode") ?? "follow";

  // Periodic Team Chest deposit & Self-Crafting
  syncWithTeamChest(entity, false);

  // Nighttime bed detection
  const time = world.getTimeOfDay();
  if (time >= 12542 && time <= 23458 && mode !== "stay") {
    const lastBedDay = entity.getDynamicProperty("ai_last_bed_day") ?? -1;
    const day = world.getDay();
    if (lastBedDay !== day) {
      const bed = scanBlocks(entity.dimension, entity.location, 6, -1, 2, 6, (b) => b.typeId === "minecraft:bed");
      if (bed) {
        entity.setDynamicProperty("ai_last_bed_day", day);
        entity.setDynamicProperty("ai_bed_loc", JSON.stringify(bed.location));
        const owner = world.getAllPlayers().find((p) => p.id === entity.getDynamicProperty("ai_owner"));
        if (owner) {
          const lang = entity.getDynamicProperty("ai_lang") ?? "th";
          owner.sendMessage(
            lang === "th"
              ? `§b[${entity.nameTag}]§r เจอเตียงแล้ว คืนนี้ขอพักตรงนี้นะ (ตั้งเป็นจุดพักประจำตัวแล้ว)`
              : `§b[${entity.nameTag}]§r Found a bed to rest at tonight!`
          );
        }
      }
    }
  }

  if (mode !== "mine" && mode !== "chop" && mode !== "farm") return;

  let cd = entity.getDynamicProperty("ai_work_cd") ?? 0;
  if (cd > 0) {
    entity.setDynamicProperty("ai_work_cd", Math.max(0, cd - TICK_INTERVAL));
    return;
  }

  const invComp = entity.getComponent(EntityComponentTypes.Inventory);
  if (!invComp || !invComp.container) return;
  const container = invComp.container;

  if (mode === "mine") {
    let pickSlot = findBestToolSlot(container, PICKAXE_TIERS);
    if (pickSlot === -1) {
      trySelfCraft(entity, "mine");
      pickSlot = findBestToolSlot(container, PICKAXE_TIERS);
    }
    if (pickSlot === -1) {
      entity.setDynamicProperty("ai_work_cd", 60);
      return;
    }

    const pickItem = container.getItem(pickSlot);
    const pickTier = PICKAXE_TIER_LEVEL[pickItem?.typeId] ?? 0;

    // Only mine exposed ores that the current pickaxe tier can harvest
    const ore = scanBlocks(entity.dimension, entity.location, 5, -1, 4, 5, (b) => {
      if (!ORE_BLOCKS.has(b.typeId)) return false;
      const reqTier = ORE_MIN_TIER[b.typeId] ?? 0;
      if (pickTier < reqTier) return false;
      return isExposedBlock(entity.dimension, b);
    });

    if (ore) {
      const { x, y, z } = ore.location;
      swingArm(entity);
      entity.dimension.runCommand(`setblock ${x} ${y} ${z} air destroy`);
      damageToolInSlot(entity, container, pickSlot);
      addSkillXp(entity, "mining", 2);
      addExhaustion(entity, 0.3);
      entity.setDynamicProperty("ai_work_cd", getWorkCooldown(entity, "mining", "miner"));
    }
  } else if (mode === "chop") {
    let axeSlot = findBestToolSlot(container, AXE_TIERS);
    if (axeSlot === -1) {
      trySelfCraft(entity, "chop");
      axeSlot = findBestToolSlot(container, AXE_TIERS);
    }

    // Chop full tree: 2 blocks horizontal radius, up to 7 blocks vertical height
    const log = scanBlocks(entity.dimension, entity.location, 2, -1, 7, 2, (b) => LOG_BLOCKS.has(b.typeId));
    if (log) {
      const { x, y, z } = log.location;
      swingArm(entity);
      entity.dimension.runCommand(`setblock ${x} ${y} ${z} air destroy`);
      if (axeSlot !== -1) damageToolInSlot(entity, container, axeSlot);
      addSkillXp(entity, "woodcutting", 2);
      addExhaustion(entity, 0.25);
      entity.setDynamicProperty("ai_work_cd", getWorkCooldown(entity, "woodcutting", "miner"));
    }
  } else if (mode === "farm") {
    const crop = scanBlocks(entity.dimension, entity.location, 6, -1, 2, 6, (b) => {
      const info = CROP_REPLANT[b.typeId];
      if (!info) return false;
      const growth = b.permutation.getState("growth");
      return growth === info.maxAge;
    });

    if (crop) {
      const cropId = crop.typeId;
      const info = CROP_REPLANT[cropId];
      const { x, y, z } = crop.location;
      swingArm(entity);
      entity.dimension.runCommand(`setblock ${x} ${y} ${z} air destroy`);

      // Replant if AI has seeds in its own inventory
      for (let i = 0; i < container.size; i++) {
        const it = container.getItem(i);
        if (it && it.typeId === info.seed) {
          if (it.amount > 1) {
            it.amount -= 1;
            container.setItem(i, it);
          } else {
            container.setItem(i, undefined);
          }
          try {
            crop.setType(cropId);
          } catch { /* ignore */ }
          break;
        }
      }

      addSkillXp(entity, "farming", 2);
      addExhaustion(entity, 0.15);
      entity.setDynamicProperty("ai_work_cd", getWorkCooldown(entity, "farming", "farmer"));
    }
  }
}
