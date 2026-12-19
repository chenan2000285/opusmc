# 烦人的村民 AnnoyingLib + HerobrineVessels 网页版还原清单

## 已接入
- [x] 原版 183 个物品/方块模型 JSON → `mods/annoyingvillagers/models183.js`、`render.js itemModel()` 匹配渲染
- [x] 原版 126 个 rig_animation / 369 段动画关键帧 → `AV_RAW_CURVES`，状态：IDLE/RUN/ATTACK1~5/JUMP/DASH/ULT/HIT/ROLL/KICK1~4/STEP 四向/KNOCKDOWN/WAKEUP/STUN/GUARD/BLOCK_SHIELD/LANDING/DEATH/LAYING_DEATH
- [x] 专属模型：AvWarden（原版 ModelAvWarden + 4 张发光层叠加）、黑龙（+角/牙/尾刺/翼膜）、Vessel 巨像/Spike1/Spike2（faceUv+rot）、陨石、蛇刃/碎片、ObsidianDiamond 头盔 90 部件/胸甲 241 部件（穿戴走专属模型+原版盔甲层贴图）、VoidSlash
- [x] 通用模组渲染扩展引擎 `js/modext.js`：粒子系统（spawn/burst/tick/draw）、后处理 GLSL ES 300es shader、GPU 三维刀光条带（addRibbon）、模型 JSON 烘焙
- [x] 原版 127 张粒子贴图 / 12 份粒子 JSON / 34 个 shader 源文件全部入仓并加载；9 个手写对齐特效 shader；技能爆发/Boss 技能接入引擎
- [x] 44 份 sword_trails JSON → `AV_SWORD_TRAILS`；挥砍生成真实 GPU 刀光条带 + 同色粒子带
- [x] 31 份 speech JSON → `AV_SPEECH`、`avSpeechCaption()` 字幕时间轴查询
- [x] 独立实体：PortalEntity、GodHandObsidian、BlackHoleDebris、EnchantedEnderPearl、Null 四武器投射物、AvProjectile、AvFx
- [x] Boss 技能表、半血阶段脚本/语音、掉落表、经验、夜间生成
- [x] 触屏按钮（按要求不测）
- [x] 版权水印/资源哈希清单

## 仍需逐条精校（不影响运行）
- [ ] 35 条配方逐条对照原版 recipe JSON
- [ ] 69 件物品攻击/攻速/耐久/附魔/右键技能逐项对齐
- [ ] Boss 掉落概率/数量、召唤物上限/阶段与原版逐条核对
- [ ] 原版 `.fsh` 自动适配只做容错尝试，其余未逐个手写为 GLSL ES
- [ ] 浏览器实机目视验收（当前均为 node --check 静态校验）
