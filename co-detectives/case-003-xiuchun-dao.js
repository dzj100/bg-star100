/* 合议侦探 · Case 003《绣春刀》
 * 古风密室逃脱：五间房线性推进、四道门禁、动态出现的热点与「密信」剧情引导。
 * 全案无线索问话，线索均落在场景与书证里；详细设计见 co-detectives/SPEC.md。
 */
(function (root) {
  'use strict';

  const CASES = root.CD_CASES = root.CD_CASES || {};

  CASES['xiuchun-dao'] = {
    schemaVersion: 1,
    id: 'xiuchun-dao',
    title: '绣春刀',
    subtitle: '听风庄四门机括',
    difficulty: '困难',
    players: { min: 1, max: 4 },
    durationMin: { min: 30, max: 50 },
    era: '天启年间 · 京师听风庄',
    cover: 'assets/case-003/cover.jpg',
    bgm: 'assets/case-003/XiuChunDao.m4a',
    mode: 'escape',
    startLocation: 'gate',
    noInterrogation: true,
    navMode: 'doors',
    intro: '天启年间，京师听风庄。前锦衣卫千户、庄主燕寒山闭门三日不见踪影，御赐绣春刀也不在万剑厅的剑匣中。北镇抚司密令：入庄查明庄主下落，寻回绣春刀。庄内五进院落以四道机括门相连，门后另有暗格与密道——所有答案都藏在现场与书证里，而每推开一扇门，新的线索才会在旧房间里浮现。',

    victim: {
      id: 'yan-hanshan',
      name: '燕寒山',
      age: 58,
      label: '失踪者',
      role: '听风庄庄主 · 前锦衣卫千户',
      portrait: 'assets/case-003/portraits/yan-hanshan.jpg',
      summary: '三日前闭门后失踪，御赐绣春刀亦不在万剑厅剑匣中。庄内四门紧闭，听风塔顶夜有灯火。'
    },

    roles: [
      {
        id: 'inspector',
        name: '锦衣卫百户',
        icon: '🗡️',
        color: '#b45309',
        tagline: '封条 · 剑匣 · 塔顶勘查',
        briefing: '你奉北镇抚司密令查办此案，负责现场盘查与关键物证；带【锦衣卫百户】标记的检查点只有你能完成。单人游玩时所有身份归你一人。',
        privateNotes: [
          { text: '御赐绣春刀本应随庄主入土，庄主却坚持留在身边；此案既查人，也查刀。', unlock: ['visited:gate'] },
          { text: '万剑厅剑匣有撬痕，但锁扣完好，像是有人故意做成失窃模样。', unlock: ['spot:hall-missing'] },
          { text: '听风塔是庄内最高处，塔顶星盘与四道门禁同出一位匠师之手，数序必有关联。', unlock: ['spot:tower-window'] }
        ]
      },
      {
        id: 'forensic',
        name: '随行医官',
        icon: '🩺',
        color: '#15803d',
        tagline: '药方 · 医典 · 续命汤',
        briefing: '你精通医理药性，负责辨识药方与医典卷次；带【随行医官】标记的检查点只有你能完成。',
        privateNotes: [
          { text: '庄主旧伤缠身，需按时服「续命汤」；庄内只有药庐苏青鸾能配此方。', unlock: ['visited:gate'] },
          { text: '医家典籍常按《医》《药》《针》《脉》分卷，卷次常被匠人借作数序。', unlock: ['spot:library-medbooks'] },
          { text: '药炉地火渠若改道，水会顺着旧暗沟排往前院古井——井水一退，井底之物自现。', unlock: ['flag:well-drained'] }
        ]
      },
      {
        id: 'expert',
        name: '机关匠师',
        icon: '⚙️',
        color: '#7c3aed',
        tagline: '机括 · 暗格 · 数盘',
        briefing: '你熟悉机括与数盘，负责排查机关痕迹；带【机关匠师】标记的检查点只有你能完成。',
        privateNotes: [
          { text: '听风庄四门机括以四象、剑诀、医典、药方设数，门侧必留口诀。', unlock: ['visited:gate'] },
          { text: '铜钥柄上刻着「药庐」，应是开启药庐门锁的钥匙；供桌暗格的机关扣与藏书阁书架相连。', unlock: ['spot:hall-compartment'] },
          { text: '塔顶铭碑写着「四钥之末，由内而外」——四门密码的末位数字即可组成星盘四数。', unlock: ['spot:tower-inscription'] }
        ]
      },
      {
        id: 'reporter',
        name: '案牍书吏',
        icon: '📜',
        color: '#0369a1',
        tagline: '剑谱 · 借阅簿 · 书阁',
        briefing: '你负责整理书证与借阅记录；带【案牍书吏】标记的检查点只有你能完成。',
        privateNotes: [
          { text: '听风庄弟子名册：大弟子叶知秋掌藏书阁钥匙，账房柳三娘管银钱，护院顾铁衣守前院，医女苏青鸾居药庐。', unlock: ['visited:gate'] },
          { text: '借阅簿上，叶知秋三日前借走《偷天换日》抄本，归还日期一栏是空的。', unlock: ['spot:library-ladder'] },
          { text: '庄主亲笔收回真本入书阁密匣，密匣须以玉鱼符开启；真本从未落入外人之手。', unlock: ['spot:library-cache'] }
        ]
      }
    ],

    clock: {
      budget: 100,
      costs: { search: 2, question: 2, move: 2, wrongCode: 3 },
      bands: [
        { grade: 'S', max: 86 },
        { grade: 'A', max: 96 },
        { grade: 'B', max: 110 },
        { grade: 'C', max: 9999 }
      ]
    },

    items: [
      {
        id: 'bronze-key',
        name: '药庐铜钥',
        icon: '🗝️',
        desc: '藏在万剑厅供桌暗格里的铜钥，柄上刻着「药庐」二字，齿纹与药庐门锁相合。',
        image: 'assets/case-003/items/bronze-key.jpg'
      },
      {
        id: 'jade-fish',
        name: '玉鱼符',
        icon: '🐟',
        desc: '前院古井井底油布包中的玉鱼符，一对可分可合，既能嵌入听风塔门的鱼形凹槽，也能开启书阁暗匣。',
        image: 'assets/case-003/items/jade-fish.jpg'
      }
    ],

    doors: [
      {
        id: 'hall-door',
        name: '正厅门',
        at: 'gate',
        connects: { from: 'gate', to: 'hall' },
        steps: [
          {
            type: 'code',
            length: 4,
            code: '7395',
            hint: '门侧四象刻文：自东而南，自西而北，各取其一。',
            failText: '门轴机括一沉，数字不合，正厅门纹丝不动。',
            flag: 'open'
          }
        ],
        lockedText: '正厅门被四象数盘锁着，门侧刻着取数方位。'
      },
      {
        id: 'library-door',
        name: '藏书阁门',
        at: 'hall',
        connects: { from: 'hall', to: 'library' },
        steps: [
          {
            type: 'code',
            length: 4,
            code: '3975',
            hint: '门侧刻着四诀：起、承、转、合，依序取数。',
            failText: '数盘咔哒一声弹回原位，藏书阁门没有打开。',
            flag: 'open'
          }
        ],
        lockedText: '藏书阁门装有四诀数盘，须按剑谱四诀取数。'
      },
      {
        id: 'pharmacy-door',
        name: '药庐门',
        at: 'library',
        connects: { from: 'library', to: 'pharmacy' },
        steps: [
          {
            type: 'useItem',
            item: 'bronze-key',
            flag: 'key',
            text: '铜钥插入锁孔，门内机簧退去，门上的四轮数盘露了出来。',
            consume: true
          },
          {
            type: 'code',
            length: 4,
            code: '4319',
            hint: '门内刻着：依《医》《药》《针》《脉》卷次取数。',
            failText: '数盘转回原位，药庐门仍被机括扣住。',
            flag: 'open'
          }
        ],
        lockedText: '药庐门先要铜钥退去门闩，再拨四轮数盘。'
      },
      {
        id: 'tower-door',
        name: '听风塔门',
        at: 'pharmacy',
        connects: { from: 'pharmacy', to: 'tower' },
        steps: [
          {
            type: 'useItem',
            item: 'jade-fish',
            flag: 'fish',
            text: '玉鱼符嵌入塔门鱼形凹槽，门身轻震，数盘亮起。',
            consume: false
          },
          {
            type: 'code',
            length: 4,
            code: '3752',
            hint: '塔门药纹刻着：按君臣佐使取数。',
            failText: '塔门数盘发出一声闷响，重新锁死。',
            flag: 'open'
          }
        ],
        lockedText: '听风塔门嵌着鱼形凹槽，旁边另有一组四轮数盘。'
      }
    ],

    roomFlow: {
      mode: 'sequence',
      order: ['gate', 'hall', 'library', 'pharmacy', 'tower'],
      unlock: {
        hall: ['door:hall-door'],
        library: ['door:library-door'],
        pharmacy: ['door:pharmacy-door'],
        tower: ['door:tower-door']
      }
    },

    letters: [
      {
        id: 'letter-order',
        title: '密令：查听风庄',
        from: '北镇抚司',
        when: [],
        text: '燕寒山失踪三日，御赐绣春刀亦不在万剑厅剑匣中。速入听风庄，庄内四进院落以机括门相连，门侧皆留取数口诀。先查前院四象，开正厅门；每开一门，留意旧处是否浮现新的暗格。'
      },
      {
        id: 'letter-gate',
        title: '门后留笺：万剑厅',
        from: '门缝短笺',
        when: ['door:hall-door'],
        text: '正厅四壁剑幡依四诀排列，先寻剑谱残卷；供桌或设暗格，但机关扣未必在厅内。若厅中线索不足，先解藏书阁门，再回厅查看供桌。'
      },
      {
        id: 'letter-ledger',
        title: '账房留笺',
        from: '柳三娘',
        when: ['spot:hall-ledger'],
        text: '账上三笔参茸是我经手，银簪也典了。若见我留在药庐的购参字条，便知银两去处——庄主安危要紧，莫在账上耽搁。'
      },
      {
        id: 'letter-guard',
        title: '护院自述',
        from: '顾铁衣',
        when: ['spot:hall-guard-post'],
        text: '三夜前知秋持庄主条子调我守前院，酉时后不许近塔。我放心不下跟到西墙，后脑便挨了一下；醒来腰牌已失，恐被人拿去栽赃。'
      },
      {
        id: 'letter-library',
        title: '书阁借阅条',
        from: '听风庄旧仆',
        when: ['door:library-door'],
        text: '藏书阁藏医典药书：书架与长案分别记着卷次，借阅簿上或有人名线索。书阁深处另有一处暗匣，须玉鱼符方能开启；玉鱼符不在书阁，先记下此事。'
      },
      {
        id: 'letter-hall-key',
        title: '书架夹层短笺',
        from: '无名短笺',
        when: ['spot:library-shelf'],
        text: '书架触动机关，万剑厅供桌下的暗格应当已经现形。速回正厅取铜钥，方能退去药庐门闩；书阁长案上的针脉卷次也要一并查看。'
      },
      {
        id: 'letter-pharmacy',
        title: '药庐门签',
        from: '门侧药签',
        when: ['door:pharmacy-door'],
        text: '药庐药方与药柜分列君臣佐使。炉后地火渠闸可改道排水，庄中旧井或与暗渠相通——若前院古井水退，井底之物便可取了。'
      },
      {
        id: 'letter-medcase',
        title: '青鸾医案',
        from: '苏青鸾',
        when: ['spot:library-medcase'],
        text: '乌头减半入续命汤，只为止痛安神，绝非毒物；三娘典簪购参也是我托她办的。两位都是为救庄主，莫要错疑好人。'
      },
      {
        id: 'letter-well',
        title: '药庐急笺',
        from: '苏青鸾',
        when: ['flag:well-drained'],
        text: '地火渠已改道，前院古井水位正在退去。速回前院查看井底油布包，取玉鱼符；此符可开听风塔门，也能开启藏书阁暗匣，两处都不要遗漏。'
      },
      {
        id: 'letter-cache',
        title: '书阁暗匣提醒',
        from: '苏青鸾',
        when: ['item:jade-fish'],
        text: '玉鱼符到手后，可先回藏书阁开启暗匣，取回《偷天换日》真本；再去药庐以玉鱼符和君臣佐使数序开听风塔门。塔顶铭文会告诉你星盘四数如何取。'
      },
      {
        id: 'letter-tower',
        title: '塔前铭文抄录',
        from: '塔门石刻',
        when: ['door:tower-door'],
        text: '听风塔顶星盘须用四道门禁密码的末位数字，由内而外排列。先读塔顶铭碑确认规则，再拨星盘；星盘一开，塔顶暗门自现。'
      },
      {
        id: 'letter-tower-plan',
        title: '匠作旧录',
        from: '听风庄匠作',
        when: ['spot:tower-old-plan'],
        text: '塔顶暗室本为庄主静室，只能在外拨动星盘锁死，内无开门之钮。若星盘归位，暗室自启；若被人先锁，便只能从外解开。'
      },
      {
        id: 'letter-array',
        title: '星盘暗室',
        from: '塔顶机括',
        when: ['spot:tower-array'],
        text: '星盘已经归位，塔顶内侧的暗门显了出来。入暗室查看庄主下落；若庄主尚在，先救人，再核对书证与密信，回结案表作答。'
      },
      {
        id: 'letter-rescue',
        title: '庄主手书',
        from: '燕寒山',
        when: ['flag:master-rescued'],
        text: '庄主已脱困，绣春刀与《偷天换日》真本俱在。请核对全部证物，在结案表中写明真相、主使、动机与庄主存活之由，提交营救结果。'
      }
    ],

    locations: [
      {
        id: 'gate',
        name: '前院',
        subtitle: '青石照壁 · 四象数盘',
        image: 'assets/case-003/gate.jpg',
        desc: '听风庄前院铺着青石，四面各置一物：东侧灯笼、南侧古井、西侧兵器架、北侧屏门砖雕。正厅门紧闭，门侧嵌着一组四象数盘；古井里水位颇高，井绳湿漉漉地垂着。',
        exits: ['hall'],
        portals: [
          { id: 'gate-to-hall', name: '正厅门', to: 'hall', doorId: 'hall-door', x: 0.5, y: 0.15 }
        ],
        hotspots: [
          {
            id: 'gate-east-lantern',
            name: '东侧灯笼',
            x: 0.84,
            y: 0.52,
            role: 'inspector',
            evidence: 'E01',
            text: '东侧灯笼的纸罩内侧墨书一个「七」字，灯骨上刻着四象方位：东属木，数七。灯笼还亮着，灯油尚新。'
          },
          {
            id: 'gate-south-well',
            name: '南侧古井',
            x: 0.5,
            y: 0.8,
            role: null,
            evidence: 'E02',
            text: '井台青石上凿着一个「三」字，井沿绳痕斑驳。井水浑浊且水位很高，几乎漫到井口；井底似乎沉着油布包裹的东西，但水流湍急，无法探取。'
          },
          {
            id: 'gate-west-rack',
            name: '西侧兵器架',
            x: 0.16,
            y: 0.54,
            role: 'expert',
            evidence: 'E03',
            text: '兵器架横木背面刻着一个「九」字，架上刀枪皆已上油封存，唯独最上层空着一格，积灰轮廓像是一柄长刀。'
          },
          {
            id: 'gate-north-screen',
            name: '北侧屏门砖雕',
            x: 0.5,
            y: 0.34,
            role: 'reporter',
            evidence: 'E04',
            text: '屏门砖雕四角嵌着铜钉，北侧一枚铜钉排成「五」字。砖雕题着「四象守门」，落款是听风庄匠作。'
          },
          {
            id: 'gate-well-bundle',
            name: '井底油布包',
            x: 0.56,
            y: 0.86,
            role: null,
            requires: ['flag:well-drained'],
            item: 'jade-fish',
            evidence: 'E05',
            text: '药炉暗渠退水后，井底油布包露了出来。解开油布，里面是一对合拢的玉鱼符，通体温润；符下压着一行小字：「鱼合则门开，书阁暗匣亦候此符。」'
          },
          {
            id: 'gate-west-wall',
            name: '西墙断箭',
            x: 0.1,
            y: 0.26,
            role: null,
            evidence: 'E21',
            text: '西墙根泥地里斜插着半截断箭，箭杆缠着一小段护院腰牌的红绳；墙头青苔有滑落擦痕，像是有人在此搏斗或翻墙。断箭旁另有半枚鞋印，鞋底纹样并非庄内仆役所穿。'
          },
          {
            id: 'gate-drain-grate',
            name: '暗渠铁栅',
            x: 0.72,
            y: 0.82,
            role: null,
            requires: ['flag:well-drained'],
            evidence: 'E22',
            text: '井水退尽后，井壁侧面的暗渠铁栅露了出来。栅口卡着竹篮碎篾和麻绳头，栅内还沉着几片药渣与一层油纸；碎篾是新近折断的，显然有人长期经暗渠运送物件上塔。'
          }
        ]
      },
      {
        id: 'hall',
        name: '万剑厅',
        subtitle: '剑匣空悬 · 供桌暗格',
        image: 'assets/case-003/hall.jpg',
        desc: '正厅四壁悬满剑幡，题着「起、承、转、合」四字；中央供桌香烟已断，御赐绣春刀的剑匣敞开在侧，匣中空空。北面书房门后便是藏书阁，门侧嵌着四诀数盘。',
        exits: ['gate', 'library'],
        portals: [
          { id: 'hall-to-gate', name: '前院门', to: 'gate', doorId: 'hall-door', x: 0.12, y: 0.56 },
          { id: 'hall-to-library', name: '藏书阁门', to: 'library', doorId: 'library-door', x: 0.88, y: 0.46 }
        ],
        hotspots: [
          {
            id: 'hall-scroll',
            name: '剑谱残卷',
            x: 0.26,
            y: 0.36,
            role: 'reporter',
            evidence: 'E06',
            text: '供桌旁摊着一卷剑谱残页，四诀之下各有小字：起三式、承九式、转七式、合五式。页脚批注：「四诀之数，亦是书阁门数。」'
          },
          {
            id: 'hall-altar',
            name: '供桌',
            x: 0.5,
            y: 0.62,
            role: null,
            evidence: 'E07',
            text: '供桌中央积灰均匀，唯独桌沿下方有一道新擦痕。俯身看去，桌底嵌着一处暗格，格面没有锁孔，只刻着「书阁机扣」四字，暂时推不开。'
          },
          {
            id: 'hall-compartment',
            name: '供桌暗格',
            x: 0.58,
            y: 0.7,
            role: 'expert',
            requires: ['spot:library-shelf'],
            item: 'bronze-key',
            evidence: 'E08',
            text: '书架机关已触，供桌暗格的挡板自动滑开。格中放着一把柄刻「药庐」的铜钥，以及半张短笺：「知秋借典未还，吾入塔静思。药庐门钥留此，勿使旁人得之。」'
          },
          {
            id: 'hall-missing',
            name: '空剑匣',
            x: 0.78,
            y: 0.38,
            role: 'inspector',
            evidence: 'E09',
            text: '剑匣内衬有新鲜撬痕，搭扣却完好无损；匣底散落着半截药庐封蜡和一枚弟子腰牌铜钉。若真有人盗刀，不必多此一举撬开空匣。'
          },
          {
            id: 'hall-ledger',
            name: '侧案账册',
            x: 0.16,
            y: 0.76,
            role: null,
            evidence: 'E23',
            text: '侧案账册记着近月三笔「参茸」支出，共十五两，账实不符；册页间夹着一张当票：「柳氏银簪一支，当银五两。」账房柳三娘名字旁还按着朱印。'
          },
          {
            id: 'hall-guard-post',
            name: '值夜木牌',
            x: 0.7,
            y: 0.54,
            role: null,
            requires: ['spot:hall-missing'],
            evidence: 'E24',
            text: '挪开空剑匣底座，下面压着一块护院值夜木牌，背面有顾铁衣的刻痕：「三夜前，知秋持庄主条子调我守前院，酉时后不许近塔。我疑有诈，尾随至西墙，后脑被人重击……」字迹到此处歪斜中断。'
          }
        ]
      },
      {
        id: 'library',
        name: '藏书阁',
        subtitle: '医典药书 · 书阁暗匣',
        image: 'assets/case-003/library.jpg',
        desc: '藏书阁高架林立，药香与旧纸味混在一起。靠墙书架摆着《医》《药》二典，长案上摊着《针》《脉》两卷与研药铜臼；一架木梯通往上层，梯侧挂着借阅簿。西侧药庐门嵌着铜锁与数盘。',
        exits: ['hall', 'pharmacy'],
        portals: [
          { id: 'library-to-hall', name: '万剑厅门', to: 'hall', doorId: 'library-door', x: 0.12, y: 0.56 },
          { id: 'library-to-pharmacy', name: '药庐门', to: 'pharmacy', doorId: 'pharmacy-door', x: 0.88, y: 0.52 }
        ],
        hotspots: [
          {
            id: 'library-shelf',
            name: '药典书架',
            x: 0.25,
            y: 0.4,
            role: null,
            evidence: 'E10',
            text: '书架左册《医》共四卷，右册《药》共三卷。抽出《药》典时，书脊后机扣一响，夹层掉出短笺：「供桌暗格，铜钥藏焉；触动书阁书架，厅中暗格自现。」'
          },
          {
            id: 'library-medbooks',
            name: '医案长案',
            x: 0.5,
            y: 0.64,
            role: 'forensic',
            evidence: 'E11',
            text: '长案上摊着两部医书：《针》一卷、《脉》九卷。案角压着半页批注：「先医药，后针脉，四卷之数即药庐门数。」'
          },
          {
            id: 'library-ladder',
            name: '借阅簿',
            x: 0.8,
            y: 0.38,
            role: 'reporter',
            evidence: 'E12',
            text: '借阅簿记着：三日前叶知秋借走《偷天换日》抄本，未填归还日期；同页另有庄主亲笔：「抄本已归，真本另藏书阁密匣，非玉鱼符不开。」'
          },
          {
            id: 'library-cache',
            name: '书阁暗匣',
            x: 0.72,
            y: 0.7,
            role: null,
            requires: ['item:jade-fish'],
            evidence: 'E13',
            text: '玉鱼符合入匣侧鱼形槽，暗匣应声弹开。匣内放着完好的《偷天换日》真本，夹页绘着听风塔暗室与绣春刀封存图，并有庄主手迹：「真本未失，刀亦未失。」'
          },
          {
            id: 'library-burnt-scrap',
            name: '铜盆焚纸',
            x: 0.58,
            y: 0.28,
            role: null,
            evidence: 'E25',
            text: '长案铜盆里堆着未烧尽的纸角，残页上写着：「事成之后，真本归我，刀付东厂，听风庄产业尽归……」字迹清瘦，与借阅簿上叶知秋的题签颇有几分相似。'
          },
          {
            id: 'library-medcase',
            name: '青鸾医案',
            x: 0.38,
            y: 0.78,
            role: null,
            requires: ['spot:pharmacy-cabinet'],
            evidence: 'E26',
            text: '药庐取药签被翻动后，长案下层一只医案匣自行滑出。匣内是苏青鸾手抄的医案：「乌头减半入续命汤，可止痛安神，不可过量；老参须每日三更前煎好。」页边还记着「三娘典簪购参，此恩后报」。'
          }
        ]
      },
      {
        id: 'pharmacy',
        name: '药庐',
        subtitle: '百子药柜 · 地火渠闸',
        image: 'assets/case-003/pharmacy.jpg',
        desc: '药庐里药气浓重，百子药柜占满整面墙，案上压着药方，炉膛余火未熄。药柜与药方旁都有君臣佐使的记号；炉后一条地火暗渠通向墙外，尽头连通前院旧井。东侧听风塔门嵌着鱼形凹槽与四轮数盘。',
        exits: ['library', 'tower'],
        portals: [
          { id: 'pharmacy-to-library', name: '藏书阁门', to: 'library', doorId: 'pharmacy-door', x: 0.12, y: 0.56 },
          { id: 'pharmacy-to-tower', name: '听风塔门', to: 'tower', doorId: 'tower-door', x: 0.88, y: 0.5 }
        ],
        hotspots: [
          {
            id: 'pharmacy-prescription',
            name: '青鸾药方',
            x: 0.3,
            y: 0.42,
            role: 'forensic',
            evidence: 'E14',
            text: '案上药方写着：「君三、臣七、佐五、使二，按君臣佐使取数；此为听风塔门之数。」药方末尾署着苏青鸾的名字。'
          },
          {
            id: 'pharmacy-cabinet',
            name: '百子药柜',
            x: 0.58,
            y: 0.38,
            role: null,
            evidence: 'E15',
            text: '药柜第三层有一只抽屉半开，里面压着一叠取药签：「每夜三更，续命汤一份，送塔顶暗室。」最上面一张药渣尚温，墨迹未干。'
          },
          {
            id: 'pharmacy-furnace',
            name: '药炉地火',
            x: 0.76,
            y: 0.7,
            role: 'expert',
            flag: 'well-drained',
            evidence: 'E16',
            text: '药炉后方的地火渠闸已经锈住多年，闸柄上却留着新近转动的手印。扳动闸柄，炉火渐熄，暗渠改道把积水排向前院古井——井水正在退去。'
          },
          {
            id: 'pharmacy-herb-jars',
            name: '炉边药罐',
            x: 0.16,
            y: 0.72,
            role: null,
            evidence: 'E27',
            text: '炉边矮架上一只药罐没有盖严，里面是半包乌头粉，包纸写着「三更入汤，减半」；罐底沉着参片与几粒未研开的药材，闻来辛烈，却有安神止痛的旧方气味。'
          },
          {
            id: 'pharmacy-pawn-note',
            name: '购参字条',
            x: 0.45,
            y: 0.2,
            role: null,
            evidence: 'E28',
            text: '药柜底层压着一张购参字条：「老参三两，银五两，柳三娘典簪付讫。」旁贴苏青鸾便签：「三娘恩义，待庄主归来再还。」墨迹尚新。'
          }
        ]
      },
      {
        id: 'tower',
        name: '听风塔',
        subtitle: '塔顶星盘 · 暗室机括',
        image: 'assets/case-003/tower.jpg',
        desc: '听风塔顶风声猎猎，正中一座青铜星盘嵌在石台上，盘面刻着四道门形纹路与四枚可转数轮。塔壁立着一方铭碑，窗棂留着新鲜绳痕；星盘之后是一整面石壁，看不出门缝。',
        exits: ['pharmacy'],
        portals: [
          { id: 'tower-to-pharmacy', name: '药庐门', to: 'pharmacy', doorId: 'tower-door', x: 0.12, y: 0.72 }
        ],
        hotspots: [
          {
            id: 'tower-inscription',
            name: '塔顶铭碑',
            x: 0.5,
            y: 0.3,
            role: null,
            evidence: 'E17',
            text: '碑文刻着：「四门既开，取四钥之末，由内而外，合为一锁。星盘归位，暗室自启。」碑阴另有一行小字：「内者，塔门也；外者，前院也。」'
          },
          {
            id: 'tower-window',
            name: '塔窗绳痕',
            x: 0.8,
            y: 0.42,
            role: 'inspector',
            evidence: 'E20',
            text: '窗棂上有一道新近磨出的绳痕，窗台留着褐色药渍。往下望去，塔后暗渠与药庐地火渠相连，一只竹篮的轮廓还挂在檐下暗处。'
          },
          {
            id: 'tower-array',
            name: '青铜星盘',
            x: 0.5,
            y: 0.58,
            role: null,
            text: '星盘四枚数轮均可转动，盘心锁着一枚「听风」铜牌。石台刻着四道门形纹路，似乎要依次填入四道门禁的数序。',
            puzzle: {
              type: 'code',
              length: 4,
              code: '2955',
              hint: '四门既开，取四钥之末，由内而外，合为一锁。',
              reward: 'E18',
              failText: '星盘四轮空转一圈又弹回原处，石台发出闷响。'
            }
          },
          {
            id: 'tower-chamber',
            name: '塔顶暗室',
            x: 0.4,
            y: 0.72,
            role: null,
            requires: ['spot:tower-array'],
            flag: 'master-rescued',
            evidence: 'E19',
            text: '星盘归位后，石壁无声滑开。暗室里，燕寒山靠墙而坐，虽形容枯槁却气息尚存。他递出一页亲笔手书：「知秋困我于此，欲夺真本与绣春刀；青鸾每夜以药篮接济，吾尚存。」'
          },
          {
            id: 'tower-lamp-oil',
            name: '塔梯长明灯',
            x: 0.2,
            y: 0.58,
            role: null,
            evidence: 'E29',
            text: '塔梯转角的长明灯油盏新添过灯油，灯下散落几粒参片和半截竹篾；梯阶积灰上还有一串往返的窄脚印，像有人每夜提篮上楼，又原路退去。'
          },
          {
            id: 'tower-old-plan',
            name: '塔壁旧机括图',
            x: 0.28,
            y: 0.32,
            role: null,
            requires: ['spot:tower-inscription'],
            evidence: 'E30',
            text: '铭碑后的塔壁刻着初建暗室的机括图，旁注：「静室以星盘为键，外拨可锁，内无门钮；昔为庄主闭关养伤所设。」图中暗门与星盘石台相连，并非临时砌死的夹墙。'
          }
        ]
      }
    ],

    evidences: [
      {
        id: 'E01',
        type: '书证',
        name: '东灯七字',
        summary: '前院东侧灯笼上写着数字「七」，对应东方。',
        detail: '灯笼纸罩内侧墨书「七」，灯骨刻四象方位，东属木，数七。',
        tags: ['前院', '四象', '数字'],
        image: 'assets/case-003/evidence/E01.jpg',
        source: { kind: 'hotspot', location: 'gate', hotspot: 'gate-east-lantern' }
      },
      {
        id: 'E02',
        type: '书证',
        name: '南井三字',
        summary: '前院南侧古井井台凿着「三」，井水偏高。',
        detail: '井台青石刻「三」；井水浑浊且水位很高，井底似有油布包但无法探取。',
        tags: ['前院', '四象', '数字', '古井'],
        image: 'assets/case-003/evidence/E02.jpg',
        source: { kind: 'hotspot', location: 'gate', hotspot: 'gate-south-well' }
      },
      {
        id: 'E03',
        type: '书证',
        name: '西架九字',
        summary: '前院西侧兵器架背面刻着「九」，最上层空着一格。',
        detail: '兵器架横木背面刻「九」；架顶空位积灰轮廓像一柄长刀。',
        tags: ['前院', '四象', '数字', '兵器架'],
        image: 'assets/case-003/evidence/E03.jpg',
        source: { kind: 'hotspot', location: 'gate', hotspot: 'gate-west-rack' }
      },
      {
        id: 'E04',
        type: '书证',
        name: '北屏五字',
        summary: '前院北侧屏门砖雕铜钉排成「五」字，题「四象守门」。',
        detail: '屏门砖雕四角铜钉，北侧那枚排成「五」；砖雕落款听风庄匠作。',
        tags: ['前院', '四象', '数字', '屏门'],
        image: 'assets/case-003/evidence/E04.jpg',
        source: { kind: 'hotspot', location: 'gate', hotspot: 'gate-north-screen' }
      },
      {
        id: 'E05',
        type: '物证',
        name: '井底玉鱼符',
        summary: '前院古井退水后取得的玉鱼符，可开塔门与书阁暗匣。',
        detail: '油布包内一对合拢玉鱼符，符下小字：「鱼合则门开，书阁暗匣亦候此符。」',
        tags: ['玉鱼符', '前院', '钥匙'],
        image: 'assets/case-003/evidence/E05.jpg',
        source: { kind: 'hotspot', location: 'gate', hotspot: 'gate-well-bundle' }
      },
      {
        id: 'E06',
        type: '书证',
        name: '四诀剑谱',
        summary: '万剑厅剑谱残卷记载四诀式数：起三、承九、转七、合五。',
        detail: '剑谱残页批注：「四诀之数，亦是书阁门数。」',
        tags: ['万剑厅', '剑诀', '数字'],
        image: 'assets/case-003/evidence/E06.jpg',
        source: { kind: 'hotspot', location: 'hall', hotspot: 'hall-scroll' }
      },
      {
        id: 'E07',
        type: '现场',
        name: '供桌灰痕',
        summary: '万剑厅供桌下有暗格，格面刻「书阁机扣」，暂时推不开。',
        detail: '供桌桌沿有新擦痕，桌底暗格无锁孔，刻着「书阁机扣」四字。',
        tags: ['万剑厅', '供桌', '暗格'],
        image: 'assets/case-003/evidence/E07.jpg',
        source: { kind: 'hotspot', location: 'hall', hotspot: 'hall-altar' }
      },
      {
        id: 'E08',
        type: '物证',
        name: '药庐铜钥与短笺',
        summary: '万剑厅供桌暗格中的铜钥与庄主短笺。',
        detail: '铜钥柄刻「药庐」；短笺：「知秋借典未还，吾入塔静思。药庐门钥留此，勿使旁人得之。」',
        tags: ['万剑厅', '铜钥', '短笺'],
        image: 'assets/case-003/evidence/E08.jpg',
        source: { kind: 'hotspot', location: 'hall', hotspot: 'hall-compartment' }
      },
      {
        id: 'E09',
        type: '现场',
        name: '空剑匣',
        summary: '御赐绣春刀不在匣中，剑匣有撬痕但搭扣完好。',
        detail: '匣内衬有新鲜撬痕，搭扣无损；匣底有半截药庐封蜡与一枚弟子腰牌铜钉。',
        tags: ['万剑厅', '剑匣', '绣春刀'],
        image: 'assets/case-003/evidence/E09.jpg',
        source: { kind: 'hotspot', location: 'hall', hotspot: 'hall-missing' }
      },
      {
        id: 'E10',
        type: '书证',
        name: '药典卷次与夹层短笺',
        summary: '《医》四卷、《药》三卷；书架机扣可让厅中暗格现形。',
        detail: '书架左《医》四卷、右《药》三卷；夹层短笺：「供桌暗格，铜钥藏焉；触动书阁书架，厅中暗格自现。」',
        tags: ['藏书阁', '医典', '数字', '暗格'],
        image: 'assets/case-003/evidence/E10.jpg',
        source: { kind: 'hotspot', location: 'library', hotspot: 'library-shelf' }
      },
      {
        id: 'E11',
        type: '书证',
        name: '针脉卷次',
        summary: '《针》一卷、《脉》九卷；批注「先医药，后针脉」。',
        detail: '长案医书：《针》一卷、《脉》九卷；案角批注指出四卷之数即药庐门数。',
        tags: ['藏书阁', '医典', '数字'],
        image: 'assets/case-003/evidence/E11.jpg',
        source: { kind: 'hotspot', location: 'library', hotspot: 'library-medbooks' }
      },
      {
        id: 'E12',
        type: '书证',
        name: '借阅簿',
        summary: '叶知秋借走《偷天换日》抄本未还；庄主将真本藏入书阁密匣。',
        detail: '借阅簿：叶知秋三日前借抄本未填归还日期；庄主亲笔注「真本另藏书阁密匣，非玉鱼符不开」。',
        tags: ['藏书阁', '借阅', '叶知秋'],
        image: 'assets/case-003/evidence/E12.jpg',
        source: { kind: 'hotspot', location: 'library', hotspot: 'library-ladder' }
      },
      {
        id: 'E13',
        type: '书证',
        name: '《偷天换日》真本与藏刀图',
        summary: '书阁暗匣中的真本完好，夹页绘听风塔暗室与绣春刀封存图。',
        detail: '《偷天换日》真本完好无损；夹页有庄主手迹：「真本未失，刀亦未失。」',
        tags: ['藏书阁', '秘籍', '绣春刀', '真相'],
        image: 'assets/case-003/evidence/E13.jpg',
        source: { kind: 'hotspot', location: 'library', hotspot: 'library-cache' }
      },
      {
        id: 'E14',
        type: '书证',
        name: '青鸾药方',
        summary: '药方记君臣佐使数序：君三、臣七、佐五、使二。',
        detail: '药方注明按君臣佐使取数，为听风塔门之数；末尾署苏青鸾名。',
        tags: ['药庐', '药方', '数字'],
        image: 'assets/case-003/evidence/E14.jpg',
        source: { kind: 'hotspot', location: 'pharmacy', hotspot: 'pharmacy-prescription' }
      },
      {
        id: 'E15',
        type: '物证',
        name: '药柜取药签',
        summary: '取药签显示每夜三更送「续命汤」到塔顶暗室，药渣尚温。',
        detail: '药柜抽屉内一叠取药签：「每夜三更，续命汤一份，送塔顶暗室。」最上一张墨迹未干。',
        tags: ['药庐', '续命汤', '塔顶'],
        image: 'assets/case-003/evidence/E15.jpg',
        source: { kind: 'hotspot', location: 'pharmacy', hotspot: 'pharmacy-cabinet' }
      },
      {
        id: 'E16',
        type: '现场',
        name: '地火渠闸',
        summary: '药炉地火渠改道后，积水排向前院古井，井水退去。',
        detail: '地火渠闸柄有新近手印；扳动后炉火渐熄，暗渠积水排入前院古井。',
        tags: ['药庐', '暗渠', '古井'],
        image: 'assets/case-003/evidence/E16.jpg',
        source: { kind: 'hotspot', location: 'pharmacy', hotspot: 'pharmacy-furnace' }
      },
      {
        id: 'E17',
        type: '书证',
        name: '塔顶铭碑',
        summary: '铭碑写明星盘数序规则：取四钥之末，由内而外。',
        detail: '碑文：「四门既开，取四钥之末，由内而外，合为一锁。星盘归位，暗室自启。」碑阴注：「内者塔门，外者前院。」',
        tags: ['听风塔', '星盘', '规则'],
        image: 'assets/case-003/evidence/E17.jpg',
        source: { kind: 'hotspot', location: 'tower', hotspot: 'tower-inscription' }
      },
      {
        id: 'E18',
        type: '物证',
        name: '星盘机括匣',
        summary: '青铜星盘归位后弹开的机括匣，内藏「听风」铜牌。',
        detail: '星盘四轮归位后，盘心机括匣弹开，内有一枚「听风」铜牌与暗门销钥。',
        tags: ['听风塔', '星盘', '机括'],
        image: 'assets/case-003/evidence/E18.jpg',
        source: { kind: 'hotspot', location: 'tower', hotspot: 'tower-array' }
      },
      {
        id: 'E19',
        type: '书证',
        name: '燕寒山手书',
        summary: '庄主亲笔写明被叶知秋困于暗室，苏青鸾每夜送药。',
        detail: '手书：「知秋困我于此，欲夺真本与绣春刀；青鸾每夜以药篮接济，吾尚存。」',
        tags: ['听风塔', '庄主', '真相'],
        image: 'assets/case-003/evidence/E19.jpg',
        source: { kind: 'hotspot', location: 'tower', hotspot: 'tower-chamber' }
      },
      {
        id: 'E20',
        type: '现场',
        name: '塔窗绳痕与药渍',
        summary: '塔窗有新鲜绳痕与药渍，与药庐暗渠、檐下药篮对应。',
        detail: '窗棂留新绳痕，窗台有药渍；塔后暗渠通药庐地火渠，檐下暗处有竹篮轮廓。',
        tags: ['听风塔', '药篮', '暗渠'],
        image: 'assets/case-003/evidence/E20.jpg',
        source: { kind: 'hotspot', location: 'tower', hotspot: 'tower-window' }
      },
      {
        id: 'E21',
        type: '现场',
        name: '西墙断箭与鞋印',
        summary: '西墙根有缠护院红绳的断箭、滑落擦痕与外来鞋印，曾有人在此搏斗。',
        detail: '断箭箭杆缠着护院腰牌红绳，墙头青苔有滑落擦痕，旁有半枚非庄内仆役所穿鞋印。',
        tags: ['前院', '断箭', '护院'],
        image: 'assets/case-003/evidence/E21.jpg',
        source: { kind: 'hotspot', location: 'gate', hotspot: 'gate-west-wall' }
      },
      {
        id: 'E22',
        type: '现场',
        name: '暗渠铁栅碎篾',
        summary: '古井暗渠铁栅卡着竹篮碎篾、麻绳与药渣，有人长期经暗渠运物上塔。',
        detail: '栅口碎篾新近折断，栅内沉着药渣与油纸，与塔顶药篮、药庐暗渠相呼应。',
        tags: ['前院', '暗渠', '药篮'],
        image: 'assets/case-003/evidence/E22.jpg',
        source: { kind: 'hotspot', location: 'gate', hotspot: 'gate-drain-grate' }
      },
      {
        id: 'E23',
        type: '书证',
        name: '侧案账册与当票',
        summary: '账册记参茸支出十五两账实不符，夹着柳三娘典当银簪的当票。',
        detail: '近月三笔参茸支出共十五两，册页间夹当票：「柳氏银簪一支，当银五两。」旁按柳三娘朱印。',
        tags: ['万剑厅', '账册', '柳三娘'],
        image: 'assets/case-003/evidence/E23.jpg',
        source: { kind: 'hotspot', location: 'hall', hotspot: 'hall-ledger' }
      },
      {
        id: 'E24',
        type: '书证',
        name: '顾铁衣值夜木牌',
        summary: '木牌自述被叶知秋调离后尾随至西墙，后脑遭重击，似被夺牌嫁祸。',
        detail: '木牌背面刻：「三夜前，知秋持庄主条子调我守前院……我疑有诈，尾随至西墙，后脑被人重击……」字迹中断。',
        tags: ['万剑厅', '护院', '顾铁衣'],
        image: 'assets/case-003/evidence/E24.jpg',
        source: { kind: 'hotspot', location: 'hall', hotspot: 'hall-guard-post' }
      },
      {
        id: 'E25',
        type: '书证',
        name: '铜盆残纸',
        summary: '烧剩纸角写明「真本归我，刀付东厂」，字迹近似叶知秋题签。',
        detail: '残页：「事成之后，真本归我，刀付东厂，听风庄产业尽归……」字迹清瘦，与借阅簿题签相似。',
        tags: ['书阁', '残纸', '东厂'],
        image: 'assets/case-003/evidence/E25.jpg',
        source: { kind: 'hotspot', location: 'library', hotspot: 'library-burnt-scrap' }
      },
      {
        id: 'E26',
        type: '书证',
        name: '苏青鸾医案',
        summary: '医案记乌头减半入续命汤可止痛安神，并记柳三娘典簪购参。',
        detail: '「乌头减半入续命汤，可止痛安神，不可过量；老参须每日三更前煎好。」页边：「三娘典簪购参，此恩后报。」',
        tags: ['书阁', '医案', '续命汤'],
        image: 'assets/case-003/evidence/E26.jpg',
        source: { kind: 'hotspot', location: 'library', hotspot: 'library-medcase' }
      },
      {
        id: 'E27',
        type: '物证',
        name: '炉边乌头药罐',
        summary: '药罐内乌头粉标「三更入汤，减半」，混有参片，呈安神止痛旧方气味。',
        detail: '半包乌头粉包纸写「三更入汤，减半」，罐底有参片与未研开药材，气味辛烈。',
        tags: ['药庐', '乌头', '续命汤'],
        image: 'assets/case-003/evidence/E27.jpg',
        source: { kind: 'hotspot', location: 'pharmacy', hotspot: 'pharmacy-herb-jars' }
      },
      {
        id: 'E28',
        type: '书证',
        name: '购参字条与便签',
        summary: '购参字条记柳三娘典簪付银五两，苏青鸾便签称待庄主归来再还。',
        detail: '字条：「老参三两，银五两，柳三娘典簪付讫。」便签：「三娘恩义，待庄主归来再还。」',
        tags: ['药庐', '购参', '柳三娘'],
        image: 'assets/case-003/evidence/E28.jpg',
        source: { kind: 'hotspot', location: 'pharmacy', hotspot: 'pharmacy-pawn-note' }
      },
      {
        id: 'E29',
        type: '现场',
        name: '塔梯长明灯与参片',
        summary: '塔梯长明灯新添灯油，旁有参片、竹篾与往返窄脚印，像每夜提篮上楼。',
        detail: '灯盏新添油，灯下散落参片与半截竹篾；梯阶积灰上有一串往返的窄脚印。',
        tags: ['听风塔', '长明灯', '参片'],
        image: 'assets/case-003/evidence/E29.jpg',
        source: { kind: 'hotspot', location: 'tower', hotspot: 'tower-lamp-oil' }
      },
      {
        id: 'E30',
        type: '书证',
        name: '塔壁旧机括图',
        summary: '旧图记暗室以星盘为键、外拨可锁内无门钮，原为庄主闭关养伤所设。',
        detail: '铭碑后刻图旁注：「静室以星盘为键，外拨可锁，内无门钮；昔为庄主闭关养伤所设。」暗门与星盘石台相连。',
        tags: ['听风塔', '机括图', '暗室'],
        image: 'assets/case-003/evidence/E30.jpg',
        source: { kind: 'hotspot', location: 'tower', hotspot: 'tower-old-plan' }
      }
    ],

    inferences: [
      { id: 'inf-gate-ew', pair: ['E01', 'E03'], text: '东灯七、西架九，四象方位各藏一数。', tag: '四象' },
      { id: 'inf-gate-sn', pair: ['E02', 'E04'], text: '南井三、北屏五，与东西二数合成四象数序。', tag: '四象' },
      { id: 'inf-hall', pair: ['E06', 'E07'], text: '四诀剑谱载起三、承九、转七、合五；供桌暗格痕迹指向书阁机扣。', tag: '剑诀' },
      { id: 'inf-key', pair: ['E10', 'E07'], text: '《医》《药》卷次与供桌暗格短笺相合，铜钥藏在万剑厅供桌下。', tag: '机关' },
      { id: 'inf-med', pair: ['E10', 'E11'], text: '医四、药三、针一、脉九，药庐门数列出自四部医典卷次。', tag: '医典' },
      { id: 'inf-pharm', pair: ['E14', 'E15'], text: '药方君臣佐使为三、七、五、二；取药签显示续命汤被送往塔顶暗室。', tag: '药方' },
      { id: 'inf-drain', pair: ['E16', 'E05'], text: '药炉地火渠改道排入前院古井，退水后井底露出玉鱼符。', tag: '暗渠' },
      { id: 'inf-truebook', pair: ['E12', 'E13'], text: '借阅簿与暗匣真本相证：叶知秋借走抄本，真本一直由庄主收藏。', tag: '秘籍' },
      { id: 'inf-fish', pair: ['E05', 'E13'], text: '玉鱼符既能开书阁暗匣，也能契合听风塔门鱼形凹槽。', tag: '钥匙' },
      { id: 'inf-alive', pair: ['E15', 'E19'], text: '续命汤药签与燕寒山亲笔手书互证：庄主尚在塔顶暗室，有人暗中送药。', tag: '真相' },
      { id: 'inf-fake', pair: ['E09', 'E13'], text: '空剑匣撬痕与完好真本说明绣春刀并非失窃，而是庄主自行封存。', tag: '剑匣' },
      { id: 'inf-rule', pair: ['E17', 'E18'], text: '塔顶铭碑载四钥之末由内而外，星盘归位后机括匣弹开。', tag: '星盘' },
      { id: 'inf-guard', pair: ['E21', 'E24'], text: '西墙断箭红绳与顾铁衣木牌相证：他曾在西墙遭袭，木牌被夺，并非监守自盗。', tag: '护院' },
      { id: 'inf-account', pair: ['E23', 'E28'], text: '账册短款与购参字条、当票相合：柳三娘典簪购参是为给庄主配续命汤。', tag: '账册' },
      { id: 'inf-sedative', pair: ['E27', 'E26'], text: '药罐乌头粉与医案互证：汤中乌头已减半，意在止痛安神，并非下毒。', tag: '药方' },
      { id: 'inf-scrap', pair: ['E25', 'E12'], text: '铜盆残纸与借阅簿相合：叶知秋借抄本、烧残页，早有夺书献刀之谋。', tag: '秘籍' },
      { id: 'inf-basket', pair: ['E22', 'E29'], text: '暗渠碎篾与塔梯灯下竹篾、参片相证：有人每夜经暗渠提篮上塔送药。', tag: '药篮' },
      { id: 'inf-plan', pair: ['E30', 'E19'], text: '塔壁旧机括图与庄主手书相合：暗室本为闭关静室，可自外锁闭，庄主确被困于其中。', tag: '暗室' }
    ],

    solution: {
      keyEvidence: ['E13', 'E15', 'E19'],
      requireFlags: ['master-rescued'],
      requireFlagsText: '请先解开听风塔青铜星盘，进入暗室救出庄主',
      truthSummary: '听风庄大弟子叶知秋欲盗《偷天换日》真本与御赐绣春刀，被庄主燕寒山察觉。庄主将真本与绣春刀封存，独入听风塔查机关；叶知秋尾随入塔，趁其查看星盘时封死塔顶暗室，并取走抄本、撬空剑匣，制造庄主携宝潜逃的假象。药庐医女苏青鸾发现庄主未归，循暗渠上塔，每夜以竹篮经窗棂送入续命汤，暗中维持庄主性命。四道门禁分别以四象、剑诀、医典、药方设数，塔顶星盘则取四门密码末位由内而外排列；解开星盘救出庄主后，以真本、取药签与庄主手书即可还原真相。',
      questions: [
        {
          id: 'truth',
          title: '听风庄庄主失踪一案的真相是？',
          type: 'single',
          options: [
            { key: 'tower', label: '庄主被叶知秋困在听风塔暗室，苏青鸾暗中送药续命' },
            { key: 'flee', label: '庄主携绣春刀与《偷天换日》真本畏罪潜逃' },
            { key: 'furnace', label: '庄主在药庐试药走火入魔，自行封入塔中' },
            { key: 'liu', label: '柳三娘为夺庄主之位，将庄主软禁在药庐' }
          ],
          answer: 'tower'
        },
        {
          id: 'who',
          title: '是谁将庄主困于听风塔？',
          type: 'single',
          options: [
            { key: 'ye', label: '叶知秋（大弟子）' },
            { key: 'liu', label: '柳三娘（账房）' },
            { key: 'gu', label: '顾铁衣（护院）' },
            { key: 'su', label: '苏青鸾（药庐医女）' }
          ],
          answer: 'ye'
        },
        {
          id: 'motive',
          title: '叶知秋对庄主下手的动机是什么？',
          type: 'single',
          options: [
            { key: 'steal', label: '欲盗《偷天换日》真本与御赐绣春刀，被庄主察觉后先下手' },
            { key: 'revenge', label: '为父报仇，向庄主索命' },
            { key: 'position', label: '逼迫庄主交出庄主之位' },
            { key: 'silence', label: '掩盖私卖庄中田产' }
          ],
          answer: 'steal'
        },
        {
          id: 'supply',
          title: '庄主被困多日仍能存活，依靠的是什么？',
          type: 'single',
          options: [
            { key: 'medicine', label: '苏青鸾借药庐暗渠与窗棂药篮暗中送续命汤' },
            { key: 'well', label: '庄主靠前院古井井水维生' },
            { key: 'cache', label: '暗室中原本就储有干粮' },
            { key: 'escape', label: '庄主早已逃出塔外，手书是伪造的' }
          ],
          answer: 'medicine'
        },
        {
          id: 'codesSource',
          title: '四道门禁与塔顶星盘的数序依据，依次对应哪一组？',
          type: 'single',
          options: [
            { key: 'a', label: '四象方位、剑谱四诀、医典卷次、药方君臣佐使' },
            { key: 'b', label: '十二时辰、八卦、五行、天干' },
            { key: 'c', label: '庄中辈分、剑招、穴位、药材价格' },
            { key: 'd', label: '随意设定，只需在场景中寻找数字' }
          ],
          answer: 'a'
        },
        {
          id: 'keyEvidence',
          title: '哪些证物直接指向庄主尚在人世且被囚于塔中？（多选）',
          type: 'multi',
          options: [
            { key: 'E13', label: '《偷天换日》真本与藏刀图' },
            { key: 'E15', label: '药柜取药签：续命汤送塔顶暗室' },
            { key: 'E19', label: '燕寒山手书' },
            { key: 'E05', label: '井底玉鱼符' },
            { key: 'E02', label: '前院南井「三」字' },
            { key: 'E07', label: '万剑厅供桌灰痕' }
          ],
          answer: ['E13', 'E15', 'E19']
        }
      ]
    },

    timeline: [
      { time: '三日前 · 申时', text: '叶知秋在藏书阁借走《偷天换日》抄本，借阅簿上未填归还日期。' },
      { time: '三日前 · 酉时', text: '燕寒山察觉抄本被调包，将真本与绣春刀封入书阁暗匣，独入听风塔查看星盘机关。' },
      { time: '三日前 · 戌时', text: '叶知秋尾随入塔，趁庄主查看星盘时封死塔顶暗室，取走抄本并撬空万剑厅剑匣。' },
      { time: '三日前 · 亥时', text: '苏青鸾发现庄主未归，循药庐暗渠上塔，听见暗室敲击声，却不敢惊动叶知秋。' },
      { time: '两日前起', text: '苏青鸾每夜三更以竹篮经塔窗送入续命汤，并在药柜留下取药签。' },
      { time: '今日 · 清晨', text: '北镇抚司密令送达，锦衣卫抵达听风庄；前院四门紧闭，古井水位因暗渠未改道而居高不下。' }
    ],

    scoring: {
      questionScore: 60,
      timeScore: 20,
      evidenceScore: 20,
      gradeBands: [
        { grade: 'S', min: 90 },
        { grade: 'A', min: 75 },
        { grade: 'B', min: 60 },
        { grade: 'C', min: 0 }
      ]
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
