import { world } from "@minecraft/server";
import { syncCompanionRoster } from "./registry.js";
import { speak } from "./social.js";

export function setGuardPost(entity) {
  const post = {
    x: Math.round(entity.location.x),
    y: Math.round(entity.location.y),
    z: Math.round(entity.location.z),
    dimId: entity.dimension.id
  };
  entity.setDynamicProperty("ai_guard_post", JSON.stringify(post));
  return post;
}

export function getGuardPost(entity) {
  const raw = entity.getDynamicProperty("ai_guard_post");
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function tickGuardPost(entity) {
  if (entity.getDynamicProperty("ai_mode") !== "guard") return;
  if (entity.getDynamicProperty("ai_locked")) return;

  const post = getGuardPost(entity);
  if (!post || post.dimId !== entity.dimension.id) return;

  const dx = post.x + 0.5 - entity.location.x;
  const dz = post.z + 0.5 - entity.location.z;
  const distSq = dx * dx + dz * dz;

  if (distSq > 784) {
    // Strayed > 28 blocks: return directly to Guard Post
    try {
      entity.teleport({ x: post.x + 0.5, y: post.y, z: post.z + 0.5 });
    } catch { /* ignore */ }
    return;
  }

  if (distSq > 196) {
    // > 14 blocks away: walk back if no immediate threat within 6 blocks
    try {
      const threats = entity.dimension.getEntities({
        families: ["monster"],
        location: entity.location,
        maxDistance: 6
      });
      if (threats.length > 0) return;

      const len = Math.sqrt(distSq);
      const yaw = (Math.atan2(-dx, dz) * 180) / Math.PI;
      entity.setRotation({ x: 0, y: yaw });
      const vel = entity.getVelocity();
      if (Math.abs(vel.y) < 0.08) {
        entity.applyImpulse({ x: (dx / len) * 0.22, y: 0, z: (dz / len) * 0.22 });
      }
    } catch { /* ignore */ }
  }
}

function tickHazardEscape(entity) {
  let feet;
  try {
    feet = entity.dimension.getBlock({
      x: Math.floor(entity.location.x),
      y: Math.floor(entity.location.y),
      z: Math.floor(entity.location.z)
    });
  } catch {
    return;
  }

  if (!feet) return;
  const id = feet.typeId;
  if (!id.includes("fire") && !id.includes("lava") && id !== "minecraft:magma") return;

  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [ox, oz] of dirs) {
    try {
      const adj = entity.dimension.getBlock({
        x: feet.location.x + ox,
        y: feet.location.y,
        z: feet.location.z + oz
      });
      const below = entity.dimension.getBlock({
        x: feet.location.x + ox,
        y: feet.location.y - 1,
        z: feet.location.z + oz
      });
      if (adj && adj.isAir && below && !below.isAir && !below.isLiquid && !below.typeId.includes("fire")) {
        entity.applyImpulse({ x: ox * 0.35, y: 0.28, z: oz * 0.35 });
        return;
      }
    } catch { /* ignore */ }
  }
}

function tickBoatRiding(entity) {
  if (entity.getDynamicProperty("ai_mode") !== "follow") return;
  if (entity.getDynamicProperty("ai_locked")) return;

  const ownerId = entity.getDynamicProperty("ai_owner");
  if (!ownerId) return;
  const owner = world.getAllPlayers().find((p) => p.id === ownerId);
  if (!owner || owner.dimension.id !== entity.dimension.id) return;

  const dx = owner.location.x - entity.location.x;
  const dz = owner.location.z - entity.location.z;
  if (dx * dx + dz * dz > 576) return; // within 24 blocks

  const ownerRiding = Boolean(owner.getComponent("minecraft:riding"));
  const aiRiding = Boolean(entity.getComponent("minecraft:riding"));

  if (ownerRiding && !aiRiding) {
    try {
      entity.runCommand("ride @s start_riding @e[type=boat,c=1,r=6]");
    } catch {
      try {
        entity.runCommand("ride @s start_riding @e[type=chest_boat,c=1,r=6]");
      } catch { /* no boat nearby */ }
    }
  } else if (!ownerRiding && aiRiding) {
    try {
      entity.runCommand("ride @s stop_riding");
    } catch { /* ignore */ }
  }
}

/**
 * Tick all Phase 2 travel & positioning systems for a companion.
 */
export function tickTravel(entity) {
  tickHazardEscape(entity);
  tickGuardPost(entity);
  tickBoatRiding(entity);
}

/**
 * Cross-Dimension Teleport (Nether / End) for companions in Follow mode when Owner changes dimension.
 */
export function handleOwnerDimensionChange(owner, fromDim, toDim, toLoc) {
  if (!owner || !fromDim || !toDim || fromDim.id === toDim.id) return;

  let companions = [];
  try {
    companions = fromDim.getEntities({ type: "ai_army:companion" });
  } catch {
    return;
  }

  let idx = 0;
  for (const entity of companions) {
    if (entity.getDynamicProperty("ai_owner") !== owner.id) continue;
    if (entity.getDynamicProperty("ai_mode") !== "follow") continue;

    const angle = (idx * Math.PI * 2) / 6;
    const targetLoc = {
      x: toLoc.x + Math.cos(angle) * 2.0,
      y: toLoc.y + 0.5,
      z: toLoc.z + Math.sin(angle) * 2.0
    };
    idx++;

    try {
      entity.teleport(targetLoc, { dimension: toDim });
      syncCompanionRoster(entity);
      speak(entity, "dimTravel", true);
    } catch { /* ignore if teleport blocked */ }
  }
}
