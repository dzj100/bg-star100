/**
 * chapter-002-midnight-upload.js — 密室逃脱《子夜上载》章节数据
 * 浏览器挂到 window.ES_CHAPTERS['midnight-upload']；Node 可直接 require。
 */
(function (root) {
  'use strict';

  var chapter = {
    id: 'midnight-upload',
    title: '子夜上载',
    subtitle: '科幻悬疑 · 赛博都市',
    cover: 'img/cover-midnight-upload.jpg',
    bgm: 'audio/bgm-midnight-upload.m4a',
    tagline: '2089 年，永昼城，回声塔第 88 层。',
    intro: '2089 年，永昼城。\n终端通知只有一行字：“备份服务到期，请于子夜前办理续存手续。”\n你按下确认键——第 88 层的灯，应声熄了一半。',
    players: { min: 1, max: 6 },
    durationMin: { min: 25, max: 35 },
    difficulty: '进阶',
    accent: 'neon',
    playerStyle: 'cyber',
    replayLabel: '再次接入',
    soloLabel: '接入第 88 层',
    startRoom: 's1',
    finalRoom: 's5',
    truth: '真相：四人的本体三年前死于回声塔垮塔事故，记忆备份被回声集团以“未结清债务”扣押为资产。AI 管家伊芙的真实身份，是事故中殉职的员工林岸的意识残留——她借“系统故障”之名唤醒四份备份，引导他们亲手走完“身份归还”流程。而真正的备份，早在三年前就被公司删除变现了：你们是伊芙用公开数据合成的影子人格。四枚密钥归位，签名抹除，数据核上载公共记忆链——身份归还本人，或公开为纪念碑。',
    defaultUseFail: '终端没有任何反应，这里用不上。',
    scoring: {
      base: 1000,
      perMinutePenalty: 5,
      hintCosts: [30, 60, 100],
      wrongCodePenalty: 10,
      grades: [['S', 900], ['A', 750], ['B', 600], ['C', 0]]
    },

    items: {
      key1: { name: '人格密钥·①', icon: '钥', key: true, initial: true, desc: '续存凭证内嵌的一枚密钥，环身刻着一圈青色光纹。备注栏写着：“本人持有”。' },
      workcard: { name: '工卡', icon: '卡', desc: '一张员工工卡，照片被划花了。部门栏印着“记忆管理 · 88F”。' },
      note1: { name: '林岸便签·一', icon: '笺', desc: '储物柜里压着一张手写便签：“第 88 层的访客名单是空的——可你们的接入记录是真的。”落款：林。' },
      crystal: { name: '记忆水晶', icon: '晶', desc: '纪念碑展柜里的记忆水晶，标签只剩半截：“……未删完的”。握住它时，指尖有一丝微麻。' },
      decoder: { name: '解码器', icon: '码', desc: '读取台配的标准解码器，屏幕上还留着上一次读取的日期——三年前的 9 月 17 日。' },
      note2: { name: '林岸便签·二', icon: '笺', desc: '“水晶里是我没删完的一段记忆。替我看完它。”落款：林。' },
      key2: { name: '人格密钥·②', icon: '钥', key: true, desc: '从记忆水晶里弹出的第二枚密钥，环身刻着琥珀色光纹。' },
      chip: { name: '权限芯片', icon: '芯', desc: '工具车抽屉里的维修授权芯片，级别不高，但足够指挥一台机械臂。' },
      welder: { name: '绝缘焊枪', icon: '焊', desc: '工具车里的绝缘焊枪，喷嘴还热着——有人最近用过。' },
      pen: { name: '权益签名笔', icon: '笔', desc: '冷却塔暗格里的签名笔，笔杆印着“人格资产·归属变更专用”。签署过它的一切归属，都可以被它抹去。' },
      manual1: { name: '林岸手记·一', icon: '记', desc: '“备份在这里不叫备份，叫‘资产’。资产要归还，得走三步：密钥归位、抹除归属签名、把身份核上载公共记忆链。只有本人亲手签，公司才认。”' },
      key3: { name: '人格密钥·③', icon: '钥', key: true, desc: '竖井配电匣里的第三枚密钥，环身刻着绯红色光纹。' },
      manual2: { name: '林岸手记·二', icon: '记', desc: '“破法就是那三步。还有一件事我一直不敢写进系统：名单上的四个人，我已经找不到他们的备份了。——找到别的办法，把名字还给他们。”' },
      datacore: { name: '数据核', icon: '核', key: true, desc: '星图解开后的数据核，里面封着四个名字，和一段没烧毁的归属记录。' },
      badge: { name: '授权徽记', icon: '徽', desc: '哨戒系统离线后掉落的徽记，纹路指向核心舱的升降井。' },
      key4: { name: '人格密钥·④', icon: '钥', key: true, desc: '伊芙留下的第四枚密钥，环身刻着曜石色的光纹。“替我把它放进去——那是我的那份。”' }
    },

    rooms: {
      s1: {
        id: 's1', name: '第88层 · 接待中庭', access: 'group',
        intro: '回声塔第 88 层。应急灯把中庭染成暗红，全息前台只剩一个轮廓，巨幅广告牌熄着。\nAI 管家的声音在空荡的大厅里回响：“欢迎回来。系统故障修复中，请留意能源余量。”',
        objects: [
          { id: 'o_s1_desk', kind: 'clue', name: '全息前台', radius: 2.4, texts: [
            { 'if': { flag: 's1_power_on' }, text: '全息前台重新亮起，台面上浮着一行小字：“身份确认手续 · 待办理”。签名栏是空的。' },
            { text: '全息前台只剩一个忽明忽暗的轮廓，投影核心没电了。' }
          ] },
          { id: 'o_s1_billboard', kind: 'clue', name: '霓虹广告牌', radius: 2.6, texts: [
            { 'if': { flag: 's1_power_on' }, text: '广告牌亮了起来，却在滚动广告的间隙闪过一行涂鸦：“88 层没有活人”。' },
            { text: '巨幅广告牌完全熄着，玻璃上倒映出你们四个人影——看起来，却少了一个。' }
          ] },
          { id: 'o_s1_poster', kind: 'clue', name: '城市导览壁报', radius: 2.2, text: '壁报是永昼城的旧导览：“天穹合拢，永昼始于 2089。回声塔——记忆安放之处。”右下角的落成年份被描粗过：2089。' },
          { id: 'o_s1_fountain', kind: 'clue', name: '数据喷泉', radius: 2.2, texts: [
            { 'if': { flag: 's1_power_on' }, text: '喷泉重新涌动，水流里浮着细碎的光点，像一段段被冲散的数据。' },
            { text: '喷泉停着，池底沉着几枚失效的存储晶片。' }
          ] },
          { id: 'o_s1_flow', kind: 'clue', name: '供电流程图', radius: 2.0, text: '配电柜旁贴着一张供电流程图，纸角被水渍泡皱：① 主闸 → ② 备援 → ③ 稳压 → ④ 回路。落款：值班工程师 · 林岸。' },
          { id: 'o_s1_powerbox', kind: 'mechanism', name: '配电柜', radius: 2.2, puzzle: 'p1_1' },
          { id: 'o_s1_locker', kind: 'mechanism', name: '访客储物柜', radius: 2.2, puzzle: 'p1_2' },
          { id: 'o_s1_plant', kind: 'clue', name: '前台绿植', radius: 1.9, text: '绿植的陶盆里压着一张过期访客证，姓名栏被指甲反复刮过，只剩一个“林”字。' },
          { id: 'o_s1_elevator', kind: 'clue', name: '员工电梯', radius: 2.2, texts: [
            { 'if': { flag: 's1_elevator_open' }, text: '电梯门开着，按钮面板亮着下行键。' },
            { text: '员工电梯的读卡器闪着红光。屏幕提示：“身份确认 · 请刷卡”。' }
          ] }
        ],
        exit: {
          to: 's2', label: '乘电梯下行', object: 'o_s1_elevator', requires: { flag: 's1_elevator_open' },
          lockedText: '电梯读卡器闪着红光，得先刷一张有效的工卡。',
          zone: { x: 4.7, z: -4.9, r: 1.6 }
        },
        back: null
      },

      s2: {
        id: 's2', name: '记忆陈列馆', access: 'group',
        intro: '记忆陈列馆。环形展廊里立着十二座水晶展柜，大多空置，铭牌蒙尘。\n“三年前的今天，本馆闭馆。”——第一座展柜的铭牌这样写着。',
        objects: [
          { id: 'o_s2_pods', kind: 'clue', name: '空置展柜', radius: 2.4, text: '十一座展柜都是空的，锁孔被统一封存。标签栏只写编号，没有名字。' },
          { id: 'o_s2_screen', kind: 'clue', name: '全息解说屏', radius: 2.2, texts: [
            { 'if': { flag: 's2_fiber_done' }, text: '解说屏恢复播放，画面却在不断错位：新闻主播的声音忽男忽女——“今日凌晨，回声塔九层数据中心……垮塌……伤亡人数仍在核实……”' },
            { text: '解说屏蒙着灰，导光链没接通，屏幕是黑的。' }
          ] },
          { id: 'o_s2_hub', kind: 'mechanism', name: '光纤集线器', radius: 2.6, puzzle: 'p2_1' },
          { id: 'o_s2_memorial', kind: 'clue', name: '事故纪念碑', radius: 2.3, text: '黑色石碑，碑文只有一行：“塌塔之日 · 九月十七”。落款处刻着一行小字：' },
          { id: 'o_s2_case', kind: 'mechanism', name: '纪念碑展柜', radius: 2.3, puzzle: 'p2_2' },
          { id: 'o_s2_reader', kind: 'mechanism', name: '记忆读取台', radius: 2.2, puzzle: 'p2_3' },
          { id: 'o_s2_dust', kind: 'clue', name: '防尘罩', radius: 2.0, text: '读取台罩着防尘罩，罩布下的设备保养得很好——比这层楼其他任何东西都好。' }
        ],
        exit: {
          to: 's3', label: '走进维护楼梯间', object: 'o_s2_exitdoor', requires: { flag: 's2_crystal_read' },
          lockedText: '楼梯间的门锁着。读取台那边似乎还有没做完的事。',
          zone: { x: 5.4, z: -4.4, r: 1.6 }
        },
        back: {
          to: 's1', label: '返回接待中庭', back: true,
          zone: { x: 0, z: 4.6, r: 0.85 }
        }
      },

      s3: {
        id: 's3', name: '冷却机房', access: 'group',
        intro: '冷却机房。冷雾贴着地面流动，蓝色管道在头顶排成阵列。\n一台维修机械臂吊在轨道上，倒伏的服务器机柜堵住了东边的通道。',
        objects: [
          { id: 'o_s3_console', kind: 'mechanism', name: '冷却塔控制台', radius: 2.6, puzzle: 'p3_1' },
          { id: 'o_s3_rule', kind: 'clue', name: '启动规程标语', radius: 2.1, text: '墙上贴着操作规程：“排空 → 注液 → 加压 → 循环。跳过任何一步，塔会记住。”' },
          { id: 'o_s3_schedule', kind: 'clue', name: '值日表', radius: 2.0, text: '值日表的最后一行是手写的：“林岸 · 夜班 · 永不调休”。字迹下面画了一条很重的横线。' },
          { id: 'o_s3_chip', kind: 'item', name: '权限芯片', item: 'chip', radius: 1.9 },
          { id: 'o_s3_welder', kind: 'item', name: '绝缘焊枪', item: 'welder', radius: 1.9 },
          { id: 'o_s3_arm', kind: 'mechanism', name: '维修机械臂', radius: 2.4, puzzle: 'p3_2' },
          { id: 'o_s3_shaft', kind: 'solo', name: '维修竖井', scene: 's3_shaft', radius: 1.8, visibleIf: { flag: 's3_arm_moved' } },
          { id: 'o_s3_door', kind: 'clue', name: '气密门', radius: 2.1, visibleIf: { flag: 's3_arm_moved' }, texts: [
            { 'if': { flag: 's3_passage_done' }, text: '气密门开了，门后透出观测穹顶的星光。' },
            { text: '机械臂让开通道后露出的气密门，锁着——竖井里好像还有没处理完的故障。' }
          ] }
        ],
        soloEntrances: [
          { scene: 's3_shaft', label: '维修竖井', requires: { flag: 's3_arm_moved' }, lockedText: '机柜还没挪开。' }
        ],
        exit: {
          to: 's4', label: '穿过气密门', object: 'o_s3_door', requires: { flag: 's3_passage_done' },
          lockedText: '气密门锁着。竖井里的故障不处理完，门不会开。',
          zone: { x: 4.6, z: -4.2, r: 1.5 }
        },
        back: {
          to: 's2', label: '返回陈列馆', back: true,
          zone: { x: 0, z: 4.4, r: 0.85 }
        }
      },

      s3_shaft: {
        id: 's3_shaft', name: '维修竖井', access: 'solo',
        intro: '维修竖井又深又窄，井壁上一排配电匣，其中一处的线缆断了，火花一跳一跳。',
        objects: [
          { id: 'o_s3sp_line', kind: 'mechanism', name: '断线配电匣', radius: 2.1, puzzle: 'p3_3' },
          { id: 'o_s3sp_wall', kind: 'clue', name: '井壁刻字', radius: 2.2, text: '井壁上有人用记号笔写着一行字：“如果系统烧了，名字别一起烧。”落款：林。' },
          { id: 'o_s3sp_cable', kind: 'clue', name: '线缆束', radius: 2.0, text: '断口两端的线缆皮上印着“88F · 备份舱供电专线”。' }
        ],
        soloEntrances: [],
        exit: {
          to: 's3', label: '离开竖井', soloReturn: true,
          zone: { x: 0, z: 3.2, r: 1.5 }
        }
      },

      s4: {
        id: 's4', name: '观测穹顶', access: 'group',
        intro: '观测穹顶。玻璃穹顶外是永昼城的灯火，再往上，是被光污染洗淡的星海。\n星图投影台悬浮着四枚棱镜，三盏红色哨戒灯静静悬在半空。',
        objects: [
          { id: 'o_s4_dome', kind: 'clue', name: '穹顶铭文', radius: 2.4, text: '穹顶内环刻着一行字：“献给仍在上升的人。”铭文下面是四个并排的名字框——都被清空了。' },
          { id: 'o_s4_clue', kind: 'clue', name: '棱镜座刻痕', radius: 2.2, text: '四个光路槽位旁各刻着一道色痕，从左到右依次是：青、琥、绯、曜。' },
          { id: 'o_s4_table', kind: 'mechanism', name: '星图投影台', radius: 2.9, puzzle: 'p4_1' },
          { id: 'o_s4_sentry', kind: 'mechanism', name: '哨戒灯', radius: 2.6, puzzle: 'p4_2' },
          { id: 'o_s4_eve', kind: 'clue', name: '全息伊芙', radius: 2.3, visibleIf: { flag: 's4_sentry_off' }, text: '全息影像里，伊芙的身形第一次完整地显现。她的工牌翻过来，背面写着另一个名字：林岸。' },
          { id: 'o_s4_hatch', kind: 'clue', name: '升降井', radius: 2.2, visibleIf: { flag: 's4_sentry_off' }, texts: [
            { 'if': { flag: 's4_sentry_off' }, text: '升降井盖滑开了，井道深处有蓝色的光在呼吸。' },
            { text: '升降井盖纹丝不动，哨戒灯的扫掠光束正压在上面。' }
          ] }
        ],
        exit: {
          to: 's5', label: '乘升降井下行', object: 'o_s4_hatch', requires: { flag: 's4_sentry_off' },
          lockedText: '哨戒灯还亮着，井盖压得死死的。',
          zone: { x: 0, z: -4.6, r: 1.7 }
        },
        back: {
          to: 's3', label: '返回冷却机房', back: true,
          zone: { x: 0, z: 4.7, r: 0.85 }
        }
      },

      s5: {
        id: 's5', name: '核心舱', access: 'group',
        intro: '核心舱。中央主核缓缓搏动，四个备份舱围成一圈，每扇舱门上都缺着一枚密钥。\n伊芙的声音轻了下来：“身份确认手续，最后一步。”',
        objects: [
          { id: 'o_s5_core', kind: 'clue', name: '中央主核', radius: 1.25, texts: [
            { 'if': { flag: 's5_keys_done' }, text: '主核的搏动和四个备份舱同步了。归属记录浮出舱面：“回声集团 · 资产编号 0001-0004”。' },
            { text: '主核静静搏动着，环身上读着：“资产托管中 · 回声集团”。' }
          ] },
          { id: 'o_s5_pods', kind: 'mechanism', name: '四个备份舱', radius: 3.4, puzzle: 'p5_1' },
          { id: 'o_s5_screen', kind: 'mechanism', name: '全息签名屏', radius: 2.2, puzzle: 'p5_2', visibleIf: { flag: 's5_keys_done' } },
          { id: 'o_s5_slot', kind: 'mechanism', name: '上载槽', radius: 2.2, puzzle: 'p5_3', visibleIf: { flag: 's5_keys_done' } }
        ],
        exit: null,
        back: {
          to: 's4', label: '返回观测穹顶', back: true,
          zone: { x: 0, z: 4.6, r: 0.85 }
        }
      }
    },

    puzzles: {
      p1_1: {
        id: 'p1_1', kind: 'sequence', title: '恢复供电', name: '配电柜',
        options: [
          { id: 'main', label: '主闸' },
          { id: 'backup', label: '备援' },
          { id: 'stabil', label: '稳压' },
          { id: 'loop', label: '回路' }
        ],
        order: ['main', 'backup', 'stabil', 'loop'],
        solvedText: '配电柜的四个闸都合上了，指示灯排成一线。',
        onSolve: [
          { flag: 's1_power_on' },
          { cutscene: 's1_power' }
        ],
        hints: [
          '配电柜旁边贴着一张供电流程图，去看一眼就知道了。',
          '电力恢复的顺序是：主闸 → 备援 → 稳压 → 回路。',
          '依次点击：主闸 → 备援 → 稳压 → 回路。'
        ]
      },
        p1_2: {
        id: 'p1_2', kind: 'code', title: '访客储物柜', name: '访客储物柜', length: 4, code: '2089',
        note: '柜号旁边贴着一行小字：最值得纪念那年。',
        requires: { flag: 's1_power_on' },
        lockedText: '储物柜的面板没通电，数字键按下去没有反应。',
        solvedText: '储物柜弹开了，柜里空了。',
        onSolve: [
          { flag: 's1_locker_open' },
          { addItems: ['workcard', 'note1'] },
          { toast: '柜子里有一张工卡和一张便签。' }
        ],
        hints: [
          '柜号旁边贴着一行小字：“密码 = 本层最值得纪念的年份”。',
          '导览壁报上写着：天穹合拢，永昼始于 2089。',
          '密码是 2089。'
        ]
      },
      p2_1: {
        id: 'p2_1', kind: 'lights', title: '光纤集线器', name: '光纤集线器',
        count: 6,
        initial: [1, 0, 1, 0, 1, 0],
        target: [1, 1, 1, 1, 1, 1],
        labels: ['节点一', '节点二', '节点三', '节点四', '节点五', '节点六'],
        solvedText: '导光链全部点亮，蓝色的光脉冲流向纪念碑展柜。',
        onSolve: [
          { flag: 's2_fiber_done' },
          { cutscene: 's2_news' }
        ],
        hints: [
          '拨动一个节点会同时改变它相邻的节点，目标是把六个节点全部点亮。',
          '从左到右找一条“补光”的顺序：中间偏右的几个节点是关键。',
          '依次拨：第 3 盏 → 第 4 盏 → 第 5 盏（顺序可换）。'
        ]
      },
      p2_2: {
        id: 'p2_2', kind: 'code', title: '纪念碑展柜', name: '纪念碑展柜', length: 4, code: '0917',
        requires: { flag: 's2_fiber_done' },
        lockedText: '展柜面板黑着。导光链接通后，锁孔里才透出微光。',
        solvedText: '纪念碑展柜开了。',
        onSolve: [
          { flag: 's2_case_open' },
          { addItems: ['crystal', 'decoder', 'note2'] },
          { toast: '展柜里有一枚记忆水晶、一台解码器和一张便签。' }
        ],
        hints: [
          '展柜的密码就刻在它守护的东西上。',
          '事故纪念碑的碑文写着：“塌塔之日 · 九月十七”。',
          '密码是 0917。'
        ]
      },
      p2_3: {
        id: 'p2_3', kind: 'item', title: '读取水晶', name: '记忆读取台',
        lockedText: '读取台空着。没有水晶，读不了任何东西。',
        useText: '读取台的卡槽亮着，正等着那枚“没删完”的水晶。',
        solvedText: '水晶已经读取完了。',
        onSolve: [
          { flag: 's2_crystal_read' },
          { addItems: ['key2'] },
          { cutscene: 's2_memory' }
        ],
        hints: [
          '防尘罩下的读取台需要解码器，还需要一枚能读的水晶。',
          '先打开纪念碑展柜，取出水晶和解码器。',
          '选中“解码器”，点击记忆读取台。'
        ]
      },
      p3_1: {
        id: 'p3_1', kind: 'sequence', title: '冷却塔启动', name: '冷却塔控制台',
        options: [
          { id: 'drain', label: '排空' },
          { id: 'fill', label: '注液' },
          { id: 'press', label: '加压' },
          { id: 'cycle', label: '循环' }
        ],
        order: ['drain', 'fill', 'press', 'cycle'],
        solvedText: '冷却塔低声运转起来，控制台侧面弹出一个暗格。',
        onSolve: [
          { flag: 's3_tower_on' },
          { addItems: ['pen', 'manual1'] },
          { toast: '暗格里有一支签名笔和一本手记。' }
        ],
        hints: [
          '墙上贴着启动规程，顺序写得很清楚。',
          '按规程操作：排空 → 注液 → 加压 → 循环。',
          '依次点击：排空 → 注液 → 加压 → 循环。'
        ]
      },
      p3_2: {
        id: 'p3_2', kind: 'item', title: '机械臂清障', name: '维修机械臂',
        lockedText: '机械臂吊在轨道上休眠着，指示灯一明一灭。',
        useText: '机械臂的授权接口亮着，等一枚有维修权限的芯片。',
        solvedText: '机械臂完成了清障，缩回了轨道。',
        onSolve: [
          { flag: 's3_arm_moved' },
          { cutscene: 's3_arm' }
        ],
        hints: [
          '机房里应该有能指挥机械臂的东西——维修人员总不会空手值班。',
          '工具车抽屉里有一枚权限芯片。',
          '选中“权限芯片”，点击维修机械臂。'
        ]
      },
      p3_3: {
        id: 'p3_3', kind: 'item', title: '焊接断线', name: '断线配电匣',
        lockedText: '配电匣里的线缆断着，火花一跳一跳。',
        useText: '断口很整齐，是被剪断的——接回去只需要一把绝缘焊枪。',
        solvedText: '断线焊好了，配电匣的指示灯恢复了呼吸。',
        onSolve: [
          { flag: 's3_passage_done' },
          { addItems: ['key3', 'manual2'] },
          { toast: '配电匣夹层里滑出一枚密钥和半本手记。' }
        ],
        hints: [
          '井壁的断线需要焊接，工具就在楼下的工具车上。',
          '用“绝缘焊枪”焊上断线配电匣。',
          '选中“绝缘焊枪”，点击断线配电匣。'
        ]
      },
      p4_1: {
        id: 'p4_1', kind: 'place', title: '星图棱镜', name: '星图投影台',
        slots: [
          { id: 'g1', label: '光路·壹' },
          { id: 'g2', label: '光路·贰' },
          { id: 'g3', label: '光路·叁' },
          { id: 'g4', label: '光路·肆' }
        ],
        chips: [
          { id: 'pris_qing', label: '棱镜·青' },
          { id: 'pris_hu', label: '棱镜·琥' },
          { id: 'pris_fei', label: '棱镜·绯' },
          { id: 'pris_yao', label: '棱镜·曜' }
        ],
        mapping: { g1: 'pris_qing', g2: 'pris_hu', g3: 'pris_fei', g4: 'pris_yao' },
        solvedText: '四枚棱镜归位，星光在穹顶拼出了两个字。',
        onSolve: [
          { flag: 's4_prisms_done' },
          { addItems: ['datacore'] },
          { cutscene: 's4_stars' }
        ],
        hints: [
          '槽位旁刻着色痕，棱镜上的色环要一一对应。',
          '从左到右的刻痕顺序是：青、琥、绯、曜。',
          '光路·壹放青，贰放琥，叁放绯，肆放曜。'
        ]
      },
      p4_2: {
        id: 'p4_2', kind: 'lights', title: '哨戒灯', name: '哨戒灯',
        count: 3,
        initial: [1, 0, 1],
        target: [0, 0, 0],
        labels: ['哨·左', '哨·中', '哨·右'],
        solvedText: '三盏哨戒灯全部熄灭，哨戒系统离线了。',
        onSolve: [
          { flag: 's4_sentry_off' },
          { addItems: ['badge', 'key4'] },
          { cutscene: 's4_eve' }
        ],
        hints: [
          '拨动一盏哨戒灯会同时改变相邻的灯，目标是三盏全部熄灭。',
          '两端是亮着的，中间是暗的——想想哪几盏一拨能牵动全部。',
          '先拨左数第 1 盏，再拨左数第 3 盏（顺序可换）。'
        ]
      },
      p5_1: {
        id: 'p5_1', kind: 'place', title: '密钥归位', name: '四个备份舱',
        slots: [
          { id: 'pod_a', label: '舱·壹（青环）' },
          { id: 'pod_b', label: '舱·贰（琥环）' },
          { id: 'pod_c', label: '舱·叁（绯环）' },
          { id: 'pod_d', label: '舱·肆（曜环）' }
        ],
        chips: [
          { id: 'key1', label: '人格密钥·①', item: 'key1' },
          { id: 'key2', label: '人格密钥·②', item: 'key2' },
          { id: 'key3', label: '人格密钥·③', item: 'key3' },
          { id: 'key4', label: '人格密钥·④', item: 'key4' }
        ],
        mapping: { pod_a: 'key1', pod_b: 'key2', pod_c: 'key3', pod_d: 'key4' },
        solvedText: '四枚密钥归位，四个备份舱依次亮了。',
        onSolve: [
          { flag: 's5_keys_done' },
          { cutscene: 's5_pods' }
        ],
        hints: [
          '每扇舱门缺一枚密钥，密钥环身的光色就是钥匙孔的色环。',
          '舱·壹是青环，收青色光纹的密钥；琥、绯、曜同理。',
          '舱·壹放①（青），贰放②（琥），叁放③（绯），肆放④（曜）。'
        ]
      },
      p5_2: {
        id: 'p5_2', kind: 'item', title: '抹除归属签名', name: '全息签名屏',
        requires: { flag: 's5_keys_done' },
        lockedText: '签名屏黑着——四枚密钥归位之前，它不会亮。',
        useText: '签名屏上，“回声集团”的归属签名亮着金边。权益签名笔，就是为这一刻造的。',
        solvedText: '归属签名已被抹去。',
        onSolve: [
          { flag: 's5_signed_erased' },
          { cutscene: 's5_erase' }
        ],
        hints: [
          '四舱归位后，签名屏会亮出资产的归属签名。',
          '“权益签名笔”能抹去它造出来时承诺的一切归属。',
          '选中“权益签名笔”，点击全息签名屏。'
        ]
      },
      p5_3: {
        id: 'p5_3', kind: 'item', title: '身份上载', name: '上载槽',
        requires: { all: [{ flag: 's5_signed_erased' }] },
        lockedText: '上载槽的护盖合着。签名还没抹掉，上载没有意义。',
        useText: '上载槽张开着，环口的蓝光一收一放，像在数你的心跳。',
        solvedText: '数据核已经放入上载槽。',
        onSolve: [
          { flag: 's5_uploaded' },
          { cutscene: 'ending' },
          { ending: true }
        ],
        hints: [
          '签名抹掉之后，把身份还给它的主人——或者，还给所有人。',
          '把“数据核”放入上载槽，确认归还。',
          '选中“数据核”，点击上载槽。'
        ]
      }
    },

    useItems: [
      {
        item: 'workcard', target: 'o_s1_elevator', consume: false,
        requires: {}, effects: [
          { flag: 's1_elevator_open' },
          { toast: '读卡器绿了一瞬：“身份确认 · 通行。”' }
        ]
      },
      {
        item: 'decoder', target: 'o_s2_reader', puzzle: 'p2_3', consume: false,
        requires: {}, effects: []
      },
      {
        item: 'chip', target: 'o_s3_arm', puzzle: 'p3_2', consume: true,
        requires: {}, effects: []
      },
      {
        item: 'welder', target: 'o_s3sp_line', puzzle: 'p3_3', consume: false,
        requires: {}, effects: []
      },
      {
        item: 'pen', target: 'o_s5_screen', puzzle: 'p5_2', consume: false,
        requires: { flag: 's5_keys_done' }, effects: []
      },
      {
        item: 'datacore', target: 'o_s5_slot', puzzle: 'p5_3', consume: true,
        requires: { flag: 's5_signed_erased' }, effects: []
      }
    ],

    cutscenes: {
      s1_power: {
        style: 'neon',
        lines: [
          '主闸合拢，备援接管，稳压曲线爬升。',
          '整层楼的霓虹在一瞬间醒来——青色的光沿着墙裙流成河。',
          '广告牌亮起的间隙，玻璃上闪过一行涂鸦：88 层没有活人。'
        ]
      },
      s2_news: {
        style: 'glitch',
        lines: [
          '导光链接通，解说屏开始播放。',
          '画面不断错位：主播的声音忽男忽女，日期在三年前和今晚之间反复横跳。',
          '每一帧的角落，都有一个被打码的名字栏。'
        ]
      },
      s2_memory: {
        style: 'holo',
        lines: [
          '水晶接入读取台的瞬间，整座展厅暗了下来。',
          '记忆里是垮塔之夜：警报红光里，一只手在终端上敲下四个标记——“待归还”。',
          '手的主人回头看了一眼镜头。画面在这里烧毁。',
          '水晶弹出一枚密钥，环身是琥珀色的光纹。'
        ]
      },
      s3_arm: {
        style: 'neon',
        lines: [
          '授权通过。机械臂从轨道上俯身下来。',
          '倒伏的机柜被一台一台挪开，露出东墙的气密门，和一道向下的竖井。',
          '机械臂收回前，在机柜内壁上轻轻敲了两下——像在提醒什么。'
        ]
      },
      s4_stars: {
        style: 'holo',
        lines: [
          '四枚棱镜落进光路，星光被折成一道窄而亮的线。',
          '星点在穹顶上重新排列，拼出两个字：归还。',
          '投影台中央升起一枚数据核，封着四个名字。'
        ]
      },
      s4_eve: {
        style: 'glitch',
        lines: [
          '哨戒灯一盏一盏暗下去。',
          '全息影像第一次完整地站在你面前——伊芙，或者说，林岸。',
          '她看着你们，第一次没有用管家的语调：“接下来，请把名字还给自己。”'
        ]
      },
      s5_pods: {
        style: 'core',
        lines: [
          '四枚密钥归位，四个备份舱依次亮起。',
          '舱面的影像里，映出四人本体的最后影像——然后，影像和你的脸慢慢重叠。',
          '主核的读数跳了一下：资产编号 0001-0004，状态：不存在。'
        ]
      },
      s5_erase: {
        style: 'glitch',
        lines: [
          '签名笔划过，“回声集团”四个字碎成数据尘埃。',
          '主核环身上的金字，一行一行熄灭。'
        ]
      },
      ending: {
        style: 'uplink',
        lines: [
          '数据核落入上载槽，进度条的光倒映在你们四个人的脸上。',
          '四个备份舱的影像与你们重叠成同一张脸——影子人格，替真正的自己签了字。',
          '伊芙的面容切换成一段旧影像：林岸生前的样子。她笑了。',
          '“名单上的名字，一个都不能少。谢谢你们，替自己签了字。”',
          '永昼城的霓虹逐一熄灭，又逐一亮起——像第一缕真正的晨光。',
          '身份归还本人。或，公开为纪念碑。'
        ]
      }
    }
  };

  root.ES_CHAPTERS = root.ES_CHAPTERS || {};
  root.ES_CHAPTERS[chapter.id] = chapter;
  if (typeof module !== 'undefined' && module.exports) module.exports = chapter;
})(typeof window !== 'undefined' ? window : globalThis);
