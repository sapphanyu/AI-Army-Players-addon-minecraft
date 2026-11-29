import { world } from "@minecraft/server";
import { RESPAWN_COOLDOWN_TICKS } from "../config.js";
import { speak } from "./social.js";

const QUEUE_KEY = "ai_army:respawn_queue";

function loadQueue() {
  try {
    const raw = world.getDynamicProperty(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveQueue(queue) {
  world.setDynamicProperty(QUEUE_KEY, JSON.stringify(queue));
}

/**
 * Queue a dead recruited companion for respawn after 30s (or instant revive).
 */
export function queueCompanionRespawn(entity) {
  const ownerId = entity.getDynamicProperty("ai_owner");
  if (!ownerId) return; // wild AI does not respawn

  const queue = loadQueue();
  queue.push({
    ownerId,
    name: entity.nameTag || "AI",
    personality: entity.getDynamicProperty("ai_personality") ?? "cheerful",
    role: entity.getDynamicProperty("ai_role") ?? "vanguard",
    variant: entity.getDynamicProperty("ai_variant") ?? 0,
    friendship: entity.getDynamicProperty("ai_friendship") ?? 10,
    lang: entity.getDynamicProperty("ai_lang") ?? "th",
    dimensionId: entity.dimension.id,
    location: {
      x: entity.location.x,
      y: entity.location.y,
      z: entity.location.z
    },
    ticksRemaining: RESPAWN_COOLDOWN_TICKS
  });
  saveQueue(queue);

  const owner = world.getAllPlayers().find((p) => p.id === ownerId);
  if (owner) {
    const lang = entity.getDynamicProperty("ai_lang") ?? "th";
    const msg =
      lang === "th"
        ? `§c[${entity.nameTag || "AI"}] เสียชีวิตแล้ว! จะฟื้นคืนชีพใน 30 วินาที (หรือใช้ Revive Charm เพื่อชุบทันที)`
        : `§c[${entity.nameTag || "AI"}] has died! Respawning in 30s (or use a Revive Charm).`;
    owner.sendMessage(msg);
  }
}

function spawnFromRecord(record) {
  const owner = world.getAllPlayers().find((p) => p.id === record.ownerId);
  const dim = owner ? owner.dimension : world.getDimension(record.dimensionId);
  const spawnLoc = owner
    ? { x: owner.location.x + 1.5, y: owner.location.y, z: owner.location.z + 1.5 }
    : record.location;

  const entity = dim.spawnEntity("ai_army:companion", spawnLoc);
  entity.nameTag = record.name;
  entity.setDynamicProperty("ai_owner", record.ownerId);
  entity.setDynamicProperty("ai_personality", record.personality);
  entity.setDynamicProperty("ai_role", record.role);
  entity.setDynamicProperty("ai_variant", record.variant);
  entity.setDynamicProperty("ai_friendship", record.friendship);
  entity.setDynamicProperty("ai_lang", record.lang);
  entity.setDynamicProperty("ai_mode", "follow");
  entity.setDynamicProperty("ai_hunger", 20);
  entity.setDynamicProperty("ai_saturation", 5);

  entity.triggerEvent("ai_army:recruit");
  entity.triggerEvent(`ai_army:set_variant_${record.variant}`);

  if (owner) {
    const tameable = entity.getComponent("minecraft:tameable");
    if (tameable) {
      tameable.tame(owner);
    }
  }

  speak(entity, "respawn", true);
}

/**
 * Tick respawn timers every 10 ticks.
 */
export function tickRespawnQueue(tickStep = 10) {
  const queue = loadQueue();
  if (queue.length === 0) return;

  const remaining = [];
  for (const rec of queue) {
    rec.ticksRemaining -= tickStep;
    if (rec.ticksRemaining <= 0) {
      try {
        spawnFromRecord(rec);
      } catch {
        remaining.push(rec);
      }
    } else {
      remaining.push(rec);
    }
  }
  saveQueue(remaining);
}

/**
 * Instantly revive one queued companion belonging to `owner`. Returns true if revived.
 */
export function instantReviveForOwner(owner) {
  const queue = loadQueue();
  const idx = queue.findIndex((r) => r.ownerId === owner.id);
  if (idx === -1) return false;

  const [record] = queue.splice(idx, 1);
  saveQueue(queue);
  spawnFromRecord(record);
  return true;
}
