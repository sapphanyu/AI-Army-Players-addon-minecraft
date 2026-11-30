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
import { consumeArcherShot, damageEquippedSlot, dropAllEquippedGear, getSharpnessBonus } from "./systems/gear.js";
import { tickCombat, tryShieldBlock, tryTotemSave } from "./systems/combat.js";
import { captureFollowCompanions, tickTravel, warpCompanionToOwner } from "./systems/travel.js";
import { adjustFriendship, speak } from "./systems/social.js";
import { countPartySize, ensureCompanionId, removeFromRoster, syncCompanionRoster } from "./systems/registry.js";
import { openCompanionMenu } from "./ui/companion_menu.js";

function setupRecruitedCompanion(entity, owner) {
  const randomName = DEFAULT_NAMES[Math.floor(Math.random() * DEFAULT_NAMES.length)];
  const randomPers = PERSONALITIES[Math.floor(Math.random() * PERSONALITIES.length)];
  const randomSkin = Math.floor(Math.random() * SKIN_COUNT);

  entity.nameTag = entity.nameTag || randomName;
  ensureCompanionId(entity);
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

  syncCompanionRoster(entity);
  speak(entity, "recruit", true);
}

// 1. Interact with Companion (Normal = Menu, Sneak = Native 27-slot Inventory)
world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
  const { player, target, itemStack } = ev;
  if (target.typeId !== "ai_army:companion") return;

  const ownerId = target.getDynamicProperty("ai_owner");

  // Wild recruitment with safe food or Emerald
  if (!ownerId) {
    ev.cancel = true;
    system.run(() => {
      if (!itemStack || !RECRUIT_ITEMS.has(itemStack.typeId)) {
        player.sendMessage("§e[AI พเนจร]§r มอบอาหารปลอดภัย (ขนมปัง/เนื้อสุก/แอปเปิล ฯลฯ) หรือ Emerald เพื่อชวนเข้า Party!");
        return;
      }
      if (countPartySize(player.id) >= MAX_PARTY_SIZE) {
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
    system.run(() => player.sendMessage("§cCompanion คนนี้มีเจ้าของแล้ว!"));
    return;
  }

  // Sneak + Interact -> brief Interaction Lock (6s) + open native 27-slot inventory
  if (player.isSneaking) {
    system.run(() => {
      try {
        target.setDynamicProperty("ai_locked", true);
        target.setDynamicProperty("ai_lock_until", Date.now() + 6000);
        target.triggerEvent("ai_army:lock_movement");
      } catch { /* ignore */ }
    });
    return;
  }

  // Normal Interact -> open simulated dialogue & status UI
  ev.cancel = true;
  openCompanionMenu(player, target);
});

// 2. Item Use: Companion Horn (Zero-Cheat summon: empty-handed!)
world.afterEvents.itemUse.subscribe((ev) => {
  const { source: player, itemStack } = ev;
  if (!itemStack || itemStack.typeId !== "ai_army:companion_horn") return;

  if (countPartySize(player.id) >= MAX_PARTY_SIZE) {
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

  // Consume 1 Companion Horn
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

// 3. Combat Hooks: Durability, Sharpness Bonus & Friendly Fire
world.afterEvents.entityHurt.subscribe((ev) => {
  const victim = ev.hurtEntity;
  const attacker = ev.damageSource?.damagingEntity;

  // Companion attacking a mob
  if (attacker && attacker.typeId === "ai_army:companion" && attacker.getDynamicProperty("ai_owner")) {
    damageEquippedSlot(attacker, "Mainhand", 1);
    const sharpBonus = getSharpnessBonus(attacker);
    if (sharpBonus > 0 && victim && victim.isValid()) {
      try {
        victim.applyDamage(sharpBonus);
      } catch { /* ignore */ }
    }
    if (Math.random() < 0.25) {
      adjustFriendship(attacker, 1);
    }
  }

  // Companion taking damage
  if (victim && victim.typeId === "ai_army:companion" && victim.getDynamicProperty("ai_owner")) {
    const ownerId = victim.getDynamicProperty("ai_owner");
    if (attacker && attacker.id === ownerId) {
      adjustFriendship(victim, -5);
      speak(victim, "ownerHit", true);
    } else {
      const cause = ev.damageSource?.cause;
      const blocked = tryShieldBlock(victim, attacker, ev.damage, cause);
      if (!blocked && cause !== "starve" && cause !== "drowning" && cause !== "fall") {
        damageEquippedSlot(victim, "Head", 1);
        damageEquippedSlot(victim, "Chest", 1);
        damageEquippedSlot(victim, "Legs", 1);
        damageEquippedSlot(victim, "Feet", 1);
      }
      tryTotemSave(victim);
    }
  }
});

// 3b. Zero-Cheat Archer Arrow Consumption (deduplicated per projectile ID)
const consumedProjectiles = new Set();
function onArcherArrowHit(ev) {
  const shooter = ev.source;
  const proj = ev.projectile;
  if (!shooter || shooter.typeId !== "ai_army:companion") return;
  if (!proj || proj.typeId !== "minecraft:arrow") return;
  if (consumedProjectiles.has(proj.id)) return;
  consumedProjectiles.add(proj.id);
  if (consumedProjectiles.size > 120) consumedProjectiles.clear();
  consumeArcherShot(shooter);
}
world.afterEvents.projectileHitEntity.subscribe(onArcherArrowHit);
world.afterEvents.projectileHitBlock.subscribe(onArcherArrowHit);

// 3c. Cross-Dimension Travel: capture Follow companions immediately (before fromDim unloads!)
// then warp safely to Owner's live dimension/spot (retries briefly while Owner stands in portal).
world.afterEvents.playerDimensionChange.subscribe((ev) => {
  const { player, fromDimension } = ev;
  const captured = captureFollowCompanions(player, fromDimension);
  if (captured.length === 0) return;

  let attempts = 0;
  const tryWarp = () => {
    attempts++;
    const liveOwner = world.getAllPlayers().find((p) => p.id === player.id);
    if (!liveOwner) return;

    const remaining = [];
    for (let i = 0; i < captured.length; i++) {
      const comp = captured[i];
      if (!comp || !comp.isValid()) continue;
      if (comp.dimension.id === liveOwner.dimension.id) continue;
      if (!warpCompanionToOwner(comp, liveOwner, i)) {
        remaining.push(comp);
      }
    }

    if (remaining.length > 0 && attempts < 12) {
      captured.length = 0;
      captured.push(...remaining);
      system.runTimeout(tryWarp, 15);
    }
  };

  system.runTimeout(tryWarp, 2);
});

// 4. Permadeath: Drop 100% reconstructed Gear Snapshots & remove from Roster
world.afterEvents.entityDie.subscribe((ev) => {
  const dead = ev.deadEntity;
  if (dead.typeId !== "ai_army:companion") return;

  dropAllEquippedGear(dead);

  const ownerId = dead.getDynamicProperty("ai_owner");
  const aiId = dead.getDynamicProperty("ai_id");
  if (ownerId) {
    removeFromRoster(ownerId, aiId);
    const owner = world.getAllPlayers().find((p) => p.id === ownerId);
    if (owner) {
      const lang = dead.getDynamicProperty("ai_lang") ?? "th";
      owner.sendMessage(
        lang === "th"
          ? `§c[${dead.nameTag || "AI"}] เสียชีวิตแล้ว! (ของและอุปกรณ์ทั้งหมดตกอยู่ที่จุดตาย)`
          : `§c[${dead.nameTag || "AI"}] has died! (All inventory and equipped gear dropped.)`
      );
    }
  }
});

// 5. Main 10-tick (0.5s) Simulation Loop
let tickCounter = 0;
system.runInterval(() => {
  tickCounter++;
  const shouldSyncRoster = tickCounter % 4 === 0; // every 2 seconds

  for (const dimId of ["overworld", "nether", "the_end"]) {
    try {
      const entities = world.getDimension(dimId).getEntities({ type: "ai_army:companion" });
      for (const entity of entities) {
        if (!entity.getDynamicProperty("ai_owner")) continue;
        tickSurvival(entity);
        tickCombat(entity);
        tickTravel(entity);
        if (shouldSyncRoster) {
          syncCompanionRoster(entity);
        }
        if (Math.random() < 0.008) {
          speak(entity, "idle");
        }
      }
    } catch { /* ignore unloaded dimension */ }
  }
}, TICK_INTERVAL);
