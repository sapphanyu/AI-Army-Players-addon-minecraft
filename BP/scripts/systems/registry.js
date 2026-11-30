import { EntityComponentTypes, world } from "@minecraft/server";

function rosterKey(ownerId) {
  return `ai_army:roster_${ownerId}`;
}

export function getRoster(ownerId) {
  try {
    const raw = world.getDynamicProperty(rosterKey(ownerId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveRoster(ownerId, list) {
  try {
    world.setDynamicProperty(rosterKey(ownerId), JSON.stringify(list));
  } catch { /* ignore property limit */ }
}

/**
 * Generate a simple unique companion ID stored on the entity.
 */
export function ensureCompanionId(entity) {
  let id = entity.getDynamicProperty("ai_id");
  if (!id) {
    id = `${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`;
    entity.setDynamicProperty("ai_id", id);
  }
  return id;
}

/**
 * Upsert companion snapshot into Owner's World-level Party Roster Registry.
 */
export function syncCompanionRoster(entity) {
  const ownerId = entity.getDynamicProperty("ai_owner");
  if (!ownerId) return;

  const aiId = ensureCompanionId(entity);
  const hp = Math.round(entity.getComponent(EntityComponentTypes.Health)?.currentValue ?? 20);
  const hunger = Math.round(entity.getDynamicProperty("ai_hunger") ?? 20);
  const record = {
    aiId,
    name: entity.nameTag || "AI",
    role: entity.getDynamicProperty("ai_role") ?? "vanguard",
    mode: entity.getDynamicProperty("ai_mode") ?? "follow",
    hp,
    hunger,
    dimId: entity.dimension.id,
    lastLoc: {
      x: Math.round(entity.location.x),
      y: Math.round(entity.location.y),
      z: Math.round(entity.location.z)
    }
  };

  const list = getRoster(ownerId);
  const idx = list.findIndex((r) => r.aiId === aiId);
  if (idx >= 0) {
    list[idx] = record;
  } else {
    list.push(record);
  }
  saveRoster(ownerId, list);
}

/**
 * Remove a dead companion permanently from Owner's Party Roster.
 */
export function removeFromRoster(ownerId, aiId) {
  if (!ownerId || !aiId) return;
  const list = getRoster(ownerId).filter((r) => r.aiId !== aiId);
  saveRoster(ownerId, list);
}

export function countPartySize(ownerId) {
  return getRoster(ownerId).length;
}
