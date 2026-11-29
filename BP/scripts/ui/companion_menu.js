import { EntityComponentTypes, ItemStack, system } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { LABELS, PERSONALITIES, ROLES, SKIN_COUNT } from "../config.js";
import { addFriendship, speak } from "../systems/social.js";
import { EQUIP_SLOT_MAP } from "../systems/survival.js";

function getLang(entity) {
  return entity.getDynamicProperty("ai_lang") ?? "th";
}

function buildStatusBody(entity) {
  const lang = getLang(entity);
  const hp = Math.round(entity.getComponent(EntityComponentTypes.Health)?.currentValue ?? 20);
  const hunger = Math.round(entity.getDynamicProperty("ai_hunger") ?? 20);
  const sat = Number((entity.getDynamicProperty("ai_saturation") ?? 0).toFixed(1));
  const mode = entity.getDynamicProperty("ai_mode") ?? "follow";
  const role = entity.getDynamicProperty("ai_role") ?? "vanguard";
  const personality = entity.getDynamicProperty("ai_personality") ?? "cheerful";
  const friendship = entity.getDynamicProperty("ai_friendship") ?? 10;

  if (lang === "th") {
    return (
      `§c❤ เลือด: §f${hp}/20   §6🍖 ความหิว: §f${hunger}/20 §7(Sat: ${sat})\n` +
      `§e⚡ โหมด: §f${LABELS.th.mode[mode] ?? mode}   §b🛡 บทบาท: §f${LABELS.th.role[role] ?? role}\n` +
      `§d💬 บุคลิก: §f${LABELS.th.personality[personality] ?? personality}   §a🤝 ความสนิท: §f${friendship}/100\n\n` +
      `§7(เคล็ดลับ: ย่อตัว + คลิกขวา เพื่อเปิดกระเป๋าและสวมเกราะให้ AI)`
    );
  }
  return (
    `§c❤ HP: §f${hp}/20   §6🍖 Hunger: §f${hunger}/20 §7(Sat: ${sat})\n` +
    `§e⚡ Mode: §f${LABELS.en.mode[mode] ?? mode}   §b🛡 Role: §f${LABELS.en.role[role] ?? role}\n` +
    `§d💬 Personality: §f${LABELS.en.personality[personality] ?? personality}   §a🤝 Trust: §f${friendship}/100\n\n` +
    `§7(Tip: Sneak + Interact to open inventory & equip armor directly)`
  );
}

export function openCompanionMenu(player, entity) {
  system.run(async () => {
    const lang = getLang(entity);
    const form = new ActionFormData()
      .title(entity.nameTag || "AI Companion")
      .body(buildStatusBody(entity));

    if (lang === "th") {
      form
        .button("📋 สั่งงาน (Follow / Stay / Guard)")
        .button("🎒 ขอของจาก AI (ดูของที่ถือครอง)")
        .button("💬 คุยเล่น (เพิ่มความสนิท)")
        .button("⚙ ตั้งค่า (ชื่อ / สกิน / บทบาท / ภาษา)");
    } else {
      form
        .button("📋 Commands (Follow / Stay / Guard)")
        .button("🎒 Request Item from AI")
        .button("💬 Chat (Boost Trust)")
        .button("⚙ Settings (Name / Skin / Role / Lang)");
    }

    const res = await form.show(player);
    if (res.canceled) return;

    if (res.selection === 0) {
      await openCommandMenu(player, entity);
    } else if (res.selection === 1) {
      await openRequestItemMenu(player, entity);
    } else if (res.selection === 2) {
      speak(entity, "chat", true);
      addFriendship(entity, 2);
    } else if (res.selection === 3) {
      await openSettingsMenu(player, entity);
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
  player.sendMessage(
    lang === "th"
      ? `§e[${entity.nameTag}]§r เปลี่ยนโหมดเป็น: ${LABELS.th.mode[chosen]}`
      : `§e[${entity.nameTag}]§r Mode set to: ${LABELS.en.mode[chosen]}`
  );
}

async function openRequestItemMenu(player, entity) {
  const lang = getLang(entity);
  const invComp = entity.getComponent(EntityComponentTypes.Inventory);
  const container = invComp?.container;
  if (!container) return;

  const items = [];
  for (let i = 0; i < container.size; i++) {
    const item = container.getItem(i);
    if (item) {
      items.push({ kind: "inv", slot: i, item });
    }
  }

  for (const [slotKey, bedrockSlot] of Object.entries(EQUIP_SLOT_MAP)) {
    const raw = entity.getDynamicProperty(`ai_equip_${slotKey}`);
    if (!raw) continue;
    try {
      const data = JSON.parse(raw);
      items.push({
        kind: "equip",
        slotKey,
        bedrockSlot,
        item: new ItemStack(data.typeId, data.amount ?? 1)
      });
    } catch { /* ignore */ }
  }

  if (items.length === 0) {
    player.sendMessage(
      lang === "th"
        ? `§7[${entity.nameTag}] ตอนนี้ในกระเป๋าไม่มีของเลย`
        : `§7[${entity.nameTag}] has no items in inventory.`
    );
    return;
  }

  const form = new ActionFormData()
    .title(lang === "th" ? "ขอของจาก AI" : "Request Item")
    .body(lang === "th" ? "เลือกไอเทมที่ต้องการรับคืนเข้ากระเป๋าคุณ:" : "Select an item to take:");

  for (const entry of items) {
    const shortName = entry.item.typeId.replace("minecraft:", "");
    const tag = entry.kind === "equip" ? ` [${entry.slotKey}]` : "";
    form.button(`${shortName} x${entry.item.amount}${tag}`);
  }

  const res = await form.show(player);
  if (res.canceled) return;

  const chosen = items[res.selection];
  const playerInv = player.getComponent(EntityComponentTypes.Inventory)?.container;
  if (!playerInv) return;

  const leftover = playerInv.addItem(chosen.item);
  if (!leftover) {
    if (chosen.kind === "inv") {
      container.setItem(chosen.slot, undefined);
    } else {
      try {
        entity.runCommand(`replaceitem entity @s ${chosen.bedrockSlot} 0 air`);
      } catch { /* ignore */ }
      entity.setDynamicProperty(`ai_equip_${chosen.slotKey}`, undefined);
    }
    player.sendMessage(
      lang === "th"
        ? `§aรับ ${chosen.item.typeId.replace("minecraft:", "")} x${chosen.item.amount} จาก ${entity.nameTag} แล้ว`
        : `§aReceived ${chosen.item.typeId.replace("minecraft:", "")} x${chosen.item.amount} from ${entity.nameTag}`
    );
  } else {
    if (chosen.kind === "inv") {
      container.setItem(chosen.slot, leftover);
    }
    player.sendMessage(
      lang === "th" ? "§cกระเป๋าของคุณเต็มแล้ว!" : "§cYour inventory is full!"
    );
  }
}

async function openSettingsMenu(player, entity) {
  const lang = getLang(entity);
  const currentName = entity.nameTag || "AI";
  const currentVariant = entity.getDynamicProperty("ai_variant") ?? 0;
  const currentRole = entity.getDynamicProperty("ai_role") ?? "vanguard";
  const currentPers = entity.getDynamicProperty("ai_personality") ?? "cheerful";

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
    .dropdown("Language / ภาษา", ["ไทย (TH)", "English (EN)"], langIdx);

  const res = await form.show(player);
  if (res.canceled) return;

  const [newName, newSkin, newRoleIdx, newPersIdx, newLangIdx] = res.formValues;
  if (typeof newName === "string" && newName.trim().length > 0) {
    entity.nameTag = newName.trim().slice(0, 24);
  }
  entity.setDynamicProperty("ai_variant", newSkin);
  entity.triggerEvent(`ai_army:set_variant_${newSkin}`);
  entity.setDynamicProperty("ai_role", ROLES[newRoleIdx]);
  entity.setDynamicProperty("ai_personality", PERSONALITIES[newPersIdx]);
  entity.setDynamicProperty("ai_lang", newLangIdx === 0 ? "th" : "en");
}
