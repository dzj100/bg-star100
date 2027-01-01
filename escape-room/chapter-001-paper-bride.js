/**
 * chapter-001-paper-bride.js — 密室逃脱《纸新娘》章节数据
 * 浏览器挂到 window.ES_CHAPTERS['paper-bride']；Node 可直接 require。
 */
(function (root) {
  'use strict';

  var chapter = {
    id: 'paper-bride',
    title: '纸新娘',
    subtitle: '民国怪谈 · 中式恐怖',
    cover: 'img/cover-paper-bride.jpg',
    bgm: 'audio/bgm-paper-bride.mp3',
    tagline: '民国十七年，青溪镇卢宅，子时迎亲。',
    intro: '民国十七年，十月廿三，子时将至。\n你捏着那张无名喜帖踏进卢宅——身后的门，已经被红纸封死了。',
    players: { min: 1, max: 4 },
    durationMin: { min: 25, max: 35 },
    difficulty: '入门',
    accent: 'crimson',
    replayLabel: '再入一次卢宅',
    startRoom: 'r1',
    finalRoom: 'r5',
    truth: '真相：卢家为给病危的卢承宗“冲喜借命”，强娶绣娘苏阿绫。阿绫自尽后，卢老爷请风水先生设下“纸替阵”，逼纸扎匠陈七扎纸新娘替婚，又扎了四只纸人引魂镇宅。你们四人，正是陈七照着阿绫遗愿扎的四只引魂纸人。四信物归位，朱砂涂名，真火焚书——纸替归位，魂自安去。',
    defaultUseFail: '这东西在这里好像用不上。',
    scoring: {
      base: 1000,
      perMinutePenalty: 5,
      hintCosts: [30, 60, 100],
      wrongCodePenalty: 10,
      grades: [['S', 900], ['A', 750], ['B', 600], ['C', 0]]
    },

    items: {
      xitie: { name: '喜帖', icon: '帖', key: true, initial: true, desc: '无名喜帖：“十月廿三·子时·青溪卢宅，请携一物为新娘添妆。”纸角沾着一点金粉。' },
      yanghuo: { name: '洋火', icon: '火', desc: '一盒受潮的洋火，划了几根还能点着。' },
      tongyaoshi: { name: '铜钥匙', icon: '钥', desc: '一把黄铜小钥匙，锁孔很新，像是刚配的。' },
      hunyue_shang: { name: '婚书残页·上', icon: '页', desc: '婚书上半页：“苏氏阿绫，庚申年七月初七子时生。”' },
      yinjiandao: { name: '银剪刀', icon: '剪', desc: '绣架抽屉里的银剪刀，刃口很薄。' },
      yinzai: { name: '银簪', icon: '簪', desc: '一支素银簪子，簪头磨得很尖。' },
      hunyue_xia: { name: '婚书残页·下', icon: '页', desc: '婚书下半页：“自愿嫁入卢门，永结同心。”落款日期却是十月廿五——比阿绫的死期还晚两天。' },
      jueshu: { name: '阿绫绝笔信', icon: '信', desc: '“他们要把我嫁给一个快死的人冲喜。我托陈七子时前来接我。若我不在，就让纸人替我嫁吧。”' },
      xiuxie: { name: '绣鞋', icon: '鞋', key: true, desc: '一只大红绣鞋，鞋尖绣着并蒂莲。嫁衣少了一只鞋，原来在床底。' },
      zhusha: { name: '朱砂笔', icon: '砂', desc: '蘸满朱砂的毛笔，纸扎匠给纸人点睛用的。' },
      shouji1: { name: '陈七手记·一', icon: '记', desc: '“卢老爷逼我扎纸新娘替婚，又请风水先生设纸替阵，用四只纸人引魂镇宅。纸替续命，靠的是三魂七魄灯；三魂尽灭，则术破。”' },
      changmingsuo: { name: '长命锁', icon: '锁', key: true, desc: '一把沉甸甸的银锁，背面刻着“绫”字，被收在竹篾匣里。' },
      shouji2: { name: '陈七手记·二', icon: '记', desc: '“破法：四信物归位四角纸替，以朱砂涂去婚书上的新娘名讳，真火焚书，纸替归位，魂自安去。来赴宴的四位客人，本就是阿绫托我扎的四只引魂纸人。”' },
      huozhezi: { name: '火折子', icon: '折', desc: '一只铜帽火折子，吹一口就能燃。' },
      hunyue: { name: '完整婚书', icon: '书', desc: '完整婚书：新郎卢承宗，新娘苏阿绫。新娘名讳旁，用朱砂圈了一道印子。' },
      timingfu: { name: '替命符', icon: '符', key: true, desc: '一道压在神龛里的黄符，画着借命的纹路，符脚写着“卢承宗”。' }
    },

    rooms: {
      r1: {
        id: 'r1', name: '喜堂前厅', access: 'group',
        intro: '民国十七年，十月廿三，子时将至。\n你捏着那张无名喜帖踏进卢宅——身后的门，已经被红纸封死了。',
        objects: [
          { id: 'o_r1_frontdoor', kind: 'clue', name: '封死的正门', radius: 2.0, text: '两扇朱漆大门被红纸一层层封死，纸面上用金粉写着“囍”。推不动。' },
          { id: 'o_r1_painting', kind: 'clue', name: '中堂画', radius: 2.6, texts: [
            { 'if': { flag: 'r1_candle_lit' }, text: '烛光映在画上，缓缓显出暗红的字迹：“四席空待，魂归其位”。' },
            { text: '一幅空白的中堂画，纸面发黄，看不出画的是什么。' }
          ] },
          { id: 'o_r1_candle', kind: 'mechanism', name: '供桌红烛', radius: 1.75, puzzle: 'p1_1' },
          { id: 'o_r1_box', kind: 'mechanism', name: '礼箱', radius: 2.1, puzzle: 'p1_2' },
          { id: 'o_r1_almanac', kind: 'clue', name: '老黄历', radius: 2.0, text: '墙上钉着一本老黄历，撕到一半：“十月廿三，宜嫁娶，忌安葬。”' },
          { id: 'o_r1_table', kind: 'clue', name: '四副碗筷', radius: 2.3, text: '圆桌上摆着四副碗筷，四张空椅围了一圈。碗里的米饭，是纸做的。' },
          { id: 'o_r1_matches', kind: 'item', name: '洋火', item: 'yanghuo', radius: 1.9 },
          { id: 'o_r1_door', kind: 'clue', name: '东厢门', radius: 2.0, texts: [
            { 'if': { flag: 'r1_door_open' }, text: '铜锁开了，门后透出一片昏红。' },
            { text: '东厢木门上挂着一把黄铜锁，锁孔很新。' }
          ] }
        ],
        exit: {
          to: 'r2', label: '前往东厢', object: 'o_r1_door', requires: { flag: 'r1_door_open' },
          lockedText: '东厢门锁着，得先找到钥匙。',
          zone: { x: 5.2, z: -3.0, r: 1.7 }
        }
      },

      r2: {
        id: 'r2', name: '东厢·新娘闺房', access: 'group',
        intro: '东厢。这里是新娘出阁前的闺房，红烛没点，嫁衣只绣了一半。',
        objects: [
          { id: 'o_r2_screens', kind: 'mechanism', name: '四季绣屏', radius: 2.9, puzzle: 'p2_1' },
          { id: 'o_r2_note', kind: 'clue', name: '绷架字条', radius: 2.1, text: '绷架下压着一张字条：“依时令而绣，春启冬藏。”' },
          { id: 'o_r2_box', kind: 'mechanism', name: '妆奁', radius: 2.1, puzzle: 'p2_2' },
          { id: 'o_r2_chest', kind: 'mechanism', name: '床底木匣', radius: 2.1, puzzle: 'p2_3' },
          { id: 'o_r2_mirror', kind: 'clue', name: '梳妆镜', radius: 2.0, texts: [
            { 'if': { solved: 'p2_1' }, text: '镜中的你身后，站着一个穿嫁衣的纸人。' },
            { text: '梳妆镜蒙着一块红布。' }
          ] },
          { id: 'o_r2_window', kind: 'clue', name: '窗花', radius: 2.0, text: '窗纸上贴着大红剪纸，一对鸳鸯，旁边绕着七朵莲花。' },
          { id: 'o_r2_door', kind: 'clue', name: '西厢门', radius: 2.0, texts: [
            { 'if': { flag: 'r2_door_open' }, text: '门上的红绳符已经断了，门后飘出纸灰味。' },
            { text: '西厢门上缠着红绳符，门缝里渗出纸灰。' }
          ] }
        ],
        exit: {
          to: 'r3', label: '前往西厢工坊', object: 'o_r2_door', requires: { flag: 'r2_door_open' },
          lockedText: '西厢门被红绳符封着。',
          zone: { x: 4.6, z: 1.2, r: 1.7 }
        },
        back: {
          to: 'r1', label: '返回喜堂前厅', back: true,
          zone: { x: 0, z: 4.3, r: 0.75 }
        }
      },

      r3: {
        id: 'r3', name: '西厢·纸扎工坊', access: 'group',
        intro: '西厢纸扎工坊。竹篾、宣纸、纸人纸马挤满了屋子，空气里全是浆糊和香灰味。',
        objects: [
          { id: 'o_r3_manual', kind: 'clue', name: '扎纸谱', radius: 2.3, text: '墙上贴着扎纸谱：选纸 → 扎骨 → 糊纸 → 彩绘 → 点睛。' },
          { id: 'o_r3_bench', kind: 'mechanism', name: '工序料箱', radius: 2.7, puzzle: 'p3_1' },
          { id: 'o_r3_bride', kind: 'clue', name: '纸新娘半成品', radius: 2.2, texts: [
            { 'if': { flag: 'r3_guard_moved' }, text: '纸新娘的手指，不知什么时候动过一下。' },
            { text: '工作台边立着一具未点睛的纸新娘，盖头下是一张空白的纸脸。' }
          ] },
          { id: 'o_r3_guard', kind: 'mechanism', name: '把门纸人', radius: 2.3, puzzle: 'p3_2' },
          { id: 'o_r3_passage', kind: 'solo', name: '纸扎夹道', scene: 'r3_passage', radius: 1.8, visibleIf: { flag: 'r3_guard_moved' } },
          { id: 'o_r3_door', kind: 'clue', name: '祠堂门', radius: 2.0, visibleIf: { flag: 'r3_guard_moved' }, texts: [
            { 'if': { flag: 'r3_passage_done' }, text: '通往祠堂的门开了，门后黑漆漆的。' },
            { text: '纸人让开后露出通往祠堂的门，可门闩被什么卡住了，门旁还有一道窄窄的夹道。' }
          ] }
        ],
        soloEntrances: [
          { scene: 'r3_passage', label: '纸扎夹道', requires: { flag: 'r3_guard_moved' }, lockedText: '纸人还没让开。' }
        ],
        exit: {
          to: 'r4', label: '前往祠堂', object: 'o_r3_door', requires: { flag: 'r3_passage_done' },
          lockedText: '祠堂门的门闩卡着，纸人身后的夹道里似乎还有没弄明白的东西。',
          zone: { x: 3.4, z: -3.2, r: 1.5 }
        },
        back: {
          to: 'r2', label: '返回东厢', back: true,
          zone: { x: 0, z: 4.55, r: 0.85 }
        }
      },

      r3_passage: {
        id: 'r3_passage', name: '纸扎夹道', access: 'solo',
        intro: '纸扎夹道又窄又暗，两侧码着没脸的小纸人。',
        objects: [
          { id: 'o_r3p_box', kind: 'mechanism', name: '竹篾匣', radius: 2.1, puzzle: 'p3_3' },
          { id: 'o_r3p_wall', kind: 'clue', name: '炭字', radius: 2.2, text: '墙上用炭条写着一行字：“纸人点睛，认主归位。”' },
          { id: 'o_r3p_effigy', kind: 'clue', name: '小纸人', radius: 2.1, text: '墙边码着四个没有脸的小纸人，高矮和你们差不多。' }
        ],
        soloEntrances: [],
        exit: {
          to: 'r3', label: '离开夹道', soloReturn: true,
          zone: { x: 0, z: 3.2, r: 1.5 }
        }
      },

      r4: {
        id: 'r4', name: '祠堂·佛堂', access: 'group',
        intro: '卢氏祠堂。牌位林立，七盏长明灯明明灭灭。',
        objects: [
          { id: 'o_r4_tablets', kind: 'mechanism', name: '牌位供桌', radius: 2.7, puzzle: 'p4_1' },
          { id: 'o_r4_ledger', kind: 'clue', name: '族谱单页', radius: 2.0, text: '族谱上记着：“牌位左起：启山公、承德公、柳氏、承业公、承宗。”' },
          { id: 'o_r4_rule', kind: 'clue', name: '木牌', radius: 2.0, text: '墙上的木牌刻着：“三魂灯亮则续命术成；三魂尽灭，则术破。”' },
          { id: 'o_r4_lamps', kind: 'mechanism', name: '七盏长明灯', radius: 2.7, puzzle: 'p4_2' },
          { id: 'o_r4_nameplate', kind: 'clue', name: '苏氏阿绫生牌', radius: 2.4, visibleIf: { solved: 'p4_2' }, text: '“卢门苏氏阿绫之位”——被死死压在卢承宗的牌位下面。' },
          { id: 'o_r4_door', kind: 'clue', name: '暗门', radius: 2.1, visibleIf: { solved: 'p4_2' }, text: '神龛挪开，后面露出一道暗门，门缝里透着红光。' }
        ],
        exit: {
          to: 'r5', label: '推开暗门', object: 'o_r4_door', requires: { solved: 'p4_2' },
          lockedText: '神龛纹丝不动，暗门还没有出现。',
          zone: { x: 5.2, z: -3.8, r: 1.7 }
        },
        back: {
          to: 'r3', label: '返回西厢工坊', back: true,
          zone: { x: 0, z: 5.0, r: 0.8 }
        }
      },

      r5: {
        id: 'r5', name: '喜堂·冥婚洞房', access: 'group',
        intro: '喜堂。纸新娘端坐堂中，四角立着四只纸替——这场冥婚，就等你来添最后一笔。',
        objects: [
          { id: 'o_r5_bride', kind: 'clue', name: '纸新娘', radius: 2.8, texts: [
            { 'if': { flag: 'r5_corners_done' }, text: '纸新娘缓缓抬起了头，盖头下传来纸页摩擦的声音。' },
            { text: '纸新娘端坐在太师椅上，盖头下没有一点声息。' }
          ] },
          { id: 'o_r5_luchengzong', kind: 'clue', name: '卢承宗', radius: 2.2, text: '病榻上的卢承宗穿着喜服，面色青灰，胸口还有微弱的起伏。' },
          { id: 'o_r5_corners', kind: 'mechanism', name: '四角纸替', radius: 3.2, puzzle: 'p5_1' },
          { id: 'o_r5_weddingbook', kind: 'mechanism', name: '供桌婚书', radius: 2.0, puzzle: 'p5_2', visibleIf: { flag: 'r5_corners_done' } },
          { id: 'o_r5_brazier', kind: 'mechanism', name: '火盆', radius: 2.1, puzzle: 'p5_3' }
        ],
        exit: null,
        back: {
          to: 'r4', label: '返回祠堂', back: true,
          zone: { x: 0, z: 5.45, r: 0.85 }
        }
      }
    },

    puzzles: {
      p1_1: {
        id: 'p1_1', kind: 'item', title: '点燃红烛', name: '供桌红烛',
        lockedText: '供桌上立着两支未点的红烛，烛芯是新的。',
        useText: '两支红烛还没点，烛芯是新的。得找样能生火的东西。',
        solvedText: '红烛静静燃着，烛泪沿着烛台往下淌。',
        onSolve: [
          { flag: 'r1_candle_lit' },
          { cutscene: 'r1_candles' }
        ],
        hints: [
          '门房角落的柜子上找找，有没有能生火的东西。',
          '拾取“洋火”，在背包里选中它，再点击供桌上的红烛。',
          '使用背包里的“洋火”点燃供桌红烛。'
        ]
      },
      p1_2: {
        id: 'p1_2', kind: 'code', title: '礼箱', name: '礼箱', length: 4, code: '1023',
        requires: { flag: 'r1_candle_lit' },
        lockedText: '昏暗中只能摸到礼箱上的铜锁，看不清刻度。',
        solvedText: '礼箱已经打开了，里面空了。',
        onSolve: [
          { flag: 'r1_box_open' },
          { addItems: ['tongyaoshi', 'hunyue_shang'] },
          { toast: '礼箱里有一把铜钥匙，和半张婚书。' }
        ],
        hints: [
          '烛光亮起后，中堂画上显出一行字：“四席空待，魂归其位”——归位之前，先看“日子”。',
          '看看墙上老黄历停在哪一天，礼箱密码就是那四个数字。',
          '密码是 1023（十月廿三）。'
        ]
      },
      p2_1: {
        id: 'p2_1', kind: 'sequence', title: '四季绣屏', name: '四季绣屏',
        options: [
          { id: 'chun', label: '春桃' },
          { id: 'xia', label: '夏荷' },
          { id: 'qiu', label: '秋桂' },
          { id: 'dong', label: '冬梅' }
        ],
        order: ['chun', 'xia', 'qiu', 'dong'],
        solvedText: '四幅绣屏已经按四季排好了。',
        onSolve: [
          { flag: 'r2_screens_done' },
          { addItems: ['yinjiandao'] },
          { cutscene: 'r2_mirror' }
        ],
        hints: [
          '绷架下压着一张字条，写着刺绣的次序。',
          '“依时令而绣，春启冬藏”——按春、夏、秋、冬的顺序点四幅绣屏。',
          '依次点击：春桃 → 夏荷 → 秋桂 → 冬梅。'
        ]
      },
      p2_2: {
        id: 'p2_2', kind: 'code', title: '妆奁', name: '妆奁', length: 4, code: '0707',
        lockedText: '妆奁上的铜锁是四位的。',
        solvedText: '妆奁已经打开了，镜匣里空空的。',
        onSolve: [
          { flag: 'r2_box_open' },
          { addItems: ['yinzai', 'hunyue_xia', 'jueshu'] },
          { toast: '妆奁里有银簪、半张婚书和一封信。' }
        ],
        hints: [
          '妆奁的锁是四位数，想想这宅子里“新娘”的日子。',
          '礼箱里的婚书残页写着阿绫的生辰：“七月初七 子时”。',
          '密码是 0707。'
        ]
      },
      p2_3: {
        id: 'p2_3', kind: 'item', title: '床底红线匣', name: '床底木匣',
        lockedText: '床底的木匣被红线缠了七八圈，手指解不开。',
        useText: '木匣被红线缠了七八圈，得用利器剪开。',
        solvedText: '红线已经剪断，木匣里空了。',
        onSolve: [
          { flag: 'r2_cord_cut' },
          { flag: 'r2_door_open' },
          { addItems: ['xiuxie'] },
          { cutscene: 'r2_cord' }
        ],
        hints: [
          '先解开四季绣屏的机关，拿到能剪东西的工具。',
          '用“银剪刀”剪开床底木匣上的红线。',
          '选中银剪刀，点击床底的木匣。'
        ]
      },
      p3_1: {
        id: 'p3_1', kind: 'sequence', title: '扎纸工序', name: '工序料箱',
        options: [
          { id: 'xuanzhi', label: '选纸' },
          { id: 'zhagu', label: '扎骨' },
          { id: 'huzhi', label: '糊纸' },
          { id: 'caihui', label: '彩绘' },
          { id: 'dianjing', label: '点睛' }
        ],
        order: ['xuanzhi', 'zhagu', 'huzhi', 'caihui', 'dianjing'],
        solvedText: '五个料箱都按工序开过了。',
        onSolve: [
          { flag: 'r3_bench_done' },
          { addItems: ['zhusha', 'shouji1'] },
          { toast: '暗格里有一支朱砂笔和一本手记。' }
        ],
        hints: [
          '先看墙上的扎纸谱，工序是有先后的。',
          '按谱上的顺序操作五个料箱：选纸、扎骨、糊纸、彩绘、点睛。',
          '依次点击：选纸 → 扎骨 → 糊纸 → 彩绘 → 点睛。'
        ]
      },
      p3_2: {
        id: 'p3_2', kind: 'item', title: '给纸人点睛', name: '把门纸人',
        lockedText: '一具大纸人直挺挺挡在门前，纸脸上没有眼睛。',
        useText: '纸人的眼眶空着，像是在等有人替它点睛。',
        solvedText: '纸人已经弯身让开了。',
        onSolve: [
          { flag: 'r3_guard_moved' },
          { cutscene: 'r3_guard' }
        ],
        hints: [
          '工坊里一定有给纸人“开眼”的东西。',
          '去工序料箱那里解开暗格，拿到朱砂笔。',
          '选中“朱砂笔”，点击挡门的纸人。'
        ]
      },
      p3_3: {
        id: 'p3_3', kind: 'item', title: '竹篾匣', name: '竹篾匣',
        lockedText: '架子上的竹篾匣缠着三道竹篾，箍得死紧。',
        useText: '竹篾匣箍得死紧，得找样细硬的东西撬开。',
        solvedText: '竹篾匣已经撬开了。',
        onSolve: [
          { flag: 'r3_passage_done' },
          { addItems: ['changmingsuo', 'shouji2'] },
          { toast: '竹篾匣里躺着一把长命锁和一本手记。' }
        ],
        hints: [
          '这匣子被竹篾缠死，得用细硬的东西撬。',
          '用背包里的“银簪”撬开竹篾匣。',
          '选中“银簪”，点击竹篾匣。'
        ]
      },
      p4_1: {
        id: 'p4_1', kind: 'place', title: '牌位归位', name: '牌位供桌',
        slots: [
          { id: 's1', label: '左一' },
          { id: 's2', label: '左二' },
          { id: 's3', label: '左三' },
          { id: 's4', label: '左四' },
          { id: 's5', label: '左五' }
        ],
        chips: [
          { id: 't1', label: '卢公启山' },
          { id: 't2', label: '卢公承德' },
          { id: 't3', label: '柳氏' },
          { id: 't4', label: '卢公承业' },
          { id: 't5', label: '卢承宗' }
        ],
        mapping: { s1: 't1', s2: 't2', s3: 't3', s4: 't4', s5: 't5' },
        solvedText: '牌位已经按辈分排好了。',
        onSolve: [
          { flag: 'r4_tablets_done' },
          { addItems: ['huozhezi'] },
          { toast: '香案下的暗格弹开，里面放着一只火折子。' }
        ],
        hints: [
          '香案上压着一页族谱，上面写了牌位的次序。',
          '看族谱单页：左起依次是启山公、承德公、柳氏、承业公、承宗。',
          '按这个顺序把牌位从左一到左五排好：启山、承德、柳氏、承业、承宗。'
        ]
      },
      p4_2: {
        id: 'p4_2', kind: 'lights', title: '七盏长明灯', name: '七盏长明灯',
        count: 7,
        initial: [1, 1, 1, 0, 0, 0, 1],
        target: [0, 0, 0, 1, 1, 1, 1],
        labels: ['魂·一', '魂·二', '魂·三', '魄·一', '魄·二', '魄·三', '魄·四'],
        solvedText: '七盏灯已经暗了三盏，神龛开着。',
        onSolve: [
          { flag: 'r4_lamps_done' },
          { addItems: ['hunyue', 'timingfu'] },
          { cutscene: 'r4_shrine' }
        ],
        hints: [
          '七盏灯分两排：左边三盏是三魂灯，右边四盏是七魄灯。木牌说破法的关键是“三魂”。',
          '拨动一盏灯会同时改变它相邻的灯。目标是让左边三盏全部熄灭、右边四盏全部亮起。',
          '先拨左数第 2 盏，再拨左数第 5 盏（顺序可换）。'
        ]
      },
      p5_1: {
        id: 'p5_1', kind: 'place', title: '四角纸替', name: '四角纸替',
        slots: [
          { id: 'paper_man', label: '纸人' },
          { id: 'paper_horse', label: '纸马' },
          { id: 'paper_sedan', label: '纸轿' },
          { id: 'paper_girl', label: '童女' }
        ],
        chips: [
          { id: 'xitie', label: '喜帖', item: 'xitie' },
          { id: 'xiuxie', label: '绣鞋', item: 'xiuxie' },
          { id: 'changmingsuo', label: '长命锁', item: 'changmingsuo' },
          { id: 'timingfu', label: '替命符', item: 'timingfu' }
        ],
        mapping: { paper_man: 'xitie', paper_horse: 'xiuxie', paper_sedan: 'timingfu', paper_girl: 'changmingsuo' },
        solvedText: '四角纸替已经烧成了灰。',
        onSolve: [
          { flag: 'r5_corners_done' },
          { cutscene: 'r5_corners' }
        ],
        hints: [
          '四角纸替各缺一件“魂引”，想想这一路上捡到的四件信物。',
          '纸人缺“魂引”，纸马缺“踏”，纸轿缺“护”，童女缺“锁”——分别对应喜帖、绣鞋、替命符、长命锁里的哪一件？',
          '纸人放喜帖，纸马放绣鞋，纸轿放替命符，童女放长命锁。'
        ]
      },
      p5_2: {
        id: 'p5_2', kind: 'item', title: '涂去名讳', name: '供桌婚书',
        requires: { flag: 'r5_corners_done' },
        lockedText: '供桌上还没有婚书——四角纸替的阵还没归位。',
        useText: '婚书上“苏阿绫”三个字鲜红刺眼，得用朱砂把它涂去。',
        solvedText: '婚书上“苏阿绫”三字已被朱砂涂没。',
        onSolve: [
          { flag: 'r5_name_erased' },
          { cutscene: 'r5_erase' }
        ],
        hints: [
          '四角纸替归位之后，供桌上的婚书才会显出来。',
          '选中“朱砂笔”，点击供桌上的婚书，涂去新娘的名字。',
          '用朱砂笔点击婚书。'
        ]
      },
      p5_3: {
        id: 'p5_3', kind: 'item', title: '真火焚书', name: '火盆',
        requires: { flag: 'r5_name_erased' },
        lockedText: '火盆里堆着纸钱，还没点着。',
        useText: '火盆里只有冷灰。得有火，才能把这份婚书彻底烧掉。',
        solvedText: '火盆里的灰烬还带着余温。',
        onSolve: [
          { flag: 'r5_burned' },
          { cutscene: 'ending' },
          { ending: true }
        ],
        hints: [
          '名字已经涂去，接下来要让这份婚书彻底消失。',
          '选中“火折子”，点燃火盆，把涂去名字的婚书投进去。',
          '用火折子点击火盆。'
        ]
      }
    },

    useItems: [
      {
        item: 'yanghuo', target: 'o_r1_candle', puzzle: 'p1_1', consume: false,
        requires: {}, effects: []
      },
      {
        item: 'tongyaoshi', target: 'o_r1_door', consume: true,
        requires: {}, effects: [
          { flag: 'r1_door_open' },
          { toast: '铜锁“咔哒”一声开了。' }
        ]
      },
      {
        item: 'yinjiandao', target: 'o_r2_chest', puzzle: 'p2_3', consume: false,
        requires: {}, effects: []
      },
      {
        item: 'zhusha', target: 'o_r3_guard', puzzle: 'p3_2', consume: false,
        requires: {}, effects: []
      },
      {
        item: 'yinzai', target: 'o_r3p_box', puzzle: 'p3_3', consume: false,
        requires: {}, effects: []
      },
      {
        item: 'zhusha', target: 'o_r5_weddingbook', puzzle: 'p5_2', consume: false,
        requires: { flag: 'r5_corners_done' }, effects: [
          { toast: '朱砂涂过，“苏阿绫”三字渐渐化开。' }
        ]
      },
      {
        item: 'huozhezi', target: 'o_r5_brazier', puzzle: 'p5_3', consume: false,
        requires: { flag: 'r5_name_erased', has: 'hunyue' }, effects: []
      }
    ],

    cutscenes: {
      r1_candles: {
        style: 'candle',
        lines: [
          '烛火“噼啪”一声亮起。',
          '中堂画上，一行暗红的字慢慢渗了出来。',
          '四只纸人——不知什么时候，都转向了你。'
        ]
      },
      r2_mirror: {
        style: 'mirror',
        lines: [
          '绣架下的抽屉弹开了。',
          '镜上的红布无声滑落。',
          '镜子里，你身后站着一个穿嫁衣的影子。'
        ]
      },
      r2_cord: {
        style: 'candle',
        lines: [
          '红线应声而断，木匣里滑出一只大红绣鞋。',
          '西厢门上的红绳符也跟着松脱了。'
        ]
      },
      r3_guard: {
        style: 'guard',
        lines: [
          '朱砂点落，纸人纸脸上多了一双眼睛。',
          '它缓缓弯下腰，让开了路。',
          '旁边的纸新娘，手指轻轻动了一下。'
        ]
      },
      r4_shrine: {
        style: 'shrine',
        lines: [
          '三魂灯尽灭。',
          '神龛“嗡”地一震，挪开了半尺。',
          '压在最底下的那块牌位，刻着“苏氏阿绫”。'
        ]
      },
      r5_corners: {
        style: 'fire',
        lines: [
          '四件信物落入四角纸替的怀中。',
          '纸替一个一个烧了起来。',
          '火光里，纸新娘缓缓起身——',
          '你低头，看见自己的手，正一点点变成纸。'
        ]
      },
      r5_erase: {
        style: 'fire',
        lines: [
          '朱砂抹过，婚书上“苏阿绫”三个字化作一道红痕。',
          '堂上的红烛，忽然一齐暗了一瞬。'
        ]
      },
      ending: {
        style: 'ending',
        lines: [
          '纸新娘掀开盖头，盖头下是一张空白的纸脸。',
          '病榻上的卢承宗被无数红线缠住，七魄灯一盏接一盏熄灭。',
          '整座宅院像纸扎的一样，从屋顶开始卷曲、燃烧。',
          '天亮了。青溪镇口的老槐树下，摆着四只小纸人。',
          '纸新娘的盖头上，落着两个字：“多谢”。'
        ]
      }
    }
  };

  root.ES_CHAPTERS = root.ES_CHAPTERS || {};
  root.ES_CHAPTERS[chapter.id] = chapter;
  if (typeof module !== 'undefined' && module.exports) module.exports = chapter;
})(typeof window !== 'undefined' ? window : globalThis);
