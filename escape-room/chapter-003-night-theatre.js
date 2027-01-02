/**
 * chapter-003-night-theatre.js — 密室逃脱《夜戏台》章节数据
 * 浏览器挂到 window.ES_CHAPTERS['night-theatre']；Node 可直接 require。
 */
(function (root) {
  'use strict';

  var chapter = {
    id: 'night-theatre',
    title: '夜戏台',
    subtitle: '梨园怪谈 · 中式恐怖',
    cover: 'img/cover-night-theatre.jpg',
    bgm: 'audio/bgm-night-theatre.mp3',
    tagline: '民国十一年，乌镇人和台，封箱三年的戏楼今夜开锣。',
    intro: '民国十一年，乌镇人和台。\n你捏着一张烫金戏票站在戏楼门前——票上写着“封箱夜”，落款是死了三年的名伶沈浮生。\n身后的楼门，被戏箱堵死了。',
    players: { min: 1, max: 6 },
    durationMin: { min: 45, max: 60 },
    difficulty: '进阶',
    accent: 'crimson',
    playerStyle: 'theatre',
    replayLabel: '再入夜戏台',
    soloLabel: '夜探人和台',
    startRoom: 't1',
    finalRoom: 't7',
    truth: '真相：三年前封箱夜，名伶沈浮生想要赎身离班，班主沈鹤年怕台柱一走戏班散伙，在她的护嗓茶里下了哑药。她开嗓失声、满堂哄笑，愤而自台口坠下。班主请阴阳先生“锁台”，把她的魂钉进戏台四角的镇魂钉，拿她的怨嗓镇台，保戏楼三年满座。而你们四个人，正是三年前坐在台下天字四号、亲眼看见她失声却谁也没敢出声的四位看客。她借戏票把你们请回来：行头归位、满台灯亮、重勾脸谱、收锣散戏——把没唱完的戏唱完，把名字还给她，她才能走。',
    defaultUseFail: '这东西在戏楼里好像用不上。',
    scoring: {
      base: 1000,
      perMinutePenalty: 5,
      hintCosts: [30, 60, 100],
      wrongCodePenalty: 10,
      grades: [['S', 900], ['A', 750], ['B', 600], ['C', 0]]
    },

    items: {
      xipiao: { name: '戏票', icon: '票', key: true, initial: true, desc: '一张烫金戏票，座号“天字四号”，剧目《目连救母》。落款日期是今夜，落款人却写着：沈浮生。' },
      huochai: { name: '火柴', icon: '火', desc: '一盒受潮的火柴，盒面印着“人和台”三字，划几根还能点着。' },
      yaoshi: { name: '后台钥匙', icon: '钥', desc: '戏箱底下的铜钥匙，柄上刻着一个“后”字。' },
      xidan: { name: '旧戏单', icon: '单', desc: '三年前封箱夜的旧戏单：折子次序《开荤》→《滑油山》→《地狱变》→《救母》。主演“沈浮生”三个字被人用指甲划破。' },
      youcai: { name: '朱红油彩', icon: '彩', desc: '把场桌暗格里的一盒朱红油彩，油纸包着，还带着松香味——戏班勾脸用的。' },
      jian1: { name: '沈浮生便笺·一', icon: '笺', desc: '“开嗓前我明明还好好的，茶里有东西。若我‘失足’死在台上，别信班主的话。”字迹被水渍泡得发皱。' },
      toumian: { name: '点翠头面', icon: '翠', key: true, desc: '沈浮生上台戴的点翠头面，翠羽暗沉，簪脚缠着一根断发。' },
      xiyi: { name: '百蝶戏衣', icon: '衣', key: true, desc: '大衣箱底压着的百蝶戏衣，针脚细密，袖口有一块洗不掉的暗渍。' },
      xiben: { name: '手抄戏本', icon: '本', key: true, desc: '《目连救母》手抄本，夹页里是沈浮生自己的唱词，边角画着一个很小的笑脸。' },
      luochui: { name: '鎏金锣槌', icon: '槌', key: true, desc: '乐器架暗屉里的锣槌，槌头包着褪色的金布，握柄被摩挲得发亮。' },
      huoqian: { name: '铜火钳', icon: '钳', desc: '香案暗格里的一把铜火钳，钳口被香灰熏得发黑。' },
      jian2: { name: '沈浮生便笺·二', icon: '笺', desc: '“四魂钉锁在台口四角。把行头还到四角，点亮满台灯，重勾脸谱盖住符，再收锣——戏唱完了，我才能走。台下那四位，当年都看见了，我不怪你们。”' }
    },

    rooms: {
      t1: {
        id: 't1', name: '售票前厅', access: 'group',
        intro: '人和台的前厅。四盏宫灯全熄着，正门被戏箱和封条堵死，空气里浮着陈年松香与纸灰的味道。\n售票窗后挂着一面水牌，金漆字在暗处幽幽发亮。',
        objects: [
          { id: 'o_t1_frontdoor', kind: 'clue', name: '封死的楼门', radius: 2.0, text: '两扇朱漆楼门被戏箱和封条层层堵死，封条上盖着同春班的印。推不动，门缝里透不进一丝夜风。' },
          { id: 'o_t1_shuipai', kind: 'clue', name: '水牌', radius: 2.2, texts: [
            { 'if': { flag: 't1_lamp_on' }, text: '灯亮后看清了水牌上的金漆字：“今夜封箱 · 《目连救母》 · 沈浮生主演”。金字下面有一行新蹭上去的小字：“封箱戏开锣前，先亮台灯。”' },
            { text: '黑暗中只能看清水牌上四个大字：“封箱大戏”。底下还有小字，太暗了。' }
          ] },
          { id: 'o_t1_poster', kind: 'clue', name: '旧海报', radius: 2.2, texts: [
            { 'if': { flag: 't1_lamp_on' }, text: '墙上贴着一张泛黄海报：“民国八年九月初七 · 封箱大戏《目连救母》 · 沈浮生绝唱”。海报右下角被人撕去了一角。' },
            { text: '墙上贴着一张旧海报，字迹模糊，只隐约认得出“封箱”两个字。' }
          ] },
          { id: 'o_t1_counter', kind: 'clue', name: '售票窗', radius: 2.0, text: '售票窗的木板裂了缝。里面摊着一本售票簿，最后一页写着：“九月初七 · 满座。天字四号，赠票。”' },
          { id: 'o_t1_matches', kind: 'item', name: '火柴', item: 'huochai', radius: 1.9 },
          { id: 'o_t1_lamp', kind: 'mechanism', name: '前厅吊灯', radius: 2.2, puzzle: 'p1_1' },
          { id: 'o_t1_box', kind: 'mechanism', name: '戏箱', radius: 2.2, puzzle: 'p1_2' },
          { id: 'o_t1_backdoor', kind: 'clue', name: '后台门', radius: 2.0, texts: [
            { 'if': { flag: 't1_door_open' }, text: '后台门开了，门后黑洞洞的，飘出一股脂粉和霉味。' },
            { text: '通往后台的门上挂着一把铜锁，锁孔很新，像是常有人开。' }
          ] }
        ],
        exit: {
          to: 't2', label: '推开后台门', object: 'o_t1_backdoor', requires: { flag: 't1_door_open' },
          lockedText: '后台门锁着，得先找到开锁的东西。',
          zone: { x: 4.8, z: -3.6, r: 1.6 }
        },
        back: null
      },

      t2: {
        id: 't2', name: '后台', access: 'group',
        intro: '后台。把场桌、戏牌架、摞起来的旧戏单，墙角的守旧大幕垂得严严实实。\n墙边立着一个纸扎的检场人，白脸空着，怀里抱着一摞戏单。',
        objects: [
          { id: 'o_t2_board', kind: 'mechanism', name: '把场水牌', radius: 2.6, puzzle: 'p2_1' },
          { id: 'o_t2_playbill', kind: 'clue', name: '折子戏码', radius: 2.1, text: '墙上的折子戏码写得清楚：“今晚封箱戏码，从开锣到封箱：《开荤》→《滑油山》→《地狱变》→《救母》。”' },
          { id: 'o_t2_sign', kind: 'clue', name: '检场墙签', radius: 2.1, text: '墙上贴着一张检场墙签：“检场四宝，各有其位：醒木镇场、折扇引风、茶壶润嗓、短剑辟邪。”' },
          { id: 'o_t2_tools', kind: 'mechanism', name: '把场桌', radius: 2.4, puzzle: 'p2_2', requires: { flag: 't2_board_done' } },
          { id: 'o_t2_paperman', kind: 'clue', name: '纸扎检场', radius: 2.0, text: '纸扎的检场人立在墙角，白脸没有五官。一阵风从幕布缝里钻进来，它的袖子轻轻动了一下。' },
          { id: 'o_t2_curtain', kind: 'clue', name: '守旧大幕', radius: 2.3, texts: [
            { 'if': { flag: 't6_gallery_done' }, text: '大幕下摆的暗红印子还在，但侧幕那边已经能听到戏台传来的风声。' },
            { text: '通往前台的大幕垂得死死的，下摆渗出暗红的印子。从后台绕不到前台——得从祖师堂那边的侧门上台。' }
          ] },
          { id: 'o_t2_door', kind: 'clue', name: '妆房门', radius: 2.0, texts: [
            { 'if': { flag: 't2_backstage_done' }, text: '妆房门开了，里面亮着一盏没点完的镜前灯。' },
            { text: '通往后头妆房的门闩着，门缝里透出一点胭脂味。' }
          ] }
        ],
        exit: {
          to: 't3', label: '前往妆房', object: 'o_t2_door', requires: { flag: 't2_backstage_done' },
          lockedText: '妆房门闩着。把场桌那边似乎还有事没做完。',
          zone: { x: 4.6, z: -3.8, r: 1.5 }
        },
        back: {
          to: 't1', label: '返回售票前厅', back: true,
          zone: { x: 0, z: 4.8, r: 0.85 }
        }
      },

      t3: {
        id: 't3', name: '妆房', access: 'group',
        intro: '妆房。一面蒙着红布的梳妆镜，五盏镜前灯，胭脂盒与头面匣摆得整整齐齐。\n空气里的脂粉味很浓，浓得像刚有人在这里上过妆。',
        objects: [
          { id: 'o_t3_lamps', kind: 'mechanism', name: '镜前灯', radius: 2.6, puzzle: 'p3_1' },
          { id: 'o_t3_mirror', kind: 'clue', name: '梳妆镜', radius: 2.2, texts: [
            { 'if': { solved: 'p3_2' }, text: '镜中映出你的脸，可你身后分明还站着一个披戏衣的影子，正对着镜子勾眉。' },
            { 'if': { flag: 't3_mirror_lit' }, text: '镜前灯亮着，镜面却蒙着一层白雾，雾里隐约映出一个穿戏服的人影。' },
            { text: '梳妆镜蒙着一块红布，红布上绣着半朵牡丹。' }
          ] },
          { id: 'o_t3_vanity', kind: 'mechanism', name: '妆奁', radius: 2.2, puzzle: 'p3_2', requires: { flag: 't3_mirror_lit' } },
          { id: 'o_t3_ticket', kind: 'clue', name: '镜框后的票根', radius: 2.0, text: '梳妆镜的镜框后夹着一张旧票根，座号栏写着“天字四号”，票面已经发脆。' },
          { id: 'o_t3_photo', kind: 'clue', name: '戏装照', radius: 2.1, text: '墙上挂着沈浮生的戏装照，眉眼描得极浓。照片背面有一行钢笔字：“戏比天大，人比纸薄。”' },
          { id: 'o_t3_door', kind: 'clue', name: '衣箱库门', radius: 2.0, texts: [
            { 'if': { flag: 't3_dresser_done' }, text: '衣箱库的门开了，一股樟脑味涌出来。' },
            { text: '通往衣箱库的木门锁着，门缝里飘出樟脑和陈布的味道。' }
          ] }
        ],
        exit: {
          to: 't4', label: '前往衣箱库', object: 'o_t3_door', requires: { flag: 't3_dresser_done' },
          lockedText: '衣箱库的门还锁着。妆奁的锁孔里似乎藏着钥匙的气息。',
          zone: { x: 4.4, z: -3.6, r: 1.5 }
        },
        back: {
          to: 't2', label: '返回后台', back: true,
          zone: { x: 0, z: 4.8, r: 0.85 }
        }
      },

      t4: {
        id: 't4', name: '衣箱库', access: 'group',
        intro: '衣箱库。六只大衣箱沿墙码着，箱盖上用朱漆写着行当与编号。\n头顶是一排吊杆与配重，铁索在黑暗里轻轻晃。',
        objects: [
          { id: 'o_t4_ledger', kind: 'clue', name: '衣箱账簿', radius: 2.1, text: '账簿上记着开箱顺序：“先大衣箱（蟒袍），次二衣箱（靠甲），再三层箱（褶子），末盔头箱（冠帽）。”' },
          { id: 'o_t4_chests', kind: 'mechanism', name: '衣箱', radius: 2.7, puzzle: 'p4_1' },
          { id: 'o_t4_rigging', kind: 'mechanism', name: '吊杆配重', radius: 2.4, puzzle: 'p4_2' },
          { id: 'o_t4_oldbox', kind: 'clue', name: '旧戏箱', radius: 2.0, text: '最里头那只旧戏箱压着封条，箱盖上用朱砂写着一个“沈”字。' },
          { id: 'o_t4_cellar', kind: 'solo', name: '吊杆地窖', scene: 't4_cellar', radius: 1.8, visibleIf: { flag: 't4_rigging_done' } },
          { id: 'o_t4_door', kind: 'clue', name: '乐池门', radius: 2.0, texts: [
            { 'if': { flag: 't4_cellar_done' }, text: '乐池的门开了，门后传来一声极轻的胡琴试音。' },
            { text: '通往乐池的门开着半边，地窖口那边却还有风往上灌——得先处理完地窖里的东西。' }
          ] }
        ],
        soloEntrances: [
          { scene: 't4_cellar', label: '吊杆地窖', requires: { flag: 't4_rigging_done' }, lockedText: '吊杆还没放下来，地窖入口被挡着。' }
        ],
        exit: {
          to: 't5', label: '前往乐池琴房', object: 'o_t4_door', requires: { all: [{ flag: 't4_wardrobe_open' }, { flag: 't4_cellar_done' }] },
          lockedText: '乐池的门推不开。衣箱和地窖里似乎还有没弄明白的东西。',
          zone: { x: 4.6, z: -3.8, r: 1.5 }
        },
        back: {
          to: 't3', label: '返回妆房', back: true,
          zone: { x: 0, z: 4.8, r: 0.85 }
        }
      },

      t4_cellar: {
        id: 't4_cellar', name: '吊杆地窖', access: 'solo',
        intro: '吊杆地窖又矮又潮，头顶是密密匝匝的吊杆铁索，墙角码着一摞发了霉的旧戏箱。',
        objects: [
          { id: 'o_t4sp_lamp', kind: 'mechanism', name: '地窖马灯', radius: 2.1, puzzle: 'p4_3' },
          { id: 'o_t4sp_chest', kind: 'clue', name: '旧戏箱', radius: 2.0, text: '一只被撬开的旧戏箱，箱盖内侧刻着两行小字：“戏未唱完，人先散场。”' },
          { id: 'o_t4sp_hook', kind: 'clue', name: '吊杆铁索', radius: 2.0, text: '头顶垂着几根吊杆铁索，一直通到黑漆漆的台口上方。' }
        ],
        soloEntrances: [],
        exit: {
          to: 't4', label: '离开地窖', soloReturn: true,
          zone: { x: 0, z: 3.2, r: 1.5 }
        }
      },

      t5: {
        id: 't5', name: '乐池琴房', access: 'group',
        intro: '乐池琴房。乐器架上的京胡、月琴、唢呐、堂鼓都蒙了灰，留声机的唱针歪在一边。\n一排乐池地灯熄着，谱架上摊着工尺谱。',
        objects: [
          { id: 'o_t5_seats', kind: 'clue', name: '乐师座次牌', radius: 2.1, text: '座次牌上写着：“文场左：京胡；文场右：月琴；武场左：唢呐；武场后：堂鼓。”' },
          { id: 'o_t5_rack', kind: 'mechanism', name: '乐器架', radius: 2.7, puzzle: 'p5_1' },
          { id: 'o_t5_gramophone', kind: 'clue', name: '留声机', radius: 2.0, texts: [
            { 'if': { flag: 't5_band_done' }, text: '留声机自己转了起来，反复放着半出《目连救母》，唱到“刘氏开荤”就断了。' },
            { text: '留声机停着，唱针歪在一边，唱片上落了一层薄灰。' }
          ] },
          { id: 'o_t5_score', kind: 'clue', name: '工尺谱', radius: 2.0, text: '谱架上的工尺谱摊开着，扉页写着：“锣鼓经：仓才仓才，仓才乙台仓。”墨迹像是刚干的。' },
          { id: 'o_t5_bandlights', kind: 'mechanism', name: '乐池地灯', radius: 2.4, puzzle: 'p5_2', requires: { flag: 't5_music_done' } },
          { id: 'o_t5_door', kind: 'clue', name: '祖师堂门', radius: 2.0, texts: [
            { 'if': { flag: 't5_band_done' }, text: '祖师堂的门开了，供桌上香烟笔直地往上飘。' },
            { text: '通往祖师堂的门关着，门缝里透出一点香火气。' }
          ] }
        ],
        exit: {
          to: 't6', label: '前往祖师堂', object: 'o_t5_door', requires: { all: [{ flag: 't5_music_done' }, { flag: 't5_band_done' }] },
          lockedText: '祖师堂的门推不开。乐器架和地灯似乎还差着一环。',
          zone: { x: 4.6, z: -3.8, r: 1.5 }
        },
        back: {
          to: 't4', label: '返回衣箱库', back: true,
          zone: { x: 0, z: 4.8, r: 0.85 }
        }
      },

      t6: {
        id: 't6', name: '祖师堂', access: 'group',
        intro: '祖师堂。香案上摆着四块被拨乱的祖师牌位，供桌后是戏神像，功德柜嵌在墙里。\n香案旁有一道窄窄的木梯，通向屋顶跑马廊。',
        objects: [
          { id: 'o_t6_order', kind: 'clue', name: '祖师位次', radius: 2.1, text: '香案上摊着一张《祖师位次》：“正位老郎神，左一喜神，右一武猖神，末位旗神。”' },
          { id: 'o_t6_tablets', kind: 'mechanism', name: '祖师牌位', radius: 2.5, puzzle: 'p6_1' },
          { id: 'o_t6_plaque', kind: 'clue', name: '功德牌', radius: 2.0, text: '墙上的木牌刻着：“封箱夜 · 民国八年 · 重修戏楼功德记”。' },
          { id: 'o_t6_box', kind: 'mechanism', name: '功德柜', radius: 2.2, puzzle: 'p6_2', requires: { flag: 't6_altar_done' } },
          { id: 'o_t6_shrine', kind: 'clue', name: '戏神像', radius: 2.2, text: '戏神像的脸被香火熏得发黑，嘴角像是往上翘着。神像底座压着一张残戏单，上面只剩半句：“……收锣散戏，魂自去。”' },
          { id: 'o_t6_gallery', kind: 'solo', name: '屋顶跑马廊', scene: 't6_gallery', radius: 1.8, visibleIf: { flag: 't6_altar_done' } },
          { id: 'o_t6_stagedoor', kind: 'clue', name: '侧幕门', radius: 2.0, texts: [
            { 'if': { flag: 't6_gallery_done' }, text: '侧幕门的门闩已经落下，门后就是戏台。' },
            { text: '通往戏台的侧幕门被一根门闩从外侧插死，门闩的绳头垂在屋顶跑马廊那边。' }
          ] }
        ],
        soloEntrances: [
          { scene: 't6_gallery', label: '屋顶跑马廊', requires: { flag: 't6_altar_done' }, lockedText: '梯子那头被什么挡着，上不去。' }
        ],
        exit: {
          to: 't7', label: '推开侧幕门', object: 'o_t6_stagedoor', requires: { all: [{ flag: 't6_case_open' }, { flag: 't6_gallery_done' }] },
          lockedText: '侧幕门的门闩从外侧插着。功德柜和屋顶跑马廊那边似乎还有事没办完。',
          zone: { x: 4.8, z: -4.0, r: 1.5 }
        },
        back: {
          to: 't5', label: '返回乐池琴房', back: true,
          zone: { x: 0, z: 4.8, r: 0.85 }
        }
      },

      t6_gallery: {
        id: 't6_gallery', name: '屋顶跑马廊', access: 'solo',
        intro: '屋顶跑马廊。脚下是吱呀作响的木板，一侧是戏楼天窗，另一侧能俯瞰整座戏台。',
        objects: [
          { id: 'o_t6sp_bar', kind: 'mechanism', name: '天窗插销', radius: 2.1, puzzle: 'p6_3' },
          { id: 'o_t6sp_rope', kind: 'clue', name: '门闩绳', radius: 2.0, text: '一根麻绳从天窗垂下去，连着戏台侧幕门的门闩。' },
          { id: 'o_t6sp_view', kind: 'clue', name: '俯瞰戏台', radius: 2.2, texts: [
            { 'if': { flag: 't6_gallery_done' }, text: '从天窗往下看，戏台台口摆着四把太师椅，椅背都朝着台口。台下黑压压的，全是纸扎的看客——最前排的四个座位，空着。' },
            { text: '天窗蒙着厚灰，只能隐约看见下面戏台的轮廓。' }
          ] }
        ],
        soloEntrances: [],
        exit: {
          to: 't6', label: '返回祖师堂', soloReturn: true,
          zone: { x: 0, z: 3.2, r: 1.5 }
        }
      },

      t7: {
        id: 't7', name: '戏台', access: 'group',
        intro: '戏台。大幕垂着，台口四角各有一道浅槽，台板中央悬着一面蒙灰的大锣。\n台下空荡荡的，却像有无数道目光正落在你们背上。',
        objects: [
          { id: 'o_t7_curtain', kind: 'clue', name: '守旧大幕', radius: 2.4, texts: [
            { 'if': { flag: 't7_lights_done' }, text: '大幕已经被灯光烘得半透，幕布后影影绰绰站着一个人影，水袖垂到台板上。' },
            { text: '大幕沉沉垂着，台口透着冷风，幕布下摆的暗红印子一直拖到台板上。' }
          ] },
          { id: 'o_t7_marks', kind: 'clue', name: '台口四角刻痕', radius: 2.2, text: '台口四角各刻着一个浅槽，槽底纹样：左前是一支簪子（头面），右前是一截水袖（戏衣），左后是一卷戏本，右后是一张戏票。' },
          { id: 'o_t7_seats', kind: 'clue', name: '台下看客', radius: 2.3, text: '台下黑压压坐着四排纸扎看客，每一张脸都是空白的。最前排空着四把椅子，椅背上都刻着“天字四号”。' },
          { id: 'o_t7_corners', kind: 'mechanism', name: '四角镇台', radius: 3.2, puzzle: 'p7_1' },
          { id: 'o_t7_stagelights', kind: 'mechanism', name: '满台脚灯', radius: 2.8, puzzle: 'p7_2', requires: { flag: 't7_corners_done' } },
          { id: 'o_t7_mask', kind: 'mechanism', name: '脸谱架', radius: 2.2, puzzle: 'p7_3', visibleIf: { flag: 't7_lights_done' }, requires: { flag: 't7_lights_done' } },
          { id: 'o_t7_gong', kind: 'mechanism', name: '大锣', radius: 2.2, puzzle: 'p7_4', requires: { flag: 't7_mask_done' } }
        ],
        exit: null,
        back: {
          to: 't6', label: '返回祖师堂', back: true,
          zone: { x: 0, z: 5.0, r: 0.85 }
        }
      }
    },

    puzzles: {
      p1_1: {
        id: 'p1_1', kind: 'item', title: '点亮吊灯', name: '前厅吊灯',
        lockedText: '前厅吊着四盏宫灯，灯油满着，灯芯却全熄了。',
        useText: '灯盏里的油是满的，缺一根火柴。',
        solvedText: '四盏宫灯次第亮起，把前厅照得通明。',
        onSolve: [
          { flag: 't1_lamp_on' },
          { cutscene: 't1_lights' }
        ],
        hints: [
          '前厅太暗了，先找找有没有能生火的东西。',
          '拾取角落里的“火柴”，选中后点击前厅的吊灯。',
          '使用背包里的“火柴”点燃前厅吊灯。'
        ]
      },
      p1_2: {
        id: 'p1_2', kind: 'code', title: '戏箱', name: '戏箱', length: 4, code: '0907',
        requires: { flag: 't1_lamp_on' },
        lockedText: '戏箱上挂着一把四位铜码锁，昏暗里看不清刻度。',
        solvedText: '戏箱打开了，里面压着半张旧戏单和一把铜钥匙。',
        onSolve: [
          { flag: 't1_box_open' },
          { addItems: ['yaoshi', 'xidan'] },
          { toast: '戏箱里有一把后台钥匙和一张旧戏单。' }
        ],
        hints: [
          '锁是四位的，数字大概和封箱夜的“日子”有关。',
          '旧海报上写着：民国八年九月初七，封箱夜。',
          '密码是 0907（九月初七）。'
        ]
      },
      p2_1: {
        id: 'p2_1', kind: 'sequence', title: '把场水牌', name: '把场水牌',
        options: [
          { id: 'kaihun', label: '开荤' },
          { id: 'huayou', label: '滑油山' },
          { id: 'diyu', label: '地狱变' },
          { id: 'jiumu', label: '救母' }
        ],
        order: ['kaihun', 'huayou', 'diyu', 'jiumu'],
        solvedText: '四块戏牌依次归位，把场桌的抽屉弹了出来。',
        onSolve: [
          { flag: 't2_board_done' },
          { addItems: ['youcai'] },
          { toast: '抽屉里有一盒朱红油彩。' }
        ],
        hints: [
          '把场水牌上的四出折子被拨乱了，戏码告示上写着演出顺序。',
          '顺序是：《开荤》→《滑油山》→《地狱变》→《救母》。',
          '依次点击：开荤 → 滑油山 → 地狱变 → 救母。'
        ]
      },
      p2_2: {
        id: 'p2_2', kind: 'place', title: '检场四宝', name: '把场桌',
        requires: { flag: 't2_board_done' },
        lockedText: '把场桌的暗扣锁着——先把戏牌排好。',
        slots: [
          { id: 'zhenchang', label: '镇场位' },
          { id: 'yinfeng', label: '引风位' },
          { id: 'runsang', label: '润嗓位' },
          { id: 'bixie', label: '辟邪位' }
        ],
        chips: [
          { id: 'xingmu', label: '醒木' },
          { id: 'zheshan', label: '折扇' },
          { id: 'chahu', label: '茶壶' },
          { id: 'duanjian', label: '短剑' }
        ],
        mapping: { zhenchang: 'xingmu', yinfeng: 'zheshan', runsang: 'chahu', bixie: 'duanjian' },
        solvedText: '四宝归位，把场桌下的暗格弹开了一道缝。',
        onSolve: [
          { flag: 't2_backstage_done' },
          { addItems: ['jian1'] },
          { cutscene: 't2_notes' }
        ],
        hints: [
          '墙签上写着检场四宝各自管什么。',
          '醒木镇场、折扇引风、茶壶润嗓、短剑辟邪。',
          '镇场位放醒木，引风位放折扇，润嗓位放茶壶，辟邪位放短剑。'
        ]
      },
      p3_1: {
        id: 'p3_1', kind: 'lights', title: '镜前灯', name: '镜前灯',
        count: 5,
        initial: [1, 0, 1, 0, 1],
        target: [1, 1, 1, 1, 1],
        labels: ['镜灯·一', '镜灯·二', '镜灯·三', '镜灯·四', '镜灯·五'],
        solvedText: '五盏镜前灯全亮了，镜面上的白雾缓缓退开。',
        onSolve: [
          { flag: 't3_mirror_lit' },
          { cutscene: 't3_mirror' }
        ],
        hints: [
          '拨动一盏镜前灯会同时改变相邻的灯，目标是把五盏全部点亮。',
          '从左侧开始补光：前几盏是关键。',
          '依次拨：第 1 盏 → 第 2 盏 → 第 3 盏（顺序可换）。'
        ]
      },
      p3_2: {
        id: 'p3_2', kind: 'code', title: '妆奁', name: '妆奁', length: 4, code: '0004',
        requires: { flag: 't3_mirror_lit' },
        lockedText: '妆奁的铜锁在暗处，看不清刻度。',
        solvedText: '妆奁的抽屉弹开，点翠头面静静躺在红绒上。',
        onSolve: [
          { flag: 't3_dresser_done' },
          { addItems: ['toumian'] },
          { toast: '妆奁里有一副点翠头面。' }
        ],
        hints: [
          '妆奁是四位数字锁，数字就藏在梳妆镜旁。',
          '镜框后夹着的票根上写着“天字四号”。',
          '密码是 0004。'
        ]
      },
      p4_1: {
        id: 'p4_1', kind: 'sequence', title: '衣箱开箱', name: '衣箱',
        options: [
          { id: 'big', label: '大衣箱' },
          { id: 'second', label: '二衣箱' },
          { id: 'third', label: '三层箱' },
          { id: 'helmet', label: '盔头箱' }
        ],
        order: ['big', 'second', 'third', 'helmet'],
        solvedText: '四只衣箱依次弹开，一件百蝶戏衣从大衣箱里滑了出来。',
        onSolve: [
          { flag: 't4_wardrobe_open' },
          { addItems: ['xiyi'] },
          { cutscene: 't4_wardrobe' }
        ],
        hints: [
          '衣箱账簿上记着开箱的次序。',
          '先大衣箱，次二衣箱，再三层箱，末盔头箱。',
          '依次打开：大衣箱 → 二衣箱 → 三层箱 → 盔头箱。'
        ]
      },
      p4_2: {
        id: 'p4_2', kind: 'lights', title: '吊杆配重灯', name: '吊杆配重',
        count: 4,
        initial: [1, 0, 0, 1],
        target: [1, 1, 1, 1],
        labels: ['配重·一', '配重·二', '配重·三', '配重·四'],
        solvedText: '四盏配重灯全亮，吊杆缓缓放了下来，露出通往地窖的铁门。',
        onSolve: [
          { flag: 't4_rigging_done' },
          { cutscene: 't4_rigging' }
        ],
        hints: [
          '拨动一盏配重灯会同时改变相邻的灯，目标是把四盏全部点亮。',
          '从左边第一盏开始，一路往右补过去。',
          '依次拨：第 1 盏 → 第 2 盏 → 第 3 盏 → 第 4 盏（顺序可换）。'
        ]
      },
      p4_3: {
        id: 'p4_3', kind: 'item', title: '点亮地窖', name: '地窖马灯',
        lockedText: '地窖里黑得伸手不见五指，墙角挂着一盏没点的马灯。',
        useText: '马灯里还有半盏煤油，灯芯是干的。',
        solvedText: '马灯亮了，地窖里码着一摞旧戏箱。',
        onSolve: [
          { flag: 't4_cellar_done' },
          { addItems: ['xiben'] },
          { toast: '旧戏箱底压着一本手抄戏本。' }
        ],
        hints: [
          '地窖里太黑，先想办法点灯。',
          '用随身带着的“火柴”去点地窖的马灯。',
          '选中“火柴”，点击地窖马灯。'
        ]
      },
      p5_1: {
        id: 'p5_1', kind: 'place', title: '乐器归位', name: '乐器架',
        slots: [
          { id: 'wenL', label: '文场 · 左' },
          { id: 'wenR', label: '文场 · 右' },
          { id: 'wuL', label: '武场 · 左' },
          { id: 'wuB', label: '武场 · 后' }
        ],
        chips: [
          { id: 'jinghu', label: '京胡' },
          { id: 'yueqin', label: '月琴' },
          { id: 'suona', label: '唢呐' },
          { id: 'tanggu', label: '堂鼓' }
        ],
        mapping: { wenL: 'jinghu', wenR: 'yueqin', wuL: 'suona', wuB: 'tanggu' },
        solvedText: '四件乐器各归其位，乐器架的暗屉滑开，露出一柄鎏金锣槌。',
        onSolve: [
          { flag: 't5_music_done' },
          { addItems: ['luochui'] },
          { toast: '暗屉里有一柄鎏金锣槌。' }
        ],
        hints: [
          '乐师座次牌上写着文场、武场各放什么乐器。',
          '文场左京胡、文场右月琴、武场左唢呐、武场后堂鼓。',
          '文场左放京胡，文场右放月琴，武场左放唢呐，武场后放堂鼓。'
        ]
      },
      p5_2: {
        id: 'p5_2', kind: 'lights', title: '乐池地灯', name: '乐池地灯',
        requires: { flag: 't5_music_done' },
        lockedText: '乐器没归位，乐池地灯的线路断着。',
        count: 4,
        initial: [1, 0, 1, 0],
        target: [1, 1, 1, 1],
        labels: ['地灯·一', '地灯·二', '地灯·三', '地灯·四'],
        solvedText: '四盏乐池地灯亮起，暖黄的光一路漫上台口。',
        onSolve: [
          { flag: 't5_band_done' },
          { cutscene: 't5_band' }
        ],
        hints: [
          '拨动一盏地灯会同时改变相邻的灯，目标是把四盏全部点亮。',
          '从左边第一盏开始，连续拨前三盏。',
          '依次拨：第 1 盏 → 第 2 盏 → 第 3 盏（顺序可换）。'
        ]
      },
      p6_1: {
        id: 'p6_1', kind: 'place', title: '祖师牌位归位', name: '祖师牌位',
        slots: [
          { id: 'main', label: '正位' },
          { id: 'left1', label: '左一' },
          { id: 'right1', label: '右一' },
          { id: 'last', label: '末位' }
        ],
        chips: [
          { id: 'laolang', label: '老郎神' },
          { id: 'xishen', label: '喜神' },
          { id: 'wuchang', label: '武猖神' },
          { id: 'qishen', label: '旗神' }
        ],
        mapping: { main: 'laolang', left1: 'xishen', right1: 'wuchang', last: 'qishen' },
        solvedText: '四块祖师牌归位，香案暗格弹出一把铜火钳。',
        onSolve: [
          { flag: 't6_altar_done' },
          { addItems: ['huoqian'] },
          { toast: '香案暗格里有一把铜火钳。' }
        ],
        hints: [
          '香案上的《祖师位次》写着四块牌位各自的位置。',
          '正位老郎神，左一喜神，右一武猖神，末位旗神。',
          '正位放老郎神，左一放喜神，右一放武猖神，末位放旗神。'
        ]
      },
      p6_2: {
        id: 'p6_2', kind: 'code', title: '功德柜', name: '功德柜', length: 4, code: '1919',
        requires: { flag: 't6_altar_done' },
        lockedText: '功德柜上嵌着四位数字锁。',
        solvedText: '功德柜开了，里面只有一张泛黄的便笺。',
        onSolve: [
          { flag: 't6_case_open' },
          { addItems: ['jian2'] },
          { toast: '功德柜里只有一张便笺。' }
        ],
        hints: [
          '锁的密码是封箱夜那一年。',
          '木牌上写着：封箱夜 · 民国八年。民国八年就是 1919。',
          '密码是 1919。'
        ]
      },
      p6_3: {
        id: 'p6_3', kind: 'item', title: '拨开天窗插销', name: '天窗插销',
        requires: { flag: 't6_altar_done' },
        lockedText: '天窗下的铁插销锈死了，隔空够不着，手边又没有趁手的家伙。',
        useText: '插销卡在滑槽里，用火钳一别就能拨开。',
        solvedText: '插销“当”一声弹开，侧幕门的门闩松了。',
        onSolve: [
          { flag: 't6_gallery_done' },
          { cutscene: 't6_gallery' }
        ],
        hints: [
          '侧幕门的门闩绳头垂在跑马廊，得先把天窗插销拨开。',
          '香案暗格里的铜火钳正好能别开生锈的插销。',
          '选中“铜火钳”，点击卡死的天窗插销。'
        ]
      },
      p7_1: {
        id: 'p7_1', kind: 'place', title: '四角归位', name: '四角镇台',
        slots: [
          { id: 'jiao_zq', label: '台左前角' },
          { id: 'jiao_yq', label: '台右前角' },
          { id: 'jiao_zh', label: '台左后角' },
          { id: 'jiao_yh', label: '台右后角' }
        ],
        chips: [
          { id: 'chip_toumian', label: '点翠头面', item: 'toumian' },
          { id: 'chip_xiyi', label: '百蝶戏衣', item: 'xiyi' },
          { id: 'chip_xiben', label: '手抄戏本', item: 'xiben' },
          { id: 'chip_xipiao', label: '戏票', item: 'xipiao' }
        ],
        mapping: { jiao_zq: 'chip_toumian', jiao_yq: 'chip_xiyi', jiao_zh: 'chip_xiben', jiao_yh: 'chip_xipiao' },
        solvedText: '四角归位，台板上四道镇魂钉痕同时亮了一瞬，又暗了下去。',
        onSolve: [
          { flag: 't7_corners_done' },
          { cutscene: 't7_corners' }
        ],
        hints: [
          '四角浅槽的纹样，对应四件旧物。',
          '左前是头面，右前是戏衣，左后是戏本，右后是戏票。',
          '台左前放点翠头面，台右前放百蝶戏衣，台左后放手抄戏本，台右后放戏票。'
        ]
      },
      p7_2: {
        id: 'p7_2', kind: 'lights', title: '满台脚灯', name: '满台脚灯',
        requires: { flag: 't7_corners_done' },
        lockedText: '四角没有归位，满台脚灯一盏也点不亮。',
        count: 6,
        initial: [0, 1, 1, 0, 1, 0],
        target: [1, 1, 1, 1, 1, 1],
        labels: ['脚灯·一', '脚灯·二', '脚灯·三', '脚灯·四', '脚灯·五', '脚灯·六'],
        solvedText: '六盏脚灯全部亮起，整个戏台像被白昼照亮。',
        onSolve: [
          { flag: 't7_lights_done' },
          { cutscene: 't7_lights' }
        ],
        hints: [
          '拨动一盏脚灯会同时改变相邻的灯，目标是把六盏全部点亮。',
          '从左往右看，第一、三、四、五盏是关键。',
          '依次拨：第 1 盏 → 第 3 盏 → 第 4 盏 → 第 5 盏（顺序可换）。'
        ]
      },
      p7_3: {
        id: 'p7_3', kind: 'item', title: '重勾脸谱', name: '脸谱架',
        requires: { flag: 't7_lights_done' },
        lockedText: '脸谱架藏在暗处——满台灯亮了才看得见。',
        useText: '脸谱上的镇魂符朱砂未干，用那盒朱红油彩盖过去，正好重勾一张脸。',
        solvedText: '朱红油彩落下，脸谱的眼睛像活了过来。',
        onSolve: [
          { flag: 't7_mask_done' },
          { cutscene: 't7_mask' }
        ],
        hints: [
          '镇魂符压在脸谱上，得用戏班的朱红油彩重勾脸谱。',
          '用后台把场桌暗格里拿到的“朱红油彩”。',
          '选中“朱红油彩”，点击脸谱架。'
        ]
      },
      p7_4: {
        id: 'p7_4', kind: 'item', title: '收锣散戏', name: '大锣',
        requires: { flag: 't7_mask_done' },
        lockedText: '大锣蒙着灰，还不到响的时候。',
        useText: '锣槌握在手里刚刚好，只差最后一声收锣。',
        solvedText: '铜锣一响，满台灯焰齐齐一跳。',
        onSolve: [
          { flag: 't7_curtain_call' },
          { cutscene: 'ending' },
          { ending: true }
        ],
        hints: [
          '四角归位、满台灯亮、脸谱重勾之后，只差最后一声收锣。',
          '用乐池里找到的“鎏金锣槌”去敲大锣。',
          '选中“鎏金锣槌”，点击大锣。'
        ]
      }
    },

    useItems: [
      {
        item: 'huochai', target: 'o_t1_lamp', puzzle: 'p1_1', consume: false,
        requires: {}, effects: []
      },
      {
        item: 'yaoshi', target: 'o_t1_backdoor', consume: true,
        requires: {}, effects: [
          { flag: 't1_door_open' },
          { toast: '铜锁“咔哒”一声开了。' }
        ]
      },
      {
        item: 'huochai', target: 'o_t4sp_lamp', puzzle: 'p4_3', consume: false,
        requires: {}, effects: []
      },
      {
        item: 'huoqian', target: 'o_t6sp_bar', puzzle: 'p6_3', consume: false,
        requires: { flag: 't6_altar_done' }, effects: []
      },
      {
        item: 'youcai', target: 'o_t7_mask', puzzle: 'p7_3', consume: false,
        requires: { flag: 't7_lights_done' }, effects: []
      },
      {
        item: 'luochui', target: 'o_t7_gong', puzzle: 'p7_4', consume: false,
        requires: { flag: 't7_mask_done' }, effects: []
      }
    ],

    cutscenes: {
      t1_lights: {
        style: 'candle',
        lines: [
          '火柴擦亮，四盏宫灯一盏接一盏燃起来。',
          '灯光扫过墙面，旧海报上的日期一下子清晰了。',
          '水牌上的金字底下，不知什么时候多出一行小字：“封箱戏开锣前，先亮台灯。”'
        ]
      },
      t2_notes: {
        style: 'candle',
        lines: [
          '醒木、折扇、茶壶、短剑各归其位，把场桌下弹出一道暗缝。',
          '暗格里压着一张被水渍泡皱的便笺，字迹却很用力：“开嗓前我明明还好好的，茶里有东西。”',
          '纸扎的检场人不知何时转过了半张脸，空白的纸脸正对着你们。'
        ]
      },
      t3_mirror: {
        style: 'mirror',
        lines: [
          '五盏镜前灯全亮了，镜面上的白雾缓缓退开。',
          '雾里映出一张描好半边的旦角脸——可镜前分明只有你们自己。',
          '梳妆台上，不知从哪里滚出一张旧票根：天字四号。'
        ]
      },
      t4_wardrobe: {
        style: 'shrine',
        lines: [
          '四只衣箱依次弹开，樟脑味呛得人睁不开眼。',
          '一件百蝶戏衣从大衣箱里滑出来，袖口那块暗渍在灯下像一朵没绣完的花。',
          '箱底压着一页戏单，主演的名字被指甲划得稀烂。'
        ]
      },
      t4_rigging: {
        style: 'guard',
        lines: [
          '四盏配重灯全亮，头顶的铁索“哗啦”一声松了劲。',
          '吊杆缓缓垂到半空，露出墙角一道通往地下的铁门。',
          '铁门后面黑得发亮，有风从下面往上灌。'
        ]
      },
      t5_band: {
        style: 'candle',
        lines: [
          '四件乐器归位，乐池地灯一排排亮起。',
          '没有人碰的京胡自己响了一声，又戛然而止。',
          '留声机转了半圈，唱腔刚起了个头，就哑在“刘氏开荤”上。'
        ]
      },
      t6_gallery: {
        style: 'mirror',
        lines: [
          '插销“当”地弹开，天窗被夜风顶起一条缝。',
          '你从高处望下去——戏台台口摆着四把太师椅，台下坐满了纸扎看客。',
          '每一张纸脸都空着，只有最前排的四个座位还空着，椅背上刻着：天字四号。'
        ]
      },
      t7_corners: {
        style: 'fire',
        lines: [
          '四件旧物落进四角浅槽，台板上的四道钉痕同时亮起来。',
          '头面、戏衣、戏本、戏票——一样一样，像在替谁把行头穿回来。',
          '大幕无风自动，向内掀起了一角。'
        ]
      },
      t7_lights: {
        style: 'fire',
        lines: [
          '六盏脚灯全亮了，满台白得刺眼。',
          '大幕被灯光烘得半透，幕布后慢慢显出一个水袖低垂的身影。',
          '台板上的钉痕一道接一道，暗了下去。'
        ]
      },
      t7_mask: {
        style: 'guard',
        lines: [
          '朱红油彩落下，脸谱上一双眼睛像被重新点亮。',
          '压在眉心的镇魂符被油彩一寸寸盖住，化成一道暗红的痕。',
          '幕布后的身影抬起手，慢条斯理地勾完了最后一笔眉。'
        ]
      },
      ending: {
        style: 'ending',
        lines: [
          '铜锣一响，满台灯焰齐齐一跳。',
          '大幕拉开，沈浮生站在台中央，凤冠霞帔，水袖垂地。',
          '她开口唱了起来——这一回，嗓子清亮得像三年前那个封箱夜。',
          '台下四排纸扎看客齐齐鼓掌，最前排空着的四把椅子慢慢坐满了人。',
          '你们低头，看见自己的手正一点点变成纸扎的，脸上却被油彩勾出了笑。',
          '唱到“救母”最后一句，她收了水袖，朝台下深深一福。',
          '天亮时，乌镇人和台的大门敞着。台口四角摆着四只小纸人，水牌上只留四个字：“封箱散戏”。'
        ]
      }
    }
  };

  root.ES_CHAPTERS = root.ES_CHAPTERS || {};
  root.ES_CHAPTERS[chapter.id] = chapter;
  if (typeof module !== 'undefined' && module.exports) module.exports = chapter;
})(typeof window !== 'undefined' ? window : globalThis);
