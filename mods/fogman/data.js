'use strict';
// 雾中人（The Man From The Fog by PnTMC V3）：录像机、磁带、雾中人之泪和邪教徒的交易都照 V3 基岩附加包（assets/ 下为原文件）。
(function () {
  const S = self;
  if (!S.OpusMC || !S.OpusMC._prelude || !S.OpusMC.data) return;
  S.OpusMC._prelude('fogman', {name:'雾中人',version:'0.3.0',textures:['cassette_recorder','cassette_1_safety_instructions','tear_of_the_man'],
    ids:{blocks:{fogman_cassette_recorder:6300},items:{fogman_cassette_1_safety_instructions:41200,fogman_tear_of_the_man:41201}}});
  S.OpusMC.data('fogman', {
    tab: {name:'雾中人', icon:'fogman_cassette_recorder'},
    blocks: {
      fogman_cassette_recorder: {
        name:'录音机', shape:'model', solid:false, hardness:0.8, texture:'cassette_recorder',
        model:{elements: [{"from":[0,0,0],"to":[12,3,19],"faces":{"north":{"uv":[4.75,4.75,7.75,5.5],"texture":"cassette_recorder"},"south":{"uv":[12.5,4.75,15.5,5.5],"texture":"cassette_recorder"},"east":{"uv":[0.0,4.75,4.75,5.5],"texture":"cassette_recorder"},"west":{"uv":[7.75,4.75,12.5,5.5],"texture":"cassette_recorder"},"up":{"uv":[4.75,0.0,7.75,4.75],"texture":"cassette_recorder"},"down":{"uv":[7.75,0.0,10.75,4.75],"texture":"cassette_recorder"}}},{"from":[0,0,-3.5],"to":[12,1,0.0],"faces":{"north":{"uv":[0.875,6.375,3.875,6.625],"texture":"cassette_recorder"},"south":{"uv":[4.75,6.375,7.75,6.625],"texture":"cassette_recorder"},"east":{"uv":[0.0,6.375,0.875,6.625],"texture":"cassette_recorder"},"west":{"uv":[3.875,6.375,4.75,6.625],"texture":"cassette_recorder"},"up":{"uv":[0.875,5.5,3.875,6.375],"texture":"cassette_recorder"},"down":{"uv":[3.875,5.5,6.875,6.375],"texture":"cassette_recorder"}}},{"from":[10,1,-3.5],"to":[12,3,0.0],"faces":{"north":{"uv":[0.875,2.125,1.375,2.625],"texture":"cassette_recorder"},"south":{"uv":[2.25,2.125,2.75,2.625],"texture":"cassette_recorder"},"east":{"uv":[0.0,2.125,0.875,2.625],"texture":"cassette_recorder"},"west":{"uv":[1.375,2.125,2.25,2.625],"texture":"cassette_recorder"},"up":{"uv":[0.875,1.25,1.375,2.125],"texture":"cassette_recorder"},"down":{"uv":[1.375,1.25,1.875,2.125],"texture":"cassette_recorder"}}},{"from":[0,1,-3.5],"to":[2,3,0.0],"faces":{"north":{"uv":[0.875,0.875,1.375,1.375],"texture":"cassette_recorder"},"south":{"uv":[2.25,0.875,2.75,1.375],"texture":"cassette_recorder"},"east":{"uv":[0.0,0.875,0.875,1.375],"texture":"cassette_recorder"},"west":{"uv":[1.375,0.875,2.25,1.375],"texture":"cassette_recorder"},"up":{"uv":[0.875,0.0,1.375,0.875],"texture":"cassette_recorder"},"down":{"uv":[1.375,0.0,1.875,0.875],"texture":"cassette_recorder"}}},{"from":[4,1,-3],"to":[6,2.5,0],"faces":{"north":{"uv":[0.75,3.25,1.25,3.625],"texture":"cassette_recorder"},"south":{"uv":[2.0,3.25,2.5,3.625],"texture":"cassette_recorder"},"east":{"uv":[0.0,3.25,0.75,3.625],"texture":"cassette_recorder"},"west":{"uv":[1.25,3.25,2.0,3.625],"texture":"cassette_recorder"},"up":{"uv":[0.75,2.5,1.25,3.25],"texture":"cassette_recorder"},"down":{"uv":[1.25,2.5,1.75,3.25],"texture":"cassette_recorder"}}},{"from":[6,1,-3],"to":[8,2.5,0],"faces":{"north":{"uv":[2.5,2.5,3.0,2.875],"texture":"cassette_recorder"},"south":{"uv":[3.75,2.5,4.25,2.875],"texture":"cassette_recorder"},"east":{"uv":[1.75,2.5,2.5,2.875],"texture":"cassette_recorder"},"west":{"uv":[3.0,2.5,3.75,2.875],"texture":"cassette_recorder"},"up":{"uv":[2.5,1.75,3.0,2.5],"texture":"cassette_recorder"},"down":{"uv":[3.0,1.75,3.5,2.5],"texture":"cassette_recorder"}}},{"from":[8,1,-3],"to":[10,2.5,0],"faces":{"north":{"uv":[2.5,1.25,3.0,1.625],"texture":"cassette_recorder"},"south":{"uv":[3.75,1.25,4.25,1.625],"texture":"cassette_recorder"},"east":{"uv":[1.75,1.25,2.5,1.625],"texture":"cassette_recorder"},"west":{"uv":[3.0,1.25,3.75,1.625],"texture":"cassette_recorder"},"up":{"uv":[2.5,0.5,3.0,1.25],"texture":"cassette_recorder"},"down":{"uv":[3.0,0.5,3.5,1.25],"texture":"cassette_recorder"}}},{"from":[2,1,-3],"to":[4,2.5,0],"faces":{"north":{"uv":[2.5,3.5,3.0,3.875],"texture":"cassette_recorder"},"south":{"uv":[3.75,3.5,4.25,3.875],"texture":"cassette_recorder"},"east":{"uv":[1.75,3.5,2.5,3.875],"texture":"cassette_recorder"},"west":{"uv":[3.0,3.5,3.75,3.875],"texture":"cassette_recorder"},"up":{"uv":[2.5,2.75,3.0,3.5],"texture":"cassette_recorder"},"down":{"uv":[3.0,2.75,3.5,3.5],"texture":"cassette_recorder"}}}]}
      }
    },
    items: {
      fogman_cassette_1_safety_instructions: {name:'磁带：安全须知', texture:'cassette_1_safety_instructions', stack:1},
      fogman_tear_of_the_man: {name:'雾中人之泪', texture:'tear_of_the_man', stack:1}
    },
    recipes: [
      {type:'shaped', pattern:['PNP','PTP','PNP'], key:{P:'iron_ingot',N:'redstone',T:'jukebox'}, result:'fogman_cassette_recorder', count:1}
    ]
  });
})();
