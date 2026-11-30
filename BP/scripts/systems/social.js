import { world } from "@minecraft/server";

const DIALOGUES = {
  th: {
    brave: {
      recruit: ["พร้อมลุยแล้ว! มีมอนสเตอร์ตรงไหนบอกมาเลย", "ฝากเนื้อฝากตัวด้วยนะ เดี๋ยวฉันคุ้มกันให้เอง!"],
      hungry: ["ท้องร้องแล้วแฮะ มีเนื้อย่างหรือขนมปังเหลือไหม?", "พลังเริ่มตกแล้ว ขออะไรกินหน่อยสิ"],
      noFood: ["ไม่มีของกินติดตัวเลย! เดี๋ยวไม่มีแรงสู้นะ", "กระเป๋าฉันว่างเปล่าเลย ขออาหารหน่อย!"],
      lowHp: ["เจ็บหนักเลย! คุ้มกันฉันแป๊บหนึ่งนะ", "เลือดจะหมดแล้ว ถอยตั้งหลักก่อนไหม!"],
      lowAir: ["จะหายใจไม่ออกแล้ว! ช่วยดึงขึ้นผิวน้ำที!", "อากาศใต้น้ำจะหมดแล้ว!"],
      gearBroken: ["อุปกรณ์ฉันพังคามือเลย! มีอันสำรองไหม?", "ของพังซะแล้ว เดี๋ยวต้องหาอันใหม่!"],
      hurtByOwner: ["เฮ้! ตีฉันทำไมเนี่ย ระวังหน่อยสิ!", "โอ๊ย! นั่นพวกเดียวกันนะ!"],
      idle: ["บรรยากาศเงียบๆ แบบนี้น่าออกล่ามอนสเตอร์นะ", "ไม่ต้องห่วง ฉันยังอยู่ข้างๆ นายเสมอ"],
      chat: ["วันนี้เราจะไปผจญภัยที่ไหนกันดี?", "มีฉันอยู่ด้วย ไม่ต้องกลัวหลงทางหรอก!"],
      trustHigh: ["ร่วมเป็นร่วมตายมาขนาดนี้ นายคือเพื่อนซี้ที่สุดของฉันเลย!", "ไม่ว่าบอสตัวไหน ฉันก็จะสู้เคียงข้างนาย!"]
    },
    cheerful: {
      recruit: ["เย้! ได้ออกเดินทางด้วยกันแล้ว ไม่เหงาแล้วนะ!", "สวัสดีเพื่อนใหม่! ไปลุยกันเถอะ~"],
      hungry: ["หิวจังเลย~ มีอะไรอร่อยๆ ให้กินไหม?", "ท้องร้องโครกครากแล้วอ่า~"],
      noFood: ["แง ไม่มีของกินในกระเป๋าเลย!", "ขอขนมปังหรือแอปเปิลหน่อยน้า~"],
      lowHp: ["โอ๊ย เจ็บจัง! ช่วยด้วย!", "เลือดเหลือน้อยแล้ว ขอพักหายใจแป๊บนึงนะ"],
      lowAir: ["บุ๋งๆ... อากาศจะหมดแล้ว ช่วยด้วย!", "จมน้ำแล้วค่า/ครับ หาทางขึ้นไม่ได้!"],
      gearBroken: ["อ้าว ของพังซะแล้วอ่า~", "อุปกรณ์หมดอายุใช้งานแล้ว แง~"],
      hurtByOwner: ["โอ๊ย เจ็บนะ! เผลอตีหรือเปล่า?", "อย่าตีกันสิ เสียใจนะเนี่ย~"],
      idle: ["วิวตรงนี้สวยจังเลยนะ เดินด้วยกันแบบนี้สนุกดี!", "ดีใจจังที่ได้มาเดินทางกับเธอ"],
      chat: ["มีอะไรให้ช่วยบอกได้เลยนะ เต็มใจสุดๆ!", "อยู่กับเธอแล้วไม่เหงาเลยจริงๆ!"],
      trustHigh: ["เดินทางกับเธอสนุกที่สุดเลย! อยู่ด้วยกันไปนานๆ นะ~", "ขอบคุณที่ดูแลกันมาตลอดเลยนะเพื่อนรัก!"]
    },
    calm: {
      recruit: ["รับทราบ ฉันจะร่วมเดินทางและช่วยสนับสนุนคุณเอง", "ตกลง เราจะเดินทางไปด้วยกันอย่างรอบคอบ"],
      hungry: ["ความหิวเริ่มลดลงแล้ว ควรเติมเสบียงสักหน่อย", "ขออนุญาตแจ้งว่าเสบียงใกล้หมดแล้ว"],
      noFood: ["ไม่พบอาหารปลอดภัยในกระเป๋าเลย", "หากมีอาหารสำรอง รบกวนแบ่งให้ฉันด้วย"],
      lowHp: ["พลังชีวิตอยู่ในเกณฑ์อันตราย ควรถอยตั้งหลัก", "บาดเจ็บหนัก ต้องการการฟื้นฟู"],
      lowAir: ["ระดับออกซิเจนวิกฤต กำลังหาทางขึ้นผิวน้ำ", "ติดอยู่ใต้น้ำ อากาศใกล้หมดแล้ว"],
      gearBroken: ["อุปกรณ์ชำรุดจนพังแล้ว จำเป็นต้องเปลี่ยนใหม่", "อาวุธหรือเกราะเสียหายจนใช้งานไม่ได้แล้ว"],
      hurtByOwner: ["ระมัดระวังการโจมตีด้วย คุณตีถูกฉัน", "หยุดก่อน ฉันอยู่ฝ่ายเดียวกับคุณ"],
      idle: ["สภาพแวดล้อมรอบตัวดูสงบดี แต่ก็อย่าประมาท", "ฉันคอยระวังหลังให้อยู่ เดินต่อไปได้เลย"],
      chat: ["วางแผนเส้นทางต่อไปไว้หรือยัง?", "การเดินทางไกลมีเพื่อนร่วมทางย่อมดีกว่าอยู่แล้ว"],
      trustHigh: ["ความไว้วางใจของเราเต็มเปี่ยมแล้ว ฉันฝากชีวิตไว้กับคุณได้", "ไม่ว่าจะเจออันตรายแค่ไหน ฉันจะไม่ทอดทิ้งคุณ"]
    }
  },
  en: {
    brave: {
      recruit: ["Ready for action! Point me at the monsters!", "I've got your back! Let's roll!"],
      hungry: ["Getting hungry here. Got any steak or bread?", "Need food to keep fighting!"],
      noFood: ["My bag has no food left! Need supplies!", "Nothing safe to eat in my inventory!"],
      lowHp: ["Taking heavy hits! Cover me!", "HP is critical, watch out!"],
      lowAir: ["Running out of air down here!", "Help! Can't reach the surface!"],
      gearBroken: ["My gear just broke! Got a spare?", "That piece shattered!"],
      hurtByOwner: ["Hey! Watch where you swing!", "Ouch! Friendly fire!"],
      idle: ["Too quiet around here... let's find some adventure.", "Don't worry, I'm right beside you."],
      chat: ["Where are we heading next?", "Let me take point if we enter a cave!"],
      trustHigh: ["You're the best partner I've ever fought alongside!", "No monster can stop us together!"]
    },
    cheerful: {
      recruit: ["Yay! Let's travel together! No more lonely nights!", "Hi partner! Ready for an adventure~"],
      hungry: ["I'm getting hungry~ Got anything yummy?", "Tummy's rumbling!"],
      noFood: ["Oh no, my bag has no food left!", "Could you spare some bread or apples?"],
      lowHp: ["Ouch! That hurt! Help!", "My health is super low!"],
      lowAir: ["Glub... running out of bubbles!", "Help, I'm drowning!"],
      gearBroken: ["Oops, my gear broke!", "Aww, it snapped!"],
      hurtByOwner: ["Ow! Did you hit me by accident?", "Hey, don't hit me~"],
      idle: ["What a nice view! Traveling together is fun!", "I'm so glad we're a team!"],
      chat: ["Need help with anything? Just ask!", "Feeling lonely? I'm right here!"],
      trustHigh: ["Traveling with you is the best! Best friends forever~", "Thanks for always taking care of me!"]
    },
    calm: {
      recruit: ["Understood. I will travel with you and provide support.", "Agreed. Let's proceed carefully."],
      hungry: ["Hunger is dropping. I should eat soon.", "Supplies are running low."],
      noFood: ["No safe food remaining in my inventory.", "Please share some rations when you can."],
      lowHp: ["Health is critical. Recommend retreating.", "Severely injured. Need recovery."],
      lowAir: ["Oxygen critical. Attempting to surface.", "Trapped underwater, running out of air."],
      gearBroken: ["Equipment durability depleted and broke.", "I need replacement gear."],
      hurtByOwner: ["Watch your swings, you hit me.", "Hold fire, I am on your side."],
      idle: ["Perimeter looks clear, but stay alert.", "I'm watching our flank."],
      chat: ["Do we have a destination in mind?", "Everything is in order. Ready for commands."],
      trustHigh: ["Our bond is unbreakable. I trust you completely.", "Whatever lies ahead, I stand with you."]
    }
  }
};

function getOwnerPlayer(entity) {
  const ownerId = entity.getDynamicProperty("ai_owner");
  if (!ownerId) return undefined;
  return world.getAllPlayers().find((p) => p.id === ownerId);
}

/**
 * Simulated dialogue strictly between Companion and Owner (no AI-to-AI banter).
 */
export function speak(entity, eventKey, force = false) {
  const chatEnabled = entity.getDynamicProperty("ai_chat_enabled") ?? true;
  if (!force && !chatEnabled) return;

  const now = Date.now();
  const lastSpeak = entity.getDynamicProperty("ai_last_speak") ?? 0;
  if (!force && now - lastSpeak < 12000) return;

  const lang = entity.getDynamicProperty("ai_lang") ?? "th";
  const personality = entity.getDynamicProperty("ai_personality") ?? "cheerful";
  const friendship = entity.getDynamicProperty("ai_friendship") ?? 15;

  let resolvedKey = eventKey;
  if (eventKey === "chat" && friendship >= 70 && Math.random() < 0.5) {
    resolvedKey = "trustHigh";
  }

  const pool = DIALOGUES[lang]?.[personality]?.[resolvedKey];
  if (!pool || pool.length === 0) return;

  const line = pool[Math.floor(Math.random() * pool.length)];
  const owner = getOwnerPlayer(entity);
  entity.setDynamicProperty("ai_last_speak", now);

  if (owner) {
    owner.sendMessage(`§b[${entity.nameTag || "AI"}]§r ${line}`);
  }
}

export function addFriendship(entity, delta) {
  const current = entity.getDynamicProperty("ai_friendship") ?? 15;
  const next = Math.max(0, Math.min(100, current + delta));
  entity.setDynamicProperty("ai_friendship", next);

  let mood = "neutral";
  if (next >= 60) mood = "happy";
  else if (delta < 0 && next < 30) mood = "upset";
  entity.setDynamicProperty("ai_mood", mood);
}
