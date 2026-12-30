/* 合议侦探 · Case 002《零号避难所》
 * 密室逃脱 + 本格推理；新增库存、门禁、供氧倒计时与 360° 全景字段。
 * 详细设计见 co-detectives/SPEC.md。
 */
(function (root) {
  'use strict';

  const CASES = root.CD_CASES = root.CD_CASES || {};

  CASES['zero-shelter'] = {
    schemaVersion: 1,
    id: 'zero-shelter',
    title: '零号避难所',
    subtitle: '氧气密室',
    difficulty: '进阶',
    players: { min: 1, max: 4 },
    durationMin: { min: 45, max: 75 },
    era: '大灾变后 · 地下 60 米',
    cover: 'assets/case-002/cover.jpg',
    bgm: 'assets/case-002/Zero Shelter.m4a',
    mode: 'escape',
    startLocation: 'control',
    intro: '大灾变后，零号避难所。凌晨一点，总管陆衡被发现死在从内锁闭的物资库——内闩从里面落下，气闸记录显示当晚无人进出。两小时后，通风总阀又被手动切向早已封死的废弃区，储备氧气开始加速流失。四名幸存者组成的临时调查组，必须在供氧耗尽前查明：谁杀了总管，又是谁，想把零号计划的所有人全干掉。',

    victim: {
      id: 'lu',
      name: '陆衡',
      age: 52,
      role: '零号避难所总管 · 氧配额与配给制度制定者',
      portrait: 'assets/case-002/portraits/lu.jpg',
      summary: '每晚 22:40 独自进入物资库盘点。01:00 被发现死于库内，内门从里落闩，后脑遭重击。'
    },

    roles: [
      {
        id: 'inspector',
        name: '安全员',
        icon: '🛡️',
        color: '#3b82f6',
        tagline: '门禁 · 气闸 · 现场盘查',
        briefing: '你负责门禁、气闸日志与现场盘查；带【安全员】标记的检查点只有你能完成。单人游玩时所有身份归你一人。',
        privateNotes: [
          { text: '物资库内门只能从库内手动落下机械门闩，外气闸每次刷卡都会留存记录。', unlock: ['E02', 'E04'] },
          { text: 'B2 废弃区应急梯门装的是电子门禁，旁边另有一把机械应急锁；机械应急钥匙由机电班长何工单独保管。', unlock: 'E14' },
          { text: 'B2 内侧设有逃生推杆，从废弃区里面一推就能回到 L1，不需要刷卡。', unlock: 'E13' }
        ]
      },
      {
        id: 'forensic',
        name: '医官',
        icon: '🩺',
        color: '#10b981',
        tagline: '尸检 · 血迹 · 病历',
        briefing: '你负责遗体检验、血迹判断与病历核查；带【医官】标记的检查点只有你能完成。',
        privateNotes: [
          { text: '后脑一处凹陷性骨折只可能是重型钝器近距离一击，无中毒或窒息征象。', unlock: 'E01' },
          { text: '已确认陆衡血型为 O 型。', unlock: 'E01' },
          { text: '阿宁半年前死于长期低氧引发的心肺衰竭，病历编号 N-317。', unlock: 'E10' }
        ]
      },
      {
        id: 'expert',
        name: '技师',
        icon: '🧪',
        color: '#a855f7',
        tagline: '通风 · 电路 · 机械痕迹',
        briefing: '你负责通风、电路与机械痕迹检查；带【技师】标记的检查点只有你能完成。',
        privateNotes: [
          { text: '旧检修竖井连通物资库货架下盖板与 B2 废弃区，盖板被货架压住，需要撬棍才能撬开。', unlock: 'E03' },
          { text: 'B2 废弃区外壁有未封堵的裂缝；通风总阀有一条手动旁路，可从废弃区直接切走全所储备氧，总控台拦不住。', unlock: 'E06' },
          { text: '总阀的阀轮手柄被拆走了，平时收在物资库备件箱。', unlock: 'item:valve-handle' }
        ]
      },
      {
        id: 'reporter',
        name: '记录员',
        icon: '📝',
        color: '#f59e0b',
        tagline: '问询 · 录音 · 关系网',
        briefing: '你负责问询与档案核查；带【记录员】标记的私密话题只有你能问出。',
        privateNotes: [
          { text: '总管每晚 22:40 独自进物资库盘点，从内落闩，不许任何人跟。', unlock: 'T01' },
          { text: '广播台每天 23:30 定时播放「总管夜间讲话」，节目单上写着“每日自动·勿删”。', unlock: 'E07' },
          { text: '何工的妻子阿宁半年前因氧配额削减病逝，他一直认为是陆衡签的“减员”名单害死了她。', unlock: 'T04' }
        ]
      }
    ],

    clock: {
      budget: 130,
      deadline: 130,
      deadlineFlag: 'oxygen-restored',
      costs: { search: 3, question: 2, move: 3, wrongCode: 4 },
      bands: [
        { grade: 'S', max: 95 },
        { grade: 'A', max: 115 },
        { grade: 'B', max: 135 },
        { grade: 'C', max: 9999 }
      ]
    },

    items: [
      {
        id: 'crowbar',
        name: '短撬棍',
        icon: '⛏️',
        desc: '从控制室应急工具箱取出的短撬棍，能撬开卡死的检修盖板。',
        image: 'assets/case-002/items/crowbar.jpg'
      },
      {
        id: 'fuse',
        name: '备用保险丝',
        icon: '🔌',
        desc: '标着“门禁专用”的保险丝，可以让没电的 B2 门禁面板重新通电。',
        image: 'assets/case-002/items/fuse.jpg'
      },
      {
        id: 'card-b2',
        name: 'B2 门禁卡',
        icon: '🪪',
        desc: '从陆衡腰带上取下的门禁卡，背面贴着“仅限本人”。',
        image: 'assets/case-002/items/card-b2.jpg'
      },
      {
        id: 'valve-handle',
        name: '阀轮手柄',
        icon: '🔧',
        desc: '拆下收在物资库备件箱里的阀轮手柄，标签写着“B2 总阀”。',
        image: 'assets/case-002/items/valve-handle.jpg'
      }
    ],

    doors: [
      {
        id: 'b2-door',
        name: 'B2 应急梯门',
        at: 'control',
        connects: { from: 'control', to: 'abandoned' },
        steps: [
          {
            type: 'useItem',
            item: 'fuse',
            flag: 'fuse',
            text: '门禁面板没有电，需要装入备用保险丝。',
            consume: true
          },
          {
            type: 'useItem',
            item: 'card-b2',
            flag: 'card',
            text: '面板已经通电，请刷 B2 门禁卡。',
            consume: false
          },
          {
            type: 'code',
            length: 4,
            code: '0400',
            hint: '权限码＝零号度过的天数（四位，不足补零）',
            failText: '权限码错误，门禁锁死冷却中。',
            flag: 'open'
          }
        ],
        lockedText: 'B2 应急梯门被电子门禁锁着。'
      }
    ],

    roomFlow: {
      mode: 'sequence',
      order: ['control', 'quarters', 'medbay', 'depot', 'abandoned'],
      unlock: {
        quarters: ['E04', 'E06'],
        medbay: ['spot:quarters-powerbox', 'spot:quarters-he-locker', 'spot:quarters-purifier'],
        depot: ['E10', 'E12'],
        abandoned: ['E01', 'E02', 'E03']
      }
    },

    locations: [
      {
        id: 'control',
        name: '中央控制室',
        subtitle: 'L1 中枢 · 调查起点',
        image: 'assets/case-002/control.jpg',
        desc: '控制室里亮着冷白的应急灯，总控台屏幕泛着微光，广播台、气闸终端和总管办公桌挤在一间屋里。通往 B2 的应急梯门就在走廊一侧。',
        panorama: {
          nodes: [
            { id: 'center', image: 'assets/case-002/pano/control.jpg', label: '主控台前' }
          ],
          walks: []
        },
        exits: ['quarters', 'medbay', 'depot', 'abandoned'],
        hotspots: [
          {
            id: 'control-b2door',
            name: 'B2 应急梯门',
            x: 0.12,
            y: 0.52,
            role: 'inspector',
            evidence: 'E14',
            text: '应急梯门旁的电子门禁屏幕一片漆黑，刷卡记录里没有昨晚的任何开门记录；门框侧面的机械应急锁锁孔却有新鲜划痕——这把机械应急钥匙由机电班长何工单独保管。门内侧是逃生推杆，从废弃区里面一推就能回到这里。',
            pano: { node: 'center', yaw: -82, pitch: -4 }
          },
          {
            id: 'control-airlock',
            name: '气闸记录终端',
            x: 0.30,
            y: 0.42,
            role: 'inspector',
            evidence: 'E04',
            text: '终端显示：22:40 陆衡刷卡进入物资库，之后再无任何刷卡记录。物资库外气闸是唯一带刷卡记录的入口；B2 应急梯与检修竖井都不经过气闸，不会留下记录。',
            pano: { node: 'center', yaw: -38, pitch: 2 }
          },
          {
            id: 'control-console',
            name: '通风总控台',
            x: 0.50,
            y: 0.36,
            role: 'expert',
            evidence: 'E06',
            text: '总控台日志显示 03:00 通风被切向废弃区，但操作来源不是总控台，而是 B2 废弃区的手动旁路。旁路一旦拉开，储备氧会经由废弃区外壁裂缝大量抽走，总控台无法远程复位。',
            pano: { node: 'center', yaw: 4, pitch: 0 }
          },
          {
            id: 'control-broadcast',
            name: '广播台',
            x: 0.72,
            y: 0.44,
            role: 'reporter',
            evidence: 'E07',
            text: '广播台的播放列表里，23:30 的“总管夜间讲话”标注为“每日自动·勿删”；音频文件录制时间是昨天 18:10。昨晚 23:30 全所听到的并不是直播。',
            pano: { node: 'center', yaw: 46, pitch: -2 }
          },
          {
            id: 'control-desk',
            name: '总管办公桌',
            x: 0.56,
            y: 0.68,
            role: null,
            text: '办公桌抽屉锁着一把三位数字密码锁，锁旁贴着便签：“密码＝台历上的天数”。',
            puzzle: {
              type: 'code',
              length: 3,
              code: '400',
              hint: '密码＝台历上的天数。',
              reward: 'E08',
              failText: '抽屉锁没有打开。便签写着：密码＝台历上的天数。'
            },
            pano: { node: 'center', yaw: 14, pitch: -28 }
          },
          {
            id: 'control-toolbox',
            name: '应急工具箱',
            x: 0.86,
            y: 0.70,
            role: null,
            item: 'crowbar',
            text: '应急工具箱里少了一把大撬棍，只剩一把短撬棍和几卷黑色绝缘胶带。你拿走了短撬棍。',
            pano: { node: 'center', yaw: 76, pitch: -30 }
          },
          {
            id: 'control-calendar',
            name: '台历',
            x: 0.48,
            y: 0.70,
            role: null,
            text: '台历停在“第 400 天”，页脚印着“配给日：明日 06:00”。这就是零号避难所度过的天数。',
            pano: { node: 'center', yaw: -6, pitch: -30 }
          },
          {
            id: 'control-oxygen',
            name: '氧气储量表',
            x: 0.64,
            y: 0.28,
            role: null,
            text: '储量只剩约 40 天用量。生活区配额一周前被下调 40%，03:00 后的耗氧速度是平时的三倍——再不想办法关掉旁路，撑不了多久。',
            pano: { node: 'center', yaw: 26, pitch: 8 }
          }
        ]
      },
      {
        id: 'quarters',
        name: '生活舱',
        subtitle: 'L1 西侧 · 居住与配给区',
        image: 'assets/case-002/quarters.jpg',
        desc: '狭小的生活舱里并排摆着几张上下铺，净水器嗡嗡作响，公告板上的配给表被红笔改得密密麻麻。',
        panorama: {
          nodes: [
            { id: 'center', image: 'assets/case-002/pano/quarters.jpg', label: '生活舱中央' }
          ],
          walks: []
        },
        exits: ['control'],
        hotspots: [
          {
            id: 'quarters-powerbox',
            name: '应急配电箱',
            x: 0.18,
            y: 0.46,
            role: null,
            item: 'fuse',
            text: '配电箱里只剩一枚备用保险丝，标着“门禁专用”。你取下了保险丝。',
            pano: { node: 'center', yaw: -70, pitch: -4 }
          },
          {
            id: 'quarters-purifier',
            name: '净水器',
            x: 0.42,
            y: 0.62,
            role: null,
            text: '净水器滤芯刚换过，扳手和抹布还放在旁边；要把整套滤芯拆下清洗，两个人至少得忙上半小时。',
            pano: { node: 'center', yaw: -12, pitch: -18 }
          },
          {
            id: 'quarters-he-locker',
            name: '何工的铺位',
            x: 0.72,
            y: 0.50,
            role: 'inspector',
            text: '工具包敞着口，内衬沾着红褐色铁锈和物资库管井特有的银色保温棉纤维；包侧固定管钳的绑带空着。床头摆着一张女人遗照，背面写着“阿宁”。',
            pano: { node: 'center', yaw: 48, pitch: -6 }
          },
          {
            id: 'quarters-shen-bunk',
            name: '沈棠的铺位',
            x: 0.58,
            y: 0.40,
            role: null,
            text: '药箱里放着一板未拆封的镇静剂，领用单上写着“罗贵·失眠”。',
            pano: { node: 'center', yaw: 22, pitch: 0 }
          },
          {
            id: 'quarters-gui-bunk',
            name: '阿贵的储物柜',
            x: 0.86,
            y: 0.62,
            role: null,
            text: '柜底塞着几箱罐头和两条香烟——阿贵偷偷攒的私货。',
            pano: { node: 'center', yaw: 74, pitch: -20 }
          },
          {
            id: 'quarters-board',
            name: '公告板',
            x: 0.32,
            y: 0.34,
            role: null,
            text: '配给表被红笔改得密密麻麻：“生活区氧配额下调 40%，优先保障 B2 设备运行。”落款是陆衡。',
            pano: { node: 'center', yaw: -34, pitch: 6 }
          }
        ]
      },
      {
        id: 'medbay',
        name: '医疗舱',
        subtitle: 'L1 东侧 · 药品与病历',
        image: 'assets/case-002/medbay.jpg',
        desc: '消毒水味很重，观察床空着，药柜和病历档案柜靠墙排列，柜门上的标签被胶带反复贴过。',
        panorama: {
          nodes: [
            { id: 'center', image: 'assets/case-002/pano/medbay.jpg', label: '医疗舱中央' }
          ],
          walks: []
        },
        exits: ['control'],
        hotspots: [
          {
            id: 'medbay-archive',
            name: '病历档案柜',
            x: 0.24,
            y: 0.42,
            role: 'forensic',
            evidence: 'E10',
            text: '阿宁的病历（编号 N-317）：长期低氧环境导致心肺衰竭，半年前去世。她原本符合提高氧配额的条件，但“减员名单”上的签批人是陆衡。',
            pano: { node: 'center', yaw: -68, pitch: 0 }
          },
          {
            id: 'medbay-cabinet',
            name: '药柜',
            x: 0.76,
            y: 0.44,
            role: null,
            text: '药柜锁着三位数字密码锁，柜门贴着便签：“密码＝阿宁病历号末三位”。',
            puzzle: {
              type: 'code',
              length: 3,
              code: '317',
              hint: '柜门便签写着：密码＝阿宁病历号末三位。',
              reward: 'E12',
              failText: '药柜没有打开。便签写着：密码＝阿宁病历号末三位。'
            },
            pano: { node: 'center', yaw: 56, pitch: -2 }
          },
          {
            id: 'medbay-bed',
            name: '观察床',
            x: 0.48,
            y: 0.68,
            role: null,
            text: '床单叠得整齐，枕边压着阿贵昨晚来领药时写的借条。',
            pano: { node: 'center', yaw: 4, pitch: -24 }
          },
          {
            id: 'medbay-drugshelf',
            name: '药品架',
            x: 0.62,
            y: 0.34,
            role: null,
            text: '镇静剂、消炎药封存完好，没有撬动痕迹；药品架上也不缺任何一支药。',
            pano: { node: 'center', yaw: 26, pitch: 4 }
          },
          {
            id: 'medbay-anne',
            name: '阿宁的遗物盒',
            x: 0.40,
            y: 0.46,
            role: null,
            text: '沈棠替阿宁收着的旧工牌，背面刻着一行小字：“等春天，一起上地面”。',
            pano: { node: 'center', yaw: -16, pitch: -4 }
          }
        ]
      },
      {
        id: 'depot',
        name: '物资库',
        subtitle: 'L2 · 案发现场',
        image: 'assets/case-002/depot.jpg',
        desc: '阴冷的库房，货架空了一半，冷白应急灯照着倒在门边的陆衡。内门从里落着闩，空气里有淡淡的铁锈味。',
        panorama: {
          nodes: [
            { id: 'door', image: 'assets/case-002/pano/depot-door.jpg', label: '物资库门口' },
            { id: 'aisle', image: 'assets/case-002/pano/depot-aisle.jpg', label: '货架深处' }
          ],
          walks: [
            { id: 'walk-aisle', from: 'door', to: 'aisle', label: '走向货架深处', yaw: -20, pitch: -35 },
            { id: 'walk-door', from: 'aisle', to: 'door', label: '回到门口', yaw: 160, pitch: -35 }
          ]
        },
        exits: ['control'],
        hotspots: [
          {
            id: 'depot-body',
            name: '陆衡的遗体',
            x: 0.34,
            y: 0.66,
            role: 'forensic',
            evidence: 'E01',
            text: '法医检查：后脑一处凹陷性骨折，为重型钝器一击所致，无中毒或窒息征象；按尸温与尸僵推算，死亡时间约 22:45–23:05。死者血型 O 型。',
            pano: { node: 'door', yaw: -10, pitch: -26 }
          },
          {
            id: 'depot-door',
            name: '内门与观察窗',
            x: 0.12,
            y: 0.52,
            role: 'inspector',
            evidence: 'E02',
            text: '内门从内侧落下机械门闩，门框无撬痕（破拆的是外圈应急铰链）；观察窗只能从外往里看；门内闩只能人在库内手动落下。',
            pano: { node: 'door', yaw: -78, pitch: -6 }
          },
          {
            id: 'depot-belt',
            name: '死者腰带',
            x: 0.42,
            y: 0.60,
            role: null,
            item: 'card-b2',
            text: '陆衡腰带上挂着“B2 门禁卡”和一把库房钥匙；门禁卡背面贴着“仅限本人”。你取下了 B2 门禁卡。',
            pano: { node: 'door', yaw: 12, pitch: -24 }
          },
          {
            id: 'depot-rations',
            name: '配给箱',
            x: 0.70,
            y: 0.72,
            role: null,
            text: '少了两箱罐头，和阿贵储物柜里的私货对得上——只是偷拿配给。',
            pano: { node: 'door', yaw: 44, pitch: -30 }
          },
          {
            id: 'depot-shelves',
            name: '空了一半的货架',
            x: 0.80,
            y: 0.44,
            role: null,
            text: '货架上氧气罐只剩最上层三支。配给记录显示近一周大部分氧气都被调往 B2；清单末尾印着“清零执行：06:00”。',
            pano: { node: 'door', yaw: 66, pitch: -4 }
          },
          {
            id: 'depot-hatch',
            name: '货架下的地板盖板',
            x: 0.46,
            y: 0.74,
            role: 'expert',
            requiresItem: 'crowbar',
            lockedText: '盖板被货架压住一角，锈涩卡死，徒手掰不开，需要一把撬棍。',
            evidence: 'E03',
            text: '用撬棍撬开货架下的地板盖板，一条垂直检修竖井直通 B2 废弃区；盖板边缘有新鲜刮痕，井下飘上铁锈和银色保温棉碎屑。盖板无锁，从下方顶开后可回落掩回原样。',
            pano: { node: 'aisle', yaw: 8, pitch: -34 }
          },
          {
            id: 'depot-parts',
            name: '备件箱',
            x: 0.68,
            y: 0.56,
            role: null,
            item: 'valve-handle',
            text: '备件箱里码着管件和保险丝，最上层放着一只拆下的阀轮手柄，标签写着“B2 总阀”。你拿走了阀轮手柄。',
            pano: { node: 'aisle', yaw: 34, pitch: -18 }
          }
        ]
      },
      {
        id: 'abandoned',
        name: '废弃区 B2',
        subtitle: 'B2 · 封存层 · 零号计划',
        image: 'assets/case-002/abandoned.jpg',
        desc: '尘封多年的下层空间，冷青色的应急灯一闪一闪。一排休眠舱亮着绿灯，外壁裂缝灌进来的风声像有人在低声呼吸。',
        panorama: {
          nodes: [
            { id: 'entry', image: 'assets/case-002/pano/abandoned-entry.jpg', label: '废弃区入口' },
            { id: 'valve', image: 'assets/case-002/pano/abandoned-valve.jpg', label: '竖井与总阀' }
          ],
          walks: [
            { id: 'walk-valve', from: 'entry', to: 'valve', label: '走向竖井与总阀', yaw: 150, pitch: -35 },
            { id: 'walk-entry', from: 'valve', to: 'entry', label: '回到入口', yaw: -30, pitch: -35 }
          ]
        },
        exits: ['control'],
        hotspots: [
          {
            id: 'abandoned-cryo',
            name: '休眠舱组',
            x: 0.38,
            y: 0.46,
            role: null,
            evidence: 'E09',
            text: '十二个低温休眠舱亮着绿灯，里面是全所高层和他们的家属。控制屏显示“零号计划”：削减生活区氧配额、优先保障休眠舱；总管失联 12 小时后，06:00 启动“清零”。',
            pano: { node: 'entry', yaw: -20, pitch: -4 }
          },
          {
            id: 'abandoned-dorm',
            name: '旧宿舍床铺',
            x: 0.66,
            y: 0.64,
            role: null,
            text: '废弃区角落留着一张旧床，墙上刻着“阿宁 等春天”。床下压着一双女式工作靴，码数比何工小两号。',
            pano: { node: 'entry', yaw: 40, pitch: -22 }
          },
          {
            id: 'abandoned-exit',
            name: '应急梯门内侧',
            x: 0.14,
            y: 0.54,
            role: null,
            text: '从内侧一推就开，直通 L1 控制室旁；门外就是 B2 应急梯。凶手只要从内侧推开就能不刷卡回到 L1。',
            pano: { node: 'entry', yaw: -78, pitch: -6 }
          },
          {
            id: 'abandoned-shaft',
            name: '竖井出口',
            x: 0.36,
            y: 0.58,
            role: 'expert',
            evidence: 'E13',
            text: '竖井底部的工具袋旁有一枚 43 码防滑靴印和几缕手套纤维，沾着物资库特有的银色保温棉；竖井直通物资库货架下的盖板。',
            pano: { node: 'valve', yaw: -18, pitch: -12 }
          },
          {
            id: 'abandoned-toolbag',
            name: '竖井旁的工具袋',
            x: 0.46,
            y: 0.68,
            role: 'forensic',
            evidence: 'E05',
            text: '工具袋里塞着一把重型管钳，钳口凹槽里洗过的血迹经试剂呈阳性（O 型，与陆衡一致）；手柄缠着与何工工具包同批的黑色绝缘胶带。',
            pano: { node: 'valve', yaw: 2, pitch: -26 }
          },
          {
            id: 'abandoned-valve',
            name: '通风总阀',
            x: 0.72,
            y: 0.42,
            role: 'expert',
            requiresItem: 'valve-handle',
            lockedText: '总阀的阀轮手柄被拆走了，光靠手拧不动阀杆，需要找到配套手柄。',
            evidence: 'E11',
            flag: 'oxygen-restored',
            text: '用阀轮手柄卡住阀杆，关掉手动旁路：03:00 的切换是由一只改造过的机械定时器加拉索拉开的，接线颜色和捆扎手法与何工工具包一致。供氧泄漏停止，储量表不再下跌。',
            pano: { node: 'valve', yaw: 48, pitch: -2 }
          }
        ]
      }
    ],

    suspects: [
      {
        id: 'he',
        name: '何志远（何工）',
        age: 46,
        role: '机电班长 · 通风与供电负责人',
        portrait: 'assets/case-002/portraits/he.jpg',
        summary: '负责全所通风、供电与检修竖井，妻子阿宁半年前因氧配额削减病逝。',
        alibi: '22:30 在通风机房巡检，22:45 回生活舱，23:00–01:00 与沈棠修净水器、听广播、随后睡觉；对 03:00 切阀一无所知。'
      },
      {
        id: 'shen',
        name: '沈棠',
        age: 38,
        role: '药剂师 · 医疗舱值守',
        portrait: 'assets/case-002/portraits/shen.jpg',
        summary: '掌管药品与病历，曾帮何工查过阿宁的病历。',
        alibi: '22:55 何工才到生活舱一起修净水器，23:30 一起听了广播；之后各自休息。'
      },
      {
        id: 'zhou',
        name: '周守义（老周）',
        age: 57,
        role: '广播员兼总管助理',
        portrait: 'assets/case-002/portraits/zhou.jpg',
        summary: '负责广播与总管日常交接，01:00 发现遗体。',
        alibi: '22:00–01:00 在控制室剪节目、值班，23:30 按时播了总管讲话。'
      },
      {
        id: 'gui',
        name: '罗贵（阿贵）',
        age: 33,
        role: '配给员兼库管员',
        portrait: 'assets/case-002/portraits/gui.jpg',
        summary: '管配给与库房；私藏了几箱罐头和香烟。',
        alibi: '22:00 后一直在生活舱配给站，23:00 左右回铺睡觉；B2 门禁卡一直在自己抽屉里。'
      }
    ],

    interrogations: [
      {
        id: 'zhou-habit',
        suspect: 'zhou',
        role: null,
        requires: [],
        prompt: '总管昨晚是什么时候去物资库的？',
        response: '每晚 22:40 他都要独自进物资库盘点，从不让人跟，进去就把内门闩上。昨天 22:35 左右他拿了盘点表往仓库走，我以为是老规矩……直到一点也没见他出来，我去敲门没人应，从观察窗看见他倒在地上，才喊人撬门。',
        reveals: 'T01'
      },
      {
        id: 'zhou-broadcast',
        suspect: 'zhou',
        role: null,
        requires: ['E07'],
        prompt: '23:30 的总管讲话是现场直播吗？',
        response: '不是直播。总管下午 18:10 就录好了，存在广播台里定时播——他最近总说“万一我不在，也要让所有人听见我的声音”。昨晚 23:30 我听见录音照常响，就没多想。',
        reveals: 'T05'
      },
      {
        id: 'zhou-zero',
        suspect: 'zhou',
        role: 'reporter',
        requires: ['E09'],
        prompt: '（记录员）“清零协议”是什么？',
        response: '总管只跟我提过一次：氧气不够撑过这个冬天，如果出事，就按名单把生活区的配额压到最低，保住 B2 那些休眠舱。我不知道谁会去动通风阀——那得走 B2 的手动旁路，总控台根本切不过去。',
        reveals: null
      },
      {
        id: 'shen-alibi',
        suspect: 'shen',
        role: null,
        requires: [],
        prompt: '昨晚 23:00 前后你在做什么？',
        response: '我在生活舱修净水器。22:55 何工才过来，说去管井转了转；他袖口全是红褐色铁锈，右手虎口还划了一道新口子。23:30 广播响的时候他还笑了一句“总管今晚倒是准时”。我们修到快一点，他去睡了。',
        reveals: 'T02'
      },
      {
        id: 'shen-motive',
        suspect: 'shen',
        role: 'reporter',
        requires: ['E10'],
        prompt: '（记录员）阿宁的事，何工知道多少？',
        response: '他全都知道。阿宁走的那天，他抱着病历在医疗舱坐了一夜。后来他喝多了跟我说：“等陆衡死了，我何某人就把零号计划的所有人全干掉！”我当时以为只是气话……',
        reveals: 'T04'
      },
      {
        id: 'shen-drug',
        suspect: 'shen',
        role: null,
        requires: ['E12'],
        prompt: '药房少了什么药吗？',
        response: '没有。我 22:00 给阿贵领了一板镇静剂，他失眠好几天了。药柜里其他药一支没少——你要是怀疑我下药，大可以验尸。',
        reveals: null
      },
      {
        id: 'gui-key',
        suspect: 'gui',
        role: null,
        requires: [],
        prompt: '谁有 B2 的钥匙和门禁卡？',
        response: 'B2 电子门禁卡全所只有两张：总管一张，我一张。我那张一直在配给站抽屉里，今早还看见。总管那张从不离身。哦对了，B2 应急梯门还有一把机械应急钥匙，归机电班长何工管——不过他下不去，那门得刷卡。',
        reveals: 'T03'
      },
      {
        id: 'gui-shaft',
        suspect: 'gui',
        role: null,
        requires: ['E03'],
        prompt: '仓库地板下的检修竖井，平时谁在用？',
        response: '那口旧管井每季度只有何工下去检修，撬棍和阀轮手柄平时都收在备件箱。等等——仓库备件箱里的阀轮手柄，好像是专拆下来防人乱动 B2 总阀的……',
        reveals: 'T06'
      },
      {
        id: 'he-alibi',
        suspect: 'he',
        role: null,
        requires: [],
        prompt: '昨晚 22:40 到 23:00，你在哪里？',
        response: '22:30 我在通风机房巡检，22:45 就回生活舱了，23:00 跟沈棠一起修净水器，后来听广播、睡觉。半夜三点总阀被切的事我完全不知道，那会儿我在宿舍。',
        reveals: 'T07'
      },
      {
        id: 'he-grudge',
        suspect: 'he',
        role: 'reporter',
        requires: ['E05'],
        prompt: '（记录员）这把管钳，你认得吗？',
        response: '……工具箱里的东西，谁都能拿。我承认我恨陆衡，阿宁的死是他签的字。可你们不能因为一把管钳就把我钉死——22:50 我在机房，没人看见不代表我有罪。',
        reveals: null
      }
    ],

    evidences: [
      {
        id: 'E01',
        name: '尸检：后脑钝器伤',
        type: '尸检',
        image: 'assets/case-002/evidence/e01.jpg',
        source: { kind: 'hotspot', location: 'depot', hotspot: 'depot-body' },
        summary: '后脑凹陷性骨折，重型钝器一击致命，无中毒或窒息；死亡时间约 22:45–23:05。',
        detail: '死者后脑有一处凹陷性骨折，创缘与重型钝器棱角吻合，只有一击；无中毒、无窒息征象。按尸温与尸僵推算，死亡时间约在 22:45–23:05。死者血型为 O 型。',
        tags: ['尸检', '死因', '死亡时间']
      },
      {
        id: 'E02',
        name: '内闩与观察窗',
        type: '现场',
        image: 'assets/case-002/evidence/e02.jpg',
        source: { kind: 'hotspot', location: 'depot', hotspot: 'depot-door' },
        summary: '物资库内门从内侧落闩，门框无撬痕；内闩只能人在库内手动落下。',
        detail: '内门的机械门闩从库内侧落下；门框没有撬动痕迹（破拆的是外圈应急铰链）。观察窗只能从外往里看。这把内闩只能人在库内手动落下，外侧无法操作。',
        tags: ['密室', '内闩', '现场']
      },
      {
        id: 'E03',
        name: '地板下的检修竖井',
        type: '现场',
        image: 'assets/case-002/evidence/e03.jpg',
        source: { kind: 'hotspot', location: 'depot', hotspot: 'depot-hatch' },
        summary: '货架下地板盖板可撬开，竖井直通 B2 废弃区；边缘有新鲜刮痕与保温棉碎屑。',
        detail: '撬开货架压住一角的盖板，下方是一条垂直检修竖井，直通 B2 废弃区。盖板边缘有新鲜刮痕，井口飘着铁锈和银色保温棉碎屑。盖板无锁，从下方顶开后可回落掩回原样。',
        tags: ['密室', '竖井', '现场']
      },
      {
        id: 'E04',
        name: '气闸刷卡记录',
        type: '书证',
        image: 'assets/case-002/evidence/e04.jpg',
        source: { kind: 'hotspot', location: 'control', hotspot: 'control-airlock' },
        summary: '22:40 陆衡刷卡进入物资库后，再无任何刷卡记录；应急梯与竖井不经过气闸。',
        detail: '气闸终端记录：22:40 陆衡刷卡进入物资库，此后没有任何进入或离开的刷卡记录。B2 应急梯与检修竖井都不经过气闸，不会留下刷卡记录。',
        tags: ['气闸', '记录', '密室']
      },
      {
        id: 'E05',
        name: '工具袋里的重型管钳',
        type: '物证',
        image: 'assets/case-002/evidence/e05.jpg',
        source: { kind: 'hotspot', location: 'abandoned', hotspot: 'abandoned-toolbag' },
        summary: '竖井旁工具袋里的管钳，钳口洗过的血迹呈 O 型；手柄胶带与何工工具包同批。',
        detail: '工具袋里塞着一把重型管钳。钳口凹槽里洗过的血迹经试剂呈阳性，为 O 型，与陆衡血型一致；手柄缠着黑色绝缘胶带，与何工工具包里的胶带同批。',
        tags: ['管钳', '血迹', '何工']
      },
      {
        id: 'E06',
        name: '通风旁路日志',
        type: '书证',
        image: 'assets/case-002/evidence/e06.jpg',
        source: { kind: 'hotspot', location: 'control', hotspot: 'control-console' },
        summary: '03:00 通风切换来自 B2 手动旁路而非总控台；废弃区外壁裂缝会抽走储备氧。',
        detail: '总控台日志显示 03:00 通风被切向废弃区，操作来源不是总控台，而是 B2 废弃区的手动旁路。废弃区外壁有未封堵裂缝，旁路打开后储备氧被大量抽走，总控台无法远程复位。',
        tags: ['通风', '旁路', '供氧']
      },
      {
        id: 'E07',
        name: '自动广播定时表',
        type: '书证',
        image: 'assets/case-002/evidence/e07.jpg',
        source: { kind: 'hotspot', location: 'control', hotspot: 'control-broadcast' },
        summary: '23:30 的“总管夜间讲话”是 18:10 录好的定时播放，不是直播。',
        detail: '广播台播放列表显示：23:30“总管夜间讲话”标注“每日自动·勿删”，音频文件录制时间为昨天 18:10。昨晚 23:30 全所听到的是录音，不能证明陆衡当时还活着。',
        tags: ['广播', '录音', '定时表']
      },
      {
        id: 'E08',
        name: '陆衡的抽屉备忘录',
        type: '书证',
        image: 'assets/case-002/evidence/e08.jpg',
        source: { kind: 'hotspot', location: 'control', hotspot: 'control-desk' },
        summary: '氧储量只够 40 天，已启动清零协议（06:00）；若自己出事照常播 23:30 录音；B2 权限码＝零号度过的天数（四位，不足补零）。',
        detail: '抽屉里的备忘录：氧储量只够约 40 天；已启动“清零协议”，若自己失联则在明晨 06:00 执行；若自己出事，让老周照常播 23:30 的录音；B2 备份舱权限码＝零号度过的天数（四位，不足补零）。',
        tags: ['备忘录', '清零协议', '权限码']
      },
      {
        id: 'E09',
        name: '休眠舱与清零协议',
        type: '书证',
        image: 'assets/case-002/evidence/e09.jpg',
        source: { kind: 'hotspot', location: 'abandoned', hotspot: 'abandoned-cryo' },
        summary: '12 个休眠舱供高层与家属；生活区氧配额下调 40%；总管失联 12 小时后 06:00 清零。',
        detail: '废弃区有 12 个低温休眠舱，里面是全所高层及家属。控制屏显示“零号计划”：削减生活区氧配额 40% 以保障休眠舱；总管失联 12 小时后，06:00 启动“清零”，关闭生活区供氧。',
        tags: ['零号计划', '休眠舱', '动机']
      },
      {
        id: 'E10',
        name: '阿宁病历与减员签批',
        type: '书证',
        image: 'assets/case-002/evidence/e10.jpg',
        source: { kind: 'hotspot', location: 'medbay', hotspot: 'medbay-archive' },
        summary: '阿宁（病历号 N-317）因长期低氧心肺衰竭去世；提高氧配额申请被驳回，减员名单由陆衡签批。',
        detail: '阿宁的病历编号 N-317：长期处于低氧环境导致心肺衰竭，半年前去世。她原本符合提高氧配额的条件，但申请被驳回，“减员名单”上的签批人是陆衡。',
        tags: ['阿宁', '病历', '动机']
      },
      {
        id: 'E11',
        name: '总阀延时拉索',
        type: '物证',
        image: 'assets/case-002/evidence/e11.jpg',
        source: { kind: 'hotspot', location: 'abandoned', hotspot: 'abandoned-valve' },
        summary: '03:00 旁路由改造机械定时器加拉索触发；接线手法与何工工具包一致；关闭后供氧恢复。',
        detail: '关闭旁路后检查总阀：阀杆上绑着一只改造过的机械定时器与拉索，定时在 03:00 拉开旁路。接线颜色与捆扎手法与何工工具包内一致。供氧泄漏已停止。',
        tags: ['总阀', '定时器', '供氧']
      },
      {
        id: 'E12',
        name: '药房领用记录',
        type: '书证',
        image: 'assets/case-002/evidence/e12.jpg',
        source: { kind: 'hotspot', location: 'medbay', hotspot: 'medbay-cabinet' },
        summary: '22:00 沈棠给罗贵领了镇静剂一板；其余药品与台账一致，无缺失。',
        detail: '药房领用记录：22:00 沈棠为罗贵领取镇静剂一板（备注：失眠）。其余药品库存与台账完全一致，没有缺失或异常领用。',
        tags: ['药房', '领用记录', '镇静剂']
      },
      {
        id: 'E13',
        name: '竖井出口痕迹',
        type: '现场',
        image: 'assets/case-002/evidence/e13.jpg',
        source: { kind: 'hotspot', location: 'abandoned', hotspot: 'abandoned-shaft' },
        summary: '竖井出口有 43 码防滑靴印、手套纤维和银色保温棉；应急梯内侧推杆可推门。',
        detail: '竖井底部工具袋旁有一枚 43 码防滑靴印和几缕手套纤维，沾着物资库特有的银色保温棉。竖井直通物资库货架下的盖板；废弃区一侧的应急梯门内侧是逃生推杆，从里面一推就能回 L1。',
        tags: ['竖井', '痕迹', '密室']
      },
      {
        id: 'E14',
        name: 'B2 应急梯机械锁',
        type: '现场',
        image: 'assets/case-002/evidence/e14.jpg',
        source: { kind: 'hotspot', location: 'control', hotspot: 'control-b2door' },
        summary: 'B2 电子门禁无刷卡记录，机械应急锁孔有新鲜划痕，应急钥匙归何工；内侧可推杆返回。',
        detail: 'B2 应急梯门的电子门禁没有昨晚的刷卡记录；门框侧面机械应急锁的锁孔有新鲜划痕。机械应急钥匙由机电班长何工单独保管；B2 内侧设有逃生推杆，可从废弃区里面推门回到 L1。',
        tags: ['B2', '机械锁', '密室']
      },
      {
        id: 'T01',
        name: '周守义口供：盘库习惯',
        type: '证词',
        image: 'assets/case-002/evidence/t01.jpg',
        source: { kind: 'interrogation', suspect: 'zhou', interrogation: 'zhou-habit' },
        summary: '总管每晚 22:40 独自进物资库盘点，进去就把内门闩上，不许人跟。',
        detail: '“每晚 22:40 他都要独自进物资库盘点，从不让人跟，进去就把内门闩上。昨天 22:35 左右他拿了盘点表往仓库走……直到一点也没见他出来。”',
        tags: ['证词', '老周', '密室']
      },
      {
        id: 'T02',
        name: '沈棠口供：何工 22:55 才到',
        type: '证词',
        image: 'assets/case-002/evidence/t02.jpg',
        source: { kind: 'interrogation', suspect: 'shen', interrogation: 'shen-alibi' },
        summary: '何工 22:55 才到生活舱，袖口红褐铁锈、虎口新伤；23:30 广播时笑说“总管今晚倒是准时”。',
        detail: '“22:55 何工才过来，说去管井转了转；他袖口全是红褐色铁锈，右手虎口还划了一道新口子。23:30 广播响的时候他还笑了一句‘总管今晚倒是准时’。”',
        tags: ['证词', '沈棠', '何工']
      },
      {
        id: 'T03',
        name: '罗贵口供：B2 门禁卡与应急钥匙',
        type: '证词',
        image: 'assets/case-002/evidence/t03.jpg',
        source: { kind: 'interrogation', suspect: 'gui', interrogation: 'gui-key' },
        summary: 'B2 电子卡只有总管与阿贵两张，阿贵的卡在抽屉；应急梯机械钥匙归何工。',
        detail: '“B2 电子门禁卡全所只有两张：总管一张，我一张。我那张一直在配给站抽屉里，今早还看见。B2 应急梯门还有一把机械应急钥匙，归机电班长何工管。”',
        tags: ['证词', '阿贵', '门禁']
      },
      {
        id: 'T04',
        name: '沈棠口供：何工的恨意',
        type: '证词',
        image: 'assets/case-002/evidence/t04.jpg',
        source: { kind: 'interrogation', suspect: 'shen', interrogation: 'shen-motive' },
        summary: '何工握着阿宁的病历坐了一夜，曾扬言等陆衡死了，就把零号计划的所有人全干掉。',
        detail: '“阿宁走的那天，他抱着病历在医疗舱坐了一夜。后来他喝多了跟我说：‘等陆衡死了，我何某人就把零号计划的所有人全干掉！’我当时以为只是气话……”',
        tags: ['证词', '沈棠', '动机']
      },
      {
        id: 'T05',
        name: '周守义口供：夜间讲话是录音',
        type: '证词',
        image: 'assets/case-002/evidence/t05.jpg',
        source: { kind: 'interrogation', suspect: 'zhou', interrogation: 'zhou-broadcast' },
        summary: '23:30 的总管讲话是陆衡 18:10 录好的定时播放，不是直播。',
        detail: '“不是直播。总管下午 18:10 就录好了，存在广播台里定时播——他最近总说‘万一我不在，也要让所有人听见我的声音’。昨晚 23:30 我听见录音照常响，就没多想。”',
        tags: ['证词', '老周', '广播', '录音']
      },
      {
        id: 'T06',
        name: '罗贵口供：竖井只有何工熟悉',
        type: '证词',
        image: 'assets/case-002/evidence/t06.jpg',
        source: { kind: 'interrogation', suspect: 'gui', interrogation: 'gui-shaft' },
        summary: '旧管井每季度只有何工下去检修；撬棍和阀轮手柄收在备件箱。',
        detail: '“那口旧管井每季度只有何工下去检修，撬棍和阀轮手柄平时都收在备件箱。等等——仓库备件箱里的阀轮手柄，好像是专拆下来防人乱动 B2 总阀的……”',
        tags: ['证词', '阿贵', '竖井']
      },
      {
        id: 'T07',
        name: '何志远口供：不在场声明',
        type: '证词',
        image: 'assets/case-002/evidence/t07.jpg',
        source: { kind: 'interrogation', suspect: 'he', interrogation: 'he-alibi' },
        summary: '何工自称 22:30 巡检、22:45 回生活舱、23:00 与沈棠修净水器、03:00 在宿舍睡觉。',
        detail: '“22:30 我在通风机房巡检，22:45 就回生活舱了，23:00 跟沈棠一起修净水器，后来听广播、睡觉。半夜三点总阀被切的事我完全不知道，那会儿我在宿舍。”',
        tags: ['证词', '何工', '不在场']
      }
    ],

    inferences: [
      { id: 'inf-time', pair: ['E01', 'E07'], text: '死亡时间 22:45–23:05，而 23:30 的“讲话”只是 18:10 录音 → 广播不能证明总管当时还活着', tag: '死亡时间' },
      { id: 'inf-alibi', pair: ['T02', 'E07'], text: '何工的 23:00 后不在场证明建立在死亡时间误判上 → 真实死亡在 22:50 前后', tag: '不在场证明' },
      { id: 'inf-door', pair: ['E02', 'E04'], text: '内门从内落闩且气闸无人进出 → 凶手不是走门离开的', tag: '密室' },
      { id: 'inf-b2door', pair: ['E14', 'E04'], text: 'B2 机械锁新鲜划痕、应急钥匙归何工，内侧可推杆返回 → 何工能绕过气闸进出 B2', tag: '密室' },
      { id: 'inf-shaft', pair: ['E03', 'E13'], text: '物资库地板竖井与废弃区出口痕迹吻合 → 凶手从竖井进出物资库', tag: '密室' },
      { id: 'inf-weapon', pair: ['E05', 'E01'], text: '管钳血迹 O 型与死者一致，伤口与后脑凹陷性骨折吻合 → 管钳即凶器', tag: '凶器' },
      { id: 'inf-tool', pair: ['E05', 'E13'], text: '管钳上的胶带、手套纤维、靴印均指向何工的工装与工具袋', tag: '物证' },
      { id: 'inf-motive', pair: ['E10', 'E09'], text: '陆衡为保休眠舱削减生活区氧配额并签批减员，阿宁因此病逝 → 何工有复仇动机', tag: '动机' },
      { id: 'inf-threat', pair: ['E10', 'T04'], text: '阿宁死后何工扬言“等陆衡死了，就把零号计划的所有人全干掉” → 与 03:00 切断供氧动机一致', tag: '动机' },
      { id: 'inf-sabotage', pair: ['E06', 'E11'], text: '03:00 切换来自 B2 手动旁路，总阀上是何工的延时拉索 → 切断供氧是针对零号计划的预谋', tag: '供氧' },
      { id: 'inf-habit', pair: ['E02', 'T01'], text: '总管每晚 22:40 进库盘点并自行落闩 → 内闩是死者自己落下的', tag: '密室' },
      { id: 'inf-rust', pair: ['T02', 'E13'], text: '何工 22:55 满袖铁锈、虎口新伤，与竖井出口痕迹对应 → 他刚从竖井下来', tag: '矛盾' },
      { id: 'inf-red1', pair: ['E12', 'E01'], text: '药房药品无缺失且尸检无中毒 → 排除沈棠下药杀人', tag: '死因' },
      { id: 'inf-red2', pair: ['T03', 'E14'], text: '阿贵的 B2 卡仍在抽屉，机械应急钥匙归何工 → 能绕过门禁的是何工', tag: '门禁' }
    ],

    solution: {
      culprit: 'he',
      weaponEvidence: 'E05',
      weaponOption: 'wrench',
      lockedRoomOption: 'shaft',
      motiveOption: 'anne',
      timeTrickOption: 'broadcast',
      keyEvidence: ['E03', 'E05', 'E07', 'E10', 'E11', 'E14'],
      requireFlags: ['oxygen-restored'],
      questions: [
        {
          id: 'culprit',
          title: '谁是杀害总管陆衡的凶手？',
          type: 'single',
          options: [
            { key: 'he', label: '何志远（何工）' },
            { key: 'shen', label: '沈棠' },
            { key: 'zhou', label: '周守义（老周）' },
            { key: 'gui', label: '罗贵（阿贵）' }
          ],
          answer: 'he'
        },
        {
          id: 'weapon',
          title: '凶器是什么？',
          type: 'single',
          options: [
            { key: 'wrench', label: '重型管钳' },
            { key: 'sedative', label: '大剂量镇静剂' },
            { key: 'mask', label: '切断氧气面罩供气' },
            { key: 'cable', label: '粗电缆' },
            { key: 'axe', label: '消防斧' }
          ],
          answer: 'wrench'
        },
        {
          id: 'lockedRoom',
          title: '物资库为何会形成“从内锁闭”的密室？',
          type: 'single',
          options: [
            { key: 'shaft', label: '凶手从废弃区经旧管井竖井进出物资库，内闩是陆衡按惯例自己落下的' },
            { key: 'key', label: '凶手用阿贵的 B2 门禁卡从气闸离开，再伪造内闩' },
            { key: 'vent', label: '凶手从通风口伸入长杆拨上内闩' },
            { key: 'fake', label: '陆衡自杀后自己落闩，伪装成他杀' }
          ],
          answer: 'shaft'
        },
        {
          id: 'motive',
          title: '凶手杀害陆衡的动机是什么？',
          type: 'single',
          options: [
            { key: 'anne', label: '妻子阿宁因氧配额削减与“减员”病逝，他要向陆衡及零号计划复仇' },
            { key: 'power', label: '争夺总管之位' },
            { key: 'rations', label: '掩盖私卖配给物资' },
            { key: 'accident', label: '盘点争执中失手' }
          ],
          answer: 'anne'
        },
        {
          id: 'timeTrick',
          title: '死亡时间与不在场证明为何会被误导？',
          type: 'single',
          options: [
            { key: 'broadcast', label: '23:30 的“总管夜间讲话”是 18:10 录好的定时播放，实际死亡时间约在 22:50' },
            { key: 'clock', label: '控制室时钟被调慢了两小时' },
            { key: 'freezer', label: '物资库低温使尸冷加快，死亡时间被误判' },
            { key: 'alarm', label: '03:00 的换气警报掩盖了死亡动静' }
          ],
          answer: 'broadcast'
        },
        {
          id: 'keyEvidence',
          title: '哪些证据指向凶手？（多选）',
          type: 'multi',
          options: [
            { key: 'E03', label: '物资库地板下的检修竖井' },
            { key: 'E05', label: '竖井工具袋里的重型管钳' },
            { key: 'E07', label: '23:30 总管讲话是定时录音' },
            { key: 'E10', label: '阿宁病历与减员签批' },
            { key: 'E11', label: '总阀上的延时拉索' },
            { key: 'E14', label: 'B2 应急梯机械锁痕与应急钥匙' },
            { key: 'E02', label: '物资库内门门闩' },
            { key: 'E12', label: '药房领用记录' },
            { key: 'T03', label: '阿贵关于 B2 门禁卡的口供' },
            { key: 'T07', label: '何工的不在场声明' }
          ],
          answer: ['E03', 'E05', 'E07', 'E10', 'E11', 'E14']
        },
        {
          id: 'sabotage',
          title: '03:00 将通风切向废弃区的人是谁？',
          type: 'single',
          options: [
            { key: 'he', label: '何志远（何工）' },
            { key: 'shen', label: '沈棠' },
            { key: 'zhou', label: '周守义（老周）' },
            { key: 'gui', label: '罗贵（阿贵）' }
          ],
          answer: 'he'
        }
      ],
      truthSummary: '真凶是机电班长何志远（何工）。他妻子阿宁半年前因氧配额被削减、被陆衡签进“减员名单”而死于心肺衰竭；发现陆衡的“清零协议”后，他决定向陆衡和零号计划的所有人复仇。案发当晚，何工 21:40 借走重型管钳，22:30 故意在通风机房露面报备，22:35 用自己保管的 B2 应急梯机械钥匙打开门禁下到废弃区，先在总阀上装好 03:00 触发的定时拉索，再钻进旧管井竖井。22:40 陆衡刷卡进物资库并按惯例从内落闩；22:50 何工顶开货架下的地板盖板潜入库内，用管钳一击打死陆衡，原路退回竖井，把管钳藏进竖井旁工具袋，再从废弃区内侧推开逃生推杆回到 L1，22:55 到生活舱与沈棠修净水器制造不在场证明。23:30 全所听到的“总管夜间讲话”只是陆衡 18:10 录好的定时播放，因此没人怀疑死亡时间其实在 22:50 前后；陆衡自己落下的内闩与没有刷卡记录的气闸，共同造成了“从内锁闭”的密室假象。03:00 定时拉索拉开 B2 手动旁路，把储备氧气通过废弃区外壁裂缝抽走，企图用断氧除掉零号计划的所有人，不惜把调查组与全所一起拖下水——只要从竖井与总阀回查痕迹、核对定时广播与阿宁的病历，就能把真凶锁定为何工。'
    },

    timeline: [
      { time: '18:10', text: '陆衡在广播台录好 23:30 的“夜间讲话”，设定每日定时自动播放；老周在场。' },
      { time: '21:40', text: '何工以检修管井为由取走重型管钳；阿贵在配给站看见他背着工具包往控制室方向走。' },
      { time: '22:00', text: '沈棠给阿贵领了一板镇静剂（阿贵失眠）。' },
      { time: '22:30', text: '何工在通风机房巡检，刻意向老周报备。' },
      { time: '22:35', text: '何工用机械应急钥匙打开 B2 应急梯门下到废弃区；先在总阀上装好 03:00 触发的定时拉索，再钻进旧管井竖井。' },
      { time: '22:40', text: '陆衡刷卡进入物资库，按惯例从内落闩，开始盘点。' },
      { time: '22:50', text: '何工顶开货架下地板盖板潜入物资库，用管钳从背后击中陆衡后脑；原路退回竖井，将管钳塞进工具袋，盖板回落掩好。' },
      { time: '22:55', text: '何工从 B2 内侧推开应急梯门回 L1，到生活舱与沈棠修净水器，袖口铁锈、虎口划伤。' },
      { time: '23:30', text: '广播台自动播放陆衡 18:10 录好的“夜间讲话”，全所都以为总管还活着；何工附和“今晚倒是准时”。' },
      { time: '01:00', text: '老周见总管没来交接夜班，去物资库敲门无应，从观察窗看见遗体，叫来安全员破拆外铰链；调查组接管现场。' },
      { time: '03:00', text: '废弃区总阀的定时拉索拉开旁路，通风切向废弃区，储备氧气加速流失，供氧倒计时开始。' }
    ],

    scoring: {
      questionScore: 55,
      timeScore: 20,
      evidenceScore: 25,
      gradeBands: [
        { grade: 'S', min: 90 },
        { grade: 'A', min: 78 },
        { grade: 'B', min: 60 },
        { grade: 'C', min: 0 }
      ]
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
