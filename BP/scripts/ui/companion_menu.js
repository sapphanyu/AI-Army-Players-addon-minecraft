import { EntityComponentTypes, ItemStack, system } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { LABELS, PERSONALITIES, ROLES, SKIN_COUNT } from "../config.js";
import { addFriendship, speak } from "../systems/social.js";
import { EQUIP_SLOT_MAP } from "../systems/survival.js";
import { getTeamChestForOwner, setTeamChestForOwner, syncWithTeamChest, trySelfCraft } from "../systems/economy.js";
import { getSkillLevel } from "../systems/work.js";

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
  const ownerId = entity.getDynamicProperty("ai_owner");
  const hasChest = Boolean(ownerId && getTeamChestForOwner(ownerId));
  const mLv = getSkillLevel(entity, "mining");
  const wLv = getSkillLevel(entity, "woodcutting");
  const fLv = getSkillLevel(entity, "farming");
  const cLv = getSkillLevel(entity, "combat");

  if (lang === "th") {
    return (
      `§c❤ เลือด: §f${hp}/20   §6🍖 ความหิว: §f${hunger}/20 §7(Sat: ${sat})\n` +
      `§e⚡ โหมด: §f${LABELS.th.mode[mode] ?? mode}   §b🛡 บทบาท: §f${LABELS.th.role[role] ?? role}\n` +
      `§d💬 บุคลิก: §f${LABELS.th.personality[personality] ?? personality}   §a🤝 ความสนิท: §f${friendship}/100\n` +
      `§7📊 ทักษะ: สู้ Lv.${cLv} | ขุด Lv.${mLv} | ตัดไม้ Lv.${wLv} | ฟาร์ม Lv.${fLv}\n` +
      `§7📦 คลังทีม: ${hasChest ? "§aตั้งค่าแล้ว" : "§8ยังไม่ตั้ง"}\n\n` +
      `§7(เคล็ดลับ: ย่อตัว + คลิกขวา เพื่อเปิดกระเป๋า 27 ช่อง)`
    );
  }
  return (
    `§c❤ HP: §f${hp}/20   §6🍖 Hunger: §f${hunger}/20 §7(Sat: ${sat})\n` +
    `§e⚡ Mode: §f${LABELS.en.mode[mode] ?? mode}   §b🛡 Role: §f${LABELS.en.role[role] ?? role}\n` +
    `§d💬 Personality: §f${LABELS.en.personality[personality] ?? personality}   §a🤝 Trust: §f${friendship}/100\n` +
    `§7📊 Skills: Combat Lv.${cLv} | Mine Lv.${mLv} | Chop Lv.${wLv} | Farm Lv.${fLv}\n` +
    `§7📦 Team Chest: ${hasChest ? "§aSet" : "§8Not set"}\n\n` +
    `§7(Tip: Sneak + Interact to open 27-slot inventory)`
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
        .button("📋 สั่งงาน (เดินตาม / เฝ้า / ขุด / ฟาร์ม)")
        .button("🛡 ขออุปกรณ์ที่สวมใส่อยู่คืน")
        .button("📦 คลังเสบียง & คราฟต์เอง")
        .button("💬 คุยเล่น (เพิ่มความสนิท)")
        .button("⚙ ตั้งค่า (ชื่อ / สกิน / บทบาท / ภาษา)");
    } else {
      form
        .button("📋 Commands (Follow / Guard / Work)")
        .button("🛡 Request Equipped Gear")
        .button("📦 Team Chest & Self-Craft")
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
      await openBaseAndCraftMenu(player, entity);
    } else if (res.selection === 3) {
      speak(entity, "chat", true);
      addFriendship(entity, 2);
    } else if (res.selection === 4) {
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
    .button(lang === "th" ? "⚔ เฝ้ายาม & ล่ามอน (Guard)" : "⚔ Guard")
    .button(lang === "th" ? "⛏ ขุดแร่รอบตัว (Mine)" : "⛏ Mine Ores")
    .button(lang === "th" ? "🪓 ตัดไม้รอบตัว (Chop)" : "🪓 Chop Trees")
    .button(lang === "th" ? "🌾 ทำฟาร์ม & ปลูกซ้ำ (Farm)" : "🌾 Farm Crops");

  const res = await form.show(player);
  if (res.canceled) return;

  const modes = ["follow", "stay", "guard", "mine", "chop", "farm"];
  const chosen = modes[res.selection];
  entity.setDynamicProperty("ai_mode", chosen);
  const eventName =
    chosen === "mine" || chosen === "chop" || chosen === "farm"
      ? "ai_army:set_mode_work"
      : `ai_army:set_mode_${chosen}`;
  entity.triggerEvent(eventName);
  player.sendMessage(
    lang === "th"
      ? `§e[${entity.nameTag}]§r เปลี่ยนโหมดเป็น: ${LABELS.th.mode[chosen]}`
      : `§e[${entity.nameTag}]§r Mode set to: ${LABELS.en.mode[chosen]}`
  );
}

async function openBaseAndCraftMenu(player, entity) {
  const lang = getLang(entity);
  const form = new ActionFormData()
    .title(lang === "th" ? "คลังเสบียง & คราฟต์เอง" : "Team Chest & Self-Craft")
    .body(
      lang === "th"
        ? "เล็งเป้าไปที่หีบ (Chest/Barrel) ก่อนกดตั้งค่าคลังทีม หรือสั่งคราฟต์ของพื้นฐานจากกระเป๋า AI:"
        : "Look at a Chest/Barrel to set Team Chest, or tell AI to craft basic items:"
    )
    .button(lang === "th" ? "📦 ตั้งหีบที่เล็งอยู่เป็นคลังทีม" : "📦 Set Looked-at Chest as Team Chest")
    .button(lang === "th" ? "📥 นำของที่เก็บได้ฝากเข้าคลังทีมทันที" : "📥 Deposit Gathered Items Now")
    .button(lang === "th" ? "🔨 คราฟต์ของพื้นฐานจากกระเป๋า AI" : "🔨 Self-Craft Basic Gear/Food");

  const res = await form.show(player);
  if (res.canceled) return;

  if (res.selection === 0) {
    const hit = player.getBlockFromViewDirection({ maxDistance: 6 });
    const block = hit?.block;
    if (block && block.getComponent("minecraft:inventory")) {
      setTeamChestForOwner(player.id, block);
      player.sendMessage(
        lang === "th"
          ? `§aตั้งค่าคลังทีมที่ (${block.location.x}, ${block.location.y}, ${block.location.z}) แล้ว!`
          : `§aTeam Chest set at (${block.location.x}, ${block.location.y}, ${block.location.z})!`
      );
    } else {
      player.sendMessage(
        lang === "th"
          ? "§cกรุณาหันหน้าเล็งไปที่หีบ (Chest/Barrel) ในระยะ 6 บล็อก!"
          : "§cPlease look directly at a Chest/Barrel within 6 blocks!"
      );
    }
  } else if (res.selection === 1) {
    const moved = syncWithTeamChest(entity, true);
    player.sendMessage(
      moved > 0
        ? `§a[${entity.nameTag}] ฝากของเข้าคลังทีมแล้ว ${moved} ชิ้น`
        : `§7[${entity.nameTag}] ไม่มีของที่ต้องฝาก หรืออยู่ห่างจากคลังทีมเกิน 10 บล็อก`
    );
  } else if (res.selection === 2) {
    const crafted = trySelfCraft(entity, entity.getDynamicProperty("ai_mode") ?? "follow");
    if (crafted.length > 0) {
      player.sendMessage(`§a[${entity.nameTag}] คราฟต์สำเร็จ: ${crafted.map((c) => c.replace("minecraft:", "")).join(", ")}`);
    } else {
      player.sendMessage(`§7[${entity.nameTag}] วัตถุดิบในกระเป๋ายังไม่พอคราฟต์ (หรือมีอุปกรณ์ครบแล้ว)`);
    }
  }
}

async function openRequestItemMenu(player, entity) {
  const lang = getLang(entity);
  const items = [];

  for (const [slotKey, bedrockSlot] of Object.entries(EQUIP_SLOT_MAP)) {
    const raw = entity.getDynamicProperty(`ai_equip_${slotKey}`);
    if (!raw) continue;
    try {
      const data = JSON.parse(raw);
      items.push({
        slotKey,
        bedrockSlot,
        item: new ItemStack(data.typeId, data.amount ?? 1)
      });
    } catch { /* ignore */ }
  }

  if (items.length === 0) {
    player.sendMessage(
      lang === "th"
        ? `§7[${entity.nameTag}] ตอนนี้ไม่ได้สวมใส่อุปกรณ์ใดๆ อยู่`
        : `§7[${entity.nameTag}] has no equipped gear right now.`
    );
    return;
  }

  const form = new ActionFormData()
    .title(lang === "th" ? "ขออุปกรณ์ที่สวมใส่อยู่คืน" : "Request Equipped Gear")
    .body(lang === "th" ? "เลือกอุปกรณ์ที่ต้องการรับคืนเข้ากระเป๋าคุณ:" : "Select equipped gear to take back:");

  for (const entry of items) {
    const shortName = entry.item.typeId.replace("minecraft:", "");
    form.button(`${shortName} [${entry.slotKey}]`);
  }

  const res = await form.show(player);
  if (res.canceled) return;

  const chosen = items[res.selection];
  const playerInv = player.getComponent(EntityComponentTypes.Inventory)?.container;
  if (!playerInv) return;

  const leftover = playerInv.addItem(chosen.item);
  if (!leftover) {
    try {
      entity.runCommand(`replaceitem entity @s ${chosen.bedrockSlot} 0 air`);
    } catch { /* ignore */ }
    entity.setDynamicProperty(`ai_equip_${chosen.slotKey}`, undefined);
    player.sendMessage(
      lang === "th"
        ? `§aรับ ${chosen.item.typeId.replace("minecraft:", "")} [${chosen.slotKey}] จาก ${entity.nameTag} แล้ว`
        : `§aReceived ${chosen.item.typeId.replace("minecraft:", "")} [${chosen.slotKey}] from ${entity.nameTag}`
    );
  } else {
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
