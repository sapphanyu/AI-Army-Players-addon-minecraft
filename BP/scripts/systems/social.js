import { world } from "@minecraft/server";

const DIALOGUES = {
  th: {
    brave: {
      recruit: ["พร้อมลุยแล้ว! มีมอนสเตอร์ตรงไหนบอกมาเลย", "ฝากเนื้อฝากตัวด้วยนะ เดี๋ยวฉันคุ้มกันให้เอง!"],
      hungry: ["ท้องร้องแล้วแฮะ มีเนื้อหรือขนมปังเหลือไหม?", "พลังเริ่มตกแล้ว ขออะไรกินหน่อยสิ"],
      noFood: ["ไม่มีของกินติดตัวเลย! เดี๋ยวไม่มีแรงสู้นะ", "กระเป๋าฉันว่างเปล่าเลย ขออาหารหน่อย!"],
      lowHp: ["เจ็บหนักเลย! คุ้มกันฉันแป๊บหนึ่งนะ", "เลือดจะหมดแล้ว รีบถอยก่อนไหม!"],
      respawn: ["กลับมาแล้ว! เมื่อกี้พลาดไปหน่อย คราวหน้าไม่ยอมแน่", "ฟื้นแล้ว พร้อมลุยต่อ!"],
      idle: ["บรรยากาศเงียบๆ แบบนี้น่าออกล่ามอนสเตอร์นะ", "ไม่ต้องห่วง ฉันยังอยู่ข้างๆ นายเสมอ", "ดาบพร้อม โล่พร้อม... แต่ถ้ามีของกินเพิ่มจะดีมาก!"],
      chat: ["วันนี้เราจะไปผจญภัยที่ไหนกันดี?", "มีฉันอยู่ด้วย ไม่ต้องกลัวหลงทางหรอก!", "ถ้าเจอถ้ำลึกๆ ให้ฉันเดินนำหน้าได้เลย"]
    },
    cheerful: {
      recruit: ["เย้! ได้ออกเดินทางด้วยกันแล้ว ไม่เหงาแล้วนะ!", "สวัสดีเพื่อนใหม่! ไปลุยกันเถอะ~"],
      hungry: ["หิวจังเลย~ มีอะไรอร่อยๆ ให้กินไหมคะ/ครับ?", "ท้องร้องโครกครากแล้วอ่า~"],
      noFood: ["แง ไม่มีของกินในกระเป๋าเลย!", "ขอขนมปังหรือแอปเปิลหน่อยน้า~"],
      lowHp: ["โอ๊ย เจ็บจัง! ช่วยด้วย!", "เลือดเหลือน้อยแล้ว ขอพักหายใจแป๊บนึงนะ"],
      respawn: ["ฟื้นแล้วค่า! ขอบคุณที่รอนะ~", "กลับมาอยู่ข้างๆ เหมือนเดิมแล้ว!"],
      idle: ["วิวตรงนี้สวยจังเลยนะ เดินด้วยกันแบบนี้สนุกดี!", "ดีใจจังที่ได้มาเดินทางกับเธอ", "ฮัมเพลงรอ~ ลา ลัล ลา~"],
      chat: ["มีอะไรให้ช่วยบอกได้เลยนะ เต็มใจสุดๆ!", "เหนื่อยไหม? พักกินอะไรกันก่อนก็ได้นะ", "อยู่กับเธอแล้วไม่เหงาเลยจริงๆ!"]
    },
    calm: {
      recruit: ["รับทราบ ฉันจะร่วมเดินทางและช่วยสนับสนุนคุณเอง", "ตกลง เราจะเดินทางไปด้วยกันอย่างรอบคอบ"],
      hungry: ["ความหิวเริ่มลดลงแล้ว ควรเติมเสบียงสักหน่อย", "ขออนุญาตแจ้งว่าเสบียงใกล้หมดแล้ว"],
      noFood: ["ไม่พบอาหารในกระเป๋าของฉันเลย", "หากมีอาหารสำรอง รบกวนแบ่งให้ฉันด้วย"],
      lowHp: ["พลังชีวิตอยู่ในเกณฑ์อันตราย ควรถอยตั้งหลัก", "บาดเจ็บหนัก ต้องการการฟื้นฟู"],
      respawn: ["ฟื้นคืนสภาพเรียบร้อย ขอบคุณสำหรับการดูแล", "กลับมาประจำตำแหน่งแล้ว"],
      idle: ["สภาพแวดล้อมรอบตัวดูสงบดี แต่ก็อย่าประมาท", "ฉันคอยระวังหลังให้อยู่ เดินต่อไปได้เลย", "จัดการทรัพยากรให้ดี เราจะไปได้ไกล"],
      chat: ["วางแผนเส้นทางต่อไปไว้หรือยัง?", "ทุกอย่างเรียบร้อยดี ฉันพร้อมรับคำสั่ง", "การเดินทางไกลมีเพื่อนร่วมทางย่อมดีกว่าอยู่แล้ว"]
    },
    banter: [
      ["ว่าไงพวก เหนื่อยหรือยัง?", "ยังไหวอยู่! เดินต่อได้เลย"],
      ["ระวังรอบๆ ด้วยนะ รู้สึกเหมือนมีเสียงซอมบี้", "รับทราบ เดี๋ยวช่วยดูทางซ้ายให้"],
      ["วันนี้วิวดีเนอะ ดีใจที่ได้ร่วมทีมกัน", "ใช่เลย ไปต่อกันเถอะ!"]
    ]
  },
  en: {
    brave: {
      recruit: ["Ready for action! Point me at the monsters!", "I've got your back! Let's roll!"],
      hungry: ["Getting hungry here. Got any steak or bread?", "Need some food to keep fighting!"],
      noFood: ["My bag is out of food! Need supplies!", "Nothing left to eat in my inventory!"],
      lowHp: ["Taking heavy hits! Cover me!", "HP is critical, watch out!"],
      respawn: ["I'm back! Won't go down like that again!", "Respawned and ready to fight!"],
      idle: ["Too quiet around here... let's find some adventure.", "Don't worry, I'm right beside you."],
      chat: ["Where are we heading next?", "Let me take point if we enter a cave!"]
    },
    cheerful: {
      recruit: ["Yay! Let's travel together! No more lonely nights!", "Hi partner! Ready for an adventure~"],
      hungry: ["I'm getting hungry~ Got anything yummy?", "Tummy's rumbling!"],
      noFood: ["Oh no, my bag has no food left!", "Could you spare some bread or apples?"],
      lowHp: ["Ouch! That hurt! Help!", "My health is super low!"],
      respawn: ["I'm back! Thanks for waiting for me~", "Back by your side!"],
      idle: ["What a nice view! Traveling together is fun!", "I'm so glad we're a team!"],
      chat: ["Need help with anything? Just ask!", "Feeling lonely? I'm right here!"]
    },
    calm: {
      recruit: ["Understood. I will travel with you and provide support.", "Agreed. Let's proceed carefully."],
      hungry: ["Hunger is dropping. I should eat soon.", "Supplies are running low."],
      noFood: ["No food remaining in my inventory.", "Please share some rations when you can."],
      lowHp: ["Health is critical. Recommend retreating.", "Severely injured. Need recovery."],
      respawn: ["Back online and in position.", "Respawn complete. Ready for orders."],
      idle: ["Perimeter looks clear, but stay alert.", "I'm watching our flank."],
      chat: ["Do we have a destination in mind?", "Everything is in order. Ready for commands."]
    },
    banter: [
      ["Hey, holding up okay?", "All good! Let's keep moving."],
      ["Stay sharp, I think I heard a mob nearby.", "Copy that, watching the left flank."]
    ]
  }
};

function getOwnerPlayer(entity) {
  const ownerId = entity.getDynamicProperty("ai_owner");
  if (!ownerId) return undefined;
  return world.getAllPlayers().find((p) => p.id === ownerId);
}

/**
 * Send a personality-flavored simulated dialogue line to the owner (and nearby players).
 */
export function speak(entity, eventKey, force = false) {
  const now = Date.now();
  const lastSpeak = entity.getDynamicProperty("ai_last_speak") ?? 0;
  if (!force && now - lastSpeak < 12000) return; // 12s anti-spam cooldown

  const lang = entity.getDynamicProperty("ai_lang") ?? "th";
  const personality = entity.getDynamicProperty("ai_personality") ?? "cheerful";
  const pool = DIALOGUES[lang]?.[personality]?.[eventKey];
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
 * Increase friendship (0..100) and mood.
 */
export function addFriendship(entity, delta) {
  const current = entity.getDynamicProperty("ai_friendship") ?? 10;
  const next = Math.max(0, Math.min(100, current + delta));
  entity.setDynamicProperty("ai_friendship", next);
}

/**
 * Occasional AI-to-AI banter when 2+ companions are near each other.
 */
export function tryAiBanter(companions) {
  if (companions.length < 2 || Math.random() > 0.015) return;
  const a = companions[0];
  const b = companions[1];
  const distSq =
    (a.location.x - b.location.x) ** 2 +
    (a.location.y - b.location.y) ** 2 +
    (a.location.z - b.location.z) ** 2;
  if (distSq > 144) return; // within 12 blocks

  const lang = a.getDynamicProperty("ai_lang") ?? "th";
  const pairs = DIALOGUES[lang]?.banter;
  if (!pairs || pairs.length === 0) return;
  const pair = pairs[Math.floor(Math.random() * pairs.length)];
  const owner = getOwnerPlayer(a);
  if (!owner) return;

  owner.sendMessage(`§b[${a.nameTag || "AI-1"}]§r ${pair[0]}`);
  owner.sendMessage(`§a[${b.nameTag || "AI-2"}]§r ${pair[1]}`);
}
