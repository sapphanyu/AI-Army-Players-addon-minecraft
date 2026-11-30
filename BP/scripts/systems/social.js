import { world } from "@minecraft/server";

const DIALOGUES = {
  th: {
    brave: {
      recruit: ["พร้อมลุยแล้ว! มีมอนสเตอร์ตรงไหนบอกมาเลย", "ฝากเนื้อฝากตัวด้วยนะ เดี๋ยวฉันคุ้มกันให้เอง!"],
      hungry: ["ท้องร้องแล้วแฮะ มีอาหารปรุงสุกหรือขนมปังเหลือไหม?", "พลังเริ่มตกแล้ว ขออะไรกินหน่อยสิ"],
      noFood: ["ไม่มีของกินปลอดภัยในกระเป๋าเลย! เดี๋ยวไม่มีแรงสู้นะ", "กระเป๋าฉันว่างเปล่าเลย ขออาหารหน่อย!"],
      lowHp: ["เจ็บหนักเลย! คุ้มกันฉันแป๊บหนึ่งนะ", "เลือดจะหมดแล้ว รีบถอยก่อนไหม!"],
      lowAir: ["แค่กๆ อากาศใต้น้ำจะหมดแล้ว! รีบขึ้นผิวน้ำกัน!", "หายใจไม่ออกแล้ว ช่วยด้วย!"],
      gearBroken: ["แย่แล้ว! อุปกรณ์ของฉันพังไปแล้ว!", "ของแตกคามือเลย! มีชิ้นใหม่ให้เปลี่ยนไหม?"],
      creeperWarn: ["ระวัง Creeper ใกล้ตัว! ถอยออกมาก่อน!", "เฮ้ย Creeper! หลบเร็ว!"],
      noArrows: ["ลูกธนูหมดแล้ว! ขอสลับไปใช้ดาบก่อนนะ", "ไม่มีลูกธนูเหลือเลย ขอเติมลูกธนูหน่อย!"],
      totemUsed: ["เกือบไปแล้ว! โชคดีที่มี Totem ช่วยชีวิตไว้!", "Totem ทำงานพอดี รอดตายหวุดหวิด!"],
      dimTravel: ["วาร์ปตามมาอีกมิติแล้ว! ระวังตัวด้วยนะ", "ถึงมิติใหม่แล้ว ลุยกันต่อ!"],
      ownerHit: ["เฮ้! ตีฉันทำไมเนี่ย ระวังหน่อยสิ!", "โอ๊ย! ฝ่ายเดียวกันนะ อย่าตีฉันสิ!"],
      idle: ["บรรยากาศเงียบๆ แบบนี้น่าออกล่ามอนสเตอร์นะ", "ไม่ต้องห่วง ฉันยังอยู่ข้างๆ นายเสมอ"],
      chat: ["วันนี้เราจะไปผจญภัยที่ไหนกันดี?", "มีฉันอยู่ด้วย ไม่ต้องกลัวหลงทางหรอก!"],
      chatClose: ["อยู่ทีมเดียวกับนายสนุกที่สุดเลย ลุยกันต่อเถอะเพื่อนซี้!", "ไม่ว่าจะเจอ Ender Dragon หรืออะไร ฉันพร้อมลุยเคียงข้างนาย!"]
    },
    cheerful: {
      recruit: ["เย้! ได้ออกเดินทางด้วยกันแล้ว ไม่เหงาแล้วนะ!", "สวัสดีเพื่อนใหม่! ไปลุยกันเถอะ~"],
      hungry: ["หิวจังเลย~ มีอะไรอร่อยๆ ให้กินไหม?", "ท้องร้องโครกครากแล้วอ่า~"],
      noFood: ["แง ไม่มีของกินปลอดภัยในกระเป๋าเลย!", "ขอขนมปังหรือแอปเปิลหน่อยน้า~"],
      lowHp: ["โอ๊ย เจ็บจัง! ช่วยด้วย!", "เลือดเหลือน้อยแล้ว ขอพักหายใจแป๊บนึงนะ"],
      lowAir: ["บุ๋งๆ! หายใจไม่ออกแล้ว ช่วยพาขึ้นน้ำหน่อย!", "อากาศจะหมดแล้ว~ แย่แล้ว!"],
      gearBroken: ["แง อุปกรณ์พังไปแล้วอ่า~", "ของแตกซะแล้ว ขอชิ้นใหม่ได้ไหมน้า?"],
      creeperWarn: ["กรี๊ด! Creeper อยู่ใกล้ๆ ถอยเร็ว!", "ระวังตัวเขียวระเบิดได้นะ!"],
      noArrows: ["ลูกธนูหมดกระเป๋าแล้วอ่า~ ขอใช้ดาบแทนก่อนนะ", "แง ไม่มีลูกธนูให้ยิงแล้ว!"],
      totemUsed: ["หวา เกือบไม่รอด! ขอบคุณ Totem มากๆ เลย~", "Totem ช่วยชีวิตไว้ทันพอดี โล่งอกไปที!"],
      dimTravel: ["ตามข้ามมิติมาทันแล้ว~ ที่นี่แปลกตาจังเลย!", "วาร์ปตามมาแล้วน้า อย่าทิ้งกันนะ!"],
      ownerHit: ["โอ๊ย เจ็บนะ! เผลอกดโดนใช่ไหมเนี่ย...", "แง อย่าตีฉันสิ เสียใจนะ!"],
      idle: ["วิวตรงนี้สวยจังเลยนะ เดินด้วยกันแบบนี้สนุกดี!", "ดีใจจังที่ได้มาเดินทางกับเธอ"],
      chat: ["มีอะไรให้ช่วยบอกได้เลยนะ เต็มใจสุดๆ!", "อยู่กับเธอแล้วไม่เหงาเลยจริงๆ!"],
      chatClose: ["เธอเป็นเพื่อนร่วมทางที่ดีที่สุดเลยนะ ขอบคุณที่ดูแลกันเสมอ~", "ไปไหนไปกันเลยนะคู่หู!"]
    },
    calm: {
      recruit: ["รับทราบ ฉันจะร่วมเดินทางและช่วยสนับสนุนคุณเอง", "ตกลง เราจะเดินทางไปด้วยกันอย่างรอบคอบ"],
      hungry: ["ความหิวเริ่มลดลงแล้ว ควรเติมเสบียงสักหน่อย", "ขออนุญาตแจ้งว่าเสบียงใกล้หมดแล้ว"],
      noFood: ["ไม่พบอาหารปลอดภัยในกระเป๋าของฉันเลย", "หากมีอาหารสำรอง รบกวนแบ่งให้ฉันด้วย"],
      lowHp: ["พลังชีวิตอยู่ในเกณฑ์อันตราย ควรถอยตั้งหลัก", "บาดเจ็บหนัก ต้องการการฟื้นฟู"],
      lowAir: ["ออกซิเจนใกล้หมด จำเป็นต้องขึ้นสู่ผิวน้ำทันที", "คำเตือน: กำลังจะจมน้ำ"],
      gearBroken: ["แจ้งเพื่อทราบ: อุปกรณ์ชิ้นหนึ่งเสียหายจนพังแล้ว", "ความทนทานของอุปกรณ์หมดลงแล้ว ต้องการของทดแทน"],
      creeperWarn: ["ตรวจพบ Creeper ในระยะอันตราย แนะนำให้ถอยห่าง", "ระวังแรงระเบิดของ Creeper"],
      noArrows: ["ลูกธนูหมดแล้ว กำลังสลับกลับเป็นอาวุธระยะประชิด", "ต้องการลูกธนูเพิ่มเพื่อกลับไปยิงสนับสนุน"],
      totemUsed: ["เปิดใช้งาน Totem of Undying สำเร็จ รอดพ้นจากอันตรายแล้ว", "Totem ช่วยป้องกันความตายไว้ได้ ควรระมัดระวังมากขึ้น"],
      dimTravel: ["เคลื่อนย้ายข้ามมิติตามคุณมาเรียบร้อยแล้ว", "เข้าสู่มิติใหม่แล้ว กำลังประเมินความปลอดภัยรอบตัว"],
      ownerHit: ["ระวังอาวุธด้วย คุณเพิ่งโจมตีโดนฉัน", "โปรดระมัดระวัง การโจมตีฝ่ายเดียวกันส่งผลเสียต่อทีม"],
      idle: ["สภาพแวดล้อมรอบตัวดูสงบดี แต่ก็อย่าประมาท", "ฉันคอยระวังหลังให้อยู่ เดินต่อไปได้เลย"],
      chat: ["วางแผนเส้นทางต่อไปไว้หรือยัง?", "ทุกอย่างเรียบร้อยดี ฉันพร้อมรับคำสั่ง"],
      chatClose: ["ฉันไว้ใจการนำทีมของคุณอย่างเต็มที่ ไม่ว่าไกลแค่ไหนก็พร้อมไป", "ขอบคุณที่ดูแลกันมาตลอด ถือเป็นเกียรติที่ได้ร่วมเดินทางกับคุณ"]
    }
  },
  en: {
    brave: {
      recruit: ["Ready for action! Point me at the monsters!", "I've got your back! Let's roll!"],
      hungry: ["Getting hungry here. Got any cooked meat or bread?", "Need some food to keep fighting!"],
      noFood: ["My bag is out of safe food! Need supplies!", "Nothing safe to eat in my inventory!"],
      lowHp: ["Taking heavy hits! Cover me!", "HP is critical, watch out!"],
      lowAir: ["Running out of air underwater! Need the surface!", "Gasp! I'm drowning!"],
      gearBroken: ["Darn it! My gear just broke!", "Equipment shattered! Got a spare?"],
      creeperWarn: ["Watch out, Creeper nearby! Fall back!", "Creeper! Get back!"],
      noArrows: ["Out of arrows! Switching to melee!", "No arrows left in my bag!"],
      totemUsed: ["Close call! That Totem saved my life!", "Totem popped! Still standing!"],
      dimTravel: ["Followed you through the portal! Stay sharp!", "New dimension, new adventure!"],
      ownerHit: ["Hey! Watch where you swing that!", "Ouch! Friendly fire!"],
      idle: ["Too quiet around here... let's find some adventure.", "Don't worry, I'm right beside you."],
      chat: ["Where are we heading next?", "Let me take point if we enter a cave!"],
      chatClose: ["Best partner I could ask for! Let's conquer this world together!"]
    },
    cheerful: {
      recruit: ["Yay! Let's travel together! No more lonely nights!", "Hi partner! Ready for an adventure~"],
      hungry: ["I'm getting hungry~ Got anything yummy?", "Tummy's rumbling!"],
      noFood: ["Oh no, my bag has no safe food left!", "Could you spare some bread or apples?"],
      lowHp: ["Ouch! That hurt! Help!", "My health is super low!"],
      lowAir: ["Glub glub! I'm running out of air!", "Help, I can't breathe underwater!"],
      gearBroken: ["Oh no! My gear just broke!", "Oops, that item snapped in half!"],
      creeperWarn: ["Eek! Creeper right there! Back up!", "Watch out for the Creeper!"],
      noArrows: ["I'm all out of arrows~ Switching to sword!", "No arrows left!"],
      totemUsed: ["Phew! That Totem saved me just in time!", "Whoa, Totem to the rescue~"],
      dimTravel: ["Made it through the portal with you~", "Warped right behind you!"],
      ownerHit: ["Ow! That hurt! Was that an accident?", "Hey, please don't hit me!"],
      idle: ["What a nice view! Traveling together is fun!", "I'm so glad we're a team!"],
      chat: ["Need help with anything? Just ask!", "Feeling lonely? I'm right here!"],
      chatClose: ["You're the best travel buddy ever! Thanks for taking care of me~"]
    },
    calm: {
      recruit: ["Understood. I will travel with you and provide support.", "Agreed. Let's proceed carefully."],
      hungry: ["Hunger is dropping. I should eat soon.", "Supplies are running low."],
      noFood: ["No safe food remaining in my inventory.", "Please share some rations when you can."],
      lowHp: ["Health is critical. Recommend retreating.", "Severely injured. Need recovery."],
      lowAir: ["Oxygen critically low. Surfacing required.", "Warning: drowning imminent."],
      gearBroken: ["Notice: one of my equipped items has broken.", "Durability depleted. Replacement required."],
      creeperWarn: ["Creeper detected at close range. Backing off.", "Explosive threat nearby."],
      noArrows: ["Ammunition depleted. Switching to melee combat.", "Out of arrows. Resupply needed."],
      totemUsed: ["Totem of Undying triggered. Threat survived.", "Fatal damage averted via Totem."],
      dimTravel: ["Cross-dimension transit complete.", "Arrived in the new dimension alongside you."],
      ownerHit: ["Watch your aim. You just struck me.", "Please be careful with friendly fire."],
      idle: ["Perimeter looks clear, but stay alert.", "I'm watching our flank."],
      chat: ["Do we have a destination in mind?", "Everything is in order. Ready for commands."],
      chatClose: ["I trust your leadership completely. Ready for whatever lies ahead."]
    }
  }
};

function getOwnerPlayer(entity) {
  const ownerId = entity.getDynamicProperty("ai_owner");
  if (!ownerId) return undefined;
  return world.getAllPlayers().find((p) => p.id === ownerId);
}

/**
 * Send Owner-focused simulated dialogue respecting per-companion chat toggle & 12s anti-spam.
 */
export function speak(entity, eventKey, force = false) {
  const chatEnabled = entity.getDynamicProperty("ai_chat_enabled");
  if (!force && chatEnabled === false) return;

  const now = Date.now();
  const lastSpeak = entity.getDynamicProperty("ai_last_speak") ?? 0;
  if (!force && now - lastSpeak < 12000) return;

  const lang = entity.getDynamicProperty("ai_lang") ?? "th";
  const personality = entity.getDynamicProperty("ai_personality") ?? "cheerful";

  let key = eventKey;
  if (eventKey === "chat" && (entity.getDynamicProperty("ai_friendship") ?? 10) >= 60) {
    key = "chatClose";
  }

  const pool = DIALOGUES[lang]?.[personality]?.[key];
  if (!pool || pool.length === 0) return;

  const line = pool[Math.floor(Math.random() * pool.length)];
  const name = entity.nameTag || "AI";
  const owner = getOwnerPlayer(entity);

  entity.setDynamicProperty("ai_last_speak", now);
  if (owner) {
    owner.sendMessage(`§b[${name}]§r ${line}`);
  }
}

/**
 * Adjust Friendship (0..100) and automatically derive Mood (happy / neutral / upset).
 */
export function adjustFriendship(entity, delta) {
  const current = entity.getDynamicProperty("ai_friendship") ?? 15;
  const next = Math.max(0, Math.min(100, current + delta));
  entity.setDynamicProperty("ai_friendship", next);

  let mood = "neutral";
  if (delta <= -4 || next < 15) mood = "upset";
  else if (next >= 50 || delta >= 2) mood = "happy";
  entity.setDynamicProperty("ai_mood", mood);
}
