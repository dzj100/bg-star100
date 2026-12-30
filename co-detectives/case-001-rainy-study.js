(function (root) {
  'use strict';

  const CASES = root.CD_CASES = root.CD_CASES || {};

  CASES['rainy-study'] = {
    schemaVersion: 1,
    id: 'rainy-study',
    title: '雨夜书房',
    subtitle: '梧桐山庄密室案',
    difficulty: '入门',
    players: { min: 1, max: 4 },
    durationMin: { min: 30, max: 60 },
    era: '民国二十三年·深秋',
    cover: 'assets/case-001/cover.jpg',
    bgm: 'assets/case-001/Rain in the Old Study.m4a',
    intro: '民国二十三年深秋，暴雨夜。梧桐山庄庄主沈万卿被发现死于二楼书房——门从内侧反锁，窗户内插，是一间密室。暴雨冲断了进山木桥，巡捕天亮前赶不到。你们是恰在山庄做客的调查组：警探、法医、鉴证、走访，必须在今夜查明真相。',

    victim: {
      id: 'shen',
      name: '沈万卿',
      age: 55,
      role: '梧桐山庄庄主、藏书家兼古玩商人',
      portrait: 'assets/case-001/portraits/shen.jpg',
      summary: '晚饭后独自进入书房核对账目，22:30 被发现死于反锁的书房内。'
    },

    roles: [
      {
        id: 'inspector',
        name: '警探',
        icon: '🔍',
        color: '#3b82f6',
        tagline: '现场勘查 · 门锁足迹',
        briefing: '书房门窗在撞门前保持原状，山庄只有一把书房钥匙。你负责门锁、窗户、足迹等现场检查；带【警探】标记的检查点只有你能完成。单人游玩时所有身份归你一人。',
        privateNotes: [
          { text: '书房门是老式铜锁，只能从内侧反锁；钥匙平时插在门内锁孔。', unlock: 'E03' },
          { text: '山庄只有一把书房钥匙，门外没有备用钥匙。', unlock: 'E03' },
          { text: '暴雨冲断木桥，电话线中断，案发后无人离开山庄。', unlock: ['spot:parlor-phone', 'ask:zhou-night'] }
        ]
      },
      {
        id: 'forensic',
        name: '法医',
        icon: '🩺',
        color: '#10b981',
        tagline: '尸检 · 死亡时间',
        briefing: '你负责检验遗体与伤痕；带【法医】标记的检查点只有你能完成。记住一条常识：环境温度越高，尸体冷却越慢，按常规推算的死亡时间就会越晚。',
        privateNotes: [
          { text: '尸冷速度受环境温度影响很大：室温每偏高约 5℃，推断的死亡时间可能延后约 1 小时。', unlock: 'E07' },
          { text: '已验明死者沈万卿血型为 O 型。', unlock: 'E01' },
          { text: '死者后脑有钝器伤，血迹集中在书桌与房门之间。', unlock: ['E01', 'E03'] }
        ]
      },
      {
        id: 'expert',
        name: '鉴证',
        icon: '🧪',
        color: '#a855f7',
        tagline: '指纹 · 血迹 · 痕迹检验',
        briefing: '你负责指纹、血迹血型、灰烬与纤维等检验；带【鉴证】标记的检查点只有你能完成。书桌、壁炉以及顾怀之客房里的可疑物品都可以采样送检。',
        privateNotes: [
          { text: '沈家旧档里留有过顾怀之的指纹登记：他常替沈家经手文书。', unlock: 'E06' }
        ]
      },
      {
        id: 'reporter',
        name: '走访',
        icon: '📝',
        color: '#f59e0b',
        tagline: '盘问 · 关系网',
        briefing: '你负责询问山庄里的每个人。普通问题谁都能问，但只有你能问出带【走访】标记的私密话题。',
        privateNotes: [
          { text: '晚饭时沈伯远因遗产与赌债和沈万卿争吵，林素秋提出离婚被拒。', unlock: ['ask:bo-argue', 'ask:qiu-argument'] },
          { text: '顾怀之与沈万卿合伙经营钱庄生意十年，近日因账目争执不断。', unlock: 'E08' },
          { text: '苏曼卿是沈家世交，受邀来山庄为沈万卿画肖像。', unlock: 'ask:su-relation' }
        ]
      }
    ],

    clock: {
      budget: 120,
      costs: { search: 3, question: 2, move: 3, wrongCode: 2 },
      bands: [
        { grade: 'S', max: 85 },
        { grade: 'A', max: 100 },
        { grade: 'B', max: 120 },
        { grade: 'C', max: 9999 }
      ]
    },

    roomFlow: {
      mode: 'sequence',
      order: ['study', 'corridor', 'parlor', 'guestroom', 'courtyard'],
      unlock: {
        corridor: ['E01', 'E03'],
        parlor: ['spot:corridor-photo', 'spot:corridor-rack', 'spot:corridor-carpet'],
        guestroom: ['E13', 'spot:parlor-clock'],
        courtyard: ['E09', 'E10']
      }
    },

    locations: [
      {
        id: 'study',
        name: '书房',
        subtitle: '二楼东侧 · 案发现场',
        image: 'assets/case-001/study.jpg',
        desc: '门窗紧闭的书房，空气里还残留着炭火余温。沈万卿倒在书桌与房门之间，台灯亮着，桌上摊着几本账册。',
        hotspots: [
          {
            id: 'study-body',
            name: '遗体',
            x: 0.32,
            y: 0.73,
            role: 'forensic',
            evidence: 'E01',
            text: '法医俯身检查遗体：后脑有钝器伤，伤口只有一处，但出血不多——伤者不会立刻死亡，会逐渐昏迷并在数十分钟内身亡。'
          },
          {
            id: 'study-hand',
            name: '死者右手',
            x: 0.45,
            y: 0.62,
            role: 'forensic',
            evidence: 'E02',
            text: '死者右手死死攥着半张撕破的纸。展开一看，是从一本西式账册上撕下来的，上面写着“顾怀之支取大洋捌仟圆”，末尾还有半个朱红印章。'
          },
          {
            id: 'study-door',
            name: '房门与地毯',
            x: 0.10,
            y: 0.58,
            role: 'inspector',
            evidence: 'E03',
            text: '门从内侧反锁，唯一一把钥匙掉在门边，钥匙环上沾着血；门内锁钮上有血指印。地毯上一道擦蹭血迹从书桌旁一路延伸到门口——伤者曾自己爬向房门。门底挡风毛毡条贴地很紧，钥匙不可能从门缝塞回。'
          },
          {
            id: 'study-window',
            name: '窗户',
            x: 0.64,
            y: 0.24,
            role: 'inspector',
            evidence: 'E04',
            text: '窗栓从内侧插死，窗台积灰没有翻动痕迹。窗外雨中的花圃泥地平整，没有任何脚印或攀爬压痕——没人从窗户进出。'
          },
          {
            id: 'study-watch',
            name: '摔碎的怀表',
            x: 0.18,
            y: 0.84,
            role: 'inspector',
            evidence: 'E05',
            text: '遗体旁滚落一只怀表，表壳有撞击凹痕，表镜碎裂，指针停在 8:15——也就是 20:15。像是遭袭倒地时撞停的。'
          },
          {
            id: 'study-desk',
            name: '书桌上的镇纸',
            x: 0.56,
            y: 0.44,
            role: 'expert',
            evidence: 'E06',
            text: '青铜镇纸表面有粗糙擦拭的布痕，棱角蹭着暗红血渍；底部“万卿珍藏”刻纹凹槽里还残留血迹。背面未擦净处提取到一枚右手拇指指纹，与旧档里顾怀之的指纹相符。'
          },
          {
            id: 'study-fire',
            name: '壁炉',
            x: 0.92,
            y: 0.44,
            role: 'expert',
            evidence: 'E07',
            text: '炉膛里炭灰尚有余温，灰层显示烧了约两个小时，最后添炭在七点前后，约九点后渐熄。门窗紧闭，室内温度竟有 26℃——这么热，尸体冷却会慢很多。'
          },
          {
            id: 'study-drawer',
            name: '书桌抽屉',
            x: 0.68,
            y: 0.60,
            role: null,
            text: '书桌抽屉锁着一把三位数字密码锁，锁面上贴着一张便签：“密码＝怀表停下的时刻（时、分）”。',
            puzzle: {
              type: 'code',
              length: 3,
              code: '815',
              hint: '密码＝怀表停下的时刻（时、分）。',
              reward: 'E08',
              failText: '锁没有打开。便签上写着：密码＝怀表停下的时刻（时、分）。'
            }
          },
          {
            id: 'study-books',
            name: '书架',
            x: 0.33,
            y: 0.29,
            role: null,
            text: '书架上摆满线装书和几本洋装书，落着薄灰，看起来很久没人翻动过。书桌旁的废纸篓里只有几张算错的草稿。'
          }
        ]
      },
      {
        id: 'corridor',
        name: '二楼走廊',
        subtitle: '连接书房、客房与楼梯',
        image: 'assets/case-001/corridor.jpg',
        desc: '连接书房、客房与楼梯的走廊，窗外雨声很密。墙上挂着沈家早年的合影，空气里有一股潮气。',
        hotspots: [
          {
            id: 'corridor-photo',
            name: '墙上合影',
            x: 0.62,
            y: 0.35,
            role: null,
            text: '沈家早年全家福，照片里站在沈万卿身旁的少年眉眼像极了沈伯远。相框玻璃上有一枚被取下又挂回的手印。'
          },
          {
            id: 'corridor-rack',
            name: '雨伞架',
            x: 0.15,
            y: 0.63,
            role: null,
            text: '几把黑伞都还在滴水，只有一把长柄伞是干的，伞柄上刻着一个“顾”字。看来顾怀之今晚没出过门。'
          },
          {
            id: 'corridor-carpet',
            name: '走廊地毯',
            x: 0.55,
            y: 0.78,
            role: null,
            text: '走廊地毯干净，没有拖拽痕或血迹。书房门口的一小块地毯边角被门下挡风毛毡压得严严实实。'
          }
        ]
      },
      {
        id: 'parlor',
        name: '客厅',
        subtitle: '二楼西侧 · 牌局所在',
        image: 'assets/case-001/parlor.jpg',
        desc: '大客厅壁炉还燃着，牌桌上散着没收拾完的纸牌和茶具。晚饭后大家大多聚在这里。',
        hotspots: [
          {
            id: 'parlor-cardtable',
            name: '牌桌',
            x: 0.48,
            y: 0.60,
            role: null,
            evidence: 'E13',
            text: '牌桌边压着一张记分纸：四圈牌局里，20:30 以前是周福替顾怀之的位置，20:30 起顾怀之的名字连续出现，一直到 22:30 众人上二楼。'
          },
          {
            id: 'parlor-phone',
            name: '电话',
            x: 0.80,
            y: 0.42,
            role: null,
            text: '电话线被风雨扯断了一段，山庄彻底和外界失去联系。'
          },
          {
            id: 'parlor-clock',
            name: '座钟',
            x: 0.25,
            y: 0.30,
            role: null,
            text: '座钟走时很准，每到整点会敲钟。众人都说九点整的钟声听得清清楚楚——那时书房方向还透着灯光。'
          }
        ]
      },
      {
        id: 'guestroom',
        name: '顾怀之的客房',
        subtitle: '二楼西侧尽头',
        image: 'assets/case-001/guestroom.jpg',
        desc: '二楼西侧尽头的客房，窗外雨声很大。公文包靠在书桌旁，铜盆里的水还没倒掉。',
        hotspots: [
          {
            id: 'guest-bag',
            name: '公文包',
            x: 0.38,
            y: 0.62,
            role: 'inspector',
            evidence: 'E09',
            text: '公文包夹层里有一本“怀记”往来账册，最后一页被撕去大半；剩下的靠近装订线的残根，和死者手里那半张残片的撕口严丝合缝。'
          },
          {
            id: 'guest-basin',
            name: '铜盆',
            x: 0.72,
            y: 0.72,
            role: 'expert',
            evidence: 'E10',
            text: '铜盆里泡着一方手帕，水微微发红。手帕一角有暗红渍，试剂检验为人血，血型 O 型——和死者血型一致。'
          },
          {
            id: 'guest-coat',
            name: '衣架上的外套',
            x: 0.20,
            y: 0.42,
            role: 'expert',
            evidence: 'E11',
            text: '男式外套右袖口有冲洗揉搓的痕迹，还没干透。袖口里衬缝线处夹着几根暗红色短纤维，与书房书桌旁地毯的纤维一致。'
          },
          {
            id: 'guest-letter',
            name: '书桌信件',
            x: 0.58,
            y: 0.48,
            role: null,
            evidence: 'E12',
            text: '一封三天前从上海寄来的信：“……限月底前填平八千圆，否则休怪我不念旧情。”收信人是顾怀之。'
          },
          {
            id: 'guest-bed',
            name: '床铺',
            x: 0.45,
            y: 0.25,
            role: null,
            text: '床铺平整，被褥一丝没动，台灯罩也是凉的——顾怀之说晚饭后在房里算账，可这房间看不出有人久坐的痕迹。'
          }
        ]
      },
      {
        id: 'courtyard',
        name: '庭院与后廊',
        subtitle: '山庄后院 · 雨夜泥地',
        image: 'assets/case-001/courtyard.jpg',
        desc: '雨幕下的后院，泥地湿软。柴房在院角，书房窗户就在二楼东侧上方，窗下是一片花圃泥地。',
        hotspots: [
          {
            id: 'yard-shed',
            name: '柴房',
            x: 0.22,
            y: 0.55,
            role: null,
            evidence: 'E14',
            text: '柴堆后面藏着一卷未装裱的山水古画，卷轴里塞着一张当票和赌债欠条，落款是“沈伯远”。'
          },
          {
            id: 'yard-path',
            name: '后廊泥地',
            x: 0.58,
            y: 0.72,
            role: null,
            text: '泥地上的脚印只有后门到柴房之间的一来一回，鞋底带着修补过的铁钉；没有任何脚印通向书房窗下。'
          },
          {
            id: 'yard-window',
            name: '书房窗下泥地',
            x: 0.78,
            y: 0.30,
            role: null,
            text: '雨水把窗下花圃的泥地冲刷得很平整，没有脚印，也没有踩踏压痕。'
          }
        ]
      }
    ],

    suspects: [
      {
        id: 'gu',
        name: '顾怀之',
        age: 42,
        role: '沈万卿的生意合伙人',
        portrait: 'assets/case-001/portraits/gu.jpg',
        summary: '与沈万卿合伙经营钱庄生意十年，近日因账目争执不断。',
        alibi: '晚饭后一直在房里算账，20:30 下楼到客厅打牌，之后没再离开。',
        unlock: ['visited:corridor']
      },
      {
        id: 'bo',
        name: '沈伯远',
        age: 28,
        role: '沈万卿的侄子',
        portrait: 'assets/case-001/portraits/bo.jpg',
        summary: '在沈家书局帮忙，在外欠有赌债，晚饭时刚为遗产与沈万卿争吵过。',
        alibi: '晚饭后回房写信，没出过房门，也没上过二楼。',
        unlock: ['visited:courtyard']
      },
      {
        id: 'qiu',
        name: '林素秋',
        age: 29,
        role: '沈万卿的续弦妻子',
        portrait: 'assets/case-001/portraits/qiu.jpg',
        summary: '与沈万卿关系冷淡，晚饭时提出离婚被拒。',
        alibi: '在自己房里看书，没上过二楼。',
        unlock: ['visited:parlor']
      },
      {
        id: 'su',
        name: '苏曼卿',
        age: 26,
        role: '女画家 · 沈家世交',
        portrait: 'assets/case-001/portraits/su.jpg',
        summary: '受邀来山庄为沈万卿画肖像，晚饭后一直和众人在客厅打牌。',
        alibi: '八点半前在房里整理画具，之后一直和太太他们在客厅打牌。',
        unlock: ['visited:parlor']
      },
      {
        id: 'zhou',
        name: '周福',
        age: 58,
        role: '沈家老管家',
        portrait: 'assets/case-001/portraits/zhou.jpg',
        summary: '在沈家做了三十年管家，22:30 送茶时发现书房反锁，叫众人撞门。',
        alibi: '一直在楼下张罗，直到 22:30 送茶上楼发现异常。'
      }
    ],

    interrogations: [
      {
        id: 'zhou-night',
        suspect: 'zhou',
        role: null,
        requires: [],
        prompt: '发现遗体时是什么情况？',
        response: '十点半我端了热茶去书房，敲门没人应，门推不开——老爷平时从不反锁门。我喊了少爷和太太，大家一起把门撞开，就看到老爷倒在门边，满地是血……电话线早被风雨扯断了，桥也断了，巡捕根本进不来。',
        reveals: null
      },
      {
        id: 'zhou-fire',
        suspect: 'zhou',
        role: null,
        requires: ['E07'],
        prompt: '书房的壁炉昨晚是什么时候点的？',
        response: '七点前我添了满满一盆炭，封好炉门，按经验能烧到九点多没问题。九点前后我在楼下还看见书房灯亮着，以为老爷在看书。',
        reveals: 'T03'
      },
      {
        id: 'zhou-see',
        suspect: 'zhou',
        role: 'reporter',
        requires: ['E02'],
        prompt: '（走访）晚饭后你看见顾先生上楼了吗？',
        response: '看见了。刚过八点，我收拾完餐厅上楼送茶壶，正好看见顾先生一个人上二楼，脚步很快，往书房那边去了。我喊了一声“顾先生”，他没应，脸色不大好看。',
        reveals: 'T01'
      },
      {
        id: 'zhou-yard',
        suspect: 'zhou',
        role: null,
        requires: [],
        prompt: '今晚还有谁行踪反常？',
        response: '伯远少爷八点半左右鬼鬼祟祟去了后院，回来时鞋上全是泥。别的……九点前后我看见书房灯还亮着，还以为老爷在看书。',
        reveals: null
      },
      {
        id: 'gu-alibi',
        suspect: 'gu',
        role: null,
        requires: [],
        prompt: '昨晚八点到九点你在哪里？',
        response: '晚饭后我一直在房里算账，八点半下楼到客厅和太太、苏小姐打牌，之后就没离开过客厅。',
        reveals: null
      },
      {
        id: 'gu-paper',
        suspect: 'gu',
        role: null,
        requires: ['E02'],
        prompt: '死者手里攥着半张账页，上面写着你的名字和八千大洋。',
        response: '这……这是从账册上撕下来的？不可能！我的账册一直放在房里……我是说，账目往来有八千大洋的记录很正常，沈万卿要撤股，翻旧账有什么奇怪！',
        reveals: null
      },
      {
        id: 'gu-print',
        suspect: 'gu',
        role: null,
        requires: ['E06'],
        prompt: '青铜镇纸上留着你右手拇指的指纹。',
        response: '镇纸？下午我进书房时拿它压过账纸，留下指纹有什么奇怪！……等等，那是下午的事。',
        reveals: null
      },
      {
        id: 'gu-hanky',
        suspect: 'gu',
        role: null,
        requires: ['E10'],
        prompt: '你铜盆里泡着的手帕沾有 O 型人血。',
        response: '我昨晚流了鼻血，随手擦了擦，泡在盆里忘了洗——这也有罪？',
        reveals: null
      },
      {
        id: 'gu-admit',
        suspect: 'gu',
        role: null,
        requires: ['T01'],
        prompt: '周福说八点零五分看见你上二楼去了书房，你怎么说？',
        response: '……好吧，我是上去找他理论账目的事，就吵了几句，八点一刻我就出来了。我出来的时候他还坐在椅子上喘气，活得好好的！后面的事我什么都不知道。',
        reveals: 'T05'
      },
      {
        id: 'gu-corridor',
        suspect: 'gu',
        role: null,
        requires: ['T02'],
        prompt: '苏曼卿说八点二十看见你从书房方向匆匆下楼，袖口是湿的。',
        response: '苏小姐多半是看错了……我当时是下楼去客厅，袖口是下楼前洗手沾的水。',
        reveals: null
      },
      {
        id: 'bo-alibi',
        suspect: 'bo',
        role: null,
        requires: [],
        prompt: '昨晚你在做什么？',
        response: '吃完饭我就回房写信了，没出过门，也没上过二楼。',
        reveals: null
      },
      {
        id: 'bo-argue',
        suspect: 'bo',
        role: null,
        requires: [],
        prompt: '晚饭时你和叔叔吵了什么？',
        response: '……为了遗产和我在外面的债。他骂我不成器，说要把留给我的那份捐出去。可那是气话！我怎么会杀他？',
        reveals: null
      },
      {
        id: 'bo-painting',
        suspect: 'bo',
        role: null,
        requires: ['E14'],
        prompt: '柴房里藏着一幅古画，卷轴里有你的当票和赌债欠条。',
        response: '那画是我拿的……我欠了赌债，想拿去当了。八点半我去柴房把画藏进柴堆，八点五十左右就回房了，一步都没上过二楼。至于晚饭时和叔叔吵架……是我不对，可我真没杀他。',
        reveals: 'T06'
      },
      {
        id: 'qiu-alibi',
        suspect: 'qiu',
        role: null,
        requires: [],
        prompt: '昨晚你在哪里？',
        response: '在自己房里看书，没上过二楼。',
        reveals: null
      },
      {
        id: 'qiu-argument',
        suspect: 'qiu',
        role: null,
        requires: [],
        prompt: '晚饭时你与沈先生谈了什么？',
        response: '我提了离婚，他不同意，也不同意给我钱。我是说了“你会后悔的”，那只是气话……',
        reveals: null
      },
      {
        id: 'qiu-knock',
        suspect: 'qiu',
        role: null,
        requires: ['E03'],
        prompt: '房门是死者自己从内侧反锁的。昨晚你有没有靠近过书房？',
        response: '……我八点五十左右端了参汤上楼，到书房门口敲了好几下，里面一点声音都没有。我推门，推不开，像是从里边锁上了。那会儿我以为他还在为晚饭的事生气，就把汤端回去了……汤还在厨房温着。',
        reveals: 'T04'
      },
      {
        id: 'su-alibi',
        suspect: 'su',
        role: null,
        requires: [],
        prompt: '昨晚你在哪里？',
        response: '八点半前在房里整理画具，之后一直和太太他们在客厅打牌。',
        reveals: null
      },
      {
        id: 'su-see',
        suspect: 'su',
        role: 'reporter',
        requires: ['E13'],
        prompt: '（走访）从你房间下楼，走廊上遇到过谁吗？',
        response: '遇到过顾先生。我八点二十左右下楼去客厅，正好看见他从走廊那头走过来，像是从书房或客房那边出来的。他看到我愣了一下，点了点头就快步下楼了。他右手袖口湿了一大片，像刚洗过手没擦干。',
        reveals: 'T02'
      },
      {
        id: 'su-relation',
        suspect: 'su',
        role: null,
        requires: [],
        prompt: '你和沈先生是什么关系？',
        response: '沈先生资助过我办画展，是我的长辈和朋友。我昨天是应约来给他画肖像的。',
        reveals: null
      }
    ],

    evidences: [
      {
        id: 'E01',
        name: '尸检报告',
        type: '尸检',
        image: 'assets/case-001/evidence/e01.jpg',
        source: { kind: 'hotspot', location: 'study', hotspot: 'study-body' },
        summary: '后脑遭钝器重击，仅一击，伤后仍存活一段时间才死亡。常规推断死亡 21:00–22:00，死者血型 O 型。',
        detail: '伤口位于右后脑，由沉重硬物从侧后方击打形成；出血不多但颅内受损，伤者会逐渐昏迷并在数十分钟内死亡。尸温 33.4℃，尸僵仅见下颌，室温 26℃。按常规室温初判死亡时间 21:00–22:00；但环境温度偏高会明显延缓尸冷，实际死亡时间可能比推算更早。',
        tags: ['尸检', '死亡时间', '血型', '钝器伤']
      },
      {
        id: 'E02',
        name: '账页残片',
        type: '书证',
        image: 'assets/case-001/evidence/e02.jpg',
        source: { kind: 'hotspot', location: 'study', hotspot: 'study-hand' },
        summary: '死者右手紧攥的半张撕破账页，写有“顾怀之支取大洋捌仟圆”及半个朱印，撕口新鲜。',
        detail: '从一本西式账册上撕下的半页，边缘撕裂痕很新。纸上是账册格式的记录：“顾怀之支取大洋捌仟圆”，末尾钤有半个朱红印章。',
        tags: ['书证', '动机', '顾怀之']
      },
      {
        id: 'E03',
        name: '密室门锁与血痕',
        type: '现场',
        image: 'assets/case-001/evidence/e03.jpg',
        source: { kind: 'hotspot', location: 'study', hotspot: 'study-door' },
        summary: '房门从内侧用钥匙反锁，钥匙掉在门边沾血；门内锁钮有血指印，地毯有从书桌爬向门口的血迹拖痕。',
        detail: '老式铜锁只能从内侧反锁；唯一钥匙落在门边，钥匙环上沾血。地毯上一道擦蹭血迹从书桌旁延伸到门口，说明伤者曾自行爬向房门。门底挡风毛毡条贴地很紧，钥匙不可能从门缝塞回。',
        tags: ['密室', '现场', '死亡时间']
      },
      {
        id: 'E04',
        name: '窗栓与窗外泥地',
        type: '现场',
        image: 'assets/case-001/evidence/e04.jpg',
        source: { kind: 'hotspot', location: 'study', hotspot: 'study-window' },
        summary: '窗户从内侧插死，窗台与窗外花圃泥地无脚印、无攀爬痕迹。',
        detail: '窗栓完好，从内侧插住；窗台积灰无翻动；窗外雨中的花圃泥地平整，没有脚印或压痕。凶手不可能从窗户进出。',
        tags: ['密室', '现场', '窗栓']
      },
      {
        id: 'E05',
        name: '停摆的怀表',
        type: '物证',
        image: 'assets/case-001/evidence/e05.jpg',
        source: { kind: 'hotspot', location: 'study', hotspot: 'study-watch' },
        summary: '死者衣袋里滚落的怀表表镜碎裂，指针停在 8:15（即 20:15）。',
        detail: '怀表为死者随身之物，表壳有撞击凹痕，表镜碎裂，指针停在八点一刻，很可能是遭袭倒地时撞停。表盖上刻着一个“卿”字。',
        tags: ['物证', '死亡时间', '时间线']
      },
      {
        id: 'E06',
        name: '青铜镇纸',
        type: '物证',
        image: 'assets/case-001/evidence/e06.jpg',
        source: { kind: 'hotspot', location: 'study', hotspot: 'study-desk' },
        summary: '书桌上的青铜镇纸被粗糙擦拭过，底部刻纹凹槽残留 O 型血迹；背面未擦净处有顾怀之的右手拇指指纹。',
        detail: '镇纸重约二斤，棱角蹭有暗红血迹；表面有布擦痕迹，但底部“万卿珍藏”刻纹凹槽里残留血渍（O 型）。背面提取到一枚右手拇指指纹，与沈家旧档里顾怀之的指纹登记相符。',
        tags: ['擦拭痕迹', '指纹', '血迹', '顾怀之']
      },
      {
        id: 'E07',
        name: '壁炉余烬',
        type: '现场',
        image: 'assets/case-001/evidence/e07.jpg',
        source: { kind: 'hotspot', location: 'study', hotspot: 'study-fire' },
        summary: '书房壁炉烧了约两小时，炭灰尚有余温，室内 26℃；炉火使尸冷变慢，死亡时间推断会被推迟。',
        detail: '灰烬层次显示约燃烧两个小时，最后添炭在七点前后，约九点后渐熄。门窗紧闭，室温升到 26℃。高温环境会延缓尸体冷却，使按常规推算的死亡时间明显延后。',
        tags: ['现场', '死亡时间', '壁炉']
      },
      {
        id: 'E08',
        name: '控告草稿',
        type: '书证',
        image: 'assets/case-001/evidence/e08.jpg',
        source: { kind: 'hotspot', location: 'study', hotspot: 'study-drawer' },
        summary: '抽屉里的控告草稿：沈万卿准备天亮后向巡捕房控告顾怀之挪用钱庄款项大洋八千圆。',
        detail: '钢笔书写的草稿，落款日期是当天。内容指认“怀记”账房顾怀之私支大洋捌仟圆、伪造流水，拟定于次日送巡捕房。',
        tags: ['书证', '动机', '顾怀之']
      },
      {
        id: 'E09',
        name: '缺页账册',
        type: '书证',
        image: 'assets/case-001/evidence/e09.jpg',
        source: { kind: 'hotspot', location: 'guestroom', hotspot: 'guest-bag' },
        summary: '顾怀之公文包里的账册末页被撕去一半，撕口与死者手中的残片完全吻合。',
        detail: '账册为“怀记”往来账，最后一页被撕去大半；剩下的靠近装订线的残根与 E02 残片的撕口严丝合缝，拼合后正是“顾怀之支取大洋捌仟圆”的记录。',
        tags: ['书证', '动机', '顾怀之', '物证']
      },
      {
        id: 'E10',
        name: '血手帕',
        type: '物证',
        image: 'assets/case-001/evidence/e10.jpg',
        source: { kind: 'hotspot', location: 'guestroom', hotspot: 'guest-basin' },
        summary: '客房铜盆里泡着的手帕有暗红血渍，血型 O 型，与死者一致。',
        detail: '手帕尚未洗净，水中检出淡红色；手帕一角血渍经检验为人血，血型 O 型，与死者沈万卿的血型一致。',
        tags: ['物证', '血迹', '顾怀之']
      },
      {
        id: 'E11',
        name: '冲洗过的外套',
        type: '物证',
        image: 'assets/case-001/evidence/e11.jpg',
        source: { kind: 'hotspot', location: 'guestroom', hotspot: 'guest-coat' },
        summary: '衣架上的男式外套右袖口有冲洗痕迹，里衬夹着与书房地毯一致的红色纤维。',
        detail: '外套右袖口颜色略深、有揉搓水渍；里衬缝线处粘着几根暗红色短纤维，与书房书桌旁地毯的纤维种类、颜色相符。',
        tags: ['物证', '痕迹', '顾怀之']
      },
      {
        id: 'E12',
        name: '催款信',
        type: '书证',
        image: 'assets/case-001/evidence/e12.jpg',
        source: { kind: 'hotspot', location: 'guestroom', hotspot: 'guest-letter' },
        summary: '顾怀之收到的催款信，要他月底前填平八千圆亏空，否则告发。',
        detail: '一封三天前从上海寄来的信：“……限月底前填平八千圆，否则休怪我不念旧情。”收信人为顾怀之。可见他因八千圆亏空被逼得走投无路。',
        tags: ['书证', '动机', '顾怀之']
      },
      {
        id: 'E13',
        name: '牌局记分纸',
        type: '书证',
        image: 'assets/case-001/evidence/e13.jpg',
        source: { kind: 'hotspot', location: 'parlor', hotspot: 'parlor-cardtable' },
        summary: '牌局记分纸显示顾怀之 20:30 起才在客厅打牌，之前是周福替手；不在场证明只覆盖 20:30 之后。',
        detail: '记分纸记录了四圈牌局：20:30 以前是周福替顾怀之的位置；20:30 起顾怀之的名字连续出现，直到 22:30 众人上二楼。牌局只能证明他 20:30 之后在客厅，不能证明更早的时间。',
        tags: ['书证', '时间线', '不在场证明', '顾怀之']
      },
      {
        id: 'E14',
        name: '藏匿的古画',
        type: '物证',
        image: 'assets/case-001/evidence/e14.jpg',
        source: { kind: 'hotspot', location: 'courtyard', hotspot: 'yard-shed' },
        summary: '柴房柴堆后藏着一卷古画，卷轴里夹着当票和赌债欠条，署名沈伯远。',
        detail: '一幅未装裱的山水卷，卷轴中塞着当票与赌债字据，落款是沈伯远。大概是他偷去换钱还债的，也能解释他今晚为什么鬼鬼祟祟。',
        tags: ['物证', '古画', '沈伯远']
      },
      {
        id: 'T01',
        name: '周福证词·顾上楼',
        type: '证词',
        image: 'assets/case-001/evidence/t01.jpg',
        source: { kind: 'interrogation', suspect: 'zhou', interrogation: 'zhou-see' },
        summary: '周福称：约 20:05 亲眼看见顾怀之上二楼往书房方向去，叫他没应，神色难看。',
        detail: '“刚过八点，我收拾完餐厅上楼送茶壶，正好看见顾先生一个人上了二楼，脚步很快，往书房那边去了。我喊了声顾先生，他没应。”',
        tags: ['证词', '时间线', '顾怀之']
      },
      {
        id: 'T02',
        name: '苏曼卿证词·顾下楼',
        type: '证词',
        image: 'assets/case-001/evidence/t02.jpg',
        source: { kind: 'interrogation', suspect: 'su', interrogation: 'su-see' },
        summary: '苏曼卿称：约 20:20 在走廊看见顾怀之从书房方向匆匆过来，右袖口湿了一大片。',
        detail: '“我八点二十左右下楼去客厅，正好看见顾先生从走廊那头走过来，像是从书房或客房那边出来的。他看到我愣了一下，点了点头就快步下楼了。他右手袖口湿了一大片，像刚洗过手没擦干。”',
        tags: ['证词', '时间线', '顾怀之']
      },
      {
        id: 'T03',
        name: '周福证词·壁炉炭',
        type: '证词',
        image: 'assets/case-001/evidence/t03.jpg',
        source: { kind: 'interrogation', suspect: 'zhou', interrogation: 'zhou-fire' },
        summary: '周福称：19:00 给书房添了满满一盆炭，能烧到九点多；九点前后书房灯还亮着。',
        detail: '“老爷怕冷，晚饭前就吩咐书房生火。我七点前添了满满一盆炭，封好炉门，烧到九点多没问题。九点前后我在楼下还看见书房灯亮着，以为老爷在看书。”',
        tags: ['证词', '壁炉', '死亡时间']
      },
      {
        id: 'T04',
        name: '林素秋证词·敲门',
        type: '证词',
        image: 'assets/case-001/evidence/t04.jpg',
        source: { kind: 'interrogation', suspect: 'qiu', interrogation: 'qiu-knock' },
        summary: '林素秋承认：约 20:50 端参汤到书房敲门，无人应答，门已从内侧反锁推不开。',
        detail: '“……我八点五十左右端了参汤上楼，到书房门口敲了好几下，里面一点声音都没有。我推门，推不开，像是从里边锁上了。那会儿我以为他还在为晚饭的事生气，就把汤端回去了……汤还在厨房温着。”',
        tags: ['证词', '密室', '时间线', '林素秋']
      },
      {
        id: 'T05',
        name: '顾怀之改口口供',
        type: '证词',
        image: 'assets/case-001/evidence/t05.jpg',
        source: { kind: 'interrogation', suspect: 'gu', interrogation: 'gu-admit' },
        summary: '被周福证词逼问后，顾怀之改口承认 20:05 进书房争吵，称 20:15 离开时沈万卿还活着。',
        detail: '“……好吧，我是上去找他理论账目的事，就吵了几句，八点一刻我就出来了。我出来的时候他还坐在椅子上喘气，活得好好的！后面的事我什么都不知道。”',
        tags: ['证词', '改口', '顾怀之', '时间线']
      },
      {
        id: 'T06',
        name: '沈伯远口供',
        type: '证词',
        image: 'assets/case-001/evidence/t06.jpg',
        source: { kind: 'interrogation', suspect: 'bo', interrogation: 'bo-painting' },
        summary: '被古画证据点破后，沈伯远承认 20:30–20:50 去柴房藏画，没上过二楼。',
        detail: '“那画是我拿的……我欠了赌债，想拿去当了。八点半我去柴房把画藏进柴堆，八点五十左右就回房了，一步都没上过二楼。至于晚饭时和叔叔吵架……是我不对，可我真没杀他。”',
        tags: ['证词', '沈伯远', '时间线']
      }
    ],

    inferences: [
      { id: 'inf-time', pair: ['E01', 'E07'], text: '壁炉使室温偏高、尸冷变慢 → 实际死亡时间应比 21:00–22:00 更早', tag: '死亡时间' },
      { id: 'inf-watch', pair: ['E01', 'E05'], text: '怀表停在 20:15，且后脑伤非立即致死 → 遇袭约在 20:15，死亡在其后数十分钟', tag: '死亡时间' },
      { id: 'inf-contradict', pair: ['E05', 'T05'], text: '顾怀之称 20:15 离开时沈还活着，但怀表恰在 20:15 撞停 → 口供与物证矛盾', tag: '矛盾' },
      { id: 'inf-lock', pair: ['E03', 'T04'], text: '20:50 敲门时门已从内反锁，且钥匙带血、地毯有爬行血痕 → 死者自行锁门', tag: '密室' },
      { id: 'inf-noexit', pair: ['E03', 'E04'], text: '门窗均从内侧锁闭、窗外无痕 → 无人从门窗进出', tag: '密室' },
      { id: 'inf-motive', pair: ['E02', 'E08'], text: '控告草稿与账页残片互证 → 沈万卿掌握顾怀之挪用八千圆的证据', tag: '动机' },
      { id: 'inf-ledger', pair: ['E02', 'E09'], text: '残片与账册末页撕口吻合 → 账页出自顾怀之的账册', tag: '物证' },
      { id: 'inf-weapon', pair: ['E01', 'E06'], text: '镇纸棱角与后脑伤口吻合、刻纹藏血 → 青铜镇纸即凶器', tag: '凶器' },
      { id: 'inf-timeline', pair: ['T01', 'T02'], text: '20:05 上楼、20:20 下楼 → 顾怀之在案发时间出现在书房', tag: '时间线' },
      { id: 'inf-lie', pair: ['T01', 'T05'], text: '周福目击与顾怀之改口矛盾 → 他最初“整晚没上楼”是谎言', tag: '矛盾' },
      { id: 'inf-clean', pair: ['E10', 'E11'], text: '血手帕与冲洗外套上的地毯纤维 → 顾怀之案发后清理痕迹', tag: '物证' },
      { id: 'inf-red', pair: ['E14', 'T06'], text: '古画与沈伯远口供 → 沈伯远偷画但未上二楼，排除嫌疑', tag: '时间线' },
      { id: 'inf-fire', pair: ['E07', 'T03'], text: '管家证实 19:00 添满一盆炭 → 壁炉确实燃烧近两小时', tag: '壁炉' },
      { id: 'inf-blood', pair: ['E01', 'E10'], text: '手帕血迹为 O 型，与死者血型一致 → 手帕上的血来自死者', tag: '血迹' }
    ],

    solution: {
      culprit: 'gu',
      weaponEvidence: 'E06',
      weaponOption: 'paperweight',
      lockedRoomOption: 'victim',
      motiveOption: 'embezzle',
      timeTrickOption: 'heater',
      keyEvidence: ['E06', 'E09', 'E10', 'E11', 'T01', 'T02'],
      questions: [
        {
          id: 'culprit',
          title: '谁是凶手？',
          type: 'single',
          options: [
            { key: 'gu', label: '顾怀之' },
            { key: 'bo', label: '沈伯远' },
            { key: 'qiu', label: '林素秋' },
            { key: 'su', label: '苏曼卿' },
            { key: 'zhou', label: '周福' }
          ],
          answer: 'gu'
        },
        {
          id: 'weapon',
          title: '凶器是什么？',
          type: 'single',
          options: [
            { key: 'paperweight', label: '书桌上的青铜镇纸' },
            { key: 'knife', label: '裁纸刀' },
            { key: 'lamp', label: '铜台灯' },
            { key: 'vase', label: '青花瓷瓶' }
          ],
          answer: 'paperweight'
        },
        {
          id: 'lockedRoom',
          title: '书房为何会从内侧反锁？',
          type: 'single',
          options: [
            { key: 'thread', label: '凶手用细线从门外拉动锁舌后抽走' },
            { key: 'window', label: '凶手从窗户离开，再从外侧插好窗栓' },
            { key: 'victim', label: '死者遇袭后未当场死亡，自己反锁房门，随后伤重身亡' },
            { key: 'butler', label: '管家用备用钥匙从外反锁，伪造密室' }
          ],
          answer: 'victim'
        },
        {
          id: 'motive',
          title: '凶手的作案动机是什么？',
          type: 'single',
          options: [
            { key: 'inherit', label: '争夺遗产继承权' },
            { key: 'embezzle', label: '挪用公款八千大洋，即将被控告' },
            { key: 'affair', label: '情感纠葛' },
            { key: 'painting', label: '偷卖古画分赃不均' }
          ],
          answer: 'embezzle'
        },
        {
          id: 'timeTrick',
          title: '死亡时间为何会被误判？',
          type: 'single',
          options: [
            { key: 'heater', label: '书房壁炉燃烧使室温偏高、尸冷变慢，实际死亡时间更早' },
            { key: 'moved', label: '凶手在死后移动过尸体' },
            { key: 'watch', label: '怀表被凶手故意拨到 8:15' },
            { key: 'poison', label: '死者中了慢性毒药，延迟发作' }
          ],
          answer: 'heater'
        },
        {
          id: 'keyEvidence',
          title: '哪些证据指向凶手？（多选）',
          type: 'multi',
          options: [
            { key: 'E06', label: '青铜镇纸上的血迹与指纹' },
            { key: 'E09', label: '账册末页与残片吻合' },
            { key: 'E10', label: '铜盆里的血手帕' },
            { key: 'E11', label: '冲洗过的外套与书房地毯纤维' },
            { key: 'T01', label: '周福看见他 20:05 上楼' },
            { key: 'T02', label: '苏曼卿看见他 20:20 匆匆下楼' },
            { key: 'E14', label: '柴房里的古画' },
            { key: 'E13', label: '牌局记分纸' }
          ],
          answer: ['E06', 'E09', 'E10', 'E11', 'T01', 'T02']
        }
      ],
      truthSummary: '真凶是顾怀之。他挪用钱庄八千大洋，被沈万卿查账发现并拟好了控告草稿。20:05 他上楼对质，沈万卿从他的账册上撕下写有“支取大洋捌仟圆”的一页；顾怀之抓起青铜镇纸击中其后脑，夺走账册回房冲洗血迹，20:20 匆忙下楼，20:30 起在客厅牌局制造不在场证明。沈万卿并未当场死亡，苏醒后带伤爬向门口、从内侧反锁房门，随后伤重身亡——书房因此成为密室。壁炉从 19:00 起燃烧约两小时，室温偏高使尸冷变慢，法医初判死亡时间推后到 21:00–22:00；但怀表撞停在 8:15、林素秋 20:50 敲门时门已反锁，都指向真实死亡时间更早。'
    },

    timeline: [
      { time: '18:30', text: '晚饭开始。席间沈伯远因遗产与赌债与沈万卿争执；林素秋提出离婚被拒。' },
      { time: '19:00', text: '周福给书房壁炉添满一盆炭。' },
      { time: '19:40', text: '沈万卿独自进入书房核对账目。' },
      { time: '20:05', text: '顾怀之上楼进入书房与沈万卿对质，周福看见他上楼。' },
      { time: '20:15', text: '争执中沈万卿从顾怀之账册上撕下半页账页；顾怀之抓起青铜镇纸击打其后脑，夺走账册离开。沈万卿倒地时怀表撞停在 8:15。' },
      { time: '20:17', text: '顾怀之回房冲洗袖口与双手，将手帕泡进铜盆。' },
      { time: '20:20', text: '苏曼卿在走廊看见顾怀之匆匆下楼，袖口带湿痕。' },
      { time: '20:25', text: '沈万卿苏醒，带伤爬向房门，用钥匙从内侧反锁，随后伤重身亡（约 20:25–20:55）。' },
      { time: '20:30', text: '顾怀之加入客厅牌局，刻意制造不在场证明。' },
      { time: '20:50', text: '林素秋端参汤到书房敲门，无人应答，门已反锁，以为沈万卿仍在生气。' },
      { time: '22:30', text: '周福送茶发现书房反锁，众人撞门发现遗体。暴雨冲断木桥、电话线中断。' }
    ],

    scoring: {
      questionScore: 80,
      timeScore: 10,
      evidenceScore: 10,
      gradeBands: [
        { grade: 'S', min: 90 },
        { grade: 'A', min: 78 },
        { grade: 'B', min: 60 },
        { grade: 'C', min: 0 }
      ]
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
