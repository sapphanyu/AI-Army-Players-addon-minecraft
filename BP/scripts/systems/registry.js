import { EntityComponentTypes, world } from "@minecraft/server";

function rosterKey(ownerId) {
  return `ai_army:roster_${ownerId}`;
}

export function getPartyRoster(ownerId) {
  try {
    const raw = world.getDynamicProperty(rosterKey(ownerId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function savePartyRoster(ownerId, list) {
  world.setDynamicProperty(rosterKey(ownerId), JSON.stringify(list));
}

export function ensureCompanionId(entity) {
  let aiId = entity.getDynamicProperty("ai_id");
  if (!aiId) {
    aiId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    entity.setDynamicProperty("ai_id", aiId);
  }
  return aiId;
}

/**
 * Sync companion status & last known location into the World Party Roster.
 */
export function syncRosterEntry(entity) {
  const ownerId = entity.getDynamicProperty("ai_owner");
  if (!ownerId) return;

  const aiId = ensureCompanionId(entity);
  const hp = Math.round(entity.getComponent(EntityComponentTypes.Health)?.currentValue ?? 20);
  const maxHp = Math.round(entity.getComponent(EntityComponentTypes.Health)?.effectiveMax ?? 20);
  const hunger = Math.round(entity.getDynamicProperty("ai_hunger") ?? 20);

  const entry = {
    aiId,
    name: entity.nameTag || "AI",
    role: entity.getDynamicProperty("ai_role") ?? "vanguard",
    mode: entity.getDynamicProperty("ai_mode") ?? "follow",
    hp,
    maxHp,
    hunger,
    dimId: entity.dimension.id,
    loc: {
      x: Math.round(entity.location.x),
      y: Math.round(entity.location.y),
      z: Math.round(entity.location.z)
    }
  };

  const list = getPartyRoster(ownerId);
  const idx = list.findIndex((r) => r.aiId === aiId);
  if (idx >= 0) {
    list[idx] = entry;
  } else {
    list.push(entry);
  }
  savePartyRoster(ownerId, list);
}

export function removeRosterEntry(ownerId, aiId) {
  if (!ownerId || !aiId) return;
  const list = getPartyRoster(ownerId).filter((r) => r.aiId !== aiId);
  savePartyRoster(ownerId, list);
}

export function countPartyMembers(ownerId) {
  return getPartyRoster(ownerId).length;
}
