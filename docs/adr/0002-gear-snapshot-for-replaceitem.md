# Serialize Gear Snapshot in Dynamic Properties for Custom Entity Equipment

In Minecraft Bedrock Script API (`@minecraft/server` 1.14), `EntityEquippableComponent` does not operate on custom mob entities, so visual/functional equipment must be applied via `replaceitem`, which strips NBT such as enchantments, custom names, and exact durability. We store a JSON **Gear Snapshot** (`typeId`, `damage`, `enchantments`, `nameTag`) per slot in entity dynamic properties whenever an item is auto-equipped, calculate durability loss in script, and reconstruct the exact `ItemStack` on unequip or death.
