import { EntityComponentTypes, system } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { LABELS, PERSONALITIES, ROLES, SKIN_COUNT } from "../config.js";
import { EQUIP_SLOT_MAP, getEquippedSnapshot, takeEquippedGearToPlayer } from "../systems/gear.js";
import { addFriendship, speak } from "../systems/social.js";

function getLang(entity) {
  return entity.getDynamicProperty("ai_lang") ?? "th";
}

export function lockForInteraction(entity, durationMs = 15000) {
  entity.setDynamicProperty("ai_locked", true);
  entity.setDynamicProperty("ai_lock_until", Date.now() + durationMs);
  try {
    entity.triggerEvent("ai_army:lock_movement");
  } catch { /* ignore */ }
}

export function unlockInteraction(entity) {
  entity.setDynamicProperty("ai_locked", false);
  entity.setDynamicProperty("ai_lock_until", 0);
  try {
    entity.triggerEvent("ai_army:unlock_movement");
  } catch { /* ignore */ }
}

function buildStatusBody(entity) {
  const lang = getLang(entity);
  const hp = Math.round(entity.getComponent(EntityComponentTypes.Health)?.currentValue ?? 20);
  const hunger = Math.round(entity.getDynamicProperty("ai_hunger") ?? 20);
  const sat = Number((entity.getDynamicProperty("ai_saturation") ?? 0).toFixed(1));
  const mode = entity.getDynamicProperty("ai_mode") ?? "follow";
  const role = entity.getDynamicProperty("ai_role") ?? "vanguard";
  const personality = entity.getDynamicProperty("ai_personality") ?? "cheerful";
  const mood = entity.getDynamicProperty("ai_mood") ?? "neutral";
  const friendship = entity.getDynamicProperty("ai_friendship") ?? 15;

  if (lang === "th") {
    return (
      `§c❤ เลือด: §f${hp}/20   §6🍖 ความหิว: §f${hunger}/20 §7(Sat: ${sat})\n` +
      `§e⚡ โหมด: §f${LABELS.th.mode[mode] ?? mode}   §b🛡 บทบาท: §f${LABELS.th.role[role] ?? role}\n` +
      `§d💬 บุคลิก: §f${LABELS.th.personality[personality] ?? personality} (${LABELS.th.mood[mood] ?? mood})\n` +
      `§a🤝 ความสนิท: §f${friendship}/100\n\n` +
      `§7(เคล็ดลับ: ย่อตัว + คลิกขวา เพื่อเปิดกระเป๋า 27 ช่อง)`
    );
  }
  return (
    `§c❤ HP: §f${hp}/20   §6🍖 Hunger: §f${hunger}/20 §7(Sat: ${sat})\n` +
    `§e⚡ Mode: §f${LABELS.en.mode[mode] ?? mode}   §b🛡 Role: §f${LABELS.en.role[role] ?? role}\n` +
    `§d💬 Personality: §f${LABELS.en.personality[personality] ?? personality} (${LABELS.en.mood[mood] ?? mood})\n` +
    `§a🤝 Trust: §f${friendship}/100\n\n` +
    `§7(Tip: Sneak + Interact to open 27-slot inventory)`
  );
}

export function openCompanionMenu(player, entity) {
  system.run(async () => {
    lockForInteraction(entity, 30000);
    try {
      const lang = getLang(entity);
      const form = new ActionFormData()
        .title(entity.nameTag || "AI Companion")
        .body(buildStatusBody(entity));

      if (lang === "th") {
        form
          .button("📋 สั่งงาน (เดินตาม / ยืนรอ / เฝ้ายาม)")
          .button("🛡 ขออุปกรณ์ที่สวมใส่อยู่คืน")
          .button("💬 คุยเล่น (เพิ่มความสนิท)")
          .button("⚙ ตั้งค่า (ชื่อ / สกิน / บทบาท / ภาษา)");
      } else {
        form
          .button("📋 Commands (Follow / Stay / Guard)")
          .button("🛡 Request Equipped Gear")
          .button("💬 Chat (Boost Trust)")
          .button("⚙ Settings (Name / Skin / Role / Lang)");
      }

      const res = await form.show(player);
      if (res.canceled) return;

      if (res.selection === 0) {
        await openCommandMenu(player, entity);
      } else if (res.selection === 1) {
        await openRequestGearMenu(player, entity);
      } else if (res.selection === 2) {
        speak(entity, "chat", true);
        addFriendship(entity, 2);
      } else if (res.selection === 3) {
        await openSettingsMenu(player, entity);
      }
    } finally {
      unlockInteraction(entity);
    }
  });
}

async function openCommandMenu(player, entity) {
  const lang = getLang(entity);
  const form = new ActionFormData()
    .title(lang === "th" ? "สั่งงาน Companion" : "Companion Commands")
    .body(lang === "th" ? "เลือกโหมดที่ต้องการ:" : "Choose a behavior mode:")
    .button(lang === "th" ? "🚶 เดินตาม (Follow)" : "🚶 Follow")
    .button(lang === "th" ? "🛑 ยืนรอตรงนี้ (Stay)" : "🛑 Stay")
    .button(lang === "th" ? "⚔ เฝ้ายาม & ล่ามอน (Guard)" : "⚔ Guard");

  const res = await form.show(player);
  if (res.canceled) return;

  const modes = ["follow", "stay", "guard"];
  const chosen = modes[res.selection];
  entity.setDynamicProperty("ai_mode", chosen);
  entity.triggerEvent(`ai_army:set_mode_${chosen}`);
  player.sendMessage(
    lang === "th"
      ? `§e[${entity.nameTag}]§r เปลี่ยนโหมดเป็น: ${LABELS.th.mode[chosen]}`
      : `§e[${entity.nameTag}]§r Mode set to: ${LABELS.en.mode[chosen]}`
  );
}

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
    .body(lang === "th" ? "เลือกอุปกรณ์ที่ต้องการรับคืน (คง Enchant & Durability เดิม):" : "Select gear to take back:");

  for (const { slotKey, snap } of equipped) {
    const shortName = snap.typeId.replace("minecraft:", "");
    const enchTag = snap.enchantments?.length ? ` §d★${snap.enchantments.length}` : "";
    const durTag = snap.maxDurability ? ` §7(${snap.maxDurability - snap.damage}/${snap.maxDurability})` : "";
    form.button(`${shortName} [${slotKey}]${enchTag}${durTag}`);
  }

  const res = await form.show(player);
  if (res.canceled) return;

  const chosen = equipped[res.selection];
  const result = takeEquippedGearToPlayer(entity, chosen.slotKey, player);
  if (result.ok) {
    player.sendMessage(
      lang === "th"
        ? `§aรับ ${chosen.snap.typeId.replace("minecraft:", "")} [${chosen.slotKey}] จาก ${entity.nameTag} แล้ว`
        : `§aReceived ${chosen.snap.typeId.replace("minecraft:", "")} [${chosen.slotKey}] from ${entity.nameTag}`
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
  const chatEnabled = entity.getDynamicProperty("ai_chat_enabled") ?? true;

  const roleIdx = Math.max(0, ROLES.indexOf(currentRole));
  const persIdx = Math.max(0, PERSONALITIES.indexOf(currentPers));
  const langIdx = lang === "th" ? 0 : 1;

  const form = new ModalFormData()
    .title(lang === "th" ? "ตั้งค่า Companion" : "Companion Settings")
    .textField(lang === "th" ? "ชื่อ Companion" : "Name", currentName, currentName)
    .slider(lang === "th" ? "สกิน (0-5)" : "Skin (0-5)", 0, SKIN_COUNT - 1, 1, currentVariant)
    .dropdown(
      lang === "th" ? "บทบาท (Role)" : "Role",
      ROLES.map((r) => LABELS[lang].role[r]),
      roleIdx
    )
    .dropdown(
      lang === "th" ? "บุคลิก (Personality)" : "Personality",
      PERSONALITIES.map((p) => LABELS[lang].personality[p]),
      persIdx
    )
    .dropdown("Language / ภาษา", ["ไทย (TH)", "English (EN)"], langIdx)
    .toggle(lang === "th" ? "พูดคุยอัตโนมัติในแชท" : "Auto Chat Messages", chatEnabled);

  const res = await form.show(player);
  if (res.canceled) return;

  const [newName, newSkin, newRoleIdx, newPersIdx, newLangIdx, newChat] = res.formValues;
  if (typeof newName === "string" && newName.trim().length > 0) {
    entity.nameTag = newName.trim().slice(0, 24);
  }
  entity.setDynamicProperty("ai_variant", newSkin);
  entity.triggerEvent(`ai_army:set_variant_${newSkin}`);
  entity.setDynamicProperty("ai_role", ROLES[newRoleIdx]);
  entity.setDynamicProperty("ai_personality", PERSONALITIES[newPersIdx]);
  entity.setDynamicProperty("ai_lang", newLangIdx === 0 ? "th" : "en");
  entity.setDynamicProperty("ai_chat_enabled", Boolean(newChat));
}
