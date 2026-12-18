'use strict';
// 等价交换 ProjectE（精简移植）：转化桌 + 便携式转化桌 + EMC 商店 + 暗/红物质工具防具 + 能量收集器/凝聚器。
// 贴图、转化桌界面、petransmute 音效来自 ProjectE 1.12.2 PE1.4.1；EMC 表来自 ProjectE/MC百科。
// 规则：卖过（放进火焰格）的物品才解锁购买资格；转化桌方块和便携式转化桌共用同一份 EMC 和已解锁清单。
// 暗/红物质盔甲：原版外观与能力；红物质武器/工具：充能 0-4 级 + 模式切换（屏幕左上方两个按钮）。
(function () {
  const S = self;
  if (!S.OpusMC || !S.OpusMC.code) return;
  S.OpusMC.code('pe', function (api) {
    const EMC = {"cobblestone": 1, "stone": 1, "dirt": 1, "sand": 1, "red_sand": 1, "snow": 1, "ice": 1, "end_stone": 1, "netherrack": 1, "dead_bush": 1, "seagrass": 1, "kelp": 1, "fern": 1, "oak_leaves": 1, "gravel": 4, "stick": 4, "flint": 4, "oak_planks": 8, "cactus": 8, "vine": 8, "string": 12, "granite": 16, "diorite": 16, "andesite": 16, "clay_ball": 16, "ink_sac": 16, "wheat_seeds": 16, "beetroot_seeds": 16, "wheat": 24, "nether_wart": 24, "red_mushroom": 32, "brown_mushroom": 32, "sugar_cane": 32, "bamboo": 32, "rotten_flesh": 32, "slime_ball": 32, "egg": 32, "oak_log": 32, "spruce_log": 32, "birch_log": 32, "jungle_log": 32, "acacia_log": 32, "dark_oak_log": 32, "oak_sapling": 32, "feather": 48, "white_wool": 48, "obsidian": 64, "porkchop": 64, "raw_porkchop": 64, "beef": 64, "raw_beef": 64, "chicken": 64, "raw_chicken": 64, "mutton": 64, "raw_mutton": 64, "rabbit": 64, "raw_rabbit": 64, "cod": 64, "salmon": 64, "tropical_fish": 64, "pufferfish": 64, "poisonous_potato": 64, "cocoa_beans": 64, "carrot": 64, "beetroot": 64, "potato": 64, "redstone": 64, "leather": 64, "apple": 128, "sponge": 128, "magma_block": 128, "rabbit_foot": 128, "spider_eye": 128, "coal": 128, "bone": 144, "pumpkin": 144, "chorus_fruit": 192, "gunpowder": 192, "saddle": 192, "name_tag": 192, "quartz": 256, "iron_ingot": 256, "glowstone_dust": 384, "prismarine_shard": 512, "prismarine_crystals": 512, "lapis_lazuli": 864, "ender_pearl": 1024, "blaze_rod": 1536, "gold_ingot": 2048, "ghast_tear": 4096, "diamond": 8192, "emerald": 16384, "nether_star": 139264, "dragon_egg": 262144, "glowstone": 1536, "redstone_block": 576, "coal_block": 1152, "iron_block": 2304, "gold_block": 18432, "diamond_block": 73728, "emerald_block": 147456, "lapis_block": 7776, "furnace": 8, "chest": 64, "glass": 1, "pe_philosophers_stone": 9984, "pe_dark_matter": 139264, "pe_red_matter": 466944, "pe_fuel_coal": 512, "pe_fuel_mobius": 2048, "pe_fuel_aeternalis": 8192, "pe_klein_ein": 24576, "pe_klein_zwei": 98304, "pe_klein_drei": 393216, "pe_klein_vier": 1572864, "pe_klein_sphere": 6291456, "pe_klein_omega": 25165824, "pe_transmutation_table": 260, "pe_condenser_mk1": 42011, "pe_matter_block_dark": 1253376, "pe_matter_block_red": 4202496, "pe_fuel_block_coal": 4608, "pe_fuel_block_mobius": 18432, "pe_fuel_block_aeternalis": 73728, "acacia_boat": 40, "acacia_button": 8, "acacia_chest_boat": 104, "acacia_door": 16, "acacia_fence": 13, "acacia_fence_gate": 32, "acacia_hanging_sign": 136, "acacia_leaves": 1, "acacia_planks": 8, "acacia_pressure_plate": 16, "acacia_sapling": 32, "acacia_shelf": 32, "acacia_sign": 17, "acacia_slab": 4, "acacia_stairs": 12, "acacia_trapdoor": 24, "acacia_wood": 32, "activator_rail": 268, "allium": 16, "amethyst_block": 512, "amethyst_cluster": 1024, "amethyst_shard": 128, "ancient_debris": 4096, "andesite_slab": 8, "andesite_stairs": 16, "andesite_wall": 16, "angler_pottery_sherd": 256, "anvil": 7936, "archer_pottery_sherd": 256, "armadillo_scute": 2048, "armor_stand": 25, "arms_up_pottery_sherd": 256, "arrow": 14, "axolotl_bucket": 1024, "azalea": 32, "azalea_leaves": 1, "azure_bluet": 16, "baked_potato": 64, "bamboo_block": 288, "bamboo_button": 16, "bamboo_chest_raft": 144, "bamboo_door": 32, "bamboo_fence": 24, "bamboo_fence_gate": 48, "bamboo_hanging_sign": 136, "bamboo_mosaic": 16, "bamboo_mosaic_slab": 8, "bamboo_mosaic_stairs": 24, "bamboo_planks": 16, "bamboo_pressure_plate": 32, "bamboo_raft": 80, "bamboo_shelf": 32, "bamboo_sign": 33, "bamboo_slab": 8, "bamboo_stairs": 24, "bamboo_trapdoor": 48, "barrel": 56, "basalt": 16, "beacon": 139461, "bee_nest": 1024, "beehive": 1024, "beetroot_soup": 390, "bell": 1024, "big_dripleaf": 16, "birch_boat": 40, "birch_button": 8, "birch_chest_boat": 104, "birch_door": 16, "birch_fence": 13, "birch_fence_gate": 32, "birch_hanging_sign": 136, "birch_leaves": 1, "birch_planks": 8, "birch_pressure_plate": 16, "birch_sapling": 32, "birch_shelf": 32, "birch_sign": 17, "birch_slab": 4, "birch_stairs": 12, "birch_trapdoor": 24, "birch_wood": 32, "black_banner": 292, "black_bed": 168, "black_bundle": 256, "black_candle": 284, "black_carpet": 32, "black_concrete": 4, "black_concrete_powder": 4, "black_dye": 16, "black_glazed_terracotta": 66, "black_harness": 1024, "black_shulker_box": 2048, "black_stained_glass": 3, "black_stained_glass_pane": 1, "black_terracotta": 66, "black_wool": 48, "blackstone": 16, "blackstone_slab": 8, "blackstone_stairs": 16, "blackstone_wall": 16, "blade_pottery_sherd": 256, "blast_furnace": 1291, "blaze_powder": 768, "blue_banner": 292, "blue_bed": 168, "blue_bundle": 256, "blue_candle": 284, "blue_carpet": 32, "blue_concrete": 4, "blue_concrete_powder": 4, "blue_dye": 16, "blue_egg": 32, "blue_glazed_terracotta": 66, "blue_harness": 1024, "blue_ice": 81, "blue_orchid": 16, "blue_shulker_box": 2048, "blue_stained_glass": 3, "blue_stained_glass_pane": 1, "blue_terracotta": 66, "blue_wool": 48, "bolt_armor_trim_smithing_template": 2048, "bone_block": 144, "bone_meal": 16, "book": 160, "bookshelf": 528, "bordure_indented_banner_pattern": 40, "bow": 48, "bowl": 6, "brain_coral": 16, "brain_coral_block": 64, "brain_coral_fan": 8, "bread": 72, "breeze_rod": 4096, "brewer_pottery_sherd": 256, "brewing_stand": 1539, "brick": 16, "brick_slab": 32, "brick_stairs": 64, "brick_wall": 64, "bricks": 64, "brown_banner": 292, "brown_bed": 168, "brown_bundle": 256, "brown_candle": 284, "brown_carpet": 32, "brown_concrete": 4, "brown_concrete_powder": 4, "brown_dye": 16, "brown_egg": 32, "brown_glazed_terracotta": 66, "brown_harness": 1024, "brown_mushroom_block": 32, "brown_shulker_box": 2048, "brown_stained_glass": 3, "brown_stained_glass_pane": 1, "brown_terracotta": 66, "brown_wool": 48, "brush": 308, "bubble_coral": 16, "bubble_coral_block": 64, "bubble_coral_fan": 8, "bucket": 768, "budding_amethyst": 512, "bundle": 76, "burn_pottery_sherd": 256, "bush": 1, "cactus_flower": 16, "cake": 3840, "calcite": 1, "calibrated_sculk_sensor": 4096, "campfire": 140, "candle": 268, "carrot_on_a_stick": 100, "cartography_table": 96, "carved_pumpkin": 144, "cauldron": 1792, "chainmail_boots": 1024, "chainmail_chestplate": 2048, "chainmail_helmet": 1280, "chainmail_leggings": 1792, "charcoal": 32, "cherry_boat": 40, "cherry_button": 8, "cherry_chest_boat": 104, "cherry_door": 16, "cherry_fence": 13, "cherry_fence_gate": 32, "cherry_hanging_sign": 136, "cherry_leaves": 1, "cherry_log": 32, "cherry_planks": 8, "cherry_pressure_plate": 16, "cherry_sapling": 32, "cherry_shelf": 32, "cherry_sign": 17, "cherry_slab": 4, "cherry_stairs": 12, "cherry_trapdoor": 24, "cherry_wood": 32, "chest_minecart": 1344, "chipped_anvil": 7936, "chiseled_bookshelf": 60, "chiseled_cinnabar": 1, "chiseled_copper": 576, "chiseled_deepslate": 1, "chiseled_nether_bricks": 4, "chiseled_polished_blackstone": 16, "chiseled_quartz_block": 1024, "chiseled_red_sandstone": 4, "chiseled_resin_bricks": 32, "chiseled_sandstone": 4, "chiseled_stone_bricks": 1, "chiseled_sulfur": 1, "chiseled_tuff": 1, "chiseled_tuff_bricks": 1, "chorus_flower": 192, "chorus_plant": 192, "cinnabar": 64, "cinnabar_brick_slab": 32, "cinnabar_brick_stairs": 64, "cinnabar_brick_wall": 64, "cinnabar_bricks": 64, "cinnabar_slab": 32, "cinnabar_stairs": 64, "cinnabar_wall": 64, "clay": 64, "clock": 8256, "closed_eyeblossom": 16, "coal_ore": 128, "coarse_dirt": 1, "coast_armor_trim_smithing_template": 2048, "cobbled_deepslate": 1, "cobbled_deepslate_slab": 1, "cobbled_deepslate_stairs": 1, "cobbled_deepslate_wall": 1, "cobblestone_slab": 1, "cobblestone_stairs": 1, "cobblestone_wall": 1, "cobweb": 48, "cod_bucket": 832, "comparator": 463, "compass": 1088, "composter": 28, "conduit": 49152, "cooked_beef": 64, "cooked_chicken": 64, "cooked_cod": 64, "cooked_mutton": 64, "cooked_porkchop": 64, "cooked_rabbit": 64, "cooked_salmon": 64, "cookie": 14, "copper_axe": 776, "copper_bars": 96, "copper_block": 2304, "copper_boots": 1024, "copper_bulb": 2128, "copper_chain": 312, "copper_chest": 2112, "copper_chestplate": 2048, "copper_door": 512, "copper_golem_statue": 2304, "copper_grate": 576, "copper_helmet": 1280, "copper_hoe": 520, "copper_horse_armor": 4096, "copper_ingot": 256, "copper_lantern": 272, "copper_leggings": 1792, "copper_nautilus_armor": 4096, "copper_nugget": 28, "copper_ore": 256, "copper_pickaxe": 776, "copper_shovel": 264, "copper_spear": 264, "copper_sword": 516, "copper_torch": 48, "copper_trapdoor": 1024, "cornflower": 16, "cracked_deepslate_bricks": 1, "cracked_deepslate_tiles": 1, "cracked_nether_bricks": 4, "cracked_polished_blackstone_bricks": 16, "cracked_stone_bricks": 1, "crafter": 1511, "crafting_table": 32, "creaking_heart": 136, "creeper_banner_pattern": 544, "creeper_head": 512, "crimson_button": 8, "crimson_door": 16, "crimson_fence": 13, "crimson_fence_gate": 32, "crimson_fungus": 32, "crimson_hanging_sign": 136, "crimson_hyphae": 32, "crimson_nylium": 1, "crimson_planks": 8, "crimson_pressure_plate": 16, "crimson_roots": 1, "crimson_shelf": 32, "crimson_sign": 17, "crimson_slab": 4, "crimson_stairs": 12, "crimson_stem": 32, "crimson_trapdoor": 24, "crossbow": 426, "crying_obsidian": 1024, "cut_copper": 576, "cut_copper_slab": 288, "cut_copper_stairs": 576, "cut_red_sandstone": 4, "cut_red_sandstone_slab": 2, "cut_sandstone": 4, "cut_sandstone_slab": 2, "cyan_banner": 292, "cyan_bed": 168, "cyan_bundle": 256, "cyan_candle": 284, "cyan_carpet": 32, "cyan_concrete": 4, "cyan_concrete_powder": 4, "cyan_dye": 16, "cyan_glazed_terracotta": 66, "cyan_harness": 1024, "cyan_shulker_box": 2048, "cyan_stained_glass": 3, "cyan_stained_glass_pane": 1, "cyan_terracotta": 66, "cyan_wool": 48, "damaged_anvil": 7936, "dandelion": 16, "danger_pottery_sherd": 256, "dark_oak_boat": 40, "dark_oak_button": 8, "dark_oak_chest_boat": 104, "dark_oak_door": 16, "dark_oak_fence": 13, "dark_oak_fence_gate": 32, "dark_oak_hanging_sign": 136, "dark_oak_leaves": 1, "dark_oak_planks": 8, "dark_oak_pressure_plate": 16, "dark_oak_sapling": 32, "dark_oak_shelf": 32, "dark_oak_sign": 17, "dark_oak_slab": 4, "dark_oak_stairs": 12, "dark_oak_trapdoor": 24, "dark_oak_wood": 32, "dark_prismarine": 4112, "dark_prismarine_slab": 2056, "dark_prismarine_stairs": 4112, "daylight_detector": 783, "dead_brain_coral": 16, "dead_brain_coral_block": 64, "dead_brain_coral_fan": 8, "dead_bubble_coral": 16, "dead_bubble_coral_block": 64, "dead_bubble_coral_fan": 8, "dead_fire_coral": 16, "dead_fire_coral_block": 64, "dead_fire_coral_fan": 8, "dead_horn_coral": 16, "dead_horn_coral_block": 64, "dead_horn_coral_fan": 8, "dead_tube_coral": 16, "dead_tube_coral_block": 64, "dead_tube_coral_fan": 8, "decorated_pot": 64, "deepslate": 1, "deepslate_brick_slab": 1, "deepslate_brick_stairs": 1, "deepslate_brick_wall": 1, "deepslate_bricks": 1, "deepslate_coal_ore": 128, "deepslate_copper_ore": 256, "deepslate_diamond_ore": 8192, "deepslate_emerald_ore": 16384, "deepslate_gold_ore": 2048, "deepslate_iron_ore": 256, "deepslate_lapis_ore": 864, "deepslate_redstone_ore": 64, "deepslate_tile_slab": 1, "deepslate_tile_stairs": 1, "deepslate_tile_wall": 1, "deepslate_tiles": 1, "detector_rail": 267, "diamond_axe": 24584, "diamond_boots": 32768, "diamond_chestplate": 65536, "diamond_helmet": 40960, "diamond_hoe": 16392, "diamond_horse_armor": 65536, "diamond_leggings": 57344, "diamond_nautilus_armor": 65536, "diamond_ore": 8192, "diamond_pickaxe": 24584, "diamond_shovel": 8200, "diamond_spear": 8200, "diamond_sword": 16388, "diorite_slab": 8, "diorite_stairs": 16, "diorite_wall": 16, "dirt_path": 1, "dispenser": 119, "dragon_breath": 1024, "dragon_head": 16384, "dried_ghast": 256, "dried_kelp": 48, "dried_kelp_block": 192, "dripstone_block": 1, "dropper": 71, "dune_armor_trim_smithing_template": 2048, "echo_shard": 4096, "elytra": 16384, "emerald_ore": 16384, "enchanted_golden_apple": 32768, "enchanting_table": 16800, "end_crystal": 16384, "end_portal_frame": 32768, "end_rod": 432, "end_stone_brick_slab": 1, "end_stone_brick_stairs": 1, "end_stone_brick_wall": 1, "end_stone_bricks": 1, "ender_chest": 2304, "ender_eye": 1792, "experience_bottle": 64, "explorer_pottery_sherd": 256, "exposed_chiseled_copper": 576, "exposed_copper": 2304, "exposed_copper_bars": 96, "exposed_copper_bulb": 2128, "exposed_copper_chain": 312, "exposed_copper_chest": 2112, "exposed_copper_door": 512, "exposed_copper_golem_statue": 2304, "exposed_copper_grate": 576, "exposed_copper_lantern": 272, "exposed_copper_trapdoor": 1024, "exposed_cut_copper": 576, "exposed_cut_copper_slab": 288, "exposed_cut_copper_stairs": 576, "exposed_lightning_rod": 768, "eye_armor_trim_smithing_template": 2048, "farmland": 1, "fermented_spider_eye": 192, "field_masoned_banner_pattern": 96, "filled_map": 64, "fire_charge": 373, "fire_coral": 16, "fire_coral_block": 64, "fire_coral_fan": 8, "firefly_bush": 8, "firework_rocket": 74, "firework_star": 64, "fishing_rod": 36, "fletching_table": 40, "flint_and_steel": 260, "flow_armor_trim_smithing_template": 2048, "flow_banner_pattern": 1024, "flow_pottery_sherd": 256, "flower_banner_pattern": 48, "flower_pot": 48, "flowering_azalea": 32, "flowering_azalea_leaves": 1, "friend_pottery_sherd": 256, "frogspawn": 16, "furnace_minecart": 1288, "gilded_blackstone": 1024, "glass_bottle": 64, "glass_pane": 1, "glistering_melon_slice": 512, "globe_banner_pattern": 1024, "glow_berries": 16, "glow_ink_sac": 64, "glow_item_frame": 160, "glow_lichen": 8, "goat_horn": 1024, "gold_nugget": 227, "gold_ore": 2048, "golden_apple": 16512, "golden_axe": 6152, "golden_boots": 8192, "golden_carrot": 1880, "golden_chestplate": 16384, "golden_dandelion": 16, "golden_helmet": 10240, "golden_hoe": 4104, "golden_horse_armor": 16384, "golden_leggings": 14336, "golden_nautilus_armor": 16384, "golden_pickaxe": 6152, "golden_shovel": 2056, "golden_spear": 2056, "golden_sword": 4100, "granite_slab": 8, "granite_stairs": 16, "granite_wall": 16, "grass_block": 1, "gray_banner": 292, "gray_bed": 168, "gray_bundle": 256, "gray_candle": 284, "gray_carpet": 32, "gray_concrete": 4, "gray_concrete_powder": 4, "gray_dye": 16, "gray_glazed_terracotta": 66, "gray_harness": 1024, "gray_shulker_box": 2048, "gray_stained_glass": 3, "gray_stained_glass_pane": 1, "gray_terracotta": 66, "gray_wool": 48, "green_banner": 292, "green_bed": 168, "green_bundle": 256, "green_candle": 284, "green_carpet": 32, "green_concrete": 4, "green_concrete_powder": 4, "green_dye": 16, "green_glazed_terracotta": 66, "green_harness": 1024, "green_shulker_box": 2048, "green_stained_glass": 3, "green_stained_glass_pane": 1, "green_terracotta": 66, "green_wool": 48, "grindstone": 25, "guster_banner_pattern": 1024, "guster_pottery_sherd": 256, "hanging_roots": 1, "hay_block": 216, "heart_of_the_sea": 32768, "heart_pottery_sherd": 256, "heartbreak_pottery_sherd": 256, "heavy_core": 32768, "heavy_weighted_pressure_plate": 512, "honey_block": 1024, "honey_bottle": 256, "honeycomb": 256, "honeycomb_block": 1024, "hopper": 1344, "hopper_minecart": 2624, "horn_coral": 16, "horn_coral_block": 64, "horn_coral_fan": 8, "host_armor_trim_smithing_template": 2048, "howl_pottery_sherd": 256, "infested_chiseled_stone_bricks": 1, "infested_cobblestone": 1, "infested_cracked_stone_bricks": 1, "infested_deepslate": 1, "infested_mossy_stone_bricks": 1, "infested_stone": 1, "infested_stone_bricks": 1, "iron_axe": 776, "iron_bars": 96, "iron_boots": 1024, "iron_chain": 312, "iron_chestplate": 2048, "iron_door": 512, "iron_helmet": 1280, "iron_hoe": 520, "iron_horse_armor": 4096, "iron_leggings": 1792, "iron_nautilus_armor": 4096, "iron_nugget": 28, "iron_ore": 256, "iron_pickaxe": 776, "iron_shovel": 264, "iron_spear": 264, "iron_sword": 516, "iron_trapdoor": 1024, "item_frame": 96, "jack_o_lantern": 160, "jukebox": 8256, "jungle_boat": 40, "jungle_button": 8, "jungle_chest_boat": 104, "jungle_door": 16, "jungle_fence": 13, "jungle_fence_gate": 32, "jungle_hanging_sign": 136, "jungle_leaves": 1, "jungle_planks": 8, "jungle_pressure_plate": 16, "jungle_sapling": 32, "jungle_shelf": 32, "jungle_sign": 17, "jungle_slab": 4, "jungle_stairs": 12, "jungle_trapdoor": 24, "jungle_wood": 32, "ladder": 9, "lantern": 265, "lapis_ore": 864, "large_amethyst_bud": 512, "large_fern": 1, "lava_bucket": 768, "lead": 30, "leaf_litter": 1, "leather_boots": 256, "leather_chestplate": 512, "leather_helmet": 320, "leather_horse_armor": 2048, "leather_leggings": 448, "lectern": 544, "lever": 5, "light_blue_banner": 292, "light_blue_bed": 168, "light_blue_bundle": 256, "light_blue_candle": 284, "light_blue_carpet": 32, "light_blue_concrete": 4, "light_blue_concrete_powder": 4, "light_blue_dye": 16, "light_blue_glazed_terracotta": 66, "light_blue_harness": 1024, "light_blue_shulker_box": 2048, "light_blue_stained_glass": 3, "light_blue_stained_glass_pane": 1, "light_blue_terracotta": 66, "light_blue_wool": 48, "light_gray_banner": 292, "light_gray_bed": 168, "light_gray_bundle": 256, "light_gray_candle": 284, "light_gray_carpet": 32, "light_gray_concrete": 4, "light_gray_concrete_powder": 4, "light_gray_dye": 16, "light_gray_glazed_terracotta": 66, "light_gray_harness": 1024, "light_gray_shulker_box": 2048, "light_gray_stained_glass": 3, "light_gray_stained_glass_pane": 1, "light_gray_terracotta": 66, "light_gray_wool": 48, "light_weighted_pressure_plate": 4096, "lightning_rod": 768, "lilac": 32, "lily_of_the_valley": 16, "lily_pad": 8, "lime_banner": 292, "lime_bed": 168, "lime_bundle": 256, "lime_candle": 284, "lime_carpet": 32, "lime_concrete": 4, "lime_concrete_powder": 4, "lime_dye": 16, "lime_glazed_terracotta": 66, "lime_harness": 1024, "lime_shulker_box": 2048, "lime_stained_glass": 3, "lime_stained_glass_pane": 1, "lime_terracotta": 66, "lime_wool": 48, "lodestone": 264, "loom": 40, "mace": 36864, "magenta_banner": 292, "magenta_bed": 168, "magenta_bundle": 256, "magenta_candle": 284, "magenta_carpet": 32, "magenta_concrete": 4, "magenta_concrete_powder": 4, "magenta_dye": 16, "magenta_glazed_terracotta": 66, "magenta_harness": 1024, "magenta_shulker_box": 2048, "magenta_stained_glass": 3, "magenta_stained_glass_pane": 1, "magenta_terracotta": 66, "magenta_wool": 48, "magma_cream": 800, "mangrove_boat": 40, "mangrove_button": 8, "mangrove_chest_boat": 104, "mangrove_door": 16, "mangrove_fence": 13, "mangrove_fence_gate": 32, "mangrove_hanging_sign": 136, "mangrove_leaves": 1, "mangrove_log": 32, "mangrove_planks": 8, "mangrove_pressure_plate": 16, "mangrove_propagule": 32, "mangrove_roots": 1, "mangrove_shelf": 32, "mangrove_sign": 17, "mangrove_slab": 4, "mangrove_stairs": 12, "mangrove_trapdoor": 24, "mangrove_wood": 32, "map": 64, "medium_amethyst_bud": 256, "melon": 144, "melon_seeds": 16, "melon_slice": 16, "milk_bucket": 832, "minecart": 1280, "miner_pottery_sherd": 256, "mojang_banner_pattern": 32800, "moss_block": 16, "moss_carpet": 1, "mossy_cobblestone": 9, "mossy_cobblestone_slab": 4, "mossy_cobblestone_stairs": 9, "mossy_cobblestone_wall": 9, "mossy_stone_brick_slab": 4, "mossy_stone_brick_stairs": 9, "mossy_stone_brick_wall": 9, "mossy_stone_bricks": 9, "mourner_pottery_sherd": 256, "mud": 1, "mud_brick_slab": 12, "mud_brick_stairs": 25, "mud_brick_wall": 25, "mud_bricks": 25, "muddy_mangrove_roots": 2, "mushroom_stem": 32, "mushroom_stew": 70, "mycelium": 1, "nautilus_shell": 2048, "nether_brick": 1, "nether_brick_fence": 3, "nether_brick_slab": 2, "nether_brick_stairs": 4, "nether_brick_wall": 4, "nether_bricks": 4, "nether_gold_ore": 2048, "nether_quartz_ore": 256, "nether_sprouts": 1, "nether_wart_block": 216, "netherite_axe": 49160, "netherite_block": 221184, "netherite_boots": 57344, "netherite_chestplate": 90112, "netherite_helmet": 65536, "netherite_hoe": 40968, "netherite_horse_armor": 131072, "netherite_ingot": 24576, "netherite_leggings": 81920, "netherite_nautilus_armor": 131072, "netherite_pickaxe": 49160, "netherite_scrap": 4096, "netherite_shovel": 32776, "netherite_spear": 32776, "netherite_sword": 40964, "netherite_upgrade_smithing_template": 4096, "note_block": 128, "oak_boat": 40, "oak_button": 8, "oak_chest_boat": 104, "oak_door": 16, "oak_fence": 13, "oak_fence_gate": 32, "oak_hanging_sign": 136, "oak_pressure_plate": 16, "oak_shelf": 32, "oak_sign": 17, "oak_slab": 4, "oak_stairs": 12, "oak_trapdoor": 24, "oak_wood": 32, "observer": 390, "ochre_froglight": 512, "ominous_bottle": 4096, "ominous_trial_key": 8192, "open_eyeblossom": 16, "orange_banner": 292, "orange_bed": 168, "orange_bundle": 256, "orange_candle": 284, "orange_carpet": 32, "orange_concrete": 4, "orange_concrete_powder": 4, "orange_dye": 16, "orange_glazed_terracotta": 66, "orange_harness": 1024, "orange_shulker_box": 2048, "orange_stained_glass": 3, "orange_stained_glass_pane": 1, "orange_terracotta": 66, "orange_tulip": 16, "orange_wool": 48, "oxeye_daisy": 16, "oxidized_chiseled_copper": 576, "oxidized_copper": 2304, "oxidized_copper_bars": 96, "oxidized_copper_bulb": 2128, "oxidized_copper_chain": 312, "oxidized_copper_chest": 2112, "oxidized_copper_door": 512, "oxidized_copper_golem_statue": 2304, "oxidized_copper_grate": 576, "oxidized_copper_lantern": 272, "oxidized_copper_trapdoor": 1024, "oxidized_cut_copper": 576, "oxidized_cut_copper_slab": 288, "oxidized_cut_copper_stairs": 576, "oxidized_lightning_rod": 768, "packed_ice": 9, "packed_mud": 25, "painting": 80, "pale_hanging_moss": 1, "pale_moss_block": 16, "pale_moss_carpet": 1, "pale_oak_boat": 40, "pale_oak_button": 8, "pale_oak_chest_boat": 104, "pale_oak_door": 16, "pale_oak_fence": 13, "pale_oak_fence_gate": 32, "pale_oak_hanging_sign": 136, "pale_oak_leaves": 1, "pale_oak_log": 32, "pale_oak_planks": 8, "pale_oak_pressure_plate": 16, "pale_oak_sapling": 32, "pale_oak_shelf": 32, "pale_oak_sign": 17, "pale_oak_slab": 4, "pale_oak_stairs": 12, "pale_oak_trapdoor": 24, "pale_oak_wood": 32, "paper": 32, "pearlescent_froglight": 512, "peony": 32, "petrified_oak_slab": 4, "phantom_membrane": 1024, "piglin_banner_pattern": 1024, "piglin_head": 512, "pink_banner": 292, "pink_bed": 168, "pink_bundle": 256, "pink_candle": 284, "pink_carpet": 32, "pink_concrete": 4, "pink_concrete_powder": 4, "pink_dye": 16, "pink_glazed_terracotta": 66, "pink_harness": 1024, "pink_petals": 8, "pink_shulker_box": 2048, "pink_stained_glass": 3, "pink_stained_glass_pane": 1, "pink_terracotta": 66, "pink_tulip": 16, "pink_wool": 48, "piston": 348, "pitcher_plant": 32, "pitcher_pod": 32, "player_head": 512, "plenty_pottery_sherd": 256, "podzol": 1, "pointed_dripstone": 1, "polished_andesite": 16, "polished_andesite_slab": 8, "polished_andesite_stairs": 16, "polished_basalt": 16, "polished_blackstone": 16, "polished_blackstone_brick_slab": 8, "polished_blackstone_brick_stairs": 16, "polished_blackstone_brick_wall": 16, "polished_blackstone_bricks": 16, "polished_blackstone_button": 16, "polished_blackstone_pressure_plate": 32, "polished_blackstone_slab": 8, "polished_blackstone_stairs": 16, "polished_blackstone_wall": 16, "polished_cinnabar": 64, "polished_cinnabar_slab": 32, "polished_cinnabar_stairs": 64, "polished_cinnabar_wall": 64, "polished_deepslate": 1, "polished_deepslate_slab": 1, "polished_deepslate_stairs": 1, "polished_deepslate_wall": 1, "polished_diorite": 16, "polished_diorite_slab": 8, "polished_diorite_stairs": 16, "polished_granite": 16, "polished_granite_slab": 8, "polished_granite_stairs": 16, "polished_sulfur": 16, "polished_sulfur_slab": 8, "polished_sulfur_stairs": 16, "polished_sulfur_wall": 16, "polished_tuff": 1, "polished_tuff_slab": 1, "polished_tuff_stairs": 1, "polished_tuff_wall": 1, "popped_chorus_fruit": 192, "poppy": 16, "potent_sulfur": 16, "powder_snow_bucket": 768, "powered_rail": 2059, "prismarine": 2048, "prismarine_brick_slab": 2304, "prismarine_brick_stairs": 4608, "prismarine_bricks": 4608, "prismarine_slab": 1024, "prismarine_stairs": 2048, "prismarine_wall": 2048, "prize_pottery_sherd": 256, "pufferfish_bucket": 832, "pumpkin_pie": 208, "pumpkin_seeds": 16, "purple_banner": 292, "purple_bed": 168, "purple_bundle": 256, "purple_candle": 284, "purple_carpet": 32, "purple_concrete": 4, "purple_concrete_powder": 4, "purple_dye": 16, "purple_glazed_terracotta": 66, "purple_harness": 1024, "purple_shulker_box": 2048, "purple_stained_glass": 3, "purple_stained_glass_pane": 1, "purple_terracotta": 66, "purple_wool": 48, "purpur_block": 192, "purpur_pillar": 192, "purpur_slab": 96, "purpur_stairs": 192, "quartz_block": 1024, "quartz_bricks": 1024, "quartz_pillar": 1024, "quartz_slab": 512, "quartz_stairs": 1024, "rabbit_hide": 16, "rabbit_stew": 230, "rail": 96, "raiser_armor_trim_smithing_template": 2048, "raw_copper": 256, "raw_copper_block": 2304, "raw_gold": 2048, "raw_gold_block": 18432, "raw_iron": 256, "raw_iron_block": 2304, "recovery_compass": 33856, "red_banner": 292, "red_bed": 168, "red_bundle": 256, "red_candle": 284, "red_carpet": 32, "red_concrete": 4, "red_concrete_powder": 4, "red_dye": 16, "red_glazed_terracotta": 66, "red_harness": 1024, "red_mushroom_block": 32, "red_nether_brick_slab": 25, "red_nether_brick_stairs": 50, "red_nether_brick_wall": 50, "red_nether_bricks": 50, "red_sandstone": 4, "red_sandstone_slab": 2, "red_sandstone_stairs": 4, "red_sandstone_wall": 4, "red_shulker_box": 2048, "red_stained_glass": 3, "red_stained_glass_pane": 1, "red_terracotta": 66, "red_tulip": 16, "red_wool": 48, "redstone_lamp": 1792, "redstone_ore": 64, "redstone_torch": 68, "reinforced_deepslate": 1024, "repeater": 203, "resin_block": 72, "resin_brick": 8, "resin_brick_slab": 16, "resin_brick_stairs": 32, "resin_brick_wall": 32, "resin_bricks": 32, "resin_clump": 8, "respawn_anchor": 10752, "rib_armor_trim_smithing_template": 2048, "rooted_dirt": 1, "rose_bush": 32, "salmon_bucket": 832, "sandstone": 4, "sandstone_slab": 2, "sandstone_stairs": 4, "sandstone_wall": 4, "scaffolding": 34, "scrape_pottery_sherd": 256, "sculk": 16, "sculk_catalyst": 4096, "sculk_sensor": 4096, "sculk_shrieker": 4096, "sculk_vein": 16, "sea_lantern": 4608, "sea_pickle": 16, "sentry_armor_trim_smithing_template": 2048, "shaper_armor_trim_smithing_template": 2048, "sheaf_pottery_sherd": 256, "shears": 512, "shelter_pottery_sherd": 256, "shield": 304, "short_dry_grass": 1, "short_grass": 1, "shroomlight": 512, "shulker_box": 4160, "shulker_shell": 2048, "silence_armor_trim_smithing_template": 2048, "skeleton_skull": 512, "skull_banner_pattern": 4128, "skull_pottery_sherd": 256, "slime_block": 288, "small_amethyst_bud": 128, "small_dripleaf": 16, "smithing_table": 544, "smoker": 136, "smooth_basalt": 16, "smooth_quartz": 1024, "smooth_quartz_slab": 512, "smooth_quartz_stairs": 1024, "smooth_red_sandstone": 4, "smooth_red_sandstone_slab": 2, "smooth_red_sandstone_stairs": 4, "smooth_sandstone": 4, "smooth_sandstone_slab": 2, "smooth_sandstone_stairs": 4, "smooth_stone": 1, "smooth_stone_slab": 1, "sniffer_egg": 16384, "snort_pottery_sherd": 256, "snout_armor_trim_smithing_template": 2048, "snow_block": 4, "snowball": 1, "soul_campfire": 124, "soul_lantern": 269, "soul_sand": 16, "soul_soil": 16, "soul_torch": 45, "spectral_arrow": 775, "spire_armor_trim_smithing_template": 2048, "spore_blossom": 32, "spruce_boat": 40, "spruce_button": 8, "spruce_chest_boat": 104, "spruce_door": 16, "spruce_fence": 13, "spruce_fence_gate": 32, "spruce_hanging_sign": 136, "spruce_leaves": 1, "spruce_planks": 8, "spruce_pressure_plate": 16, "spruce_sapling": 32, "spruce_shelf": 32, "spruce_sign": 17, "spruce_slab": 4, "spruce_stairs": 12, "spruce_trapdoor": 24, "spruce_wood": 32, "spyglass": 640, "sticky_piston": 380, "stone_axe": 11, "stone_brick_slab": 1, "stone_brick_stairs": 1, "stone_brick_wall": 1, "stone_bricks": 1, "stone_button": 1, "stone_hoe": 10, "stone_pickaxe": 11, "stone_pressure_plate": 2, "stone_shovel": 9, "stone_slab": 1, "stone_spear": 9, "stone_stairs": 1, "stone_sword": 6, "stonecutter": 259, "stripped_acacia_log": 32, "stripped_acacia_wood": 32, "stripped_bamboo_block": 32, "stripped_birch_log": 32, "stripped_birch_wood": 32, "stripped_cherry_log": 32, "stripped_cherry_wood": 32, "stripped_crimson_hyphae": 32, "stripped_crimson_stem": 32, "stripped_dark_oak_log": 32, "stripped_dark_oak_wood": 32, "stripped_jungle_log": 32, "stripped_jungle_wood": 32, "stripped_mangrove_log": 32, "stripped_mangrove_wood": 32, "stripped_oak_log": 32, "stripped_oak_wood": 32, "stripped_pale_oak_log": 32, "stripped_pale_oak_wood": 32, "stripped_spruce_log": 32, "stripped_spruce_wood": 32, "stripped_warped_hyphae": 32, "stripped_warped_stem": 32, "sugar": 32, "sulfur": 16, "sulfur_brick_slab": 8, "sulfur_brick_stairs": 16, "sulfur_brick_wall": 16, "sulfur_bricks": 16, "sulfur_slab": 8, "sulfur_spike": 16, "sulfur_stairs": 16, "sulfur_wall": 16, "sunflower": 32, "suspicious_gravel": 4, "suspicious_sand": 1, "suspicious_stew": 86, "sweet_berries": 16, "tadpole_bucket": 800, "tall_dry_grass": 1, "tall_grass": 1, "target": 472, "terracotta": 64, "tide_armor_trim_smithing_template": 2048, "tinted_glass": 512, "tnt": 968, "tnt_minecart": 2248, "torch": 41, "torchflower": 16, "torchflower_seeds": 16, "totem_of_undying": 16384, "trapped_chest": 198, "trial_key": 4096, "trial_spawner": 16384, "trident": 16384, "tripwire_hook": 134, "tropical_fish_bucket": 832, "tube_coral": 16, "tube_coral_block": 64, "tube_coral_fan": 8, "tuff": 1, "tuff_brick_slab": 1, "tuff_brick_stairs": 1, "tuff_brick_wall": 1, "tuff_bricks": 1, "tuff_slab": 1, "tuff_stairs": 1, "tuff_wall": 1, "turtle_egg": 1024, "turtle_helmet": 10240, "turtle_scute": 2048, "twisting_vines": 8, "vault": 32768, "verdant_froglight": 512, "vex_armor_trim_smithing_template": 2048, "ward_armor_trim_smithing_template": 2048, "warped_button": 8, "warped_door": 16, "warped_fence": 13, "warped_fence_gate": 32, "warped_fungus": 32, "warped_fungus_on_a_stick": 68, "warped_hanging_sign": 136, "warped_hyphae": 32, "warped_nylium": 1, "warped_planks": 8, "warped_pressure_plate": 16, "warped_roots": 1, "warped_shelf": 32, "warped_sign": 17, "warped_slab": 4, "warped_stairs": 12, "warped_stem": 32, "warped_trapdoor": 24, "warped_wart_block": 216, "water_bucket": 768, "waxed_chiseled_copper": 576, "waxed_copper_bars": 352, "waxed_copper_block": 2304, "waxed_copper_bulb": 2128, "waxed_copper_chain": 568, "waxed_copper_chest": 2368, "waxed_copper_door": 768, "waxed_copper_golem_statue": 2560, "waxed_copper_grate": 576, "waxed_copper_lantern": 528, "waxed_copper_trapdoor": 1280, "waxed_cut_copper": 576, "waxed_cut_copper_slab": 288, "waxed_cut_copper_stairs": 576, "waxed_exposed_chiseled_copper": 576, "waxed_exposed_copper": 2304, "waxed_exposed_copper_bars": 96, "waxed_exposed_copper_bulb": 2128, "waxed_exposed_copper_chain": 312, "waxed_exposed_copper_chest": 2112, "waxed_exposed_copper_door": 512, "waxed_exposed_copper_golem_statue": 2304, "waxed_exposed_copper_grate": 576, "waxed_exposed_copper_lantern": 272, "waxed_exposed_copper_trapdoor": 1024, "waxed_exposed_cut_copper": 576, "waxed_exposed_cut_copper_slab": 288, "waxed_exposed_cut_copper_stairs": 576, "waxed_exposed_lightning_rod": 768, "waxed_lightning_rod": 1024, "waxed_oxidized_chiseled_copper": 576, "waxed_oxidized_copper": 2304, "waxed_oxidized_copper_bars": 96, "waxed_oxidized_copper_bulb": 2128, "waxed_oxidized_copper_chain": 312, "waxed_oxidized_copper_chest": 2112, "waxed_oxidized_copper_door": 512, "waxed_oxidized_copper_golem_statue": 2304, "waxed_oxidized_copper_grate": 576, "waxed_oxidized_copper_lantern": 272, "waxed_oxidized_copper_trapdoor": 1024, "waxed_oxidized_cut_copper": 576, "waxed_oxidized_cut_copper_slab": 288, "waxed_oxidized_cut_copper_stairs": 576, "waxed_oxidized_lightning_rod": 768, "waxed_weathered_chiseled_copper": 576, "waxed_weathered_copper": 2304, "waxed_weathered_copper_bars": 96, "waxed_weathered_copper_bulb": 2128, "waxed_weathered_copper_chain": 312, "waxed_weathered_copper_chest": 2112, "waxed_weathered_copper_door": 512, "waxed_weathered_copper_golem_statue": 2304, "waxed_weathered_copper_grate": 576, "waxed_weathered_copper_lantern": 272, "waxed_weathered_copper_trapdoor": 1024, "waxed_weathered_cut_copper": 576, "waxed_weathered_cut_copper_slab": 288, "waxed_weathered_cut_copper_stairs": 576, "waxed_weathered_lightning_rod": 768, "wayfinder_armor_trim_smithing_template": 2048, "weathered_chiseled_copper": 576, "weathered_copper": 2304, "weathered_copper_bars": 96, "weathered_copper_bulb": 2128, "weathered_copper_chain": 312, "weathered_copper_chest": 2112, "weathered_copper_door": 512, "weathered_copper_golem_statue": 2304, "weathered_copper_grate": 576, "weathered_copper_lantern": 272, "weathered_copper_trapdoor": 1024, "weathered_cut_copper": 576, "weathered_cut_copper_slab": 288, "weathered_cut_copper_stairs": 576, "weathered_lightning_rod": 768, "weeping_vines": 8, "wet_sponge": 128, "white_banner": 292, "white_bed": 168, "white_bundle": 256, "white_candle": 284, "white_carpet": 32, "white_concrete": 4, "white_concrete_powder": 4, "white_dye": 16, "white_glazed_terracotta": 66, "white_harness": 242, "white_shulker_box": 2048, "white_stained_glass": 3, "white_stained_glass_pane": 1, "white_terracotta": 66, "white_tulip": 16, "wild_armor_trim_smithing_template": 2048, "wildflowers": 16, "wind_charge": 32, "wither_rose": 16, "wither_skeleton_skull": 4096, "wolf_armor": 16384, "wooden_axe": 32, "wooden_hoe": 24, "wooden_pickaxe": 32, "wooden_shovel": 16, "wooden_spear": 16, "wooden_sword": 20, "writable_book": 224, "yellow_banner": 292, "yellow_bed": 168, "yellow_bundle": 256, "yellow_candle": 284, "yellow_carpet": 32, "yellow_concrete": 4, "yellow_concrete_powder": 4, "yellow_dye": 16, "yellow_glazed_terracotta": 66, "yellow_harness": 1024, "yellow_shulker_box": 2048, "yellow_stained_glass": 3, "yellow_stained_glass_pane": 1, "yellow_terracotta": 66, "yellow_wool": 48, "zombie_head": 512, "pe_transmutation_tablet": 5013768, "pe_dm_sword": 286720, "pe_dm_axe": 434176, "pe_dm_pickaxe": 434176, "pe_dm_shovel": 155648, "pe_dm_hoe": 294912, "pe_dm_shears": 147456, "pe_dm_hammer": 303104, "pe_rm_sword": 1220608, "pe_rm_axe": 1974272, "pe_rm_pickaxe": 1974272, "pe_rm_shovel": 761856, "pe_rm_hoe": 1368064, "pe_rm_shears": 614400, "pe_rm_hammer": 1515520, "pe_rm_katar": 7512064, "pe_rm_morning_star": 7053312, "pe_dm_boots": 557056, "pe_dm_leggings": 974848, "pe_dm_chestplate": 1114112, "pe_dm_helmet": 696320, "pe_rm_boots": 2424832, "pe_rm_leggings": 4243456, "pe_rm_chestplate": 4849664, "pe_rm_helmet": 3031040};
    // 只保留这个版本里实际存在的原版物品（不同版本键名有差异）
    function priceOf(key) { return EMC[key]; }
    function liveGame() {
      const g = api.raw.game;
      if (!g || g.state !== 'play' || !g.world || g.net || g.p2pGuest) return null;
      return g;
    }
    function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
    function getEmc() { try { return +(api.store.emc || 0); } catch (e) { return 0; } }
    function addEmc(v) {
      const s = api.store;
      s.emc = Math.max(0, Math.floor((s.emc || 0) + v));
    }
    function takeEmc(v) { const s = api.store; if ((s.emc || 0) < v) return false; s.emc = Math.floor(s.emc - v); return true; }
    function snd() { try { api.playSound('petransmute.ogg', 0.6); } catch (e) { } }

    // ================= 已解锁（卖过才解锁购买） =================
    const knownMap = () => { const s = api.store; return s.pe_known || (s.pe_known = {}); };
    const isKnown = (key) => !!knownMap()[key];
    function learn(key) { const m = knownMap(); if (m[key]) return false; m[key] = 1; return true; }

    // ================= 转化桌界面 =================
    const IMG = new Image(); IMG.src = api.assetUrl('transmute.png');
    const ready = (im) => im && im.complete && im.naturalWidth;
    // 所有有 EMC 的物品，价格从低到高；界面里只显示已解锁的那些
    const SHOP = Object.keys(EMC)
      .filter((k) => ITEM_KEY[k] !== undefined && EMC[k] > 0)
      .map((k) => ({ key: k, emc: EMC[k], id: ITEM_KEY[k], name: (ITEMS[ITEM_KEY[k]] && ITEMS[ITEM_KEY[k]].cn) || k }))
      .sort((a, b) => a.emc - b.emc || a.key.localeCompare(b.key));
    const PER_PAGE = 48;

    class TableScreen extends ContainerScreen {
      constructor(game) {
        super(game, null, 256, 220, '');
        this.page = 0;
        this.grid = [null]; // 火焰格里没 EMC 的物品：存档时也算进背包，不会丢
        this.sel = null;    // 选中的商店物品（买 64 个 / 自定义数量 用）
        this.qtyText = '';  // 自定义数量输入（只留数字）
        this.inputOpen = false;
        this.note = ''; this.noteAt = 0;
        const inv = game.player.inv;
        for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) {
          const i = 9 + r * 9 + c;
          this.slots.push({ x: 32 + c * 18, y: 112 + r * 18, group: 'main', idx: i, get: () => inv.slots[i], set: (s) => { inv.slots[i] = s; } });
        }
        for (let c = 0; c < 9; c++) this.slots.push({ x: 32 + c * 18, y: 170, group: 'hotbar', idx: c, get: () => inv.slots[c], set: (s) => { inv.slots[c] = s; } });
        this.slots.push({ x: 106, y: 96, group: 'burn', get: () => this.grid[0], set: (s) => { this.grid[0] = s; } });
      }
      // 底部控制条（相对界面左上角的坐标）
      ctrlRects() {
        return {
          b64:  { x: 4,   y: 189, w: 36, h: 14, label: '买64个' },
          sell: { x: 42,  y: 189, w: 42, h: 14, label: '全卖背包' },
          qty:  { x: 86,  y: 189, w: 42, h: 14 },
          buyq: { x: 130, y: 189, w: 44, h: 14, label: '按数量买' },
        };
      }
      say(t, good) { this.note = t; this.noteAt = Date.now(); this.noteGood = !!good; }
      listItems() { const m = knownMap(); return SHOP.filter((it) => m[it.key]); }
      pageCount() { return Math.max(1, Math.ceil(this.listItems().length / PER_PAGE)); }
      shopAt(lx, ly) {
        if (lx < 20 || ly < 4) return null;
        const c = Math.floor((lx - 20) / 18), r = Math.floor((ly - 4) / 18);
        if (c < 0 || c >= 12 || r < 0 || r >= 4) return null;
        return this.listItems()[this.page * PER_PAGE + r * 12 + c] || null;
      }
      drawBase(ui) {
        ui.dim(0.55);
        const c = ui.ctx, x0 = this.x, y0 = this.y;
        if (ready(IMG)) c.drawImage(IMG, 0, 0, 256, 220, x0, y0, 256, 220);
        else { c.fillStyle = '#C6C6C6'; c.fillRect(x0, y0, 256, 220); }
        const list = this.listItems(), pages = this.pageCount();
        if (this.page >= pages) this.page = pages - 1;
        // EMC 余额与翻页
        Font.draw(c, 'EMC: ' + fmt(getEmc()), x0 + 14, y0 + 99, '#3F3F3F', false);
        Font.center(c, (this.page + 1) + ' / ' + pages, x0 + 128, y0 + 79, '#3F3F3F', false);
        Font.draw(c, '上页', x0 + 4, y0 + 79, '#3F3F3F', false);
        Font.draw(c, '下页', x0 + 227, y0 + 79, '#3F3F3F', false);
        // 已解锁的物品
        for (let i = 0; i < PER_PAGE; i++) {
          const it = list[this.page * PER_PAGE + i];
          if (!it) break;
          ui.drawItem({ id: it.id, count: 1, dmg: 0 }, x0 + 20 + (i % 12) * 18, y0 + 4 + Math.floor(i / 12) * 18);
        }
        if (!list.length) Font.center(c, '把物品放进火焰格卖掉，解锁后才能购买', x0 + 128, y0 + 40, '#3F3F3F', false);
        this.drawControls(ui);
      }
      drawControls(ui) {
        const c = ui.ctx, x0 = this.x, y0 = this.y, R = this.ctrlRects();
        const btn = (r, on) => {
          c.fillStyle = on ? '#6f6f6f' : '#8b8b8b'; c.fillRect(x0 + r.x, y0 + r.y, r.w, r.h);
          c.strokeStyle = '#373737'; c.lineWidth = 1; c.strokeRect(x0 + r.x + 0.5, y0 + r.y + 0.5, r.w - 1, r.h - 1);
          Font.center(c, r.label, x0 + r.x + r.w / 2, y0 + r.y + 3, '#FFFFFF');
        };
        btn(R.b64, !!this.sel); btn(R.sell, true); btn(R.buyq, !!this.sel);
        // 数量输入框
        const q = R.qty, f = this.inputOpen ? 'text_field_hl' : 'text_field';
        if (ui.nine) ui.nine(f, x0 + q.x, y0 + q.y, q.w, q.h, 1);
        else { c.fillStyle = '#000'; c.fillRect(x0 + q.x, y0 + q.y, q.w, q.h); }
        if (!this.inputOpen) {
          const t = this.qtyText || '数量';
          Font.center(c, t, x0 + q.x + q.w / 2, y0 + q.y + 3, this.qtyText ? '#FFFFFF' : '#808080');
        }
        // 第二行：当前选中的物品、价格、操作提示
        const line = this.note && Date.now() - this.noteAt < 3500 ? this.note
          : (this.sel ? ('选中：' + this.sel.name + '  单价 ' + fmt(this.sel.emc) + ' EMC') : '点击商店物品选中它，再用下面的按钮批量买 / 卖');
        Font.draw(c, fitText ? fitText(line, 248) : line, x0 + 5, y0 + 206, (this.note && Date.now() - this.noteAt < 3500) ? (this.noteGood ? '#008000' : '#AA0000') : '#404040', false);
      }
      draw(ui) {
        this.drawBase(ui);
        this.drawSlots(ui);
        // 选中框
        const list = this.listItems(), idx = this.sel ? list.indexOf(this.sel) : -1;
        if (idx >= this.page * PER_PAGE && idx < (this.page + 1) * PER_PAGE) {
          const k = idx - this.page * PER_PAGE, c = ui.ctx;
          c.strokeStyle = '#FFFFFF'; c.lineWidth = 1;
          c.strokeRect(this.x + 19.5 + (k % 12) * 18, this.y + 3.5 + Math.floor(k / 12) * 18, 18, 18);
        }
        // 悬停提示
        const mx = ui.mouse.x, my = ui.mouse.y, lx = mx - this.x, ly = my - this.y;
        const it = this.shopAt(lx, ly);
        if (it && !ui.cursor) ui.tooltip([{ text: it.name, color: '#FFFFFF' }, { text: 'EMC: ' + fmt(it.emc), color: '#FFFF55' }, { text: '左键买 1 个 / 右键买 8 个（点击即选中，可用底部按钮买 64 或按数量买）', color: '#AAAAAA' }], mx, my);
        else {
          if (!this.grid[0] && lx >= 106 && lx < 124 && ly >= 96 && ly < 112) ui.tooltip([{ text: '火焰格', color: '#FFFFFF' }, { text: '把有 EMC 的物品放进来卖掉：获得 EMC，并解锁这种物品的购买', color: '#AAAAAA' }], mx, my);
        }
      }
      changed() {
        const st = this.grid[0];
        if (!st) return;
        const it = ITEMS[st.id], v = it && EMC[it.key];
        if (v) {
          addEmc(v * st.count);
          this.grid[0] = null;
          snd();
          if (learn(it.key)) api.message('已解锁购买：' + (it.cn || it.key), '#55FFFF');
        }
      }
      buy(it, n) {
        if (!it) { api.message('先在商店里点选一个物品。', '#FF5555'); return; }
        if (!isKnown(it.key)) { api.message('还没解锁这件物品：先在火焰格卖掉一个。', '#FF5555'); return; }
        const can = Math.min(n, Math.floor(getEmc() / it.emc));
        if (can <= 0) { api.message('EMC 不足，需要 ' + fmt(it.emc) + ' EMC。', '#FF5555'); return; }
        if (!takeEmc(it.emc * can)) return;
        api.player.give(it.key, can);
        snd();
        return can;
      }
      // 背包一键全卖：把背包（快捷栏 + 主背包，0..35）里所有有 EMC 的物品都换成 EMC，并解锁购买
      sellAll() {
        const g = this.game, inv = g.player.inv, slots = inv.slots;
        let stacks = 0, total = 0, kinds = 0;
        for (let i = 0; i < 36; i++) {
          const st = slots[i]; if (!st) continue;
          const it = ITEMS[st.id], v = it && EMC[it.key];
          if (!v) continue;
          addEmc(v * st.count); total += v * st.count; stacks++; kinds++;
          learn(it.key);
          slots[i] = null;
        }
        if (!stacks) { this.say('背包里没有可以卖（有 EMC）的物品', false); api.message('背包里没有可以卖（有 EMC）的物品。', '#FF5555'); return; }
        snd();
        this.say('已卖 ' + stacks + ' 组，获得 ' + fmt(total) + ' EMC', true);
        api.message('已一键卖出 ' + stacks + ' 组物品，获得 ' + fmt(total) + ' EMC。', '#55FFFF');
      }
      focusQty() {
        const u = this.game.ui, q = this.ctrlRects().qty;
        this.inputOpen = true;
        u.showInput(this.x + q.x + 2, this.y + q.y + 2, q.w - 4, q.h - 4, this.qtyText, () => { this.buyQty(); },
          { onInput: (v) => { this.qtyText = String(v).replace(/[^0-9]/g, '').slice(0, 5); }, onEsc: () => { this.blurQty(); }, max: 5, enter: 'done' });
      }
      blurQty() { this.inputOpen = false; this.game.ui.hideInput(); }
      buyQty() {
        const n = parseInt(this.qtyText, 10);
        if (!this.sel) { this.say('先点选一个商店物品', false); return; }
        if (!isFinite(n) || n < 1) { this.say('输入要购买的数量（1-99999）', false); return; }
        if (maxStack(this.sel.id) <= 1) { this.say('这件物品不能堆叠，只能用买 1/8/64', false); api.message('「' + this.sel.name + '」不可堆叠，自定义数量只对可堆叠物品生效。', '#FF5555'); return; }
        const got = this.buy(this.sel, Math.min(n, 99999));
        if (got) this.say('买了 ' + got + ' 个 ' + this.sel.name, true);
      }
      mouseDown(ui, mx, my, button, shift) {
        const lx = mx - this.x, ly = my - this.y, R = this.ctrlRects();
        const inRect = (r) => lx >= r.x && lx < r.x + r.w && ly >= r.y && ly < r.y + r.h;
        if (ly >= 76 && ly <= 94) {
          const pages = this.pageCount();
          if (lx >= 0 && lx <= 26) { this.page = (this.page - 1 + pages) % pages; return; }
          if (lx >= 226 && lx <= 256) { this.page = (this.page + 1) % pages; return; }
        }
        if (inRect(R.qty)) { this.focusQty(); return; }
        if (inRect(R.b64)) { if (this.inputOpen) this.blurQty(); this.buy(this.sel, 64); return; }
        if (inRect(R.sell)) { if (this.inputOpen) this.blurQty(); this.sellAll(); return; }
        if (inRect(R.buyq)) { this.buyQty(); return; }
        if (this.inputOpen) this.blurQty();
        const it = this.shopAt(lx, ly);
        if (it) { this.sel = it; if (button === 0) this.buy(it, 1); else if (button === 2) this.buy(it, 8); return; }
        return super.mouseDown(ui, mx, my, button, shift);
      }
      wheel(ui, dy) { const pages = this.pageCount(); this.page = (this.page + (dy > 0 ? 1 : -1) + pages) % pages; }
      close() {
        this.blurQty();
        const st = this.grid[0];
        if (st) { this.grid[0] = null; const left = this.game.player.inv.add(st); if (left) this.game.dropFromPlayer({ ...st, count: left }); }
      }
    }

    // ================= 方块交互 =================
    api.onUseBlock('pe_transmutation_table', function () {
      const g = liveGame(); if (!g) return;
      g.ui.open(new TableScreen(g));
    });
    // 便携式转化桌：同一个界面、同一份 api.store（EMC 和已解锁清单都共用）
    api.onUseItem('pe_transmutation_tablet', function () {
      const g = liveGame(); if (!g) return;
      g.ui.open(new TableScreen(g));
    });

    // ================= 暗/红物质盔甲：原版外观 + 原版能力 =================
    // 第三人称穿在身上用的贴图（ProjectE 原版 darkmatter_1/2、redmatter_1/2）
    const ARMOR_IMG = [['armor_pe_dm', 'pe_armor_dm_1'], ['armor_pe_dm_legs', 'pe_armor_dm_2'],
      ['armor_pe_rm', 'pe_armor_rm_1'], ['armor_pe_rm_legs', 'pe_armor_rm_2']];
    const armorPending = new WeakMap();
    function loadArmorTextures() {
      const g = api.raw.game; if (!g) return;
      const r = g.renderer; if (!r || !r.images) return;
      let pending = armorPending.get(r);
      if (!pending) { pending = new Set(); armorPending.set(r, pending); }
      for (const [key, file] of ARMOR_IMG) {
        if (r.images[key] || pending.has(key)) continue;
        pending.add(key);
        const img = new Image();
        img.onload = () => { r.images[key] = img; pending.delete(key); };
        img.onerror = () => { pending.delete(key); };
        img.src = api.assetUrl(file + '.png');
      }
    }
    api.on('tick', function () { if (liveGame()) loadArmorTextures(); });
    const ARMOR_MAT = { pe_dm: 1, pe_rm: 1 };
    api.on('playerDamage', function (ev) {
      const g = api.raw.game, p = g && g.player; if (!p || !p.inv) return;
      const slots = p.inv.slots; let any = false, head = false, absorb = 1;
      for (let i = 36; i < 40; i++) {
        const st = slots[i]; if (!st) continue;
        const it = ITEMS[st.id], a = it && it.armor;
        if (a && ARMOR_MAT[a.mat]) {
          any = true;
          if (i === 36) head = true;
          absorb *= (i === 36 || i === 39) ? 0.8 : 0.7; // 头盔/靴子 20%，胸甲/护腿 30%
        }
      }
      if (!any) return;
      if (ev.type === 'explosion') { ev.amount = 0; ev.cancelled = true; return; }
      if (ev.type === 'fall' && head) { ev.amount = 0; ev.cancelled = true; return; }
      ev.amount *= absorb;
    });

    // ================= 红物质武器/工具：充能 0-4 + 模式 =================
    const CHARGE_TOOLS = ['pe_dm_sword', 'pe_dm_pickaxe', 'pe_dm_axe', 'pe_dm_shovel', 'pe_dm_hoe', 'pe_dm_shears', 'pe_dm_hammer',
      'pe_rm_sword', 'pe_rm_katar', 'pe_rm_morning_star', 'pe_rm_pickaxe', 'pe_rm_axe',
      'pe_rm_shovel', 'pe_rm_hoe', 'pe_rm_shears', 'pe_rm_hammer'];
    const RM_MODE = {
      pe_dm_pickaxe: ['普通模式', '3x 竖直模式', '3x 横向模式', '3x 直线模式'],
      pe_rm_sword: ['虐杀敌对生物', '虐杀一切生物'],
      pe_rm_katar: ['虐杀敌对生物', '虐杀一切生物'],
      pe_rm_pickaxe: ['普通模式', '3x 竖直模式', '3x 横向模式', '3x 直线模式'],
      pe_rm_morning_star: ['普通模式', '3x 竖直模式', '3x 横向模式', '3x 直线模式'],
    };
    const RM_KIND = {
      pe_dm_pickaxe: 'pick', pe_dm_hammer: 'hammer', pe_dm_axe: 'axe', pe_dm_shovel: 'shovel', pe_dm_shears: 'shears', pe_dm_hoe: 'hoe',
      pe_rm_pickaxe: 'pick', pe_rm_morning_star: 'pick', pe_rm_hammer: 'hammer',
      pe_rm_axe: 'axe', pe_rm_shovel: 'shovel', pe_rm_shears: 'shears', pe_rm_hoe: 'hoe',
    };
    function wst(key) {
      const s = api.store;
      const all = s.pe_weapon || (s.pe_weapon = {});
      return all[key] || (all[key] = { c: 0, m: 0 });
    }
    function heldKey(g) {
      const h = g && g.player && g.player.inv && g.player.inv.held;
      const it = h && ITEMS[h.id];
      return it && it.key;
    }
    // 充能提升攻击力（原版 charge 加在攻击伤害上）
    api.attackBonus(function (g, e, held) {
      if (!held) return 0;
      const it = ITEMS[held.id], key = it && it.key;
      if (!key || CHARGE_TOOLS.indexOf(key) < 0) return 0;
      return wst(key).c;
    });

    // ---- 暗物质锤 / 红物质锤：默认就是镐子 ----
    // 原版挖掘速度 = 工具速度 + 效率等级² + 1；金镐 12，效率 III 再加 10 → 22。
    // 所以直接给 tool.type = 'pickaxe'、tool.speed = 22，走原版 breakSpeed（只对镐类方块吃速度，含时运/耐久等附魔也照常生效）。
    const HAMMERS = ['pe_dm_hammer', 'pe_rm_hammer'];
    function applyHammerTools() {
      for (const key of HAMMERS) {
        const id = typeof ITEM_KEY !== 'undefined' ? ITEM_KEY[key] : undefined;
        const it = id !== undefined && ITEMS ? ITEMS[id] : null;
        if (!it) continue;
        if (!it.tool) it.tool = { type: 'pickaxe', level: key === 'pe_rm_hammer' ? 5 : 4, speed: 22 };
        it.tool.type = 'pickaxe';
        it.tool.speed = 22;
        delete it.tool.digAny;
      }
    }
    // ---- 红物质拳剑 / 红物质钉头锤：保留原有的「万能挖掘 22」行为（不在本次锤子改动范围内，避免回归）----
    const DIG_ANY = { pe_rm_katar: 22, pe_rm_morning_star: 22 };
    function applyDigAny() {
      for (const key in DIG_ANY) {
        const id = typeof ITEM_KEY !== 'undefined' ? ITEM_KEY[key] : undefined;
        const it = id !== undefined && ITEMS ? ITEMS[id] : null;
        if (!it || !it.tool) continue;
        if (it.tool.speed !== DIG_ANY[key]) it.tool.speed = DIG_ANY[key];
        it.tool.digAny = true;
      }
    }
    function hookBreakSpeed(g) {
      if (!g || g.__peDigHooked) return;
      const proto = Object.getPrototypeOf(g);
      if (!proto || typeof proto.breakSpeed !== 'function') return;
      g.__peDigHooked = true;
      const orig = proto.breakSpeed;
      proto.breakSpeed = function (id) {
        const r = orig.call(this, id);
        try {
          const p = this.player, held = p && p.inv && p.inv.held;
          const def = held && ITEMS[held.id];
          const key = def && def.key;
          if (!key || !DIG_ANY[key]) return r;
          const b = BLOCKS[id];
          if (!b || b.hardness <= 0) return r;
          const isDig = b.tool === 'pickaxe' || b.tool === 'axe' || /(_log|_wood|_stem|_hyphae)$/.test(b.key || '');
          if (!isDig) return r;
          const canHarvest = b.tool === 'axe' ? true : (!b.needsTool || (def.tool && def.tool.level >= b.level));
          let sp = DIG_ANY[key] / b.hardness / (canHarvest ? 30 : 100);
          if (p.eyeInWater) sp /= 5;
          if (!p.onGround && !p.flying) sp /= 5;
          return Math.max(r, sp);
        } catch (e) { return r; }
      };
    }
    api.on('tick', function () {
      const g = liveGame(); if (!g) return;
      applyHammerTools();
      applyDigAny();
      hookBreakSpeed(g);
    });

    // ---- 红物质拳剑：每次攻击都横扫一大片范围 ----
    // 原来只有充能后「右键使用」才触发；现在左键普通攻击也会扫到周围一圈。
    // 开关沿用拳剑自己的模式：0 = 只打敌对生物，1 = 什么都打。
    api.on('attack', function (ev) {
      if (!ev || !ev.entity) return;
      const g = liveGame(); if (!g) return;
      const held = g.player.inv.held, def = held && ITEMS[held.id];
      if (!def || def.key !== 'pe_rm_katar') return;
      const st = wst('pe_rm_katar');
      const all = st.m === 1;
      const R = 5.5;                            // 横扫半径
      const dmg = Math.max(1, (def.attack || 23) * 0.6);
      const hit = new Set();
      const e0 = ev.entity && ev.entity._e;
      if (e0) hit.add(e0);
      for (const e of api.world.entities(api.player.x, api.player.y + 1, api.player.z, R)) {
        const ent = e && e._e; if (!ent || ent === g.player || ent.dead || ent.deathTime > 0 || !ent.hurt) continue;
        if (hit.has(ent)) continue;
        hit.add(ent);
        const hostile = !!(ent.T && ent.T.hostile);
        if (!all && !hostile) continue;
        try {
          const prev = ent.invuln; ent.invuln = 0;
          api.world.damage(e, dmg);
          ent.invuln = prev;
        } catch (err) { }
      }
      try { snd(); } catch (err) { }
    });

    // 物品格下方的条不是耐久，而是充能进度（物品本身无限耐久）
    api.stackBar(function (st, player) {
      const g = api.raw.game;
      if (!g || g.state !== 'play' || !g.world || g.net || g.p2pGuest) return null;
      const it = st && ITEMS[st.id], key = it && it.key;
      if (!key || CHARGE_TOOLS.indexOf(key) < 0) return null;
      return wst(key).c / 4;
    });

    // 屏幕左上两个按钮（只持有红物质工具时显示）
    let btnRects = null;
    api.on('hud', function (ui) {
      const g = api.raw.game;
      if (!g || !g.player || g.state !== 'play' || g.ui.screen) { btnRects = null; return; }
      const key = heldKey(g);
      if (!key || CHARGE_TOOLS.indexOf(key) < 0) { btnRects = null; return; }
      const st = wst(key), modes = RM_MODE[key];
      const t1 = '充能 ' + st.c, t2 = '模式 ' + (modes ? modes[st.m % modes.length] : '—');
      const c = ui.ctx, x = 8, y = 24, h = 22;
      const w1 = Math.max(64, ui.textWidth(t1) + 14), w2 = Math.max(64, ui.textWidth(t2) + 14);
      const box = (bx, bw, txt) => {
        c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(bx, y, bw, h);
        c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 1; c.strokeRect(bx + 0.5, y + 0.5, bw - 1, h - 1);
        ui.centerText(txt, Math.round(bx + bw / 2), Math.round(y + (h - 8) / 2), '#FFFFFF');
      };
      box(x, w1, t1); box(x + w1 + 5, w2, t2);
      btnRects = { charge: { x, y, w: w1, h }, mode: { x: x + w1 + 5, y, w: w2, h } };
    });
    function touchPoint(e) {
      const g = api.raw.game; if (!g || !g.ui || !btnRects) return null;
      const ui = g.ui, r = ui.canvas.getBoundingClientRect();
      const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
      if (t.clientX === undefined) return null;
      const k = ui.dpr / ui.scale;
      return { x: (t.clientX - r.left) * k, y: (t.clientY - r.top) * k };
    }
    function hitBtn(p) {
      if (!p || !btnRects) return null;
      for (const n in btnRects) { const r = btnRects[n]; if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return n; }
      return null;
    }
    function pressBtn(n) {
      const g = liveGame(); if (!g) return;
      const key = heldKey(g); if (!key || CHARGE_TOOLS.indexOf(key) < 0) return;
      const st = wst(key);
      if (n === 'charge') { st.c = (st.c + 1) % 5; api.message('充能：' + st.c + ' / 4', '#55FFFF'); return; }
      const modes = RM_MODE[key];
      if (!modes) { api.message('这件工具没有模式切换。', '#AAAAAA'); return; }
      st.m = (st.m + 1) % modes.length;
      api.message('模式：' + modes[st.m], '#55FFFF');
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches.length > 1) return;
        const b = hitBtn(touchPoint(e)); if (!b) return;
        e.preventDefault(); e.stopImmediatePropagation(); pressBtn(b);
      }, { capture: true, passive: false });
      window.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        const b = hitBtn(touchPoint(e)); if (!b) return;
        e.preventDefault(); e.stopImmediatePropagation(); pressBtn(b);
      }, true);
    }

    // 范围挖掘（充能和 3x 模式）；用原版方式破坏并掉落
    function canAoeBreak(kind, id) {
      const b = BLOCKS[id]; if (!b) return false;
      if (kind === 'pick' || kind === 'hammer') return b.tool === 'pickaxe';
      if (kind === 'shovel') return b.tool === 'shovel';
      if (kind === 'axe') return /(_log|_wood|_stem|_hyphae)$/.test(b.key);
      if (kind === 'shears') return /_leaves$/.test(b.key);
      return false;
    }
    function modeOffsets(key, st, g) {
      if (RM_MODE[key] && st.m > 0 && (key === 'pe_rm_pickaxe' || key === 'pe_rm_morning_star' || key === 'pe_dm_pickaxe')) {
        const yaw = g.player.yaw, dx = -Math.sin(yaw), dz = -Math.cos(yaw), alongX = Math.abs(dx) >= Math.abs(dz);
        const out = [];
        if (st.m === 1) for (let i = -1; i <= 1; i++) out.push([0, i, 0]);
        else if (st.m === 2) for (let i = -1; i <= 1; i++) out.push(alongX ? [0, 0, i] : [i, 0, 0]);
        else if (st.m === 3) for (let i = -1; i <= 1; i++) out.push(alongX ? [i, 0, 0] : [0, 0, i]);
        return out;
      }
      return [];
    }
    let aoeGuard = false;
    api.on('blockBroken', function (ev) {
      if (aoeGuard) return;
      const g = liveGame(); if (!g) return;
      const key = heldKey(g); if (!key) return;
      const kind = RM_KIND[key]; if (!kind) return;
      const st = wst(key), c = st.c || 0;
      if (!c && !(st.m > 0 && (key === 'pe_rm_pickaxe' || key === 'pe_rm_morning_star' || key === 'pe_dm_pickaxe'))) return;
      const targetId = api.raw.BID[ev.block];
      if (targetId === undefined || !canAoeBreak(kind, targetId)) return;
      const oy = g.world.minY || 0, cells = new Set();
      const add = (dx, dy, dz) => cells.add((ev.x + dx) + ',' + (ev.y + dy) + ',' + (ev.z + dz));
      for (const [dx, dy, dz] of modeOffsets(key, st, g)) add(dx, dy, dz);
      let r = Math.min(2, c);
      if (key === 'pe_rm_hammer') r = Math.max(1, r);
      if (r > 0) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) add(dx, dy, dz);
      aoeGuard = true;
      try {
        for (const cell of cells) {
          const [x, y, z] = cell.split(',').map(Number);
          if (x === ev.x && y === ev.y && z === ev.z) continue;
          const id = g.world.getBlock(x, y - oy, z);
          if (!id || !canAoeBreak(kind, id)) continue;
          g.breakBlock(x, y - oy, z, false, true);
        }
      } finally { aoeGuard = false; }
    });

    // 剑/拳剑的范围攻击（右键使用；模式决定只打敌对还是全部）
    for (const key of ['pe_rm_sword', 'pe_rm_katar']) api.onUseItem(key, function () {
      const g = liveGame(); if (!g) return;
      const st = wst(key), radius = 2.5 * st.c;
      if (radius < 1) { api.message('先用「充能」按钮给武器充能。', '#FFFF55'); return; }
      const held = g.player.inv.held, dmg = (held && ITEMS[held.id] && ITEMS[held.id].attack) || 16;
      const all = st.m === 1, n = [];
      for (const e of api.world.entities(api.player.x, api.player.y + 1, api.player.z, radius)) {
        const ent = e && e._e; if (!ent || ent === g.player || ent.dead || !ent.hurt) continue;
        const hostile = !!(ent.T && ent.T.hostile);
        if (!all && !hostile) continue;
        n.push(e);
      }
      if (!n.length) { api.message('范围里没有可攻击的目标。', '#AAAAAA'); return; }
      for (const e of n) api.world.damage(e, dmg);
      snd();
      api.message('范围攻击命中 ' + n.length + ' 个目标。', '#55FFFF');
    });

    // 能量收集器：离线/在线累计 EMC，右键领取；速率 4 / 12 / 40 EMC 秒（ProjectE 收集器 MK1-3）
    const COLLECT = { pe_collector_mk1: 4, pe_collector_mk2: 12, pe_collector_mk3: 40 };
    for (const key in COLLECT) api.onUseBlock(key, function (ev) {
      const g = liveGame(); if (!g) return;
      const s = api.store, k = 'col:' + ev.x + ',' + ev.y + ',' + ev.z, now = Date.now(), last = s[k];
      if (last === undefined) { s[k] = now; api.message('能量收集器开始工作，过一会儿再来领取 EMC。', '#55FFFF'); return; }
      const sec = Math.min(600, Math.max(0, (now - last) / 1000));
      const add = Math.floor(sec * COLLECT[key]);
      s[k] = now;
      if (add > 0) { addEmc(add); api.message('收集了 ' + fmt(add) + ' EMC（' + COLLECT[key] + ' EMC/秒）', '#55FFFF'); snd(); }
      else api.message('还没攒够 1 EMC，再等等。', '#AAAAAA');
    });

    // 能量凝聚器：ProjectE 的凝聚器负责把 EMC 变成物品；这里简化为“批量分解”，
    // 右键把手上的整组可定价物品换成 EMC（100%，不折损）。
    for (const key of ['pe_condenser_mk1', 'pe_condenser_mk2']) api.onUseBlock(key, function () {
      const g = liveGame(); if (!g) return;
      const held = api.player.held;
      if (!held) { api.message('手持要分解的物品右键使用凝聚器。', '#FFFF55'); return; }
      const v = priceOf(held.item), st = api.raw.game.player.inv.held;
      if (!v || !st) { api.message('这个物品没有 EMC。', '#FF5555'); return; }
      const n = st.count;
      if (!api.player.take(held.item, n)) return;
      addEmc(v * n);
      api.message('分解了 ' + n + ' 个' + ((ITEMS[st.id] && ITEMS[st.id].cn) || '物品') + '，获得 ' + fmt(v * n) + ' EMC。', '#55FFFF');
      snd();
    });

    // 克莱因之星：这里当作 EMC 电池，右键把储存的 EMC 充入转化桌账户。
    const STARS = ['pe_klein_ein', 'pe_klein_zwei', 'pe_klein_drei', 'pe_klein_vier', 'pe_klein_sphere', 'pe_klein_omega'];
    for (const key of STARS) api.onUseItem(key, function () {
      const g = liveGame(); if (!g) return;
      addEmc(EMC[key]);
      api.player.consumeHeld(1);
      api.message('能量之星已充入 ' + fmt(EMC[key]) + ' EMC。', '#55FFFF');
      snd();
    });

    // ================= 命令 =================
    api.command('pe', {
      usage: '/pe emc [set <数量> | add <数量>]',
      description: '等价交换：查看/设置 EMC'
    }, function (args) {
      args = args || [];
      const g = liveGame(); if (!g) return '只能在单人世界里使用。';
      const sub = String(args[0] || 'emc').toLowerCase();
      if (sub !== 'emc') return '用法：/pe emc [set <数量> | add <数量>]';
      const act = String(args[1] || '').toLowerCase();
      if (act === 'set') { const n = Math.floor(+args[2]); if (!isFinite(n) || n < 0) return '请输入不小于 0 的数字。'; api.store.emc = n; return 'EMC 已设为 ' + fmt(n) + '。'; }
      if (act === 'add') { const n = Math.floor(+args[2]); if (!isFinite(n)) return '请输入数字。'; api.store.emc = Math.max(0, (api.store.emc || 0) + n); return 'EMC 现在是 ' + fmt(api.store.emc) + '。'; }
      return '当前 EMC：' + fmt(getEmc());
    });
  });
})();
