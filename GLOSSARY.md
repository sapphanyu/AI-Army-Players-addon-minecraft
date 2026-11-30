# AI Army Players

คำศัพท์มาตรฐานของโดเมน Addon เพื่อนร่วมทาง AI สำหรับ Minecraft Bedrock Edition 1.21.x เพื่อแก้เหงาและผจญภัยร่วมกับผู้เล่นภายใต้เศรษฐกิจแบบ Zero-Cheat

## Language

**Companion**:
ตัวละคร AI Player ที่ถูกสร้างหรือชักชวนเข้าร่วมทีมของผู้เล่น มีสถานะเอาชีวิตรอด ชื่อ สกิน บุคลิก และกระเป๋าของตนเอง
_Avoid_: Bot, NPC, Pet, Minion

**Owner**:
ผู้เล่นที่เป็นเจ้าของและมีสิทธิ์สั่งการ, เปิดกระเป๋า, และสื่อสารกับ Companion ในทีมของตน
_Avoid_: Master, Admin, Controller

**Zero-Cheat Economy**:
หลักการห้ามเสกไอเทมจากความว่างเปล่า โดย Companion ต้องเริ่มต้นตัวเปล่า ใช้ความทนทานจริง และคราฟต์หรือเบิกใช้เฉพาะวัตถุดิบที่มีอยู่จริงเท่านั้น
_Avoid_: Free gear, Infinite ammo, Auto-spawn items

**Party**:
กลุ่มของ Companion ภายใต้ Owner คนเดียวกัน จำกัดขนาดไม่เกิน 10 คนต่อผู้เล่นหนึ่งคน
_Avoid_: Guild, Clan, Gang

**Personality**:
ลักษณะนิสัยของ Companion ที่กำหนดโทนภาษาและบทสนทนาจำลอง (เช่น สายลุย, ร่าเริง, สุขุม)
_Avoid_: Mood, Trait, Class

**Role**:
บทบาทหน้าที่หลักของ Companion ในการต่อสู้หรือการทำงาน (เช่น แนวหน้า, นักธนู, นักขุด, ชาวนา)
_Avoid_: Job, Career, Class

**Wild Companion**:
Companion ที่สุ่มเกิดตามธรรมชาติในโลกและยังไม่มี Owner สามารถมอบอาหารหรือมรกตเพื่อชักชวนเข้า Party ได้
_Avoid_: Stray bot, Neutral NPC

**Gear Snapshot**:
ข้อมูลสำรองของอุปกรณ์สวมใส่ที่บันทึก Enchantment, ชื่อเฉพาะ และ Durability จริงไว้ใน Dynamic Property เพื่อคงสภาพไอเทมข้ามข้อจำกัดของคำสั่งสวมใส่บน Custom Entity
_Avoid_: Item cache, Fake item

**Team Chest**:
หีบหรือถังเก็บของที่ Owner กำหนดให้เป็นคลังเสบียงกลางของ Party สำหรับฝากทรัพยากรที่เก็บมาและเบิกอาหาร/ลูกธนู/เครื่องมือสำรอง
_Avoid_: Shared box, Bank

**Home Anchor**:
ตำแหน่งเตียงประจำตัวของ Companion ใช้เป็นจุดกลับฐานและจุดพักผ่อนยามค่ำคืน (ไม่ได้ใช้สำหรับคืนชีพเนื่องจากกฎ Permadeath)
_Avoid_: Respawn bed, Spawn point

**Commander Horn**:
ไอเทมสั่งการระดับ Party ใช้สำหรับสั่งเปลี่ยนโหมด, แบ่งกลุ่มตาม Role, และจัดรูปขบวนให้ Companion หลายคนพร้อมกัน
_Avoid_: Whistle, Command rod

**Formation**:
รูปแบบการจัดตำแหน่งของ Companion รอบตัว Owner ในโหมด Follow หรือ Guard ได้แก่ Guard Ring, Line และ Spread
_Avoid_: Squad layout, Positioning

**Guard Post**:
พิกัดจุดยืนเฝ้ายามของ Companion ในโหมด Guard ที่จำกัดระยะการลาดตระเวนไว้รอบจุดเดิมเพื่อป้องกันการหลงทาง
_Avoid_: Waypoint, Anchor point

**Party Roster**:
ทะเบียนข้อมูลส่วนกลางของสมาชิกใน Party (ชื่อ, พิกัด, มิติ, สถานะ, โหมด, Role) ที่คงอยู่แม้ Companion อยู่ใน Chunk ที่ถูก Unload
_Avoid_: Cache list, Entity list
