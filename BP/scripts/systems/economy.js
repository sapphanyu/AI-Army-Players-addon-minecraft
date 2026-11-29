import { EntityComponentTypes, ItemStack, world } from "@minecraft/server";
import { AXE_TIERS, FOOD_STATS, LOG_BLOCKS, PICKAXE_TIERS, WEAPON_PRIORITY } from "../config.js";

const PLANKS_SET = new Set([
  "minecraft:oak_planks", "minecraft:birch_planks", "minecraft:spruce_planks",
  "minecraft:jungle_planks", "minecraft:acacia_planks", "minecraft:dark_oak_planks",
  "minecraft:mangrove_planks", "minecraft:cherry_planks"
]);

const KEEP_TOOLS = new Set([...PICKAXE_TIERS, ...AXE_TIERS, ...WEAPON_PRIORITY]);

function countMatching(container, predicate) {
  let total = 0;
  for (let i = 0; i < container.size; i++) {
    const item = container.getItem(i);
    if (item && predicate(item)) total += item.amount;
  }
  return total;
}

function consumeMatching(container, predicate, amountNeeded) {
  let remaining = amountNeeded;
  for (let i = 0; i < container.size && remaining > 0; i++) {
    const item = container.getItem(i);
    if (!item || !predicate(item)) continue;
    if (item.amount > remaining) {
      item.amount -= remaining;
      container.setItem(i, item);
      remaining = 0;
    } else {
      remaining -= item.amount;
      container.setItem(i, undefined);
    }
  }
  return remaining === 0;
}

/**
 * Damage a tool in the companion's inventory by 1 durability. Breaks it when depleted.
 */
export function damageToolInSlot(entity, container, slotIndex) {
  const item = container.getItem(slotIndex);
  if (!item) return;
  const dur = item.getComponent("minecraft:durability");
  if (!dur) return;

  if (dur.damage + 1 >= dur.maxDurability) {
    container.setItem(slotIndex, undefined);
    try {
      entity.dimension.playSound("random.break", entity.location);
    } catch { /* ignore */ }
  } else {
    dur.damage += 1;
    container.setItem(slotIndex, item);
  }
}

/**
 * Zero-Cheat Self-Crafting using only real items inside the companion's inventory.
 * Returns array of crafted item IDs.
 */
export function trySelfCraft(entity, mode = "follow") {
  const invComp = entity.getComponent(EntityComponentTypes.Inventory);
  if (!invComp || !invComp.container) return [];
  const c = invComp.container;
  const crafted = [];

  // 1. Craft bread from wheat if low on food
  const foodCount = countMatching(c, (it) => Boolean(FOOD_STATS[it.typeId]));
  if (foodCount < 4 && countMatching(c, (it) => it.typeId === "minecraft:wheat") >= 3) {
    if (consumeMatching(c, (it) => it.typeId === "minecraft:wheat", 3)) {
      c.addItem(new ItemStack("minecraft:bread", 1));
      crafted.push("minecraft:bread");
    }
  }

  // 2. Ensure planks & sticks if AI needs a tool
  const hasPick = countMatching(c, (it) => PICKAXE_TIERS.includes(it.typeId)) > 0;
  const hasAxe = countMatching(c, (it) => AXE_TIERS.includes(it.typeId)) > 0;
  const hasSword = Boolean(entity.getDynamicProperty("ai_equip_Mainhand")) ||
    countMatching(c, (it) => WEAPON_PRIORITY.includes(it.typeId)) > 0;

  const needsPick = mode === "mine" && !hasPick;
  const needsAxe = mode === "chop" && !hasAxe;
  const needsSword = !hasSword;

  if (needsPick || needsAxe || needsSword) {
    let planks = countMatching(c, (it) => PLANKS_SET.has(it.typeId));
    if (planks < 5 && countMatching(c, (it) => LOG_BLOCKS.has(it.typeId)) >= 1) {
      if (consumeMatching(c, (it) => LOG_BLOCKS.has(it.typeId), 1)) {
        c.addItem(new ItemStack("minecraft:oak_planks", 4));
        planks += 4;
      }
    }
    let sticks = countMatching(c, (it) => it.typeId === "minecraft:stick");
    if (sticks < 2 && planks >= 2) {
      if (consumeMatching(c, (it) => PLANKS_SET.has(it.typeId), 2)) {
        c.addItem(new ItemStack("minecraft:stick", 4));
        sticks += 4;
        planks -= 2;
      }
    }

    const cobble = countMatching(c, (it) => it.typeId === "minecraft:cobblestone");
    const tryCraftTool = (stoneId, woodId, costMat) => {
      if (sticks < 2) return false;
      if (cobble >= costMat) {
        consumeMatching(c, (it) => it.typeId === "minecraft:cobblestone", costMat);
        consumeMatching(c, (it) => it.typeId === "minecraft:stick", 2);
        c.addItem(new ItemStack(stoneId, 1));
        crafted.push(stoneId);
        return true;
      } else if (planks >= costMat) {
        consumeMatching(c, (it) => PLANKS_SET.has(it.typeId), costMat);
        consumeMatching(c, (it) => it.typeId === "minecraft:stick", 2);
        c.addItem(new ItemStack(woodId, 1));
        crafted.push(woodId);
        return true;
      }
      return false;
    };

    if (needsPick) tryCraftTool("minecraft:stone_pickaxe", "minecraft:wooden_pickaxe", 3);
    else if (needsAxe) tryCraftTool("minecraft:stone_axe", "minecraft:wooden_axe", 3);
    else if (needsSword) tryCraftTool("minecraft:stone_sword", "minecraft:wooden_sword", 2);
  }

  // 3. Craft torches if coal + stick available and no torches
  if (
    countMatching(c, (it) => it.typeId === "minecraft:torch") === 0 &&
    countMatching(c, (it) => it.typeId === "minecraft:coal") >= 1 &&
    countMatching(c, (it) => it.typeId === "minecraft:stick") >= 1
  ) {
    consumeMatching(c, (it) => it.typeId === "minecraft:coal", 1);
    consumeMatching(c, (it) => it.typeId === "minecraft:stick", 1);
    c.addItem(new ItemStack("minecraft:torch", 4));
    crafted.push("minecraft:torch");
  }

  return crafted;
}

export function setTeamChestForOwner(ownerId, block) {
  world.setDynamicProperty(
    `ai_army:team_chest_${ownerId}`,
    JSON.stringify({ x: block.location.x, y: block.location.y, z: block.location.z, dimId: block.dimension.id })
  );
}

export function getTeamChestForOwner(ownerId) {
  const raw = world.getDynamicProperty(`ai_army:team_chest_${ownerId}`);
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/**
 * Deposit gathered/excess items to Team Chest if within 10 blocks, keeping food and tools.
 */
export function syncWithTeamChest(entity, forceDeposit = false) {
  const ownerId = entity.getDynamicProperty("ai_owner");
  if (!ownerId) return 0;
  const chestInfo = getTeamChestForOwner(ownerId);
  if (!chestInfo || chestInfo.dimId !== entity.dimension.id) return 0;

  const dx = entity.location.x - chestInfo.x;
  const dy = entity.location.y - chestInfo.y;
  const dz = entity.location.z - chestInfo.z;
  if (dx * dx + dy * dy + dz * dz > 100) return 0; // within 10 blocks

  let block;
  try {
    block = entity.dimension.getBlock({ x: chestInfo.x, y: chestInfo.y, z: chestInfo.z });
  } catch {
    return 0;
  }
  if (!block) return 0;
  const chestInv = block.getComponent("minecraft:inventory")?.container;
  const aiInv = entity.getComponent(EntityComponentTypes.Inventory)?.container;
  if (!chestInv || !aiInv) return 0;

  let usedSlots = 0;
  for (let i = 0; i < aiInv.size; i++) {
    if (aiInv.getItem(i)) usedSlots++;
  }

  let moved = 0;
  if (forceDeposit || usedSlots >= 22) {
    let foodKept = 0;
    for (let i = 0; i < aiInv.size; i++) {
      const item = aiInv.getItem(i);
      if (!item) continue;
      if (KEEP_TOOLS.has(item.typeId)) continue;
      if (FOOD_STATS[item.typeId] && foodKept < 8) {
        foodKept += item.amount;
        continue;
      }
      const leftover = chestInv.addItem(item);
      if (!leftover) {
        aiInv.setItem(i, undefined);
        moved += item.amount;
      } else if (leftover.amount !== item.amount) {
        aiInv.setItem(i, leftover);
        moved += item.amount - leftover.amount;
      }
    }
  }

  // Restock safe food if AI has none
  if (countMatching(aiInv, (it) => Boolean(FOOD_STATS[it.typeId])) === 0) {
    for (let i = 0; i < chestInv.size; i++) {
      const cItem = chestInv.getItem(i);
      if (!cItem || !FOOD_STATS[cItem.typeId]) continue;
      const takeAmt = Math.min(4, cItem.amount);
      const giveStack = cItem.clone();
      giveStack.amount = takeAmt;
      const leftover = aiInv.addItem(giveStack);
      if (!leftover) {
        if (cItem.amount > takeAmt) {
          cItem.amount -= takeAmt;
          chestInv.setItem(i, cItem);
        } else {
          chestInv.setItem(i, undefined);
        }
        break;
      }
    }
  }

  return moved;
}
