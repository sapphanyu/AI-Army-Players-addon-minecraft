import { EntityComponentTypes, system } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { EQUIP_SLOT_MAP, LABELS, PERSONALITIES, ROLES, SKIN_COUNT } from "../config.js";
import { getEquippedSnapshot, unequipSlotToPlayer } from "../systems/gear.js";
import { adjustFriendship, speak } from "../systems/social.js";
import { getGuardPost, setGuardPost } from "../systems/travel.js";

function getLang(entity) {
  return entity.getDynamicProperty("ai_lang") ?? "th";
}

function setInteractionLock(entity, locked) {
  try {
    entity.setDynamicProperty("ai_locked", locked);
    entity.setDynamicProperty("ai_lock_until", 0);
    entity.triggerEvent(locked ? "ai_army:lock_movement" : "ai_army:unlock_movement");
  } catch { /* entity may have died/unloaded */ }
}

function buildStatusBody(entity) {
  const lang = getLang(entity);
  const hp = Math.round(entity.getComponent(EntityComponentTypes.Health)?.currentValue ?? 20);
  const hunger = Math.round(entity.getDynamicProperty("ai_hunger") ?? 20);
  const sat = Number((entity.getDynamicProperty("ai_saturation") ?? 0).toFixed(1));
  const mode = entity.getDynamicProperty("ai_mode") ?? "follow";
  const role = entity.getDynamicProperty("ai_role") ?? "vanguard";
  const personality = entity.getDynamicProperty("ai_personality") ?? "cheerful";
  const friendship = entity.getDynamicProperty("ai_friendship") ?? 15;
  const mood = entity.getDynamicProperty("ai_mood") ?? "neutral";
  const chatOn = entity.getDynamicProperty("ai_chat_enabled") !== false;
  const guardPost = mode === "guard" ? getGuardPost(entity) : undefined;
  const guardLineTh = guardPost ? `§7📍 จุดเฝ้ายาม: (${guardPost.x}, ${guardPost.y}, ${guardPost.z})\n` : "";
  const guardLineEn = guardPost ? `§7📍 Guard Post: (${guardPost.x}, ${guardPost.y}, ${guardPost.z})\n` : "";

  if (lang === "th") {
    return (
      `§c❤ เลือด: §f${hp}/20   §6🍖 ความหิว: §f${hunger}/20 §7(Sat: ${sat})\n` +
      `§e⚡ โหมด: §f${LABELS.th.mode[mode] ?? mode}   §b🛡 บทบาท: §f${LABELS.th.role[role] ?? role}\n` +
      `§d💬 บุคลิก: §f${LABELS.th.personality[personality] ?? personality}   §a🤝 ความสนิท: §f${friendship}/100 (${LABELS.th.mood[mood]})\n` +
      guardLineTh +
      `§7🔊 แชทอัตโนมัติ: ${chatOn ? "§aเปิด" : "§cปิด"}\n\n` +
      `§7(เคล็ดลับ: ย่อตัว + คลิกขวา เพื่อเปิดกระเป๋า 27 ช่อง)`
    );
  }
  return (
    `§c❤ HP: §f${hp}/20   §6🍖 Hunger: §f${hunger}/20 §7(Sat: ${sat})\n` +
    `§e⚡ Mode: §f${LABELS.en.mode[mode] ?? mode}   §b🛡 Role: §f${LABELS.en.role[role] ?? role}\n` +
    `§d💬 Personality: §f${LABELS.en.personality[personality] ?? personality}   §a🤝 Trust: §f${friendship}/100 (${LABELS.en.mood[mood]})\n` +
    guardLineEn +
    `§7🔊 Auto-Chat: ${chatOn ? "§aON" : "§cOFF"}\n\n` +
    `§7(Tip: Sneak + Interact to open 27-slot inventory)`
  );
}

export function openCompanionMenu(player, entity) {
  system.run(async () => {
    setInteractionLock(entity, true);
    try {
      const lang = getLang(entity);
      const form = new ActionFormData()
        .title(entity.nameTag || "AI Companion")
        .body(buildStatusBody(entity));

      if (lang === "th") {
        form
          .button("📋 สั่งงาน (Follow / Stay / Guard)")
          .button("🛡 ขออุปกรณ์ที่สวมใส่อยู่คืน")
          .button("💬 คุยเล่น (เพิ่มความสนิท)")
          .button("⚙ ตั้งค่า (ชื่อ / สกิน / บทบาท / แชท / ภาษา)");
      } else {
        form
          .button("📋 Commands (Follow / Stay / Guard)")
          .button("🛡 Request Equipped Gear")
          .button("💬 Chat (Boost Trust)")
          .button("⚙ Settings (Name / Skin / Role / Chat / Lang)");
      }

      const res = await form.show(player);
      if (res.canceled) return;

      if (res.selection === 0) {
        await openCommandMenu(player, entity);
      } else if (res.selection === 1) {
        await openRequestGearMenu(player, entity);
      } else if (res.selection === 2) {
        speak(entity, "chat", true);
        adjustFriendship(entity, 2);
      } else if (res.selection === 3) {
        await openSettingsMenu(player, entity);
      }
    } finally {
      setInteractionLock(entity, false);
    }
  });
}

async function openCommandMenu(player, entity) {
  const lang = getLang(entity);
  const form = new ActionFormData()
    .title(lang === "th" ? "สั่งงาน AI" : "AI Commands")
    .body(lang === "th" ? "เลือกโหมดการทำงานที่ต้องการ:" : "Choose a behavior mode:")
    .button(lang === "th" ? "🚶 เดินตาม (Follow)" : "🚶 Follow")
    .button(lang === "th" ? "🛑 ยืนรอตรงนี้ (Stay)" : "🛑 Stay")
    .button(lang === "th" ? "⚔ เฝ้ายาม & ล่ามอน (Guard)" : "⚔ Guard");

  const res = await form.show(player);
  if (res.canceled) return;

  const modes = ["follow", "stay", "guard"];
  const chosen = modes[res.selection];
  entity.setDynamicProperty("ai_mode", chosen);
  entity.triggerEvent(`ai_army:set_mode_${chosen}`);
  let extra = "";
  if (chosen === "guard") {
    const post = setGuardPost(entity);
    extra = ` (${post.x}, ${post.y}, ${post.z})`;
  }
  player.sendMessage(
    lang === "th"
      ? `§e[${entity.nameTag}]§r เปลี่ยนโหมดเป็น: ${LABELS.th.mode[chosen]}${extra}`
      : `§e[${entity.nameTag}]§r Mode set to: ${LABELS.en.mode[chosen]}${extra}`
  );
}

/**
 * Request Equipped Gear ONLY (27-slot inventory is handled directly via Sneak+Interact).
 * Shows Enchantments & remaining Durability from Gear Snapshot and returns exact ItemStack.
 */
async function openRequestGearMenu(player, entity) {
  const lang = getLang(entity);
  const equipped = [];

  for (const slotKey of Object.keys(EQUIP_SLOT_MAP)) {
    const snap = getEquippedSnapshot(entity, slotKey);
    if (snap) {
      equipped.push({ slotKey, snap });
    }
  }

  if (equipped.length === 0) {
    player.sendMessage(
      lang === "th"
        ? `§7[${entity.nameTag}] ตอนนี้ไม่ได้สวมใส่อุปกรณ์ใดๆ อยู่`
        : `§7[${entity.nameTag}] has no equipped gear right now.`
    );
    return;
  }

  const form = new ActionFormData()
    .title(lang === "th" ? "ขออุปกรณ์ที่สวมใส่อยู่คืน" : "Request Equipped Gear")
    .body(
      lang === "th"
        ? "เลือกอุปกรณ์ที่ต้องการรับคืน (คงค่า Enchant และ Durability เดิม 100%):"
        : "Select equipped gear to take back (preserves Enchantments & Durability):"
    );

  for (const { slotKey, snap } of equipped) {
    const baseName = snap.nameTag || snap.typeId.replace("minecraft:", "");
    const durText =
      snap.maxDurability > 0 ? ` (${snap.maxDurability - snap.damage}/${snap.maxDurability})` : "";
    const enchText =
      snap.enchantments && snap.enchantments.length > 0 ? ` §d★${snap.enchantments.length}` : "";
    form.button(`${baseName} [${slotKey}]${durText}${enchText}`);
  }

  const res = await form.show(player);
  if (res.canceled) return;

  const chosen = equipped[res.selection];
  const result = unequipSlotToPlayer(entity, chosen.slotKey, player);
  if (result.ok) {
    const display = chosen.snap.nameTag || chosen.snap.typeId.replace("minecraft:", "");
    player.sendMessage(
      lang === "th"
        ? `§aรับ ${display} [${chosen.slotKey}] คืนจาก ${entity.nameTag} แล้ว`
        : `§aReceived ${display} [${chosen.slotKey}] from ${entity.nameTag}`
    );
  } else if (result.reason === "full") {
    player.sendMessage(lang === "th" ? "§cกระเป๋าของคุณเต็มแล้ว!" : "§cYour inventory is full!");
  }
}

async function openSettingsMenu(player, entity) {
  const lang = getLang(entity);
  const currentName = entity.nameTag || "AI";
  const currentVariant = entity.getDynamicProperty("ai_variant") ?? 0;
  const currentRole = entity.getDynamicProperty("ai_role") ?? "vanguard";
  const currentPers = entity.getDynamicProperty("ai_personality") ?? "cheerful";
  const chatEnabled = entity.getDynamicProperty("ai_chat_enabled") !== false;

  const roleIdx = Math.max(0, ROLES.indexOf(currentRole));
  const persIdx = Math.max(0, PERSONALITIES.indexOf(currentPers));
  const langIdx = lang === "th" ? 0 : 1;

  const form = new ModalFormData()
    .title(lang === "th" ? "ตั้งค่า AI" : "AI Settings")
    .textField(lang === "th" ? "ชื่อ AI" : "Name", currentName, currentName)
    .slider(lang === "th" ? "สกิน (0-5)" : "Skin (0-5)", 0, SKIN_COUNT - 1, 1, currentVariant)
    .dropdown(
      lang === "th" ? "บทบาท (Role)" : "Role",
      ROLES.map((r) => LABELS[lang].role[r]),
      roleIdx
    )
    .dropdown(
      lang === "th" ? "บุคลิก" : "Personality",
      PERSONALITIES.map((p) => LABELS[lang].personality[p]),
      persIdx
    )
    .dropdown("Language / ภาษา", ["ไทย (TH)", "English (EN)"], langIdx)
    .toggle(lang === "th" ? "เปิดแชทอัตโนมัติ (Auto-Chat)" : "Auto-Chat", chatEnabled);

  const res = await form.show(player);
  if (res.canceled) return;

  const [newName, newSkin, newRoleIdx, newPersIdx, newLangIdx, newChatOn] = res.formValues;
  if (typeof newName === "string" && newName.trim().length > 0) {
    entity.nameTag = newName.trim().slice(0, 24);
  }
  entity.setDynamicProperty("ai_variant", newSkin);
  entity.triggerEvent(`ai_army:set_variant_${newSkin}`);
  entity.setDynamicProperty("ai_role", ROLES[newRoleIdx]);
  entity.setDynamicProperty("ai_personality", PERSONALITIES[newPersIdx]);
  entity.setDynamicProperty("ai_lang", newLangIdx === 0 ? "th" : "en");
  entity.setDynamicProperty("ai_chat_enabled", Boolean(newChatOn));
}
