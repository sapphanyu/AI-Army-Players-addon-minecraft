# AI Army Players — แผนออกแบบระบบฉบับสมบูรณ์ (Master Architecture & Implementation Plan)

> เอกสารนี้จัดทำขึ้นจากการสัมภาษณ์ออกแบบ 52 ข้อ (`/grill-with-docs`) เพื่อวางสถาปัตยกรรมที่รัดกุมก่อนเริ่มเขียนโค้ดจริง โดยคำศัพท์มาตรฐานทั้งหมดถูกนิยามไว้ใน [GLOSSARY.md](./GLOSSARY.md) และการตัดสินใจเชิงสถาปัตยกรรมที่สำคัญถูกบันทึกไว้ใน [docs/adr/](./docs/adr/)

---

## 1. วิสัยทัศน์และกติกาหลัก (Core Constraints)

1. **แพลตฟอร์มเป้าหมาย**: Minecraft Bedrock Edition **1.21.x** โดยใช้ **Stable Script APIs** (`@minecraft/server`, `@minecraft/server-ui`) และ Resource/Behavior Pack มาตรฐาน **ห้ามบังคับเปิด Experimental Toggles**
2. **สถาปัตยกรรม Entity**: ใช้ Custom Entity (`ai_army:companion`) ควบคุมด้วย Script API ([ADR-0001](./docs/adr/0001-custom-entity-over-simulated-player.md))
3. **ขนาดกองทัพและการแยกเจ้าของ**:
   - **Owner** 1 คนมี **Companion** ใน **Party** ได้สูงสุด **10 คน**
   - แยกสิทธิ์การสั่งการ, เปิดกระเป๋า, และความเป็นเจ้าของตาม `ownerId` เพื่อรองรับ Multiplayer / Realm
   - **Friendly Fire OFF**: Companion ห้ามโจมตี Owner, ผู้เล่นร่วมทีม, หรือ Companion ใน Party เดียวกัน
4. **Zero-Cheat Economy 100%**:
   - Companion เริ่มต้น **ตัวเปล่า** (หรือมีของสึกหรอเล็กน้อยเฉพาะ **Wild Companion** ตามธรรมชาติ)
   - ห้ามเสกอาหาร, อาวุธ, ลูกธนู, หรือเครื่องมือจากความว่างเปล่า
   - อุปกรณ์ทุกชิ้นใช้ **Durability จริง** และพังหายจริงเมื่อหมดอายุใช้งาน
5. **Permadeath (ตายถาวร)**:
   - ไม่มีระบบคืนชีพหรือไอเทมชุบชีวิต
   - เมื่อตายต้องดรอปไอเทมในกระเป๋า 27 ช่อง + อุปกรณ์สวมใส่ทั้งหมด (พร้อม Enchant/Durability เดิม) 100% และลบออกจาก Party Roster
6. **ภาษา (Localization)**: รองรับภาษาไทย (`th`) เป็นหลัก พร้อมสวิตช์สลับภาษาอังกฤษ (`en`) ได้รายตัวทั้ง UI และบทสนทนา

---

## 2. ข้อจำกัดของ Bedrock Engine และวิธีรับมือ (Technical Mitigations)

| ข้อจำกัดใน Bedrock 1.21.x | วิธีแก้ไขและป้องกันในระบบ |
| :--- | :--- |
| **`EntityEquippableComponent` ใช้กับ Custom Entity ไม่ได้** (`undefined`) | ใช้ `replaceitem entity @s <slot> 0 <typeId>` ร่วมกับ **Gear Snapshot** ([ADR-0002](./docs/adr/0002-gear-snapshot-for-replaceitem.md)) เก็บ Enchantment/Durability/Name ไว้ใน Dynamic Property |
| **`follow_owner` ไม่ทำงานถ้าไม่มี `minecraft:tameable`** | ใส่ `minecraft:tameable` ไว้ใน `components` หลักตั้งแต่ Spawn และเรียก `tameable.tame(owner)` ทันทีที่รับเข้าทีม |
| **สูตรคราฟต์ `1.20.10+` ไม่แสดงถ้าไม่มี `unlock`** | บังคับใส่ `"unlock"` ใน Recipe JSON ทุกไฟล์ และตรวจซ้ำด้วย Build Validation Script |
| **`container_type: "horse"` เปิดกระเป๋า 27 ช่องไม่ได้ถ้าไม่มีอาน** | ใช้ `"container_type": "inventory"`, `"inventory_size": 27`, `"private": false` และเปิดเมื่อ `Sneak + Interact` |
| **Entity หายจาก `getEntities()` เมื่อ Chunk Unload** | บันทึก **Party Roster** ลง World Dynamic Property และซิงก์เมื่อ Entity กลับมาโหลด |
| **AI 10 ตัวสแกนบล็อกพร้อมกันทำให้ TPS ตก** | ใช้ **Staggered Tick** (แบ่งคิวสแกนบล็อกสลับตัวทีละรอบ) + **Target Caching** (จำพิกัดบล็อกเป้าหมายไว้จนกว่าจะขุด/เก็บเสร็จ) |

---

## 3. Data Schema & Entity State Machine

### 3.1 Dynamic Properties บน Companion (`ai_army:companion`)
- **Identity & Ownership**: `ai_id` (UUID), `ai_owner` (`player.id`), `ai_personality` (`brave | cheerful | calm`), `ai_role` (`vanguard | archer | miner | farmer`), `ai_variant` (`0..5`), `ai_lang` (`th | en`), `ai_chat_enabled` (`boolean`)
- **Mode & Anchors**: `ai_mode` (`follow | stay | guard | mine | chop | farm`), `ai_guard_post` (`{x,y,z,dim}`), `ai_bed_loc` (`{x,y,z,dim}` — **Home Anchor**)
- **Survival Stats**: `ai_hunger` (`0..20`), `ai_saturation` (`0..20`), `ai_exhaustion` (`0..4`), `ai_regen_ticks`, `ai_starve_ticks`, `ai_eat_cd`, `ai_air_warn_cd`
- **Gear Snapshot (ต่อ Slot)**: `ai_equip_Mainhand`, `ai_equip_Offhand`, `ai_equip_Head`, `ai_equip_Chest`, `ai_equip_Legs`, `ai_equip_Feet` เก็บ JSON `{ typeId, damage, nameTag, enchantments: [{ id, level }] }`
- **Progression & Social**: `ai_xp_combat`, `ai_xp_mining`, `ai_xp_woodcutting`, `ai_xp_farming`, `ai_friendship` (`0..100`), `ai_mood` (`happy | neutral | upset`), `ai_last_speak`

### 3.2 Dynamic Properties ระดับ World
- `ai_army:team_chest_<ownerId>`: `{ x, y, z, dimId }` — พิกัด **Team Chest**
- `ai_army:formation_<ownerId>`: `ring | line | spread` — รูปขบวนปัจจุบันของ Party
- `ai_army:roster_<ownerId>`: Array ของสมาชิก `{ aiId, name, role, mode, hp, hunger, lastLoc, dimId }`

### 3.3 Entity Component Groups (Behavior State Machine)
```text
[ai_army:wild] ──(Recruit / Horn)──> [ai_army:recruited]
                                         ├── ai_army:mode_follow  (follow_owner + owner_hurt + melee)
                                         ├── ai_army:mode_stay    (no follow, self-defense only)
                                         ├── ai_army:mode_guard   (patrol around Guard Post + target monsters)
                                         └── ai_army:mode_work    (script-driven pathing to Mine/Chop/Farm + self-defense)
                                     ──(Archer + Bow + Arrows)──> + [ai_army:ranged_archer]
```

---

## 4. รายละเอียดระบบทั้งหมด 7 โมดูล

### 4.1 การรับเข้าทีมและการเกิด (Recruitment & Wild Spawning)
- **Companion Horn** (`ai_army:companion_horn`): คราฟต์ได้ใน Survival (ปลดล็อกเมื่อได้ Gold Ingot / Emerald), กดใช้เพื่อเรียก Companion ใหม่เข้า Party (ใช้แล้วหมดไป)
- **Wild Companion**: สุ่มเกิดแบบหายากเฉพาะเวลากลางวันในไบโอมปลอดภัย/ใกล้หมู่บ้าน (จำกัดไม่เกิน 2 ตัวในระยะโหลด); Owner ถือ **อาหารปลอดภัย** หรือ **Emerald** กดคลิกชวนเข้า Party ได้
- **Onboarding Flow**: สุ่มชื่อ, สกิน (6 แบบ), และบุคลิกให้ทันทีตอนรับเข้าทีม เพื่อไม่ขัดจังหวะการเล่น และเปิดให้ปรับแก้ได้ตลอดเวลาในเมนูตั้งค่า

### 4.2 เอาชีวิตรอด, Java 1.9+ Regen และอันตราย (Survival & Hazards)
- **Java 1.9+ Saturation Regeneration**:
  - **Fast Regen**: เมื่อ `Hunger == 20` และ `Saturation > 0` $\rightarrow$ ฟื้น **1 HP ทุก 0.5 วินาที (10 ticks)** พร้อมเพิ่ม `Exhaustion` `1.5` ต่อครั้ง
  - **Normal Regen**: เมื่อ `Hunger >= 18` $\rightarrow$ ฟื้น **1 HP ทุก 4 วินาที (80 ticks)**
- **Starvation**: เมื่อ `Hunger == 0` $\rightarrow$ ลดเลือด 1 HP ทุก 4 วินาทีจน **ตายได้จริง**
- **Safe Food & Strategic Eating**:
  - กินได้เฉพาะ **อาหารปลอดภัย** (อาหารปรุงสุก, ขนมปัง, พาย, สตูว์, ผัก/ผลไม้สด, น้ำผึ้ง) **ห้ามกินเนื้อดิบหรือของเป็นพิษ**
  - ปกติกินเมื่อ `Hunger <= 14`; หากบาดเจ็บ (`HP < 16 && Hunger < 20`) จะเลือกกินอาหาร Saturation สูงก่อนทันที
  - ขณะกิน (1.6 วินาที) มี **Eating Slowdown**, เสียงกิน, และ Particle เศษอาหาร
- **Emergency Items**: เมื่อ `HP <= 6` สามารถหยิบ `Potion of Healing` หรือ `Golden Apple` จากกระเป๋าตัวเองมากิน/ดื่ม และใช้ `Totem of Undying` จาก `Offhand` กันตายได้จริง
- **Oxygen & Hazards**:
  - อากาศใต้น้ำ 15 วินาที (`minecraft:breathable`), พยายามว่ายขึ้นผิวน้ำ, เตือน Owner เมื่ออากาศเหลือน้อย, และ **จมน้ำตายได้จริง**
  - หลบลาวา, ไฟ, Magma, Cactus และหน้าผาสูงใน Pathfinding + พยายามหนีออกจากไฟ/ลาวาเมื่อติดไฟ

### 4.3 การต่อสู้, อุปกรณ์, Durability และนักธนู (Combat & Gear)
- **Auto-Equip & Auto-Upgrade**: สวมใส่เกราะ/อาวุธที่ดีที่สุดจากกระเป๋า 27 ช่องอัตโนมัติ (เมื่อเจอ Tier สูงกว่า จะสลับของเก่ากลับเข้ากระเป๋า ไม่ทำหาย)
- **Gear Snapshot & Real Durability**: คำนวณโบนัสพลังโจมตี/ป้องกันและลด Durability ของอาวุธ (เมื่อตี), เกราะ (เมื่อโดนตี), และโล่ (เมื่อบล็อก) ใน Gear Snapshot เมื่อ Durability หมดให้พังหายพร้อมเสียง `random.break` และแจ้ง Owner
- **Dynamic Tool Swapping**: ถือ Pickaxe/Axe/Hoe จริงบนมือขณะทำงาน และสลับเป็นดาบ/ธนูทันทีเมื่อเข้าสู่การต่อสู้
- **Archer Role**: เมื่อเป็น `Archer` และมี **Bow + Arrow** ในกระเป๋า จะถือธนูและยิงระยะไกล พร้อมหักลูกธนูจริง **1 ดอกต่อการยิง 1 นัด**; หากลูกธนูหมดให้สลับกลับมาถือดาบและแจ้งเตือน Owner
- **Shield Blocking**: หากถือ `Shield` ใน `Offhand` มีโอกาสบล็อกการโจมตีด้านหน้า/ลูกธนูได้จริงพร้อมหัก Durability โล่
- **Smart Target Filtering**: ห้ามโจมตี Villager, Iron Golem, สัตว์เลี้ยง, หรือ Enderman/Piglin ที่เป็นกลาง และรู้จักถอยหลบเมื่อ Creeper กำลังจะระเบิด

### 4.4 การเดินทาง, เรือ/ม้า และข้ามมิติ (Travel & Cross-Dimension)
- **Follow & Guard Post**:
  - `Follow`: เดินตามโดยเว้นระยะ ~2.5–3 บล็อก, วาร์ปตามเมื่อห่าง $> 32$ บล็อก
  - `Guard`: บันทึกพิกัด **Guard Post** เฝ้ารัศมี 16 บล็อก และเดินกลับจุดเฝ้าเมื่อจบการต่อสู้
- **Ocean & Long Travel**: ขึ้นเรือ (`Boat`) หรือขี่ม้าว่างใกล้ตัวตาม Owner ได้ และถ้าอยู่กลางทะเลห่าง $> 32$ บล็อก จะวาร์ปตามเมื่อ Owner ขึ้นฝั่งที่ปลอดภัยแล้ว
- **Cross-Dimension Travel**: เมื่อ Owner ข้ามประตู Nether/End ในโหมด `Follow` ให้วาร์ป Companion ตามข้ามมิติมาข้าง Owner ทันทีเพื่อป้องกันการหลงมิติ

### 4.5 โหมดการทำงาน & ทักษะ (Work Modes & Skill Leveling)
- **Walk-to-Target**: เดินเข้าหาบล็อกเป้าหมายให้อยู่ในระยะเอื้อมถึง (~2.5–3 บล็อก) ก่อนลงมือ พร้อมเล่นแอนิเมชันสวิงแขนเหมือนผู้เล่น และเดินเก็บของตกพื้นในรัศมี 10 บล็อก (ยกเว้นโหมด `Stay` หรือกระเป๋าเต็ม)
- **Mine (`ขุดแร่`)**:
  - ขุดเฉพาะ **แร่ที่มองเห็นได้ (Exposed Ore — มีอย่างน้อย 1 หน้าติดอากาศ/น้ำ)**
  - ขุดเฉพาะแร่ที่ตรงกับ **ระดับ Pickaxe** ที่มีอยู่จริงเท่านั้น (ไม้/ทอง $\rightarrow$ ถ่าน, หิน $\rightarrow$ เหล็ก/ทองแดง/ลาพิส, เหล็ก+ $\rightarrow$ ทอง/เรดสโตน/เพชร/มรกต)
  - รองรับการ **ขุดต่อเนื่องตามสายแร่ (Vein Mining)** ที่ติดกัน
- **Chop (`ตัดไม้`)**:
  - ตัดหมดต้นในขอบเขต **แนวนอน 2 บล็อก × แนวตั้ง 7 บล็อก** เฉพาะท่อนไม้ที่มี **ใบไม้อยู่ใกล้เคียง** (ป้องกัน AI เผลอทุบบ้านไม้ของ Owner!)
- **Farm (`ทำฟาร์ม`)**:
  - เก็บเกี่ยวเฉพาะพืชที่โตเต็มที่ (`growth == maxAge`) และ **ปลูกซ้ำทันที** ด้วยเมล็ดจากกระเป๋าตัวเอง
- **Skill Leveling (`Lv.1–10`)**:
  - 4 สาย (`Combat`, `Mining`, `Woodcutting`, `Farming`) อัปเลเวลจากการใช้งานจริง
  - เพิ่มความเร็วทำงาน, ดาเมจต่อสู้เล็กน้อย, และโอกาสประหยัด Durability ตามเลเวล (+25% โบนัสเมื่อตรงกับ **Role**)

### 4.6 คราฟต์เอง, คลังทีม และฐาน (Self-Crafting, Team Chest & Home Anchor)
- **Realistic Crafting Table Rule**:
  - สูตร **2×2** (แผ่นไม้, ไม้เท้า, โต๊ะคราฟต์, คบเพลิงจากถ่าน+ไม้) คราฟต์ได้ทุกที่จากกระเป๋าตัวเอง
  - สูตร **3×3** (ขนมปัง, เครื่องมือ, ดาบ) ต้องอยู่ใกล้ **Crafting Table ในระยะ 6 บล็อก** (หรือวาง Crafting Table จากกระเป๋าตัวเองได้)
- **Team Chest**:
  - ฝากทรัพยากรส่วนเกิน (รวมถึงเนื้อดิบ/แร่ดิบ) เข้าคลังเมื่อกระเป๋าใกล้เต็ม ($\ge 22$ ช่อง) โดยคงอาหารปลอดภัย/เครื่องมือไว้กับตัว
  - เบิกอาหารปลอดภัย, ลูกธนู, และเครื่องมือสำรองจากคลังมาใช้เองได้จริง
  - *หมายเหตุ*: **ไม่ปักคบเพลิงอัตโนมัติ** และ **ไม่ใช้เตาเผาเอง** (นำเนื้อดิบ/แร่ดิบเก็บเข้า Team Chest ให้ Owner จัดการ)
- **Home Anchor (เตียงนอน)**: ตอนกลางคืน (หากไม่ได้สั่ง `Stay`/`Guard`) จดจำเตียงว่างใกล้ฐานเป็นจุดพักประจำตัว พร้อมข้อความ/ท่าพักผ่อน

### 4.7 กองทัพ, ความสัมพันธ์ และ UX/Animation (Army, Social & Polish)
- **Commander Horn (`ai_army:commander_horn`)**:
  - สั่งการทั้ง **Party** พร้อมกัน หรือแยกกลุ่มตาม **Role** (สายบู๊ vs สายผลิต)
  - เลือก **Formation** 3 แบบ: `Guard Ring` (ล้อมคุ้มกัน), `Line` (เดินแถว), `Spread` (กระจายตัว)
  - หน้า **Party Roster**: แสดง HP, ความหิว, โหมด, และพิกัด/มิติล่าสุดของสมาชิกทั้งหมด (รวมตัวที่อยู่ใน Unloaded Chunk)
- **Friendship (`0–100`) & Mood**: เพิ่มขึ้นเมื่อให้อาหาร/คุยเล่น/สู้ร่วมกัน และลดลงเมื่อ Owner ตี AI หรือปล่อยให้อดอาหาร (ปลดล็อกบทสนทนาพิเศษเมื่อสนิทสูง)
- **Simulated Dialogue**: ตอบโต้เฉพาะ **AI $\leftrightarrow$ Owner** (ไม่มี AI คุยกันเอง) ครอบคลุม 10+ สถานการณ์ พร้อม Cooldown กันสแปมและปุ่มปิดการคุยอัตโนมัติรายตัว
- **UX & Animation Polish**:
  - **Interaction Lock**: หยุดเดินนิ่งชั่วคราวขณะ Owner เปิดเมนูหรือจัดกระเป๋า
  - **Sneak Mimic**: ก้มตัว/ย่อตาม Owner ในโหมด `Follow`
  - แอนิเมชันเดิน, วิ่ง, ตี/ขุด/ตัด (สวิงแขน), ง้างธนู, กิน (Particle เศษอาหาร), ว่ายน้ำ, สวมเกราะ/โล่ ครบถ้วน
  - เมนู **ขออุปกรณ์คืน** แสดงเฉพาะอุปกรณ์ที่สวมใส่อยู่ (เพราะของในกระเป๋า 27 ช่องเปิดจัดการได้โดยตรงผ่าน `Sneak + Interact`)

---

## 5. โครงสร้างโปรเจกต์และ Build Gate

```text
AI Army Players/
├── PLAN.md
├── GLOSSARY.md
├── docs/adr/
│   ├── 0001-custom-entity-over-simulated-player.md
│   └── 0002-gear-snapshot-for-replaceitem.md
├── tools/
│   └── validate_and_pack.py      # ตรวจ JSON, JS (node --check), recipe unlock, textures, pack_icon แล้วสร้าง .mcaddon
├── BP/
│   ├── manifest.json
│   ├── pack_icon.png
│   ├── entities/companion.json
│   ├── items/ (companion_horn.json, commander_horn.json)
│   ├── recipes/ (companion_horn.json, commander_horn.json)
│   └── scripts/
│       ├── main.js
│       ├── config.js
│       ├── systems/ (registry.js, survival.js, gear.js, combat.js, work.js, economy.js, travel.js, social.js)
│       └── ui/ (companion_menu.js, commander_menu.js)
└── RP/
    ├── manifest.json
    ├── pack_icon.png
    ├── entity/companion.entity.json
    ├── render_controllers/companion.render_controllers.json
    ├── textures/ (item_texture.json, entity/companion_0..5.png, items/*.png)
    └── texts/ (languages.json, th_TH.lang, en_US.lang)
```

---

## 6. แผนพัฒนา 4 เฟส + เกณฑ์การทดสอบ (Phased Implementation & Quality Gates)

### 🔹 Phase 1 — Core Foundation, Survival & Gear Snapshot
- **เป้าหมาย**: โครงสร้าง `BP/`+`RP/`, `tools/validate_and_pack.py`, `Companion Horn` + Wild Recruitment, `Interact` UI / `Sneak+Interact` กระเป๋า 27 ช่อง, **Java 1.9+ Fast Regen**, Starvation (ตายได้), Oxygen/Drowning, Permadeath + Drop 100%, **Gear Snapshot** (Enchant/Durability จริง), ขออุปกรณ์ที่สวมใส่คืน, Interaction Lock & Eating Slowdown
- **เกณฑ์ผ่าน Phase 1**:
  1. คราฟต์ `Companion Horn` และชวน Wild Companion ได้จริง (สูงสุด 10 คน)
  2. `Sneak + Interact` เปิดกระเป๋า 27 ช่องได้, AI เดินเก็บของตกพื้น, และสวมเกราะ/ดาบ Enchant แล้วขอคืนได้โดย Enchant/Durability อยู่ครบ
  3. กินเฉพาะอาหารปลอดภัย, รีเจนไว 0.5 วินาทีเมื่อ Hunger=20+Sat>0, อดอาหารตายได้, จมน้ำตายได้, ตายแล้วดรอปของ 100%

### 🔹 Phase 2 — Combat, Archer, Shield & Smart Travel
- **เป้าหมาย**: Smart Target Filtering (ไม่ตี Villager/Golem, หลบ Creeper ระเบิด), `Archer` ยิงธนู+หักลูกธนูจริง, `Shield` บล็อกดาเมจ+หัก Durability โล่, Emergency Items (`Potion`/`Golden Apple`/`Totem`), `Follow`/`Stay`/`Guard Post` (16 บล็อก), หลบลาวา/หน้าผา, ขึ้นเรือ/ม้า, และ **Cross-Dimension Teleport** (Nether/End)
- **เกณฑ์ผ่าน Phase 2**:
  1. ตั้ง Role `Archer` + ใส่ธนู/ลูกธนู $\rightarrow$ ยิงมอนสเตอร์และลูกธนูลดทีละนัด, หมดแล้วสลับมาถือดาบ
  2. ถือโล่บล็อกดาเมจได้จริง, กิน Golden Apple/ใช้ Totem ยามเลือดวิกฤตได้
  3. โหมด `Guard` เดินกลับ **Guard Post** หลังสู้จบ; เดินเข้า Nether Portal แล้ว AI วาร์ปตามข้ามมิติได้

### 🔹 Phase 3 — Work Modes, Realistic Self-Craft & Base Logistics
- **เป้าหมาย**: Staggered Tick + Target Caching, เดินเข้าหาบล็อกก่อนทำงาน + แอนิเมชันสวิงแขน + Dynamic Tool Swapping, **Mine** (Exposed Ore + Pickaxe Tier + Vein Mining), **Chop** (2×7 + เช็กใบไม้กันพังบ้าน), **Farm** (เก็บ+ปลูกซ้ำ), Skill Leveling `Lv.1–10`, **2×2 / 3×3 Self-Crafting**, **Team Chest** (ฝาก/เบิก), และ **Home Anchor** (เตียงตอนกลางคืน)
- **เกณฑ์ผ่าน Phase 3**:
  1. Pickaxe ไม้ขุดได้เฉพาะถ่านและไม่ขุดแร่ฝังดิน; Pickaxe เหล็กขุดสายแร่เพชร/ทองที่มองเห็นได้
  2. สั่ง `Chop` ข้างบ้านไม้ที่มีแต่ท่อนไม้ (ไม่มีใบไม้) $\rightarrow$ ไม่ทุบบ้าน; สั่งข้างต้นไม้จริง $\rightarrow$ ตัดหมดต้น 2×7 และเดินเก็บไม้
  3. คราฟต์ขนมปัง/เครื่องมือ 3×3 เฉพาะเมื่ออยู่ใกล้ Crafting Table ระยะ 6 บล็อก และฝาก/เบิกของกับ Team Chest ได้

### 🔹 Phase 4 — Army Coordination, Party Roster, Social & Polish
- **เป้าหมาย**: **Commander Horn** (สั่งทั้ง Party / แยกตาม Role), 3 **Formations** (`Guard Ring`, `Line`, `Spread`), **Party Roster** (รวม Unloaded Chunk), **Friendship (0–100) + Mood**, Simulated Dialogue 10+ สถานการณ์ (ไทย/อังกฤษ, Cooldown, สวิตช์ปิดเสียงรายตัว), Sneak Mimic, Food Particles, และ Verification Pass ครบทุกไฟล์
- **เกณฑ์ผ่าน Phase 4**:
  1. ใช้ `Commander Horn` สั่งแยกสายบู๊ vs สายผลิต และจัดรูปขบวน 3 แบบรอบ Owner ได้จริง
  2. ดูพิกัด/สถานะ AI ที่อยู่ไกล (Chunk Unload) ผ่าน Party Roster ได้ถูกต้อง
  3. บทสนทนา 3 บุคลิกทำงานครบ 10+ สถานการณ์, Friendship ขึ้น-ลงตามการปฏิบัติต่อ AI, และผ่าน Build & Validation Script 0 errors
