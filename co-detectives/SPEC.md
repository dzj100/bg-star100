# 合议侦探 · Case 002《零号避难所》设计与落地 SPEC

> 定位：1~4 人合作（单人可全身份）逃脱 + 推理案卷，45~75 分钟。
> 在现有 `co-detectives/` 纯静态无构建架构上做增量扩展：新增密室门禁、道具使用、供氧倒计时，以及 three.js 360° 全景第一人称视角。
> **硬性约定：不渲染玩家自己的实体，也不渲染队友的实体；场景里只有第一人称视角与可交互热点。**

---

## 1. 故事与案件速览

- **id**：`zero-shelter`
- **标题 / 副标题**：零号避难所 / 氧气密室
- **时代**：大灾变后 · 地下 60 米 · 零号避难所
- **难度**：进阶
- **人数**：1~4（`players: { min: 1, max: 4 }`）
- **封面**：`assets/case-002/cover.jpg`
- **背景音乐**：`assets/case-002/Zero Shelter.m4a`（进入落地大厅即循环播放，沿用全局音乐开关）
- **简介**：大灾变后，零号避难所。凌晨一点，总管陆衡被发现死在从内锁闭的物资库——内闩从里面落下，气闸记录显示当晚无人进出。两小时后，通风总阀又被手动切向早已封死的废弃区，储备氧气开始加速流失。四名幸存者组成的临时调查组，必须在供氧耗尽前查明：谁杀了总管，又是谁，在等所有人一起陪葬。

### 1.1 核心真相（剧透，勿入游戏 UI）

- **真凶**：何志远（何工），机电班长，负责通风、供电与检修竖井。
- **凶器**：重型管钳（检修管钳），一击击中后脑致颅骨凹陷性骨折；作案后擦拭并藏进废弃区竖井旁的工具袋。
- **密室手法**：
  - 物资库内门只能从库内手动落闩，且陆衡按惯例每晚 22:40 独自进库盘点并自行落闩（T01、E02）。
  - 何工作为机电班长持有 **B2 应急梯机械应急钥匙**：22:35 从 L1 控制室旁机械锁打开应急梯门下到废弃区，不经过物资库气闸、不触发电子门禁（E14、E04）。
  - 何工从废弃区侧钻入旧检修竖井，22:50 顶开货架下地板盖板潜入物资库行凶，随后原路退回竖井，把管钳塞进竖井旁工具袋；回到废弃区后从内侧逃生推杆推开应急梯门返回 L1，全程无刷卡记录（E03、E13、E05）。
  - 内闩是陆衡自己落下的，所以门从内侧锁闭；凶手从未走门。
- **时间诡计**：全所 23:30 听到的“总管夜间讲话”其实是陆衡当天 18:10 录好、定时自动播放的录音（E07、T05），让人误以为总管 23:30 仍活着。实际死亡时间约 22:50（E01 推算 22:45–23:05）。何工的“23:00 后一直在生活舱和沈棠修净水器”的不在场证明因此毫无意义；沈棠还看见他 22:55 才到、满袖铁锈、虎口新伤（T02）。
- **动机**：陆衡为维持废弃区“零号计划”的 12 个低温休眠舱，长期削减生活区氧配额并签批“减员名单”；何工妻子阿宁半年前因此心肺衰竭去世（E10）。何工发现清零协议后决意复仇，并要让全所陪葬（E09、T04）。
- **03:00 切阀**：何工 22:36 在废弃区总阀上装了改造的机械定时器 + 拉索，定时在 03:00 拉开手动旁路，把通风切向有外壁裂缝的废弃区，储备氧气被大量抽走（E06、E11）。他此时在宿舍“睡觉”，制造不在场。
- **一句话真相**：何工借“B2 应急钥匙 + 检修竖井”绕过气闸完成密室杀人，用定时广播伪造死亡时间，又预设定时拉索切断供氧，想拖着整个零号给阿宁陪葬。

### 1.2 完整时间线

| 时间 | 事件 |
| --- | --- |
| 18:10 | 陆衡在广播台录好 23:30 的“夜间讲话”，设定每日定时自动播放；老周在场。 |
| 21:40 | 何工以检修管井为由取走重型管钳；阿贵在配给站看见他背着工具包往控制室方向走。 |
| 22:00 | 沈棠给阿贵领了一板镇静剂（阿贵失眠）——红鲱鱼。 |
| 22:30 | 何工在通风机房巡检，刻意向老周报备。 |
| 22:35 | 何工用机械应急钥匙打开 B2 应急梯门下到废弃区；先在总阀上装好 03:00 触发的定时拉索，再钻进旧管井竖井。 |
| 22:40 | 陆衡刷卡进入物资库，按惯例从内落闩，开始盘点。 |
| 22:50 | 何工顶开货架下地板盖板潜入物资库，用管钳从背后击中陆衡后脑；原路退回竖井，将管钳塞进工具袋，盖板回落掩好。 |
| 22:55 | 何工从 B2 内侧推开应急梯门回 L1，到生活舱与沈棠修净水器，袖口铁锈、虎口划伤。 |
| 23:30 | 广播台自动播放陆衡 18:10 录好的“夜间讲话”，全所都以为总管还活着；何工附和“今晚倒是准时”。 |
| 01:00 | 老周见总管没来交接夜班，去物资库敲门无应，从观察窗看见遗体，叫来安全员破拆外铰链；调查组接管现场。 |
| 03:00 | 废弃区总阀的定时拉索拉开旁路，通风切向废弃区，储备氧气加速流失，供氧倒计时开始。 |
| 06:00 | （未阻止时）清零协议预定执行时刻。 |

---

## 2. 角色与嫌疑人

### 2.1 玩家身份（4 个，id 固定，沿用现有 `ROLE_SETS` 与 `ROLE_MARK` 耦合）

| id | 名称 | 图标 | 标记 | 定位 | 身份门禁热点 / 话题 |
| --- | --- | --- | --- | --- | --- |
| `inspector` | 安全员 | 🛡️ | 安 | 门禁、气闸、现场盘查 | `depot-door`(E02)、`control-airlock`(E04)、`control-b2door`(E14)、`quarters-he-locker` |
| `forensic` | 医官 | 🩺 | 医 | 尸检、血迹、病历 | `depot-body`(E01)、`abandoned-toolbag`(E05)、`medbay-archive`(E10) |
| `expert` | 技师 | 🧪 | 技 | 通风、电路、机械痕迹 | `depot-hatch`(E03)、`control-console`(E06)、`abandoned-shaft`(E13)、`abandoned-valve`(E11) |
| `reporter` | 记录员 | 📝 | 记 | 问询、录音、关系网 | `control-broadcast`(E07)、私密话题 `zhou-zero` / `shen-motive` / `he-grudge` |

身份 `privateNotes`：
- **安全员**：知道物资库内门只能从内落闩、外气闸刷卡记录全所可查、B2 应急梯门另有机械应急锁且钥匙归机电班长何工保管。
- **医官**：知道后脑钝器伤致死特征、O 型血；阿宁半年前死于低氧导致的心肺衰竭。
- **技师**：知道旧管井竖井连通物资库与废弃区、B2 手动旁路可绕过总控台切通风、阀轮手柄平时收在物资库备件箱。
- **记录员**：知道总管每晚 22:40 独自盘库、23:30 有“夜间讲话”固定节目；何工与陆衡因阿宁之死结怨已久。

### 2.2 死者与嫌疑人

**死者**：陆衡（`lu`），52 岁，零号避难所总管 · 氧配额与配给制度制定者；`assets/case-002/portraits/lu.jpg`。
> 每晚 22:40 独自进入物资库盘点。01:00 被发现死于库内，内门从里落闩，后脑遭重击。

| id | 姓名 | 年龄 | 身份 | 简介 | 口供（表面不在场） |
| --- | --- | --- | --- | --- | --- |
| `he` | 何志远（何工） | 46 | 机电班长 · 通风与供电负责人 | 负责全所通风、供电与检修竖井，妻子阿宁半年前因氧配额削减病逝。**真凶**。 | 22:30 在通风机房巡检，22:45 回生活舱，23:00–01:00 与沈棠修净水器、听广播、睡觉；对 03:00 切阀一无所知。 |
| `shen` | 沈棠 | 38 | 药剂师 · 医疗舱值守 | 掌管药品与病历，曾帮何工查过阿宁的病历。 | 22:55 何工才到生活舱一起修净水器，23:30 一起听了广播；之后各自休息。 |
| `zhou` | 周守义（老周） | 57 | 广播员兼总管助理 | 负责广播与总管日常交接，01:00 发现遗体。 | 22:00–01:00 在控制室剪节目、值班，23:30 按时播了总管讲话。 |
| `gui` | 罗贵（阿贵） | 33 | 配给员兼库管员 | 管配给与库房；私藏了几箱罐头和香烟（红鲱鱼）。 | 22:00 后一直在生活舱配给站，23:00 左右回铺睡觉；B2 卡一直在自己抽屉里。 |

所有嫌疑人均需至少 1 条问话（`check-case` 强制）。

---

## 3. 地点、全景视点、道具与门禁

### 3.1 地点

起点固定为 `control`（`startLocation: 'control'`）。除 `abandoned` 外均可从控制室直接往返；每个地点的出口见 `exits`。

| id | 名称 | 初始 | 出口 | 说明 |
| --- | --- | --- | --- | --- |
| `control` | 中央控制室 | 开放 / 起点 | `quarters`、`medbay`、`depot`、`abandoned`(门禁锁定) | 总控台、气闸记录、广播台、总管办公桌、应急工具箱、B2 应急梯门。 |
| `quarters` | 生活舱 | 开放 | `control` | 净水器、应急配电箱、各人铺位与公告板。 |
| `medbay` | 医疗舱 | 开放 | `control` | 病历档案柜、药柜密码锁、观察床、阿宁遗物盒。 |
| `depot` | 物资库 | 开放 | `control` | 案发现场：遗体、内门内闩、货架下检修盖板、备件箱、空货架。 |
| `abandoned` | 废弃区 B2 | **锁定**（需 B2 门禁） | `control` | 休眠舱组、竖井出口、工具袋、通风总阀、旧宿舍。外壁有未封闭裂缝，通风被切到这里会抽走储备氧。 |

### 3.2 道具（`items`，全队共享持有，不绑定个人）

| item id | 名称 | 获取处 | 设计用途（UI 不展示） | 是否消耗 |
| --- | --- | --- | --- | --- |
| `crowbar` | 短撬棍 | `control-toolbox` | 撬开 `depot-hatch` 货架下盖板 | 否 |
| `fuse` | 备用保险丝 | `quarters-powerbox` | 装入 `b2-door` 门禁面板供电 | **是** |
| `card-b2` | B2 门禁卡 | `depot-belt`（死者腰带） | 刷开 `b2-door` | 否 |
| `valve-handle` | 阀轮手柄 | `depot-parts` | 拧动 `abandoned-valve` 关闭旁路 | 否 |

> 拾取道具走 `searchHotspot`（同样消耗一次搜查时间并标记 `searched`），结果中带 `item`；道具获得写入共享状态 `inventory`。

### 3.3 B2 门禁链（`doors`）

`b2-door`（位于 `control`，名称「B2 应急梯门」，解锁 `abandoned`）需要按序完成三步：

1. **使用道具 `fuse`**：面板没电 → 安装保险丝（消耗保险丝，记录 `door.steps.fuse`）。
2. **使用道具 `card-b2`**：刷 B2 门禁卡（不消耗，记录 `door.steps.card`）。
3. **输入四位权限码 `0400`**：提示「权限码＝零号度过的天数（四位，不足补零）」，控制室台历停在「第 400 天」；错误一次扣 `wrongCode` 分钟并记录失败次数；正确后写入 `door.open` 并解锁 `abandoned`。

未满足时 `moveTo` 返回 `{ ok:false, locked:true, door, message }`，不扣移动时间。

### 3.4 逃生目标（供氧恢复）

- 进入 `abandoned` 后，用 `valve-handle` 操作 `abandoned-valve`：关闭手动旁路，产出 E11，并写入 `flags['oxygen-restored']`。
- 供氧未恢复且累计耗时达到 `clock.budget`（130 分钟）→ 判定**供氧耗尽失败**（衍生状态，不写共享结果）。
- 供氧恢复后不再触发失败，但已耗时仍按原规则计入时间评分。
- 提交结案前必须已恢复供氧（`solution.requireFlags: ['oxygen-restored']`）。

---

## 4. 线索、问话、推理与结案

### 4.1 热点清单

> 下表中 `x/y` 为 2D 降级坐标（0~1），`pano.node/yaw/pitch` 为全景坐标（yaw/pitch 单位为度）；具体数值在美术出图后标定，所有热点必须同时具备两套坐标。

**control 中央控制室**

| 热点 id | 名称 | role | 道具/道具门槛 | puzzle | evidence | flag |
| --- | --- | --- | --- | --- | --- | --- |
| `control-b2door` | B2 应急梯门 | inspector | — | — | E14 | — |
| `control-airlock` | 气闸记录终端 | inspector | — | — | E04 | — |
| `control-console` | 通风总控台 | expert | — | — | E06 | — |
| `control-broadcast` | 广播台 | reporter | — | — | E07 | — |
| `control-desk` | 总管办公桌 | null | — | 3 位密码 `400`，奖励 E08 | — | — |
| `control-toolbox` | 应急工具箱 | null | 产出 `crowbar` | — | — | — |
| `control-calendar` | 台历 | null | — | — | — | — |
| `control-oxygen` | 氧气储量表 | null | — | — | — | — |

**quarters 生活舱**

| 热点 id | 名称 | role | 道具/门槛 | evidence |
| --- | --- | --- | --- | --- |
| `quarters-powerbox` | 应急配电箱 | null | 产出 `fuse` | — |
| `quarters-purifier` | 净水器 | null | — | — |
| `quarters-he-locker` | 何工的铺位 | inspector | — | — |
| `quarters-shen-bunk` | 沈棠的铺位 | null | — | — |
| `quarters-gui-bunk` | 阿贵的储物柜 | null | — | — |
| `quarters-board` | 公告板 | null | — | — |

**medbay 医疗舱**

| 热点 id | 名称 | role | 道具/门槛 | puzzle | evidence |
| --- | --- | --- | --- | --- | --- |
| `medbay-archive` | 病历档案柜 | forensic | — | — | E10 |
| `medbay-cabinet` | 药柜 | null | — | 3 位密码 `317`，奖励 E12 | — |
| `medbay-bed` | 观察床 | null | — | — | — |
| `medbay-drugshelf` | 药品架 | null | — | — | — |
| `medbay-anne` | 阿宁的遗物盒 | null | — | — | — |

**depot 物资库**

| 热点 id | 名称 | role | 道具/门槛 | evidence | 产出道具 |
| --- | --- | --- | --- | --- | --- |
| `depot-body` | 陆衡的遗体 | forensic | — | E01 | — |
| `depot-door` | 内门与观察窗 | inspector | — | E02 | — |
| `depot-hatch` | 货架下的地板盖板 | expert | 需要持有 `crowbar` | E03 | — |
| `depot-belt` | 死者腰带 | null | — | — | `card-b2` |
| `depot-parts` | 备件箱 | null | — | — | `valve-handle` |
| `depot-shelves` | 空了一半的货架 | null | — | — | — |
| `depot-rations` | 配给箱 | null | — | — | — |

**abandoned 废弃区 B2**

| 热点 id | 名称 | role | 道具/门槛 | evidence | flag |
| --- | --- | --- | --- | --- | --- |
| `abandoned-cryo` | 休眠舱组 | null | — | E09 | — |
| `abandoned-shaft` | 竖井出口 | expert | — | E13 | — |
| `abandoned-toolbag` | 竖井旁的工具袋 | forensic | — | E05 | — |
| `abandoned-valve` | 通风总阀 | expert | 需要持有 `valve-handle` | E11 | `oxygen-restored` |
| `abandoned-dorm` | 旧宿舍床铺 | null | — | — | — |
| `abandoned-exit` | 应急梯门内侧 | null | — | — | — |

### 4.2 证物（21 条：E01~E14 + T01~T07）

| id | 名称 | type | 来源 | 要点 |
| --- | --- | --- | --- | --- |
| E01 | 尸检：后脑钝器伤 | 尸检 | hotspot `depot-body` | 后脑凹陷性骨折，重型钝器一击，无中毒/窒息；死亡约 22:45–23:05；O 型血。 |
| E02 | 内闩与观察窗 | 现场 | hotspot `depot-door` | 内门从内侧落机械闩，门框无撬痕（破拆的是外圈应急铰链）；内闩只能人在库内手动落下。 |
| E03 | 地板下的检修竖井 | 现场 | hotspot `depot-hatch` | 撬开货架下盖板，竖井直通 B2 废弃区；边缘新鲜刮痕、铁锈与银色保温棉碎屑；盖板无锁可回落。 |
| E04 | 气闸刷卡记录 | 书证 | hotspot `control-airlock` | 22:40 陆衡刷卡进入后无任何刷卡记录；应急梯与竖井不经过气闸。 |
| E05 | 凶器：重型管钳 | 物证 | hotspot `abandoned-toolbag` | 钳口凹槽洗过的血迹呈阳性（O 型）；手柄黑色绝缘胶带与何工工具包同批。 |
| E06 | 通风旁路日志 | 书证 | hotspot `control-console` | 03:00 切换并非总控台操作，来自 B2 手动旁路；废弃区外壁有裂缝，旁路会把储备氧抽走。 |
| E07 | 自动广播定时表 | 书证 | hotspot `control-broadcast` | 23:30“总管夜间讲话”为 18:10 录制定时播放，列表标注“每日自动·勿删”。 |
| E08 | 陆衡的抽屉备忘录 | 书证 | puzzle `control-desk`(400) | 氧储量只够 40 天；已启动清零协议，06:00 执行；若自己出事照常播 23:30 录音；B2 权限码＝零号度过的天数（四位，不足补零）。 |
| E09 | 休眠舱与清零协议 | 书证 | hotspot `abandoned-cryo` | 12 个休眠舱供高层与家属；生活区氧配额下调 40%；总管失联 12 小时后于 06:00 启动清零。 |
| E10 | 阿宁病历与减员签批 | 书证 | hotspot `medbay-archive` | 阿宁（病历号 N-317）因长期低氧心肺衰竭去世；提高配额申请被驳回，减员名单签批人陆衡。 |
| E11 | 总阀延时拉索 | 物证 | hotspot `abandoned-valve`(需 `valve-handle`) | 03:00 旁路由改造机械定时器 + 拉索触发；接线与捆扎手法与何工工具包一致；关闭后供氧恢复。 |
| E12 | 药房领用记录 | 书证 | puzzle `medbay-cabinet`(317) | 22:00 沈棠给罗贵领镇静剂一板；其余药品与台账一致，无缺失。 |
| E13 | 竖井出口痕迹 | 现场 | hotspot `abandoned-shaft` | 43 码防滑靴印、手套纤维与银色保温棉；应急梯门内侧推杆可推开。 |
| E14 | B2 应急梯机械锁 | 现场 | hotspot `control-b2door` | 电子门禁无刷卡记录；机械应急锁孔有新鲜划痕，应急钥匙由何工单独保管；B2 内侧为逃生推杆。 |
| T01 | 周守义口供：盘库习惯 | 证词 | interrogation `zhou-habit` | 总管每晚 22:40 独自进库盘点、从内落闩，不许人跟。 |
| T02 | 沈棠口供：何工 22:55 才到 | 证词 | interrogation `shen-alibi` | 何工 22:55 到生活舱，袖口红褐铁锈、虎口新伤；23:30 广播时还笑“总管今晚倒是准时”。 |
| T03 | 罗贵口供：B2 门禁卡与应急钥匙 | 证词 | interrogation `gui-key` | B2 电子卡只有总管和阿贵两张，阿贵的卡一直在抽屉；应急梯机械钥匙归何工。 |
| T04 | 沈棠口供：何工的恨意 | 证词 | interrogation `shen-motive` | 何工熟知阿宁病历；曾扬言“若陆衡出事，要让整个零号一起陪葬”。 |
| T05 | 周守义口供：夜间讲话是录音 | 证词 | interrogation `zhou-broadcast` | 23:30 讲话是陆衡 18:10 录好的定时播放，不是直播。 |
| T06 | 罗贵口供：竖井只有何工熟悉 | 证词 | interrogation `gui-shaft` | 旧管井每季度只有何工下去检修；撬棍和阀轮手柄收在备件箱。 |
| T07 | 何志远口供：不在场声明 | 证词 | interrogation `he-alibi` | 自称 22:30 巡检、22:45 回生活舱、23:00 与沈棠修净水器、03:00 在宿舍睡觉。 |

### 4.3 问话（10 条，4 名嫌疑人全覆盖）

| id | suspect | role | requires | prompt | reveals |
| --- | --- | --- | --- | --- | --- |
| `zhou-habit` | zhou | null | [] | 总管昨晚是什么时候去物资库的？ | T01 |
| `zhou-broadcast` | zhou | null | [E07] | 23:30 的总管讲话是现场直播吗？ | T05 |
| `zhou-zero` | zhou | reporter | [E09] | （记录员）“清零协议”是什么？ | null |
| `shen-alibi` | shen | null | [] | 昨晚 23:00 前后你在做什么？ | T02 |
| `shen-motive` | shen | reporter | [E10] | （记录员）阿宁的事，何工知道多少？ | T04 |
| `shen-drug` | shen | null | [E12] | 药房少了什么药吗？ | null |
| `gui-key` | gui | null | [] | 谁有 B2 的钥匙和门禁卡？ | T03 |
| `gui-shaft` | gui | null | [E03] | 仓库地板下的检修竖井，平时谁在用？ | T06 |
| `he-alibi` | he | null | [] | 昨晚 22:40 到 23:00，你在哪里？ | T07 |
| `he-grudge` | he | reporter | [E05] | （记录员）这把管钳，你认得吗？ | null |

### 4.4 推理配对（14 组，pair 不可重复）

| id | pair | text | tag |
| --- | --- | --- | --- |
| `inf-time` | E01 + E07 | 死亡时间 22:45–23:05，而 23:30 的“讲话”只是 18:10 录音 → 广播不能证明总管当时还活着 | 死亡时间 |
| `inf-alibi` | T02 + E07 | 何工的 23:00 后不在场证明建立在死亡时间误判上 → 真实死亡在 22:50 前后 | 不在场证明 |
| `inf-door` | E02 + E04 | 内门从内落闩且气闸无人进出 → 凶手不是走门离开的 | 密室 |
| `inf-b2door` | E14 + E04 | B2 机械锁新鲜划痕、应急钥匙归何工，内侧可推杆返回 → 何工能绕过气闸进出 B2 | 密室 |
| `inf-shaft` | E03 + E13 | 物资库地板竖井与废弃区出口痕迹吻合 → 凶手从竖井进出物资库 | 密室 |
| `inf-weapon` | E05 + E01 | 管钳血迹 O 型与死者一致，伤口与后脑凹陷性骨折吻合 → 管钳即凶器 | 凶器 |
| `inf-tool` | E05 + E13 | 凶器胶带、手套纤维、靴印均指向何工的工装与工具袋 | 物证 |
| `inf-motive` | E10 + E09 | 陆衡为保休眠舱削减生活区氧配额并签批减员，阿宁因此病逝 → 何工有复仇动机 | 动机 |
| `inf-threat` | E10 + T04 | 阿宁死后何工扬言“让整个零号陪葬” → 与 03:00 切断供氧动机一致 | 动机 |
| `inf-sabotage` | E06 + E11 | 03:00 切换来自 B2 手动旁路，总阀上是何工的延时拉索 → 切断供氧是预谋陪葬计划 | 供氧 |
| `inf-habit` | E02 + T01 | 总管每晚 22:40 进库盘点并自行落闩 → 内闩是死者自己落下的 | 密室 |
| `inf-rust` | T02 + E13 | 何工 22:55 满袖铁锈、虎口新伤，与竖井出口痕迹对应 → 他刚从竖井下来 | 矛盾 |
| `inf-red1` | E12 + E01 | 药房药品无缺失且尸检无中毒 → 排除沈棠下药杀人 | 排除 |
| `inf-red2` | T03 + E14 | 阿贵的 B2 卡仍在抽屉，机械应急钥匙归何工 → 能绕过门禁的是何工 | 排除 |

### 4.5 结案表（7 题）

| 题 id | type | 答案 key | 选项要点 |
| --- | --- | --- | --- |
| `culprit` | single | `he` | 何志远 / 沈棠 / 周守义 / 罗贵 |
| `weapon` | single | `wrench` | 重型管钳（正）/ 镇静剂 / 氧气面罩 / 电缆 / 消防斧 |
| `lockedRoom` | single | `shaft` | 废弃区经竖井潜入、内闩由陆衡自行落下（正）/ 用阿贵门禁卡走气闸 / 长杆拨闩 / 自杀伪造 |
| `motive` | single | `anne` | 阿宁因氧配额削减与减员病逝，向陆衡及全所复仇（正）/ 争总管位 / 掩盖私卖配给 / 争执失手 |
| `timeTrick` | single | `broadcast` | 23:30 讲话为 18:10 定时录音，实际死亡约 22:50（正）/ 时钟调慢 / 低温加速尸冷 / 警报掩盖动静 |
| `keyEvidence` | multi | `['E03','E05','E07','E10','E11','E14']` | 6 项正确 + 干扰项 E02、E12、T03、T07 |
| `sabotage` | single | `he` | 03:00 切阀让全所陪葬的人：何志远（正）/ 沈棠 / 周守义 / 罗贵 |

- `solution.culprit: 'he'`、`weaponEvidence: 'E05'`、`weaponOption: 'wrench'`、`lockedRoomOption: 'shaft'`、`motiveOption: 'anne'`、`timeTrickOption: 'broadcast'`、`keyEvidence: ['E03','E05','E07','E10','E11','E14']`、`requireFlags: ['oxygen-restored']`。
- `solution.questions` 顺序保持一致；`solution.truthSummary` 写明完整手法（同 §1.1）。

### 4.6 时钟与评分

```js
clock: {
  budget: 130,
  deadline: 130,                    // 扩展：未恢复供氧时触达即失败
  costs: { search: 3, question: 2, move: 3, wrongCode: 4 },
  bands: [
    { grade: 'S', max: 95 },
    { grade: 'A', max: 115 },
    { grade: 'B', max: 135 },
    { grade: 'C', max: 9999 }
  ]
},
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
```

---

## 5. 引擎扩展规范（`game.js` / 数据 schema 增量）

> 保持 `STATE_VERSION = 1`，避免作废 case1 存档；新增字段在 `createState` 给默认值、在 `normalizeState` 容错补全。所有新动作按 `opId` 去重累加时间，保证联机幂等。

### 5.1 新增可选项数据字段

```js
// case 顶层（仅 case2 使用，case1 不受影响）
mode: 'escape',
startLocation: 'control',
items: [{ id, name, desc, icon, image }],
doors: [{
  id: 'b2-door',
  name: 'B2 应急梯门',
  at: 'control',
  connects: { from: 'control', to: 'abandoned' },
  steps: [
    { type: 'useItem', item: 'fuse', flag: 'fuse', text: '面板没电，需要装入备用保险丝。', consume: true },
    { type: 'useItem', item: 'card-b2', flag: 'card', text: '面板已通电，请刷 B2 门禁卡。', consume: false },
    {
      type: 'code', length: 4, code: '0400',
      hint: '权限码＝零号度过的天数（四位，不足补零）',
      failText: '权限码错误，门禁锁死冷却中。',
      flag: 'open'
    }
  ],
  lockedText: 'B2 应急梯门被电子门禁锁着。'
}],
// locations[]
{
  id, name, desc, image,                   // image 保留为 2D 降级图，必填
  panorama: {
    nodes: [{ id, image, label }],          // 每地点至少 1 个 360° 节点
    walks: [{ id, from, to, label, yaw, pitch }] // 场景内走动点（可选）
  },
  exits: ['control'],                       // 出口列表，供场景内导航/门禁提示
  hotspots: [{
    // 既有字段：id,name,x,y,text,role,evidence,puzzle
    item: 'crowbar',                        // 可选：搜查产出道具
    requiresItem: 'crowbar',                // 可选：未持有时拒绝搜查
    lockedText: '需要一把撬棍。',
    flag: 'oxygen-restored',                // 可选：搜查成功后写入 flags
    pano: { node: 'door', yaw: 32, pitch: -8 } // 可选：全景坐标（度）
  }]
}
// solution
requireFlags: ['oxygen-restored']
```

### 5.2 状态增量

```js
{
  inventory: { crowbar: { by: 'any', t: 12 } },
  flags: { 'oxygen-restored': { by: 'expert', t: 60 } },
  doors: {
    'b2-door': {
      steps: { fuse: { by: 'any', t: 9 }, card: { by: 'any', t: 9 } },
      open: { by: 'any', t: 12 },
      failures: 1
    }
  }
}
```

### 5.3 引擎 API 增量（导出到 `CDG`）

| 函数 | 行为 |
| --- | --- |
| `hasItem(state, itemId)` / `addItem(state, cd, itemId, by)` | 道具查询与幂等发放（`inventory` 已有则 `added:false`）。 |
| `hasFlag(state, flagId)` | 查询 `state.flags`。 |
| `getDoor(cd, doorId)` / `doorStatus(state, cd, doorId)` | 返回 `{ locked, missingItems, nextStep, open }`。 |
| `applyDoorItem(state, cd, doorId, itemId, opts)` | 校验当前步骤类型与持有道具；`consume:true` 时从 `inventory` 删除；幂等写入 `doors[id].steps[flag]`；返回 `{ ok, nextStep, message }`。 |
| `solveDoorCode(state, cd, doorId, input, opts)` | 校验数字与长度；成功写入 `doors[id].open`（不额外计费，只记 `move` 费用）；失败累加 `failures` 并按 `wrong:door:<doorId>:s<seat>:<n>` 扣 `wrongCode` 分钟。 |
| `searchHotspot` 扩展 | 先判 `phase`、超时、地点、puzzle；再判 `h.requiresItem`（未持有返回 `{ok:false, needItem, message: h.lockedText}`，不标 `searched`、不扣时间）；成功后处理 `h.item` 发放与 `h.flag` 写入；返回值带 `item`、`flag`。 |
| `moveTo` 扩展 | 查找 `cd.doors` 中 `connects` 覆盖当前→目标且状态未 `open` → 返回 `{ok:false, locked:true, door, message}`；否则沿用原有首次到访扣 `move` 逻辑。 |
| `isTimedOut(state, cd)` | `cd.clock.deadline` 存在且 `clock >= deadline` 且 `!hasFlag('oxygen-restored')`（具体 flag 可由 `clock.deadlineFlag` 指定，默认 `oxygen-restored`）。 |
| `submitReport` 扩展 | 先检查超时（返回失败）；再检查 `solution.requireFlags` 均已写入 `flags`，否则返回 `{ok:false, error:'请先关闭 B2 通风旁路，恢复供氧', missingFlags}`。 |
| 所有动作函数入口 | 调用 `isTimedOut`，为真时返回 `{ok:false, error:'供氧耗尽', timeout:true}`。 |

`normalizeState` 补全 `inventory`、`flags`、`doors` 对象；`getReplay` 不受影响。

---

## 6. 360° 全景与「无实体」约定（three.js）

### 6.1 技术方案

- **本地依赖**：`co-detectives/vendor/three.global.js`（由固定版本 three.js r159 `three.module.js` 生成的经典全局构建，保留 MIT 头，无 CDN、无构建、无 npm）；保留 `vendor/three.module.js` 作为动态 import 回退。
- **封装文件**：`co-detectives/pano.js`（经典脚本 IIFE，挂 `window.CDPano`），内部按需注入 `vendor/three.global.js`（`file://` 下也可用）；`app.js` 只调用：
  - `CDPano.mount(container, { location, state, roles, onHotspotTap, onFallback })`
  - `CDPano.unmount()` / `CDPano.setNode(nodeId)` / `CDPano.resetView()`
- **`file://` 兼容**：以本地文件直接打开页面时，浏览器禁止动态 import 与本地图片上传 WebGL 贴图；`pano.js` 在 `file://` 下会按需加载 `assets/case-002/pano/pano-data.js`（7 张全景贴图的 data URL 映射）后再创建纹理，因此直接双击 `index.html` 也能进入全景。
- **渲染方式**：
  - 每个全景节点是一张等距柱状（equirectangular，2:1）贴图，画到半径 50 的 `SphereGeometry` 内表面（`scale.x = -1`，`MeshBasicMaterial`，`texture.colorSpace = SRGBColorSpace`）。
  - `PerspectiveCamera`（fov 75）固定在球心，`rotation.order = 'YXZ'`；鼠标/单指拖拽控制 `yaw/pitch`（pitch 限制 ±80°），松手可加轻微惯性；不做自由 WASD 行走与碰撞。
  - **场景内行走**：`panorama.walks` 渲染为地面/门洞热点，点击后交叉淡入切换到同地点另一全景节点（如物资库「门口 ↔ 货架深处」、废弃区「入口 ↔ 总阀/竖井」），模拟在房间内走近。
- **热点叠加层**：
  - 热点用 HTML DOM 按钮（`.pano-spot`）叠在 canvas 上，每帧按 `pano.node` + `yaw/pitch` 投影到屏幕；背向或出屏时隐藏；
  - 复用现有 `data-act="search"`、`data-hotspot`、`data-role` 等属性与点击委托，已搜查/身份限定/道具门槛样式沿用 2D 版本；
  - 场景内 `walks` 用 `data-act="pano-walk"`。
- **降级**：WebGL 不可用、动态 import 失败、或用户设置 `?pano=0` / `localStorage['co-detectives-pano'] = '0'` 时，回退到现有 2D 场景图 + `x/y` 热点，功能不缺失。3D 未启用或 3D 环境失败时默认优先回退全景，全景也不可用时再回退 2D；设置项持久化偏好。
- **兼容**：`?case=zero-shelter` 才启用全景；`rainy-study` 继续走 2D 场景，不改动其现有渲染与测试。

### 6.2 无实体渲染（硬约束）

- 场景中**只存在**全景球、相机与 HTML 热点叠加层：
  - 不创建玩家自己的手、工具、身体模型或 HUD 化身；
  - 不创建、不渲染队友的实体、名牌、光标、位置或朝向标记；
  - 不创建嫌疑人/NPC 场景模型（问询仍走现有对话 UI）。
- 相机视角（`yaw/pitch`、当前 pano 节点）**纯本地**：不写入共享 state、不写入房间行、不通过 `sync.pushState` 传输；刷新/换端回到该地点默认视角。
- 联机中队友可见的只有共享调查状态（到达地点、已搜查热点、证物、道具、门禁、flags、问答），UI 以原有证据簿/提示条呈现，不在地图上画队友位置。

### 6.3 性能与可用性

- 贴图按地点懒加载（切换地点才加载/创建 renderer；离开 dispose 旧贴图与材质）；单张建议 ≤ 4096×2048、JPG/WebP 压缩。
- `devicePixelRatio` 上限 2；`requestAnimationFrame` 仅在页面可见且存在相机输入或投影更新时运行；隐藏 tab 暂停。
- canvas 设 `touch-action: none`；热点按钮保持 ≥ 44px 可点击区域，支持键盘 Tab/Enter。
- `prefers-reduced-motion` 时取消惯性，节点切换直接切图。

### 6.4 零号避难所 3D 房间漫游（可选增强）

- **定位**：在 360° 全景之外，为《零号避难所》全部 5 个地点（`control`、`quarters`、`medbay`、`depot`、`abandoned`）提供可自由走动的第一人称 3D 房间；**默认开启**，进入支持地点时优先使用 3D；3D 环境无法加载时自动回退 360° 全景（全景也不可用时回退 2D）。
- **文件**：
  - `co-detectives/room3d.js`（经典脚本 IIFE，挂 `window.CDRoom3D`）：通用 3D 房间渲染/控制模块，暴露 `mount(container, { location, state, roles, onHotspotTap, onFallback })`、`unmount()`、`getPose()`；按需加载 `vendor/three.global.js`（动态 import 回退），WebGL 不可用/加载/初始化失败/上下文丢失时调用 `onFallback(reason)`（reason ∈ `webgl|import|init|context-lost`）。
  - `co-detectives/room3d-control.js`：注册 `window.CD_ROOM3D_ROOMS.control` 场景定义（房间尺寸、出生点、雾效、碰撞体、热点锚点与程序化几何/贴图构建）。
  - `co-detectives/room3d-quarters.js`：注册 `window.CD_ROOM3D_ROOMS.quarters` 生活舱场景定义（暖色居住区、上下铺、公告板、配电箱、净水器、储物柜、餐桌与程序化贴图）。
  - `co-detectives/room3d-medbay.js`：注册 `window.CD_ROOM3D_ROOMS.medbay` 医疗舱场景定义（青白瓷砖与药柜、病历档案柜、观察床与输液架、药品架、阿宁遗物台与药品冷藏柜）。
  - `co-detectives/room3d-depot.js`：注册 `window.CD_ROOM3D_ROOMS.depot` 物资库场景定义（水泥地面与警示线、遗体与腰带、带观察窗的内门、配给箱、空货架、地板盖板、备件箱与北侧检修暗门线索）。
  - `co-detectives/room3d-abandoned.js`：注册 `window.CD_ROOM3D_ROOMS.abandoned` 废弃区 B2 场景定义（十二个低温休眠舱、零号计划控制台、检修竖井、工具袋、通风总阀与定时旁路、旧宿舍床铺与刻字、应急梯门内侧）。
- **场景定义接口**：`{ id, bounds, eyeHeight, spawn:{x,z,yaw,pitch}, fog:{color,density}, hotspotRevealDist?, colliders:[{minX,maxX,minZ,maxZ}], anchors:{hotspotId:{x,y,z,dist?}}, build({THREE}) -> THREE.Group }`。
  - 中央控制室：`bounds x∈[-5.2,5.2], z∈[-3.8,3.8], height 3.2`；`eyeHeight 1.6`；`spawn (0, 2.95) yaw 0`；8 个热点锚点（总控台、广播台、办公桌、工具箱、台历、氧气表、气闸终端、B2 门）。
  - 生活舱：`bounds x∈[-4.4,4.4], z∈[-3.2,3.2], height 3.0`；`eyeHeight 1.6`；`spawn (0, 2.65) yaw 0`；6 个热点锚点（应急配电箱、净水器、何工的铺位、沈棠的铺位、阿贵的储物柜、公告板）；碰撞体对应两组上下铺、净水器、配电箱设备箱、储物柜与餐桌。
  - 医疗舱：`bounds x∈[-4.2,4.2], z∈[-3.0,3.0], height 3.0`；`eyeHeight 1.6`；`spawn (0, 2.55) yaw 0`；5 个热点锚点（病历档案柜、药柜、观察床、药品架、阿宁的遗物盒）；8 组碰撞体对应档案柜、药柜、洗手台、药品架、观察床、遗物台、西南清洗池与冷藏柜。
  - 物资库：`bounds x∈[-5.2,5.2], z∈[-4.2,4.2], height 3.4`；`eyeHeight 1.6`；`spawn (0, 3.45) yaw 0`；7 个热点锚点（遗体、内门、腰带、配给箱、空货架、地板盖板、备件箱）；6 组碰撞体对应遗体工作台、配给箱堆与西/东/北/西北货架。
  - 废弃区 B2：`bounds x∈[-6.0,6.0], z∈[-5.0,4.5], height 3.4`；`eyeHeight 1.6`；`spawn (0, 3.8) yaw 0`；6 个热点锚点（休眠舱组、旧宿舍床铺、应急梯门内侧、竖井出口、工具袋、通风总阀）；8 组碰撞体对应休眠舱护栏、零号计划控制台、竖井、总阀、旧宿舍床铺、西侧坍塌杂物、床边旧柜与入口废箱。
- **渲染与控制**：
  - `WebGLRenderer` + ACES 色调映射 + `PerspectiveCamera(70, aspect, 0.05, 80)`（`rotation.order='YXZ'`）；全部贴图由 Canvas 程序化绘制（`CanvasTexture`，`SRGBColorSpace`），不依赖外部图片，`file://` 下可直接运行。
  - `WASD` / 方向键移动；鼠标/单指在场景（含热点上）拖动环顾，带轻微惯性；触屏环境（`pointer: coarse` 或检测到触摸指针）显示左侧虚拟摇杆移动；`prefers-reduced-motion` 时关闭惯性。
  - 轴分离 AABB 碰撞（`PLAYER_RADIUS 0.3`），中央控制室配置总控台、广播台、办公桌、工具台、储物柜、木箱 6 组碰撞体。
  - HTML 热点按钮（`.room3d-spot`）每帧投影到屏幕，复用 `data-hotspot` / `data-role` / 点击委托与既有检查点弹窗；点击区域 ≥ 44px。**距离门槛**：热点锚点与相机在水平面（x/z）上的距离超过阈值时隐藏光标，走近才显示（已搜查热点同样隐藏）；默认 `2.0m`，可用场景定义 `hotspotRevealDist` 覆盖，单热点可用 `anchors[id].dist` 覆盖。
  - 全屏按钮（`.room3d-fs-btn`）位于 3D 房间左上角，视觉尺寸（字号、内边距、边框、高度）与右上角「已查 X/Y」徽标一致，并通过伪元素保留 ≥ 44px 触控热区；对 `.room3d-root` 调用 Fullscreen API（支持 webkit 前缀；浏览器不支持或禁用时隐藏按钮）；全屏时根节点铺满视口并按 `root` 尺寸重设渲染器与热点投影，按钮切换为「退出全屏」，退出后恢复嵌入尺寸；全屏中点击热点会先退出全屏再打开检查点弹窗，避免弹窗被全屏层遮挡；组件卸载时自动退出全屏。
  - 无实体渲染约束同 6.2：只存在房间几何、相机与 HTML 热点叠加层，不渲染玩家/队友/NPC 实体；相机位姿纯本地，不写入存档 `state`、房间行或联机同步。
  - 现场提示（`.scene-tip`）分段展示：3D 模式仅保留「靠近可调查物时显示光标」，不再展示 WASD/拖拽/摇杆操作长提示；搜查操作、身份门禁、联机换场、耗时、逃生门禁与供氧失败条件各占一行。
  - 现场提示支持点击标题行折叠/展开（`toggle-scene-tip`），折叠状态写入 `localStorage['co-detectives-scene-tip']` 并保存在 `ui.sceneTipCollapsed`，切换地点、重渲染与联机同步不会自动展开，也不影响队友端本地状态。
- **入口与偏好**：
  - URL `?room3d=1` / `?room3d=0` 覆盖 `localStorage['co-detectives-room3d']`（`'1'`/`'0'`）；未保存偏好时默认开启 3D（`'0'` 才视为关闭）；3D 模式下不展示视图切换按钮（不提供「退出 3D 漫游」，避免弱化核心亮点），仅在 3D 关闭时展示「开启 3D 漫游」入口，点击写入偏好并清除 URL 参数。
  - 仅当当前地点注册了 `CD_ROOM3D_ROOMS[location.id]`、偏好开启且 `CDRoom3D` 可用时启用；3D 启用时优先于全景，不挂载全景与 2D 场景图。
  - **降级链**：3D 不可用（无 WebGL / 引擎加载或初始化失败 / 上下文丢失）→ 提示「3D 房间不可用」并降级；非 WebGL 失败且全景可用时自动回退 360° 全景并提示已切换 360° 全景；无 WebGL、全景不可用或 `?pano=0` 时回退 2D 场景图，必要时隐藏对应切换入口。
  - 全部 5 个地点均已注册 3D 定义；切到未注册 3D 定义的地点（如定义被临时移除）自动卸载 3D 层并隐藏 3D 入口，切回已定义地点重新挂载并回到出生点；在已定义地点间切换复用同一 3D 层。进入 `abandoned` 仍遵循 `b2-door` 门禁解锁流程。
- **范围**：当前已实现中央控制室、生活舱、医疗舱、物资库、废弃区 B2 五套场景，覆盖《零号避难所》全部地点；未开启 3D 或降级时仍使用 360° 全景 / 2D 场景。

---

## 7. UI / 交互流程

1. **地点导航**：顶部保留地点标签（已开放地点可点击），锁定的 `废弃区 B2` 显示锁图标；点击锁定地点或场景中的 B2 应急梯门弹出 `b2-door` 面板，按 `steps` 逐项提示（缺保险丝/缺门禁卡/输入 4 位密码）。
   顶部栏 `.topbar` 保持吸顶；联机信息条 `.online-strip` 使用普通文档流，随页面滚动，不与顶栏争抢 `top: 0` 吸顶位。
2. **道具栏**：场景底部常驻 4 格道具栏（未获得置灰），点击道具查看获取来源；道具详情只展示名称、描述与「获取来源」，不展示「用途」，让玩家自行推理道具用法；对 `requiresItem` 热点无需手动拖拽，点击时如已持有自动使用并在弹窗展示 `lockedText`/结果；缺少时仅提示缺少的道具，不直接给出获取地点。行内多余提示（如 toast）同样不附带获取地点。
3. **密码线索原则**：密码/权限码必须由玩家主动调查获得；`puzzle.hint` 只复述规则或便签，不写出答案；案卷元信息（副标题、时代、简介）、热点名称与门禁面板不提前透露密码；台历本身点击后才展示天数，门禁权限码由玩家结合台历与 E08 规则推导。
4. **供氧倒计时**：顶部显示「供氧剩余 XX 分钟」（`budget - clock`）；恢复供氧后改为「供氧已恢复」并隐藏红色告警；倒计时归零且未恢复时进入失败结局层（展示 `供氧耗尽` 与「查看真相 / 重新调查」），禁止继续搜查/问话/结案。
5. **结案前置**：未恢复供氧时点击「提交结案」提示先关闭 B2 通风旁路；恢复后可正常提交，报告与复盘复用现有 `renderReport`/`getReplay`。
6. **学习成本**：帮助弹窗补充「本卷为密室逃脱模式：可持道具、开启门禁、恢复供氧；全景仅第一人称视角，不显示自己与队友实体」。
7. **案件列表**：`renderCases()` 自动读取 `CD_CASES`，case2 卡片展示封面、`案卷 002`、标题《零号避难所》、副标题、简介与人数/时长；不需要新增根页面登记（仍属合议侦探合集的案件）。

---

## 8. 联机同步规则

- 复用 `online.js` / `online-state.js` / `net.js` 与 `shared/online/*`，房间前缀仍为 `hg-`、最大 4 人；邀请链接沿用 `?case=zero-shelter&room=XXXX`，等待室 `caseId` 已支持任意案件。
- **共享状态增量合并**：
  - `inventory`：按道具 id 并集，首次获得者保留（重复拾取 idempotent）；
  - `flags`：按 flag 并集（只增不减）；
  - `doors`：`steps` / `open` 按步骤并集；`failures` 取较大值（仅用于提示）；
  - `timeOps`：按 opId 并集（与现状一致）；
  - `searched` / `evidences` / `interrogations` / `inferences` 沿用现状。
- 主机权威字段保持不变；成员通过现有 `sync.pushState` 提交动作结果，合并规则下不会互相覆盖；主机漂移检查需把新增共享字段纳入比较/补推。
- **道具共享**：任何成员拾取后全队可用；`useItem` 步骤任何成员可执行（`applyDoorItem` 记录 `by` 座位）。身份门禁热点仍按执行者所持身份判断（`roleOpts()`）；1~4 人下四种身份始终有人持有。
- **移动与门禁**：沿用现有 `propose-move` 共享移动提案；目标地点未解锁时主机/成员端均拒绝发起；门禁打开后所有人可移动。`abandoned-valve` 写入 `oxygen-restored` 后，所有端倒计时压力解除。
- **超时判定**：所有端由共享 `timeOps` + `flags` 本地推导 `isTimedOut`，不单独写结果字段，避免竞态。
- **不共享**：相机朝向、pano 节点、拖拽/惯性状态、道具栏选中态、热点高亮等纯本地状态。
- **推送完成回写（快速连续操作）**：`onPushApplied(next, status)` 的 `next` 是推送发起时的快照，不能直接覆盖当前本地 `state`。推送飞行期间本地可能已产生更新动作（例如快速 A→B→C 换场）；必须先用 `OS.mergeState(state, next, ...)` 合并后再交给 `applyServerState`，若合并结果比 `next` 更新则 `schedulePush` 补推。否则旧 B 推送完成会把本地回退到 B：若 C 的防抖推送尚未发出，之后会再次推出 B，最终停在 B；即使 C 已排队也会先闪回 B 再跳回 C。实时回调 `onState` 已有合并，问题点在 `onPushApplied`。
- **过渡遮罩不拦截操作**：`.scene-transition` 固定覆盖层使用 `pointer-events: none`，避免约 1.08 秒淡出期间吞掉点击（快速连续换场场景）。
- **竞态回归**：`test-online-e2e.js` 第 15 节通过假房间阻塞某次 `updateState`，阻塞期间继续移动到下一场景，再释放旧推送，断言界面不回退到上一场景且服务端终态为最新地点。

---

## 9. 资源清单（缺失时 `check-case` 仅告警）

目录：`co-detectives/assets/case-002/`

| 类别 | 文件 | 数量 | 状态 |
| --- | --- | --- | --- |
| 封面 | `cover.jpg` | 1 | **已生成**（1792×1024 JPG） |
| 人物肖像 | `portraits/{lu,he,shen,zhou,gui}.jpg` | 5 | **已生成**（768×1024 JPG） |
| 证物图 | `evidence/{e01..e14,t01..t07}.jpg` | 21 | **已生成**（1024×1024 JPG） |
| 道具图 | `items/{crowbar,fuse,card-b2,valve-handle}.jpg` | 4 | **已生成**（1024×1024 JPG） |
| 2D 降级场景 | `{control,quarters,medbay,depot,abandoned}.jpg` | 5 | **已生成**（1792×1024 JPG） |
| 360° 全景（2:1 equirect） | `pano/control.jpg`、`pano/quarters.jpg`、`pano/medbay.jpg`、`pano/depot-door.jpg`、`pano/depot-aisle.jpg`、`pano/abandoned-entry.jpg`、`pano/abandoned-valve.jpg` | 7 | **已生成**（2048×1024 JPG，2:1） |

美术风格：地下避难所 + 冷白应急灯 + 锈蚀金属 + 琥珀色警示条；废弃区偏冷青，生活舱偏暖黄，物资库阴冷；人物肖像为写实/半写实幸存者证件照风格，与 case1 民国风区分。

---

## 10. 校验与测试计划

### 10.1 `check-case.js` 扩展

- 自动加载全部 `case-*.js`（或显式 require case-001 与 case-002），两卷都跑现有校验。
- 新增校验：
  - `items` / `doors` / `panorama.nodes` / `exits` 引用一致性；`pano.node` 必须存在于所在 location 的 `panorama.nodes`，`yaw ∈ [-180,180]`、`pitch ∈ [-90,90]`；
  - `hotspot.item` / `requiresItem` 引用合法道具，道具不可重复产出；
  - 可达性模拟：从 `startLocation` 出发，反复收集可搜查热点（不限制 role）、道具、flags，按 `doors.steps` 顺序解锁门禁并扩展可达地点，直至收敛；要求所有地点、所有证物（含问话 `requires` 链）可达，`solution.requireFlags` 均能由某热点产出；
  - `clock.deadline` 与 `clock.budget` 合法；`solution.requireFlags` 引用的 flag 有产出来源；
  - puzzle 的 `reward` 不重复、`length === code.length`（沿用现有）。
- 现有 `rainy-study` 校验项保持通过。

### 10.2 自动化测试

| 文件 | 覆盖 |
| --- | --- |
| `test-core.js` | 新增 case2 纯逻辑：拾取/使用道具、`requiresItem` 门槛不误标 searched、B2 门三步（保险丝/门禁卡/错误密码扣时/正确解锁）、`moveTo` 锁定拒绝与解锁后首次移动扣时、`abandoned-valve` 写 flag、`submitReport` 缺 `oxygen-restored` 拒绝、超时后动作拒绝、恢复后不超时、幂等重放、`normalizeState` 存档兼容（case1 旧档仍可读）。 |
| `test-online.js` | `inventory/flags/doors/timeOps` 合并、并发拾取/开门、主机漂移补推、超时各端一致、无相机字段进入 state。 |
| `test-e2e.js` | 案件列表出现《零号避难所》卡片；`?case=zero-shelter` 进入；2D 降级模式下完整通关：控制室台历/办公桌 400 → 拾取道具 → 开门（保险丝+卡+0400）→ 废弃区 → 恢复供氧 → 提交结案；失败路径（构造超时状态）提示；case1 原有流程回归。 |
| `test-online-e2e.js` | 房主/成员选择 zero-shelter 建房、邀请链接带 `case=zero-shelter` 直达、道具与门禁共享、成员角色门禁（记录员话题）一致、供氧恢复同步；case1 回归。 |
| 全景烟测（可并入 `test-e2e.js`） | 有 WebGL 时 `canvas` 存在、热点按钮可点击、场景内无任何玩家/队友模型节点；`?pano=0` 强制 2D 降级正常；3D 初始化失败时自动回退 360° 全景并保留 2D 切换入口。 |
| 3D 房间烟测（`test-e2e.js` 第 18 节） | 未设置偏好时默认挂载 `room3d.js` + `room3d-control.js`：8 个热点投影、出生点全部隐藏/靠近才显示光标（远处热点保持隐藏）、点击热点打开检查点、拖动（含从热点起拖）转向且不误触弹层、W 前进被碰撞体阻挡、刷新回出生点、相机字段不落盘、全屏按钮进入/退出与画布尺寸同步、全屏中点热点自动退出并弹出检查点、3D 模式下隐藏退出按钮与视图切换行、3D 关闭时提供开启入口并写回偏好、临时移除地点 3D 定义后自动卸载/恢复、320px 窄屏不溢出且热点 ≥ 44px、`?room3d=0` 强制关闭、无 WebGL 降级 2D 并提示「3D 房间不可用」、非 WebGL 3D 初始化失败回退 360° 全景、独立触屏上下文展示虚拟摇杆且可拖动前进。 |
| 3D 房间烟测（`test-e2e.js` 第 19 节，生活舱） | 从控制室切到生活舱复用同一 3D 层、6 个热点与地点检查点一一对应、叠加层无实体节点、出生点全部隐藏、走近公告板光标才出现且远处热点保持隐藏、点击公告板/净水器打开对应检查点、从热点拖动转向不误触、刷新回出生点、W 前进被北墙阻挡、绕开餐桌走到净水器并拖动转向后光标可见、临时移除 3D 定义卸载后切回恢复、320px 窄屏不溢出且热点 ≥ 44px、相机字段不落盘。 |
| 3D 房间烟测（`test-e2e.js` 第 20 节，医疗舱） | 复用同一 3D 层与 canvas、5 个热点与地点检查点一一对应、叠加层无实体节点、出生点全部隐藏、走近观察床光标才出现且远处热点保持隐藏、点击观察床打开对应检查点、从热点拖动转向不误触、刷新回出生点、320px 窄屏不溢出且热点 ≥ 44px、W 前进被观察床碰撞体阻挡。 |
| 3D 房间烟测（`test-e2e.js` 第 21 节，物资库） | 复用同一 3D 层与 canvas、7 个热点与地点检查点一一对应、叠加层无实体节点、出生点全部隐藏、A 左移靠近遗体后光标才出现且远处热点保持隐藏、点击遗体打开对应检查点、从热点拖动转向不误触、刷新回出生点、320px 窄屏左移靠近后热点 ≥ 44px 且不溢出、回中轴 W 前进被北侧货架碰撞体阻挡。 |
| 3D 房间烟测（`test-e2e.js` 第 22 节，废弃区 B2） | 测试存档注入已解锁 `b2-door` 与道具后进入废弃区 B2 并复用同一 3D 层与 canvas、6 个热点与地点检查点一一对应、叠加层无实体节点、出生点全部隐藏、走近休眠舱组光标才出现且远处热点保持隐藏、点击休眠舱组打开对应检查点、从热点拖动转向不误触、刷新回出生点、320px 窄屏不溢出且热点 ≥ 44px、W 前进被休眠舱护栏碰撞体阻挡、相机字段不落盘。 |

### 10.3 验收标准

1. 1~4 人单机/联机均可完成《零号避难所》完整流程并得到评分/复盘。
2. B2 门禁、道具门槛、供氧倒计时/失败结局、恢复供氧前置均按本规范生效。
3. 全景模式第一人称 360° 观看 + 节点间走动；不出现自己或队友的任何实体/位置标记；相机状态不进入共享 state。
4. 无 WebGL 或 `?pano=0` 时 2D 降级完整可玩。
5. `node co-detectives/check-case.js`、`test-core.js`、`test-online.js`、`test-e2e.js`、`test-online-e2e.js` 全绿；《雨夜书房》无回归。

---

## 11. 实施顺序

1. **数据与校验**：`case-002-zero-shelter.js` 全量数据 + `check-case.js` 扩展（先跑通结构与可达性）。
2. **规则引擎**：`game.js` 扩展库存/道具门槛/门禁/flag/超时/requireFlags + `test-core.js`。
3. **2D UI**：`app.js` 道具栏、门禁面板、供氧倒计时/失败层、帮助文案 + `style.css`；`test-e2e.js`。
4. **联机同步**：`online-state.js` / `online.js` / `net.js` 聚合字段 + `test-online.js` / `test-online-e2e.js`。
5. **全景层**：vendor three.js、`pano.js`、`pano.js` 接入 `app.js`、`?pano=0` 降级、全景烟测。
6. **资源落地**：生成封面/肖像/证物/2D 场景/360° equirect 全景，回填热点坐标（`x/y` 与 `pano.node/yaw/pitch`），跑全量测试。
7. **版本号**：`index.html` / `index_ol.html` 增加 `case-002-zero-shelter.js`、`pano.js` 脚本引用并递增 `?v=YYYYMMDDx`。
8. **3D 房间默认视图**：`room3d.js` 通用模块 + 五套地点场景 + `app.js` 接入（默认开启、`?room3d=0` 关闭、3D→360° 全景→2D 降级链）+ `test-e2e.js` 第 18~22 节烟测。
9. **3D 房间全地点覆盖**：`room3d-medbay.js` 医疗舱 + `room3d-depot.js` 物资库 + `room3d-abandoned.js` 废弃区 B2，入口 HTML 引入脚本 + `SPEC.md` 6.4 节更新 + `test-e2e.js` 第 20/21/22 节烟测；`index.html` / `index_ol.html` 同步递增脚本版本查询串。

---

## 12. 新案件制作复盘与 SOP（Case 2 之后）

目标：后续只给一个主题，就能低返工地做出可上线的新 case。详细操作清单见本地 skill `.qoder/skills/co-detectives-case-author/SKILL.md`（随 `.qoder/*` 忽略，不随仓库分发），本条记录需要长期随仓库保留的原则。

### 12.1 返工最多的环节与对策

| 环节 | 本次踩坑 | 固化做法 |
| --- | --- | --- |
| 真相设计 | 先写数据后补推理，导致证物/问话与结案题对不上、红鲱鱼无排除链 | 动笔写 JS 前先产出“真相矩阵”：`热点/谜题 → 证物 → 推理配对 → 问话 requires → 结案题答案`，每列闭合且每条证物至少被一处消费 |
| 新玩法侵入旧案 | 道具/门禁/flag/倒计时直接写进共享逻辑，容易让《雨夜书房》回归 | 新字段全部可选并给默认值；`STATE_VERSION` 不升、`normalizeState` 兜底；引擎顺序固定为 `check-case` 校验 → `game.js` → `test-core`，再动 UI |
| 倒计时与存档 | 直接存 `timedOut` 结果，联机各端推导不一致 | 只同步共享 `timeOps` 与恢复 flag，截止状态由 `clock.deadline + deadlineFlag` 本地推导；所有动作入口统一检查超时 |
| 联机合并/漂移 | 新共享字段漏进 `online-state.js`，主机补推或成员丢进度 | 每加一个共享字段同步更新 `mergeState`、`checkHostDrift`、必要的 hooks，并补 `test-online.js`；联机回写必须合并当前本地状态（见 8 节） |
| 热点坐标 | 美术图与全景/3D 坐标最后才对，反复调热点 | 先定 hotspot id 与文案，2D `x/y` 与 `pano.node/yaw/pitch` 逐地点校准；3D 锚点 id 必须与热点 id 完全一致 |
| 答案泄露 | 结案题标题/选项、谜题 hint、门禁面板直接写出凶手/密码 | 文案审计作为独立步骤：标题用“哪些证据指向凶手”等中性表述，选项只描述事实，hint 只复述规则/便签，门禁面板不显示密码 |
| 测试后补 | 纯逻辑、联机、E2E 最后才凑，回归定位慢 | 五件套随功能同步扩：`check-case` / `test-core` / `test-online` / `test-e2e` / `test-online-e2e`；新案件在 E2E 里走完整通关与失败路径 |
| 缓存与登记 | 漏改 `index_ol.html` 或 `?v=`，旧脚本缓存导致线上表现不一致 | 每次改 JS/CSS 同步递增两个入口 HTML 的 `?v=YYYYMMDDx`；案件属于同一游戏内扩展，不改根 `index.html`/`rooms.html` 登记 |

### 12.2 从主题到上线的固定顺序

1. **主题 → 案件简报**：标题、`id`、难度/人数/时长、4 个固定身份（`inspector/forensic/expert/reporter`，只换名称/门禁）、死者与嫌疑人、地点、一句话真相、时间线、诡计、红鲱鱼、结案题、时钟预算与评分档。
2. **真相矩阵**：证物/问话/推理/结案题相互引用闭合；推理配对固定 2 证物、不卡进度不计分；身份门禁分布保证 1~4 人都有持有者且关键线索有替代路径。
3. **数据与契约**：写 `case-00N-<slug>.js`，跑 `node co-detectives/check-case.js` 到 0 error。
4. **引擎（如需要）**：可选项 schema → `game.js` → `test-core.js`，保证旧案不回归。
5. **UI 与美术**：2D 场景/封面/证物/道具/BGM，再补全景与 3D（如需），逐热点校准坐标；`?v=` 同步。
6. **文案审计**：专门一遍排查答案泄露与可达性。
7. **测试五件套**：全绿、无 `pageerror`/`console.error`/HTTP≥400，`shots/` 不入库。
8. **文档收尾**：更新本文件对应章节；仅当对外目录变化时才改根 `README.md`。

### 12.3 可直接复用的资产

- 标准案样板：`case-001-rainy-study.js`；密室/道具/门禁/倒计时/全景/3D 样板：`case-002-zero-shelter.js`。
- 数据契约：`check-case.js`（自动扫描 `case-*.js`）。
- 3D 房间规范：`.qoder/skills/room3d-escape-room/SKILL.md` 与 6.4 节。
- 联机同步约束：本文件第 8 节与 `online-boilerplate` skill。
