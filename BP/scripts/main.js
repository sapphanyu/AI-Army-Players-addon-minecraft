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
import { damageEquippedDurability, dropAllEquippedGear, getSharpnessBonus } from "./systems/gear.js";
import { addFriendship, speak } from "./systems/social.js";
import { countPartyMembers, ensureCompanionId, removeRosterEntry, syncRosterEntry } from "./systems/registry.js";
import { lockForInteraction, openCompanionMenu } from "./ui/companion_menu.js";

function setupRecruitedCompanion(entity, owner) {
  const randomName = DEFAULT_NAMES[Math.floor(Math.random() * DEFAULT_NAMES.length)];
  const randomPers = PERSONALITIES[Math.floor(Math.random() * PERSONALITIES.length)];
  const randomSkin = Math.floor(Math.random() * SKIN_COUNT);

  ensureCompanionId(entity);
  entity.nameTag = entity.nameTag || randomName;
  entity.setDynamicProperty("ai_owner", owner.id);
  entity.setDynamicProperty("ai_personality", randomPers);
  entity.setDynamicProperty("ai_role", "vanguard");
  entity.setDynamicProperty("ai_variant", randomSkin);
  entity.setDynamicProperty("ai_mode", "follow");
  entity.setDynamicProperty("ai_friendship", 15);
  entity.setDynamicProperty("ai_mood", "neutral");
  entity.setDynamicProperty("ai_lang", "th");
  entity.setDynamicProperty("ai_chat_enabled", true);

  initSurvivalStats(entity);
  entity.triggerEvent("ai_army:recruit");
  entity.triggerEvent(`ai_army:set_variant_${randomSkin}`);

  const tameable = entity.getComponent("minecraft:tameable");
  if (tameable) {
    tameable.tame(owner);
  }

  syncRosterEntry(entity);
  speak(entity, "recruit", true);
}

// 1. Interact with Companion (Normal = Menu, Sneak = Native 27-slot Inventory)
world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
  const { player, target, itemStack } = ev;
  if (target.typeId !== "ai_army:companion") return;

  const ownerId = target.getDynamicProperty("ai_owner");

  // Wild Companion Recruitment
  if (!ownerId) {
    ev.cancel = true;
    system.run(() => {
      if (!itemStack || !RECRUIT_ITEMS.has(itemStack.typeId)) {
        player.sendMessage("§e[Wild Companion]§r มอบอาหารปลอดภัย (ขนมปัง/เนื้อสุก/ผลไม้) หรือ Emerald เพื่อชวนเข้าทีม!");
        return;
      }
      if (countPartyMembers(player.id) >= MAX_PARTY_SIZE) {
        player.sendMessage(`§cปาร์ตี้เต็มแล้ว! (สูงสุด ${MAX_PARTY_SIZE} คน)`);
        return;
      }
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
    system.run(() => player.sendMessage("§cCompanion คนนี้มี Owner แล้ว!"));
    return;
  }

  // Sneak + Interact -> temporarily lock movement and let native 27-slot inventory open
  if (player.isSneaking) {
    system.run(() => lockForInteraction(target, 10000));
    return;
  }

  // Normal Interact -> open simulated dialogue & status UI
  ev.cancel = true;
  openCompanionMenu(player, target);
});

// 2. Item Use: Companion Horn (Zero-Cheat summon)
world.afterEvents.itemUse.subscribe((ev) => {
  const { source: player, itemStack } = ev;
  if (!itemStack || itemStack.typeId !== "ai_army:companion_horn") return;

  if (countPartyMembers(player.id) >= MAX_PARTY_SIZE) {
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
});

// 3. Entity Hurt -> Weapon durability + Sharpness bonus, Armor durability, Friendly Fire feedback
world.afterEvents.entityHurt.subscribe((ev) => {
  const { hurtEntity, damageSource } = ev;
  const attacker = damageSource?.damagingEntity;

  // Companion deals damage
  if (attacker && attacker.typeId === "ai_army:companion" && attacker.getDynamicProperty("ai_owner")) {
    damageEquippedDurability(attacker, "Mainhand", 1, false);
    const bonus = getSharpnessBonus(attacker);
    if (bonus > 0 && hurtEntity.isValid()) {
      try {
        hurtEntity.applyDamage(bonus);
      } catch { /* ignore */ }
    }
    if (Math.random() < 0.25) {
      addFriendship(attacker, 1);
    }
  }

  // Companion takes damage
  if (hurtEntity.typeId === "ai_army:companion" && hurtEntity.getDynamicProperty("ai_owner")) {
    for (const armorSlot of ["Head", "Chest", "Legs", "Feet"]) {
      damageEquippedDurability(hurtEntity, armorSlot, 1, true);
    }
    if (attacker && attacker.typeId === "minecraft:player" && attacker.id === hurtEntity.getDynamicProperty("ai_owner")) {
      addFriendship(hurtEntity, -5);
      speak(hurtEntity, "hurtByOwner", true);
    }
  }
});

// 4. Permadeath -> Drop 100% reconstructed Gear Snapshots & remove from Party Roster
world.afterEvents.entityDie.subscribe((ev) => {
  const dead = ev.deadEntity;
  if (dead.typeId !== "ai_army:companion") return;

  dropAllEquippedGear(dead);

  const ownerId = dead.getDynamicProperty("ai_owner");
  const aiId = dead.getDynamicProperty("ai_id");
  removeRosterEntry(ownerId, aiId);

  if (!ownerId) return;
  const owner = world.getAllPlayers().find((p) => p.id === ownerId);
  if (owner) {
    const lang = dead.getDynamicProperty("ai_lang") ?? "th";
    owner.sendMessage(
      lang === "th"
        ? `§c[${dead.nameTag || "AI"}] เสียชีวิตถาวรแล้ว! (ดรอปของทั้งหมดในตัวลงพื้น)`
        : `§c[${dead.nameTag || "AI"}] has died permanently! (All items dropped)`
    );
  }
});

// 5. Main 10-tick (0.5s) Simulation Loop
system.runInterval(() => {
  for (const dimId of ["overworld", "nether", "the_end"]) {
    try {
      const entities = world.getDimension(dimId).getEntities({ type: "ai_army:companion" });
      for (const entity of entities) {
        if (!entity.getDynamicProperty("ai_owner")) continue;
        tickSurvival(entity);
        syncRosterEntry(entity);

        if (Math.random() < 0.008) {
          speak(entity, "idle");
        }
      }
    } catch { /* ignore unloaded dimension */ }
  }
}, TICK_INTERVAL);
