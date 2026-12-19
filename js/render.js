    var AV_RIG_BASE = [
      { name: 'head', pivot: [0, 24, 0], boxes: [[0, 0, -4, -8, -4, 8, 8, 8], [32, 0, -4, -8, -4, 8, 8, 8, 0.5]] },
      { name: 'body', pivot: [0, 12, 0], boxes: [[16, 16, -4, 0, -2, 8, 12, 4], [16, 32, -4, 0, -2, 8, 12, 4, 0.25]] },
      { name: 'rarm', pivot: [6, 22, 0], boxes: [[40, 16, -2, -7, -2, 4, 7, 4], [40, 32, -2, -7, -2, 4, 7, 4, 0.25]] },
      { name: 'rhand', parent: 'rarm', pivot: [0, -4, 0], boxes: [[40, 22, -2, -6, -2, 4, 6, 4], [40, 38, -2, -6, -2, 4, 6, 4, 0.25]] },
      { name: 'larm', pivot: [-6, 22, 0], boxes: [[32, 48, -2, -7, -2, 4, 7, 4], [48, 48, -2, -7, -2, 4, 7, 4, 0.25]] },
      { name: 'lhand', parent: 'larm', pivot: [0, -4, 0], boxes: [[32, 54, -2, -6, -2, 4, 6, 4], [48, 54, -2, -6, -2, 4, 6, 4, 0.25]] },
      { name: 'rleg', pivot: [2, 12, 0], boxes: [[0, 16, -2, -6, -2, 4, 6, 4], [0, 32, -2, -6, -2, 4, 6, 4, 0.25]] },
      { name: 'rleg_l', parent: 'rleg', pivot: [0, -6, 0], boxes: [[0, 22, -2, -6, -2, 4, 6, 4], [0, 38, -2, -6, -2, 4, 6, 4, 0.25]] },
      { name: 'lleg', pivot: [-2, 12, 0], boxes: [[16, 48, -2, -6, -2, 4, 6, 4], [0, 48, -2, -6, -2, 4, 6, 4, 0.25]] },
      { name: 'lleg_l', parent: 'lleg', pivot: [0, -6, 0], boxes: [[16, 54, -2, -6, -2, 4, 6, 4], [0, 54, -2, -6, -2, 4, 6, 4, 0.25]] },
    ];
    function avRigModel(extra) { return AV_RIG_BASE.concat(extra || []); }
    M.av_rig = P(64, 64, avRigModel([]));
    // 每个 Boss 的独立专属骨架部件（复用原版皮肤 UV 区域，叠加在标准 64×64 Rig 之上）
    M.av_rig_aegis = P(64, 64, avRigModel([
      { name: 'shield', parent: 'lhand', pivot: [0, -3, -3], boxes: [[0, 0, -7, -11, -1, 14, 18, 2], [0, 16, -2, -8, -1.5, 4, 12, 1]] },
      { name: 'pauldron_l', parent: 'larm', pivot: [0, 0, 0], boxes: [[0, 0, -4, -2, -4, 6, 4, 8]] },
      { name: 'pauldron_r', parent: 'rarm', pivot: [0, 0, 0], boxes: [[0, 0, -2, -2, -4, 6, 4, 8]] }
    ]));
    M.av_rig_sledge = P(64, 64, avRigModel([
      { name: 'hammer_head', parent: 'rhand', pivot: [0, -6, 0], boxes: [[0, 0, -6, -8, -6, 12, 8, 12], [0, 16, -5, -7, -7, 10, 10, 2], [0, 16, -5, -7, 5, 10, 10, 2]] },
      { name: 'hammer_spike', parent: 'rhand', pivot: [0, -6, 0], boxes: [[0, 0, -2, -4, -2, 4, 14, 4]] },
      { name: 'back_plate', parent: 'body', pivot: [0, 0, 0], boxes: [[0, 0, -5, 1, 2, 10, 9, 2]] }
    ]));
    M.av_rig_glaive = P(64, 64, avRigModel([
      { name: 'glaive_shaft', parent: 'rhand', pivot: [0, -6, 0], boxes: [[0, 0, -1, -8, -1, 2, 36, 2]] },
      { name: 'glaive_blade', parent: 'rhand', pivot: [0, -6, 0], boxes: [[0, 0, -2, -24, -2, 4, 16, 4], [0, 0, -3, -20, -3, 6, 8, 6]] }
    ]));
    M.av_rig_reaper = P(64, 64, avRigModel([
      { name: 'scythe_shaft', parent: 'rhand', pivot: [0, -6, 0], boxes: [[0, 0, -1, -8, -1, 2, 34, 2]] },
      { name: 'scythe_blade', parent: 'rhand', pivot: [0, -6, 0], boxes: [[0, 0, -2, -26, -2, 22, 4, 4], [0, 0, 16, -28, -2, 6, 6, 4]] },
      { name: 'hood', parent: 'head', pivot: [0, 0, 0], boxes: [[0, 0, -5, 0, -5, 10, 8, 10]] }
    ]));
    M.av_rig_swordsman = P(64, 64, avRigModel([
      { name: 'shoulder_l', parent: 'larm', pivot: [0, 0, 0], boxes: [[0, 0, -4, -2, -4, 6, 3, 8]] },
      { name: 'shoulder_r', parent: 'rarm', pivot: [0, 0, 0], boxes: [[0, 0, -2, -2, -4, 6, 3, 8]] },
      { name: 'belt', parent: 'body', pivot: [0, 0, 0], boxes: [[0, 0, -4.5, 0, -2.5, 9, 2, 5]] }
    ]));
    M.av_rig_warden = P(64, 64, avRigModel([
      { name: 'horn_l', parent: 'head', pivot: [0, 0, 0], boxes: [[0, 0, -7, 4, -2, 3, 8, 3], [0, 0, -9, 10, -2, 2, 6, 2]] },
      { name: 'horn_r', parent: 'head', pivot: [0, 0, 0], boxes: [[0, 0, 4, 4, -2, 3, 8, 3], [0, 0, 7, 10, -2, 2, 6, 2]] },
      { name: 'back_fin', parent: 'body', pivot: [0, 0, 0], boxes: [[0, 0, -6, 0, -3, 2, 12, 6], [0, 0, 4, 0, -3, 2, 12, 6]] },
      { name: 'claw_r', parent: 'rhand', pivot: [0, -6, 0], boxes: [[0, 0, -3, -4, -4, 2, 5, 2], [0, 0, 1, -4, -4, 2, 5, 2]] }
    ]));
    M.av_rig_colossus = P(64, 64, avRigModel([
      { name: 'chest_plate', parent: 'body', pivot: [0, 0, 0], boxes: [[0, 0, -5, 2, -3, 10, 9, 1], [0, 0, -5, 2, 2, 10, 9, 1]] },
      { name: 'arm_plate_r', parent: 'rarm', pivot: [0, 0, 0], boxes: [[0, 0, -3, -7, -3, 6, 8, 6]] },
      { name: 'arm_plate_l', parent: 'larm', pivot: [0, 0, 0], boxes: [[0, 0, -3, -7, -3, 6, 8, 6]] },
      { name: 'crown', parent: 'head', pivot: [0, 0, 0], boxes: [[0, 0, -4, 8, -4, 8, 2, 8], [0, 0, -4, 10, -4, 2, 3, 2], [0, 0, 2, 10, -4, 2, 3, 2]] }
    ]));
    M.av_rig_elite = P(64, 64, avRigModel([
      { name: 'crown', parent: 'head', pivot: [0, 0, 0], boxes: [[0, 0, -4, 8, -4, 8, 2, 8]] },
      { name: 'cape', parent: 'body', pivot: [0, 0, 0], boxes: [[0, 0, -4, -2, 2, 8, 12, 1]] },
      { name: 'blade_r', parent: 'rhand', pivot: [0, -6, 0], boxes: [[0, 0, -2, -6, -2, 4, 22, 2]] }
    ]));
    M.av_rig_shadow = P(64, 64, avRigModel([
      { name: 'dark_cloak', parent: 'body', pivot: [0, 0, 0], boxes: [[0, 0, -5, -1, 2.5, 10, 13, 1]] },
      { name: 'smoke', parent: 'body', pivot: [0, 0, 0], boxes: [[0, 0, -6, 10, -3, 12, 3, 6]] }
    ]));
    M.av_rig_clone = P(64, 64, avRigModel([
      { name: 'wisp', parent: 'head', pivot: [0, 0, 0], boxes: [[0, 0, -5, 8, -5, 10, 2, 10]] }
    ]));
    M.av_rig_greg = P(64, 64, avRigModel([
      { name: 'gear', parent: 'body', pivot: [0, 0, 0], boxes: [[0, 0, -3, 3, -3.5, 6, 6, 1]] },
      { name: 'pack', parent: 'body', pivot: [0, 0, 0], boxes: [[0, 0, -3, 2, 2.5, 6, 7, 3]] }
    ]));
    M.av_rig_infected = P(64, 64, avRigModel([
      { name: 'torn', parent: 'body', pivot: [0, 0, 0], boxes: [[0, 0, -4.5, 0, -2.5, 2, 6, 1]] }
    ]));
