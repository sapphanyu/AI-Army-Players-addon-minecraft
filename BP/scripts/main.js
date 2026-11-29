import { world, system, EntityComponentTypes } from "@minecraft/server";
import {
  DEFAULT_NAMES,
  MAX_PARTY_SIZE,
  PERSONALITIES,
  RECRUIT_ITEMS,
  SKIN_COUNT,
  TICK_INTERVAL
} from "./config.js";
import { initSurvivalStats, tickSurvival } from "./systems/survival.js";
import { addFriendship, speak, tryAiBanter } from "./systems/social.js";
import { instantReviveForOwner, queueCompanionRespawn, tickRespawnQueue } from "./systems/respawn.js";
import { openCompanionMenu } from "./ui/companion_menu.js";

function countOwnedCompanions(ownerId) {
  let count = 0;
  for (const dimId of ["overworld", "nether", "the_end"]) {
    try {
      const entities = world.getDimension(dimId).getEntities({ type: "ai_army:companion" });
      for (const e of entities) {
        if (e.getDynamicProperty("ai_owner") === ownerId) count++;
      }
    } catch { /* dimension may not be loaded */ }
  }
  return count;
}

function setupRecruitedCompanion(entity, owner) {
  const randomName = DEFAULT_NAMES[Math.floor(Math.random() * DEFAULT_NAMES.length)];
  const randomPers = PERSONALITIES[Math.floor(Math.random() * PERSONALITIES.length)];
  const randomSkin = Math.floor(Math.random() * SKIN_COUNT);

  entity.nameTag = entity.nameTag || randomName;
  entity.setDynamicProperty("ai_owner", owner.id);
  entity.setDynamicProperty("ai_personality", randomPers);
  entity.setDynamicProperty("ai_role", "vanguard");
  entity.setDynamicProperty("ai_variant", randomSkin);
  entity.setDynamicProperty("ai_mode", "follow");
  entity.setDynamicProperty("ai_friendship", 15);
  entity.setDynamicProperty("ai_lang", "th");

  initSurvivalStats(entity);
  entity.triggerEvent("ai_army:recruit");
  entity.triggerEvent(`ai_army:set_variant_${randomSkin}`);

  const tameable = entity.getComponent("minecraft:tameable");
  if (tameable) {
    tameable.tame(owner);
  }

  speak(entity, "recruit", true);
}

// 1. Interact with Companion (Normal = Menu, Sneak = Native Inventory)
world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
  const { player, target, itemStack } = ev;
  if (target.typeId !== "ai_army:companion") return;

  const ownerId = target.getDynamicProperty("ai_owner");

  // Wild recruitment
  if (!ownerId) {
    ev.cancel = true;
    system.run(() => {
      if (!itemStack || !RECRUIT_ITEMS.has(itemStack.typeId)) {
        player.sendMessage("§e[AI พเนจร]§r มอบอาหาร (ขนมปัง/เนื้อ/แอปเปิล) หรือ Emerald เพื่อชวนเข้าปาร์ตี้!");
        return;
      }
      if (countOwnedCompanions(player.id) >= MAX_PARTY_SIZE) {
        player.sendMessage(`§cปาร์ตี้เต็มแล้ว! (สูงสุด ${MAX_PARTY_SIZE} คน)`);
        return;
      }
      // Consume 1 recruit item from player hand
      const inv = player.getComponent(EntityComponentTypes.Inventory)?.container;
      const slot = player.selectedSlotIndex;
      if (inv) {
        const held = inv.getItem(slot);
        if (held && held.amount > 1) {
          held.amount -= 1;
          inv.setItem(slot, held);
        } else if (held) {
          inv.setItem(slot, undefined);
        }
      }
      setupRecruitedCompanion(target, player);
    });
    return;
  }

  if (ownerId !== player.id) {
    ev.cancel = true;
    system.run(() => player.sendMessage("§cAI คนนี้มีเจ้าของแล้ว!"));
    return;
  }

  // Sneak + Interact -> allow native inventory screen to open
  if (player.isSneaking) {
    return;
  }

  // Normal Interact -> open simulated dialogue & command UI
  ev.cancel = true;
  openCompanionMenu(player, target);
});

// 2. Item Use: Companion Horn (summon) & Revive Charm (instant revive)
world.afterEvents.itemUse.subscribe((ev) => {
  const { source: player, itemStack } = ev;
  if (!itemStack) return;

  if (itemStack.typeId === "ai_army:companion_horn") {
    if (countOwnedCompanions(player.id) >= MAX_PARTY_SIZE) {
      player.sendMessage(`§cปาร์ตี้เต็มแล้ว! (สูงสุด ${MAX_PARTY_SIZE} คน)`);
      return;
    }
    const loc = {
      x: player.location.x + 1.5,
      y: player.location.y,
      z: player.location.z + 1.5
    };
    const companion = player.dimension.spawnEntity("ai_army:companion", loc);
    setupRecruitedCompanion(companion, player);

    // Consume horn (or keep as reusable? Zero-cheat: horn is consumed on summon)
    const inv = player.getComponent(EntityComponentTypes.Inventory)?.container;
    if (inv) {
      const held = inv.getItem(player.selectedSlotIndex);
      if (held && held.amount > 1) {
        held.amount -= 1;
        inv.setItem(player.selectedSlotIndex, held);
      } else if (held) {
        inv.setItem(player.selectedSlotIndex, undefined);
      }
    }
  } else if (itemStack.typeId === "ai_army:revive_charm") {
    if (instantReviveForOwner(player)) {
      const inv = player.getComponent(EntityComponentTypes.Inventory)?.container;
      if (inv) {
        const held = inv.getItem(player.selectedSlotIndex);
        if (held && held.amount > 1) {
          held.amount -= 1;
          inv.setItem(player.selectedSlotIndex, held);
        } else if (held) {
          inv.setItem(player.selectedSlotIndex, undefined);
        }
      }
    } else {
      player.sendMessage("§7ไม่มี AI ที่กำลังรอฟื้นคืนชีพอยู่ในขณะนี้");
    }
  }
});

// 3. Death -> Queue for 30s Respawn
world.afterEvents.entityDie.subscribe((ev) => {
  if (ev.deadEntity.typeId === "ai_army:companion") {
    queueCompanionRespawn(ev.deadEntity);
  }
});

// 4. Friendship boost when fighting alongside owner
world.afterEvents.entityHurt.subscribe((ev) => {
  const attacker = ev.damageSource?.damagingEntity;
  if (attacker && attacker.typeId === "ai_army:companion" && attacker.getDynamicProperty("ai_owner")) {
    if (Math.random() < 0.25) {
      addFriendship(attacker, 1);
    }
  }
});

// 5. Main 10-tick (0.5s) Simulation Loop
system.runInterval(() => {
  tickRespawnQueue(TICK_INTERVAL);

  const recruitedList = [];
  for (const dimId of ["overworld", "nether", "the_end"]) {
    try {
      const entities = world.getDimension(dimId).getEntities({ type: "ai_army:companion" });
      for (const entity of entities) {
        if (!entity.getDynamicProperty("ai_owner")) continue;
        tickSurvival(entity);
        recruitedList.push(entity);

        if (Math.random() < 0.008) {
          speak(entity, "idle");
        }
      }
    } catch { /* ignore unloaded dimension */ }
  }

  tryAiBanter(recruitedList);
}, TICK_INTERVAL);
