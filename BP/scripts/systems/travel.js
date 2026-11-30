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

function isPortalBlock(dim, loc) {
  try {
    const b = dim.getBlock({
      x: Math.floor(loc.x),
      y: Math.floor(loc.y),
      z: Math.floor(loc.z)
    });
    return Boolean(b && (b.typeId === "minecraft:portal" || b.typeId === "minecraft:end_portal"));
  } catch {
    return false;
  }
}

/**
 * Find a safe non-portal, non-wall, solid-ground landing spot near `origin`.
 * Falls back to `origin` if surrounded by walls.
 */
export function findSafeLanding(dim, origin, seedIndex = 0) {
  const bx = Math.floor(origin.x);
  const by = Math.floor(origin.y);
  const bz = Math.floor(origin.z);

  const offsets = [
    [2, 0], [-2, 0], [0, 2], [0, -2],
    [2, 2], [-2, 2], [2, -2], [-2, -2],
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [3, 0], [-3, 0], [0, 3], [0, -3]
  ];

  for (let n = 0; n < offsets.length; n++) {
    const [dx, dz] = offsets[(n + seedIndex) % offsets.length];
    for (let dy = 0; dy <= 2; dy++) {
      const ty = by + (dy === 2 ? -1 : dy);
      try {
        const feet = dim.getBlock({ x: bx + dx, y: ty, z: bz + dz });
        const head = dim.getBlock({ x: bx + dx, y: ty + 1, z: bz + dz });
        const ground = dim.getBlock({ x: bx + dx, y: ty - 1, z: bz + dz });
        if (
          feet && feet.isAir &&
          head && head.isAir &&
          ground && !ground.isAir && !ground.isLiquid &&
          !ground.typeId.includes("fire") &&
          !ground.typeId.includes("lava") &&
          ground.typeId !== "minecraft:portal" &&
          ground.typeId !== "minecraft:magma"
        ) {
          return { x: bx + dx + 0.5, y: ty, z: bz + dz + 0.5 };
        }
      } catch { /* unloaded */ }
    }
  }

  return { x: origin.x, y: origin.y + 0.2, z: origin.z };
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
    try {
      const safe = findSafeLanding(entity.dimension, { x: post.x + 0.5, y: post.y, z: post.z + 0.5 });
      entity.teleport(safe);
    } catch { /* ignore */ }
    return;
  }

  if (distSq > 196) {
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
  if (dx * dx + dz * dz > 576) return;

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
 * Safely warp a single companion to its Owner's current dimension & safe non-portal spot.
 */
export function warpCompanionToOwner(entity, owner, seedIndex = 0) {
  if (!entity || !entity.isValid() || !owner || !owner.isValid()) return false;

  const now = Date.now();
  const lastWarp = entity.getDynamicProperty("ai_last_dim_warp") ?? 0;
  if (now - lastWarp < 2000) return false; // 2s cooldown prevents portal ping-pong

  const safeLoc = findSafeLanding(owner.dimension, owner.location, seedIndex);
  if (isPortalBlock(owner.dimension, safeLoc)) return false; // retry once Owner steps out of sealed portal

  try {
    entity.teleport(safeLoc, { dimension: owner.dimension });
    entity.setDynamicProperty("ai_last_dim_warp", now);
    syncCompanionRoster(entity);
    speak(entity, "dimTravel", true);
    return true;
  } catch {
    return false;
  }
}

/**
 * Tick all Phase 2 travel & positioning systems, including self-healing cross-dimension sync.
 */
export function tickTravel(entity) {
  // Self-healing cross-dimension sync: if Follow companion is in a different dimension from Owner, warp safely once Owner leaves portal
  if (entity.getDynamicProperty("ai_mode") === "follow") {
    const ownerId = entity.getDynamicProperty("ai_owner");
    const owner = ownerId ? world.getAllPlayers().find((p) => p.id === ownerId) : undefined;
    if (owner && owner.dimension.id !== entity.dimension.id) {
      if (warpCompanionToOwner(entity, owner, 0)) return;
    }
  }

  tickHazardEscape(entity);
  tickGuardPost(entity);
  tickBoatRiding(entity);
}

/**
 * Immediately capture Follow companions in `fromDim` BEFORE its chunks unload,
 * then teleport them cleanly to the Owner's live dimension/position (never a stale portal target).
 */
export function captureFollowCompanions(owner, fromDim) {
  if (!owner || !fromDim) return [];
  try {
    return fromDim
      .getEntities({ type: "ai_army:companion" })
      .filter((e) => e.getDynamicProperty("ai_owner") === owner.id && e.getDynamicProperty("ai_mode") === "follow");
  } catch {
    return [];
  }
}
