'use strict';
// 惊变100天（30% 版）— 数据：补给箱、枪械、弹药、医疗物资、配方
(function () {
  const S = self;
  if (!S.OpusMC || !S.OpusMC._prelude || !S.OpusMC.data) return;
  S.OpusMC._prelude("z100", {
    name: "惊变100天", version: "0.4.2", textures: ["z100_icon_pistol", "z100_icon_smg", "z100_icon_shotgun", "z100_icon_rifle", "z100_icon_sniper", "z100_icon_revolver", "z100_icon_ak", "z100_icon_lmg", "z100_icon_doublebarrel", "z100_icon_grenade", "z100_crate"],
    ids: {
      blocks: { z100_crate: 6100 },
      items: {
        z100_pistol: 41000, z100_smg: 41001, z100_shotgun: 41002, z100_rifle: 41003, z100_sniper: 41004,
        z100_ammo_9mm: 41005, z100_shell: 41006, z100_ammo_556: 41007, z100_ammo_762: 41008,
        z100_bandage: 41009, z100_medkit: 41010, z100_can: 41011, z100_scrap: 41012,
        z100_revolver: 41013, z100_ak: 41014, z100_lmg: 41015,
        z100_doublebarrel: 41016, z100_grenade: 41017, z100_ammo_40mm: 41018
      }
    }
  });
  S.OpusMC.data("z100", {
    tab: { name: "惊变100天", icon: "z100_pistol" },
    blocks: {
      z100_crate: { name: "空投补给箱", texture: "z100_crate", hardness: 3, tool: "pickaxe", drops: "none", light: 7 }
    },
    items: {
      z100_pistol: { name: "手枪", texture: "z100_icon_pistol", stack: 1 },
      z100_smg: { name: "冲锋枪", texture: "z100_icon_smg", stack: 1 },
      z100_shotgun: { name: "霰弹枪", texture: "z100_icon_shotgun", stack: 1 },
      z100_rifle: { name: "步枪", texture: "z100_icon_rifle", stack: 1 },
      z100_sniper: { name: "狙击枪", texture: "z100_icon_sniper", stack: 1 },
      z100_revolver: { name: "左轮手枪", texture: "z100_icon_revolver", stack: 1 },
      z100_ak: { name: "AK 步枪", texture: "z100_icon_ak", stack: 1 },
      z100_lmg: { name: "轻机枪", texture: "z100_icon_lmg", stack: 1 },
      z100_doublebarrel: { name: "双管霰弹枪", texture: "z100_icon_doublebarrel", stack: 1 },
      z100_grenade: { name: "榴弹发射器", texture: "z100_icon_grenade", stack: 1 },
      z100_ammo_9mm: { name: "9mm 子弹", texture: "minecraft:i_arrow", stack: 64 },
      z100_shell: { name: "霰弹", texture: "minecraft:i_iron_nugget", stack: 64 },
      z100_ammo_556: { name: "5.56 子弹", texture: "minecraft:i_spectral_arrow", stack: 64 },
      z100_ammo_762: { name: "7.62 子弹", texture: "minecraft:i_arrow", stack: 64 },
      z100_ammo_40mm: { name: "40mm 榴弹", texture: "minecraft:i_fire_charge", stack: 16 },
      z100_bandage: { name: "绷带", texture: "minecraft:i_paper", stack: 64 },
      z100_medkit: { name: "急救包", texture: "minecraft:i_apple", stack: 16 },
      z100_can: { name: "罐头", texture: "minecraft:i_cooked_beef", stack: 64, food: [8, 12] },
      z100_scrap: { name: "废铁", texture: "minecraft:i_iron_nugget", stack: 64 }
    },
    recipes: [
      { type: "shapeless", ingredients: ["z100_scrap", "z100_scrap", "z100_scrap", "gunpowder", "gunpowder"], result: "z100_pistol", count: 1 },
      { type: "shapeless", ingredients: ["z100_scrap", "z100_scrap", "z100_scrap", "z100_scrap", "gunpowder", "gunpowder", "iron_ingot"], result: "z100_smg", count: 1 },
      { type: "shapeless", ingredients: ["z100_scrap", "z100_scrap", "z100_scrap", "z100_scrap", "gunpowder", "gunpowder", "iron_ingot", "iron_ingot"], result: "z100_rifle", count: 1 },
      { type: "shapeless", ingredients: ["z100_scrap", "z100_scrap", "z100_scrap", "gunpowder", "gunpowder", "iron_ingot"], result: "z100_shotgun", count: 1 },
      { type: "shapeless", ingredients: ["z100_scrap", "z100_scrap", "z100_scrap", "z100_scrap", "z100_scrap", "gunpowder", "gunpowder", "iron_ingot", "glass"], result: "z100_sniper", count: 1 },
      { type: "shapeless", ingredients: ["z100_scrap", "gunpowder"], result: "z100_ammo_9mm", count: 8 },
      { type: "shapeless", ingredients: ["z100_scrap", "gunpowder", "paper"], result: "z100_shell", count: 6 },
      { type: "shapeless", ingredients: ["z100_scrap", "z100_scrap", "gunpowder"], result: "z100_ammo_556", count: 6 },
      { type: "shapeless", ingredients: ["z100_scrap", "z100_scrap", "gunpowder", "gunpowder"], result: "z100_ammo_762", count: 4 },
      { type: "shapeless", ingredients: ["paper", "paper", "string"], result: "z100_bandage", count: 2 },
      { type: "shapeless", ingredients: ["z100_bandage", "z100_bandage", "paper"], result: "z100_medkit", count: 1 },
      { type: "shapeless", ingredients: ["z100_scrap", "z100_scrap", "z100_scrap", "z100_scrap", "gunpowder", "gunpowder", "iron_ingot"], result: "z100_revolver", count: 1 },
      { type: "shapeless", ingredients: ["z100_scrap", "z100_scrap", "z100_scrap", "z100_scrap", "gunpowder", "gunpowder", "gunpowder", "iron_ingot", "iron_ingot"], result: "z100_ak", count: 1 },
      { type: "shapeless", ingredients: ["z100_scrap", "z100_scrap", "z100_scrap", "z100_scrap", "z100_scrap", "gunpowder", "gunpowder", "gunpowder", "iron_ingot"], result: "z100_lmg", count: 1 },
      { type: "shapeless", ingredients: ["z100_scrap", "z100_scrap", "z100_scrap", "z100_scrap", "gunpowder", "gunpowder", "oak_planks"], result: "z100_doublebarrel", count: 1 },
      { type: "shapeless", ingredients: ["z100_scrap", "z100_scrap", "z100_scrap", "z100_scrap", "z100_scrap", "z100_scrap", "gunpowder", "gunpowder", "iron_ingot"], result: "z100_grenade", count: 1 },
      { type: "shapeless", ingredients: ["z100_scrap", "z100_scrap", "gunpowder", "gunpowder", "iron_ingot"], result: "z100_ammo_40mm", count: 2 }
    ]
  });
})();
