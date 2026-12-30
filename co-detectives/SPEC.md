# 合议侦探 · 设计与落地 SPEC（Case 002《零号避难所》 / Case 003《绣春刀》）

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
- **简介**：大灾变后，零号避难所。凌晨一点，总管陆衡被发现死在从内锁闭的物资库——内闩从里面落下，气闸记录显示当晚无人进出。两小时后，通风总阀又被手动切向早已封死的废弃区，储备氧气开始加速流失。四名幸存者组成的临时调查组，必须在供氧耗尽前查明：谁杀了总管，又是谁，想把零号计划的所有人全干掉。

### 1.1 核心真相（剧透，勿入游戏 UI）

- **真凶**：何志远（何工），机电班长，负责通风、供电与检修竖井。
- **凶器**：重型管钳（检修管钳），一击击中后脑致颅骨凹陷性骨折；作案后擦拭并藏进废弃区竖井旁的工具袋。
- **密室手法**：
  - 物资库内门只能从库内手动落闩，且陆衡按惯例每晚 22:40 独自进库盘点并自行落闩（T01、E02）。
  - 何工作为机电班长持有 **B2 应急梯机械应急钥匙**：22:35 从 L1 控制室旁机械锁打开应急梯门下到废弃区，不经过物资库气闸、不触发电子门禁（E14、E04）。
  - 何工从废弃区侧钻入旧检修竖井，22:50 顶开货架下地板盖板潜入物资库行凶，随后原路退回竖井，把管钳塞进竖井旁工具袋；回到废弃区后从内侧逃生推杆推开应急梯门返回 L1，全程无刷卡记录（E03、E13、E05）。
  - 内闩是陆衡自己落下的，所以门从内侧锁闭；凶手从未走门。
- **时间诡计**：全所 23:30 听到的“总管夜间讲话”其实是陆衡当天 18:10 录好、定时自动播放的录音（E07、T05），让人误以为总管 23:30 仍活着。实际死亡时间约 22:50（E01 推算 22:45–23:05）。何工的“23:00 后一直在生活舱和沈棠修净水器”的不在场证明因此毫无意义；沈棠还看见他 22:55 才到、满袖铁锈、虎口新伤（T02）。
- **动机**：陆衡为维持废弃区“零号计划”的 12 个低温休眠舱，长期削减生活区氧配额并签批“减员名单”；何工妻子阿宁半年前因此心肺衰竭去世（E10）。何工发现清零协议后决意复仇，扬言等陆衡死了就要干掉零号计划的所有人；他预设断氧，不惜把调查组与全所一起拖下水（E09、T04）。
- **03:00 切阀**：何工 22:36 在废弃区总阀上装了改造的机械定时器 + 拉索，定时在 03:00 拉开手动旁路，把通风切向有外壁裂缝的废弃区，储备氧气被大量抽走（E06、E11）。他此时在宿舍“睡觉”，制造不在场。
- **一句话真相**：何工借“B2 应急钥匙 + 检修竖井”绕过气闸完成密室杀人，用定时广播伪造死亡时间，又预设定时拉索切断供氧，企图用断氧除掉零号计划的所有人，不惜把调查组与全所一起拖下水。

### 1.2 完整时间线

| 时间 | 事件 |
| --- | --- |
| 18:10 | 陆衡在广播台录好 23:30 的“夜间讲话”，设定每日定时自动播放；老周在场。 |
| 21:40 | 何工以检修管井为由取走重型管钳；阿贵在配给站看见他背着工具包往控制室方向走。 |
| 22:00 | 沈棠给阿贵领了一板镇静剂（阿贵失眠）。 |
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

随身笔记条目为 `{ text, unlock }`：`unlock` 为单个触发键或数组（全部满足才显示），支持证物 id（`E01` / `T01`）、`item:<道具id>`、`spot:<热点id>`、`ask:<问话id>`。开场“案卷与身份”弹窗中各身份笔记为空白占位（不渲染未解锁文本），获得对应线索后重新打开即补记；单人模式展示全部 4 个身份，联机模式仅展示当前持有的身份。当前触发对应关系：
- **case2**：安全员 `E02+E04`、`E14`、`E13`；医官 `E01`、`E01`、`E10`；技师 `E03`、`E06`、`item:valve-handle`；记录员 `T01`、`E07`、`T04`。
- **case1**：警探 `E03`、`E03`、`spot:parlor-phone+ask:zhou-night`；法医 `E07`、`E01`、`E01+E03`；鉴证 `E06`；走访 `ask:bo-argue+ask:qiu-argument`、`E08`、`ask:su-relation`。

### 2.2 死者与嫌疑人

**死者**：陆衡（`lu`），52 岁，零号避难所总管 · 氧配额与配给制度制定者；`assets/case-002/portraits/lu.jpg`。
> 每晚 22:40 独自进入物资库盘点。01:00 被发现死于库内，内门从里落闩，后脑遭重击。

| id | 姓名 | 年龄 | 身份 | 简介 | 口供（表面不在场） |
| --- | --- | --- | --- | --- | --- |
| `he` | 何志远（何工） | 46 | 机电班长 · 通风与供电负责人 | 负责全所通风、供电与检修竖井，妻子阿宁半年前因氧配额削减病逝。**真凶**。 | 22:30 在通风机房巡检，22:45 回生活舱，23:00–01:00 与沈棠修净水器、听广播、睡觉；对 03:00 切阀一无所知。 |
| `shen` | 沈棠 | 38 | 药剂师 · 医疗舱值守 | 掌管药品与病历，曾帮何工查过阿宁的病历。 | 22:55 何工才到生活舱一起修净水器，23:30 一起听了广播；之后各自休息。 |
| `zhou` | 周守义（老周） | 57 | 广播员兼总管助理 | 负责广播与总管日常交接，01:00 发现遗体。 | 22:00–01:00 在控制室剪节目、值班，23:30 按时播了总管讲话。 |
| `gui` | 罗贵（阿贵） | 33 | 配给员兼库管员 | 管配给与库房；私藏了几箱罐头和香烟。 | 22:00 后一直在生活舱配给站，23:00 左右回铺睡觉；B2 卡一直在自己抽屉里。 |

所有嫌疑人均需至少 1 条问话（`check-case` 强制）。

嫌疑人可配置可选 `unlock` 条件数组（语法同 3.5 节条件，另支持 `visited:<locationId>` 表示已到访某地点），全部满足后才开放该嫌疑人的问话；未配置则始终开放。引擎在 `askQuestion` 中校验并返回 `suspectLock`，UI 显示锁定头像与提示。当前 case1 采用逐步开放：

| 嫌疑人 | 开放条件 | 说明 |
| --- | --- | --- |
| `zhou` 周福 | 无 | 开局即可问话（书房现场） |
| `gu` 顾怀之 | `visited:corridor` | 走访二楼走廊后开放 |
| `qiu` 林素秋 / `su` 苏曼卿 | `visited:parlor` | 走访客厅后开放 |
| `bo` 沈伯远 | `visited:courtyard` | 走访庭院后开放 |

case2 目前未配置嫌疑人级门槛（沿用话题级证物/身份门槛）。case1 话题门槛同步补齐：`zhou-fire` 需 `E07`、`zhou-see` 需 `E02`、`su-see` 需 `E13`，其余沿用原有话题证物与身份门槛。

---

## 3. 地点、全景视点、道具与门禁

### 3.1 地点

起点固定为 `control`（`startLocation: 'control'`）。地点按 `roomFlow`（见 3.5 节）顺序解锁，全部解锁后可自由往返；`abandoned` 另需通过 B2 门禁。每个地点的出口见 `exits`。

| id | 名称 | 初始 | 出口 | 说明 |
| --- | --- | --- | --- | --- |
| `control` | 中央控制室 | 起点 / 首站 | `quarters`、`medbay`、`depot`、`abandoned`(门禁锁定) | 总控台、气闸记录、广播台、总管办公桌、应急工具箱、B2 应急梯门。 |
| `quarters` | 生活舱 | 顺序解锁（E04 + E06） | `control` | 净水器、应急配电箱、各人铺位与公告板。 |
| `medbay` | 医疗舱 | 顺序解锁（生活舱 3 处热点） | `control` | 病历档案柜、药柜密码锁、观察床、阿宁遗物盒。 |
| `depot` | 物资库 | 顺序解锁（E10 + E12） | `control` | 案发现场：遗体、内门内闩、货架下检修盖板、备件箱、空货架。 |
| `abandoned` | 废弃区 B2 | 顺序解锁（E01 + E02 + E03）且需 B2 门禁 | `control` | 休眠舱组、竖井出口、工具袋、通风总阀、旧宿舍。外壁有未封闭裂缝，通风被切到这里会抽走储备氧。 |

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

### 3.5 地点顺序解锁（`roomFlow`，各案通用）

case1 / case2 / case3 均在 case 顶层声明 `roomFlow`，由引擎与 UI 统一处理，不新增 `state` 持久化字段（解锁状态由现有 `visitedLocations` / `evidences` / `searched` / `doors` / `flags` 等共享状态推导，兼容单机、联机与旧存档）：

```js
roomFlow: {
  mode: 'sequence',
  order: ['study', 'corridor', 'parlor', 'guestroom', 'courtyard'], // 必须覆盖全部地点且首个为 startLocation
  unlock: {                                                         // 首地点无需配置
    corridor: ['E01', 'E03'],                                       // 前一地点已访问 + 条件全部满足
    parlor: ['spot:corridor-photo', 'spot:corridor-rack', 'spot:corridor-carpet'],
    guestroom: ['E13', 'spot:parlor-clock'],
    courtyard: ['E09', 'E10']
  }
}
```

- 规则：`order[0]` 默认开放；`order[i]`（i>0）需 `order[i-1]` 已访问且 `unlock[order[i]]` 条件全部满足（数组为 AND）。已访问过的地点直接可回访（旧存档中已访问地点不追溯锁定）；未轮到或条件不足的地点锁定；全部依次解锁后自由进出。
- 条件语法复用随身笔记：`E01`/`T01`（证物）、`spot:<hotspotId>`（已搜查热点）、`ask:<interrogationId>`（已问话）、`item:<itemId>`（当前持有道具）、`visited:<locationId>`（已到访地点）、`flag:<flagId>`（已写入标记）、`door:<doorId>`（门禁已开启），房间解锁不使用消耗型道具。case3 的 `unlock` 全部使用 `door:`，实现「当前房间门禁不开、下一房间不解锁」的线性推进。
- 引擎：`hasRoomFlow / conditionMet / roomConditions / roomLockInfo / locationUnlocked` 导出到 `CDG`。`moveTo` 先判门禁再判顺序锁：
  - 未开门禁返回 `{ ok:false, locked:true, door, doorId, message }`；
  - `doorBlocksMove` 阻止从非 `connects.from` 地点直接进入 `connects.to`（如从物资库进入 `abandoned` 绕过 `b2-door`），只能从 `control` 侧走门禁；
  - 顺序锁定返回 `{ ok:false, locked:true, roomLock: info, location, message }`；`roomLockInfo` 对已访问地点返回 `null`。
- UI：地点标签依次判断门禁锁定与顺序未解锁；锁定的标签带锁图标、`is-locked`、`is-room-locked`、`data-room-locked="1"` 及 `aria-label`，门禁锁定优先展示。点击锁定地点仅 toast 提示（不弹换场提议），不扣时。`lockedDoorFor` 仅当前地点位于门禁连接两端时返回门禁面板入口。
- 联机：`proposeMove` 预检把 `roomLock` / `lockInfo` 传回，成员端点击锁定地点直接 toast，不打开换场提议弹层；双端从共享状态推导解锁并保持一致。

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
| E05 | 工具袋里的重型管钳 | 物证 | hotspot `abandoned-toolbag` | 钳口凹槽洗过的血迹呈阳性（O 型）；手柄黑色绝缘胶带与何工工具包同批。 |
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
| T04 | 沈棠口供：何工的恨意 | 证词 | interrogation `shen-motive` | 何工熟知阿宁病历；曾扬言等陆衡死了，就把零号计划的所有人全干掉。 |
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
| `inf-tool` | E05 + E13 | 管钳上的胶带、手套纤维、靴印均指向何工的工装与工具袋 | 物证 |
| `inf-motive` | E10 + E09 | 陆衡为保休眠舱削减生活区氧配额并签批减员，阿宁因此病逝 → 何工有复仇动机 | 动机 |
| `inf-threat` | E10 + T04 | 阿宁死后何工扬言“等陆衡死了，就把零号计划的所有人全干掉” → 与 03:00 切断供氧动机一致 | 动机 |
| `inf-sabotage` | E06 + E11 | 03:00 切换来自 B2 手动旁路，总阀上是何工的延时拉索 → 切断供氧是针对零号计划的预谋 | 供氧 |
| `inf-habit` | E02 + T01 | 总管每晚 22:40 进库盘点并自行落闩 → 内闩是死者自己落下的 | 密室 |
| `inf-rust` | T02 + E13 | 何工 22:55 满袖铁锈、虎口新伤，与竖井出口痕迹对应 → 他刚从竖井下来 | 矛盾 |
| `inf-red1` | E12 + E01 | 药房药品无缺失且尸检无中毒 → 排除沈棠下药杀人 | 死因 |
| `inf-red2` | T03 + E14 | 阿贵的 B2 卡仍在抽屉，机械应急钥匙归何工 → 能绕过门禁的是何工 | 门禁 |

### 4.5 结案表（7 题）

| 题 id | type | 答案 key | 选项要点 |
| --- | --- | --- | --- |
| `culprit` | single | `he` | 何志远 / 沈棠 / 周守义 / 罗贵 |
| `weapon` | single | `wrench` | 重型管钳（正）/ 镇静剂 / 氧气面罩 / 电缆 / 消防斧 |
| `lockedRoom` | single | `shaft` | 废弃区经竖井潜入、内闩由陆衡自行落下（正）/ 用阿贵门禁卡走气闸 / 长杆拨闩 / 自杀伪造 |
| `motive` | single | `anne` | 阿宁因氧配额削减与减员病逝，向陆衡及零号计划复仇（正）/ 争总管位 / 掩盖私卖配给 / 争执失手 |
| `timeTrick` | single | `broadcast` | 23:30 讲话为 18:10 定时录音，实际死亡约 22:50（正）/ 时钟调慢 / 低温加速尸冷 / 警报掩盖动静 |
| `keyEvidence` | multi | `['E03','E05','E07','E10','E11','E14']` | 6 项正确 + 干扰项 E02、E12、T03、T07 |
| `sabotage` | single | `he` | 03:00 切阀想干掉零号计划所有人的人：何志远（正）/ 沈棠 / 周守义 / 罗贵 |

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
roomFlow: {                               // 可选：地点顺序解锁（见 3.5，case1/case2 均使用）
  mode: 'sequence',
  order: ['control', 'quarters', 'medbay', 'depot', 'abandoned'],
  unlock: {
    quarters: ['E04', 'E06'],
    medbay: ['spot:quarters-powerbox', 'spot:quarters-he-locker', 'spot:quarters-purifier'],
    depot: ['E10', 'E12'],
    abandoned: ['E01', 'E02', 'E03']
  }
},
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
// Case 003 可选扩展（全部缺省不影响旧案）
victim: { id, name, age, label: '失踪者', ... }, // label 缺省为「死者」
noInterrogation: true,                   // 无嫌疑人/问话/传统问话题；UI 隐藏问话入口
navMode: 'doors',                        // 仅支持 doors：隐藏 .loc-tabs，改由场景内 portals 走门切换
// locations[] 增补
portals: [{ id: 'gate-to-hall', name: '正厅门', to: 'hall', doorId: 'hall-door', x: 0.5, y: 0.15 }],
hotspots: [{
  requires: ['flag:well-drained']        // 可选：条件全部满足前热点隐藏，且拒绝直接搜查
}],
// case 顶层密信（剧情/下一步引导）
letters: [{
  id: 'letter-gate',
  title: '门后留笺：万剑厅',
  from: '门缝短笺',
  text: '……',
  when: ['door:hall-door']               // 可见条件；空数组表示开局即收到
}],
// solution
requireFlags: ['oxygen-restored'],
requireFlagsText: '自定义结案前置文案'    // 可选；缺省沿用旧案硬编码文案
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
| `moveTo` 扩展 | 先查门禁：查找 `cd.doors` 中 `connects` 覆盖当前→目标且状态未 `open`，或从非 `from` 侧进入 `to`（`doorBlocksMove`）→ 返回 `{ok:false, locked:true, door, doorId, message}`；再查 `roomLockInfo`，锁定返回 `{ok:false, locked:true, roomLock, location, message}`；否则沿用原有首次到访扣 `move` 逻辑。 |
| `hasRoomFlow(cd)` / `roomLockInfo(state, cd, locId)` / `locationUnlocked(state, cd, locId)` | 顺序解锁判定：前一地点已访问且 `unlock` 条件全部满足；已访问地点与首地点始终解锁，未访问的后续地点返回锁定信息（`previousId/previousVisited/met/total/message`）。 |
| `conditionMet(state, cond)` / `roomConditions(state, cd, locId)` | 通用条件判断（证物/`spot:`/`ask:`/`item:`/`visited:`/`flag:`/`door:`）与目标地点条件进度列表；`conditionsMet` 支持条件数组。 |
| `hotspotVisible(state, cd, hotspot)` / `visibleHotspots(state, cd, loc)` | 按 `hotspot.requires` 派生热点可见性；`searchHotspot` / `solvePuzzle` 对隐藏热点返回 `{ok:false, hidden:true, error:'此处暂时没有可调查的内容'}`。 |
| `letterVisible(state, cd, letter)` / `visibleLetters(state, cd)` | 按 `letters[].when` 派生当前可见密信（不写入共享 state）。 |
| `isTimedOut(state, cd)` | `cd.clock.deadline` 存在且 `clock >= deadline` 且 `!hasFlag('oxygen-restored')`（具体 flag 可由 `clock.deadlineFlag` 指定，默认 `oxygen-restored`）。 |
| `submitReport` 扩展 | 先检查超时（返回失败）；再检查 `solution.requireFlags` 均已写入 `flags`，否则返回 `{ok:false, error: solution.requireFlagsText || '请先关闭 B2 通风旁路，恢复供氧', missingFlags}`。 |
| 所有动作函数入口 | 调用 `isTimedOut`，为真时返回 `{ok:false, error:'供氧耗尽', timeout:true}`。无 `clock.deadline` 的案件（如 case3）不会超时。 |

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
- **兼容**：`?case=zero-shelter` 才启用全景；`rainy-study` 没有全景数据，3D 不可用时直接回退 2D（见 6.5），其 2D 流程与测试保留。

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

### 6.5 雨夜书房 3D 房间漫游

- **定位**：为《雨夜书房》全部 5 个地点（`study`、`corridor`、`parlor`、`guestroom`、`courtyard`）提供与《零号避难所》一致的第一人称 3D 漫游交互（WASD/拖拽/触屏摇杆/全屏/靠近显示光标/无实体渲染/相机位姿不落盘）。默认开启，`?room3d=0` 或 `localStorage['co-detectives-room3d']='0'` 可退回 2D；因《雨夜书房》没有 360° 全景，3D 不可用时按降级链直接回退 2D 场景图，不提供全景切换入口。
- **文件**：
  - `co-detectives/room3d-study.js`：注册 `CD_ROOM3D_ROOMS.study` 雨夜书房（9 个热点：遗体、死者右手、房门与地毯、窗户、摔碎的怀表、书桌上的镇纸、壁炉、书桌抽屉、书架；`bounds x∈[-4.6,4.6], z∈[-3.8,3.6], height 3.2`；`spawn (0,2.9) yaw 0`；10 组碰撞体；书桌、书架、壁炉、倒地遗体、扶手椅、边柜等）。
  - `co-detectives/room3d-corridor.js`：注册 `CD_ROOM3D_ROOMS.corridor` 二楼走廊（3 个热点：墙上合影、雨伞架、走廊地毯；`bounds x∈[-5.6,5.6], z∈[-1.75,1.75], height 3.0`；`spawn (-4.7,0.55) yaw -78`；5 组碰撞体；走廊红毯、连排雨窗、画像与长凳、雨伞架、尽头玻璃门）。
  - `co-detectives/room3d-parlor.js`：注册 `CD_ROOM3D_ROOMS.parlor` 客厅（3 个热点：牌桌、电话、座钟；`bounds x∈[-5.0,5.0], z∈[-4.0,4.0], height 3.2`；`spawn (0,3.2) yaw 0`；8 组碰撞体；北窗、砖石壁炉、牌桌与吊灯、皮沙发、电话边桌、落地座钟）。
  - `co-detectives/room3d-guestroom.js`：注册 `CD_ROOM3D_ROOMS.guestroom` 顾怀之的客房（5 个热点：公文包、铜盆、衣架上的外套、书桌信件、床铺；`bounds x∈[-4.0,4.0], z∈[-3.2,3.2], height 2.9`；`spawn (0,2.65) yaw 0`；10 组碰撞体；雨窗、床铺、书桌与台灯、公文包、铜盆盥洗台、衣架外套、壁炉与书柜、书桌椅与边柜）。
  - `co-detectives/room3d-courtyard.js`：注册 `CD_ROOM3D_ROOMS.courtyard` 庭院与后廊（3 个热点：柴房、后廊泥地、书房窗下泥地；`bounds x∈[-6.0,6.0], z∈[-5.0,4.5], height 4.5`；`spawn (0,3.6) yaw 0`；5 组碰撞体；老宅立面与亮灯书房窗、花圃、柴房提灯与画轴、水缸石凳老树、半透明雨幕）。
  - 入口 `index.html` / `index_ol.html` 在 `room3d-abandoned.js` 之后、`app.js` 之前依次引入上述 5 个脚本；`app.js` 的 3D 挂载/偏好/降级逻辑通用，无需案件专项改动。
- **校验**：5 个房间 23 个热点锚点均满足「出生点 2m 内不显示光标、在碰撞体可达站位 2m 内俯仰角与距离合适」；书房按 W 直行停在书桌前可见镇纸热点，客厅按 W 直行停在牌桌前可见牌桌热点，客房按 W 直行停在书桌前可见信件热点。
- **测试**：`test-e2e.js` 第 1~12 节通过 `localStorage['co-detectives-room3d']='0'` 保留《雨夜书房》2D 回归；第 23 节验证书房 3D 挂载、9 个热点、出生点隐藏、W 走近书桌显示光标并打开检查点、热点拖动转向不误触、刷新回出生点、碰撞阻挡、相机字段不落盘；第 24 节验证走廊/客厅/客房/庭院 4 个地点切换与热点一一对应、320px 窄屏走近牌桌热点可见且 ≥44px。

### 6.6 绣春刀 3D 房间漫游

- **定位**：为《绣春刀》5 个地点（`gate` 前院、`hall` 万剑厅、`library` 藏书阁、`pharmacy` 药庐、`tower` 听风塔）提供第一人称 3D 房间；不配置全景，3D 不可用时按降级链直接回退 2D 场景图。
- **文件**：`room3d-gate.js`、`room3d-hall.js`、`room3d-library.js`、`room3d-pharmacy.js`、`room3d-tower.js`，分别注册 `CD_ROOM3D_ROOMS[locationId]`；锚点覆盖全部 20 个热点（含隐藏热点）与 8 个 portal id；古风程序化贴图，无实体渲染。
- **走门传送点**：`room3d.js` 读取当前案件 `caseDef` 的 location `portals`，按距离阈值渲染 `.room3d-portal[data-portal]` 光标（`往` / `锁`）；`portalAnchor` 依次匹配 `anchors[portal.id]`、`anchors['portal:'+id]`、`anchors[portal.to]`、`roomDef.portals[portal.id]`。点击 portal 回调 `onPortalTap` → `portalClick`：门禁锁定则打开门禁面板，顺序未解锁仅 toast，否则进入换场流程（联机进入提议/确认）。
- **动态热点过滤**：`rebuildOverlay` 使用 `G.hotspotVisible(currentState, currentCase, h)`，隐藏热点不生成 `.room3d-spot`；状态变化导致可见性改变时随 `syncRoom3d` 重建叠加层。
- **入口**：`index.html` / `index_ol.html` 在 `room3d-courtyard.js` 后引入上述 5 个脚本。

---

## 7. UI / 交互流程

1. **地点导航**：顶部保留地点标签（已解锁地点可点击）；门禁锁定或顺序未解锁的地点显示锁图标与 `is-room-locked` / `data-room-locked` 标记，门禁锁定优先；点击顺序未解锁地点仅 toast 提示前置进度，不弹换场提议。点击门禁锁定的 `废弃区 B2` 或场景中的 B2 应急梯门弹出 `b2-door` 面板，按 `steps` 逐项提示（缺保险丝/缺门禁卡/输入 4 位密码）。
   顶部栏 `.topbar` 保持吸顶；联机信息条 `.online-strip` 使用普通文档流，随页面滚动，不与顶栏争抢 `top: 0` 吸顶位。
2. **道具栏**：场景底部常驻 4 格道具栏（未获得置灰），点击道具查看获取来源；道具详情只展示名称、描述与「获取来源」，不展示「用途」，让玩家自行推理道具用法；对 `requiresItem` 热点无需手动拖拽，点击时如已持有自动使用并在弹窗展示 `lockedText`/结果；缺少时仅提示缺少的道具，不直接给出获取地点。行内多余提示（如 toast）同样不附带获取地点。
3. **密码线索原则**：密码/权限码必须由玩家主动调查获得；`puzzle.hint` 只复述规则或便签，不写出答案；案卷元信息（副标题、时代、简介）、热点名称与门禁面板不提前透露密码；台历本身点击后才展示天数，门禁权限码由玩家结合台历与 E08 规则推导。
4. **供氧倒计时**：顶部显示「供氧剩余 XX 分钟」（`budget - clock`）；恢复供氧后改为「供氧已恢复」并隐藏红色告警；倒计时归零且未恢复时进入失败结局层（展示 `供氧耗尽` 与「查看真相 / 重新调查」），禁止继续搜查/问话/结案。
5. **结案前置**：未恢复供氧时点击「提交结案」提示先关闭 B2 通风旁路；恢复后可正常提交，报告与复盘复用现有 `renderReport`/`getReplay`。
6. **学习成本**：帮助弹窗补充「本卷为密室逃脱模式：可持道具、开启门禁、恢复供氧；全景仅第一人称视角，不显示自己与队友实体」。
7. **案件列表**：`renderCases()` 自动读取 `CD_CASES`，case2 卡片展示封面、`案卷 002`、标题《零号避难所》、副标题、简介与人数/时长；不需要新增根页面登记（仍属合议侦探合集的案件）。
8. **问话开放**：未满足 `suspects[].unlock` 的嫌疑人头像置灰并带锁标记（`is-locked` / `data-locked="1"`），点击仅 toast 说明前置条件、不切换当前嫌疑人；问话弹层默认选中首位已开放嫌疑人，并随状态变化刷新锁定态。

9. **《绣春刀》走门 / 密信 / 无问话扩展**：
   - `navMode:'doors'` 时不渲染 `.loc-tabs`；2D 场景把 `portals` 渲染为 `.hotspot.portal-spot[data-act="portal"]`（带 `is-locked` 锁定态），3D 场景渲染 `.room3d-portal`。点击锁定门打开门禁面板；门禁已开但顺序未解锁时仅提示；可通行时走单机移动或联机提议/确认流程。
   - 底部导航的「问话」在 `noInterrogation` 案件隐藏，替换为「密信」按钮（`data-act="open-letters"`）；有未读密信时显示红点数字 `.letter-dot[data-letter-dot]`。查看后按案件写入本地 `localStorage['co-detectives-letters']` 已读 id，不进入共享 state；开局/读档/联机开局重置本地通知快照。
   - 密信弹层按最新在前展示已解锁密信，标注「新 / 最新 / 已读」；状态推进（开门、搜查、拾取道具、写入 flag）自动解锁新密信并推送小红点。
   - 新密信推送时同时播放 8-bit 夜莺音效（Web Audio 方波，三声短啼；1.2 秒防抖）；音效遵循全局音乐开关，关闭背景音乐或环境不支持时静默跳过且不报错。
   - 无 `clock.deadline` 时不渲染供氧倒计时、红色超时告警与失败结局层；`clock.budget` 仅用于评分。
   - 角色弹层在 `victim.label` 存在时使用「失踪者」等文案；`noInterrogation` 案件隐藏嫌疑人/问话 UI，`rolesModalHTML` 对空 suspects 做兜底。
   - 结案前置使用 `solution.requireFlagsText`（缺省保留「请先关闭 B2 通风旁路，恢复供氧」）；复盘仍复用 `getReplay` 与时间线。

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
- **移动与门禁**：沿用现有 `propose-move` 共享移动提案；`proposeMove` 预检门禁与 `roomFlow` 顺序锁，目标地点未解锁时返回 `roomLock` / `lockInfo`，发起端直接提示、不打开提议弹层；门禁或顺序条件满足后所有人可移动。`abandoned-valve` 写入 `oxygen-restored` 后，所有端倒计时压力解除。
- **超时判定**：所有端由共享 `timeOps` + `flags` 本地推导 `isTimedOut`，不单独写结果字段，避免竞态。
- **不共享**：相机朝向、pano 节点、拖拽/惯性状态、道具栏选中态、热点高亮、密信已读状态（本地按案件存储）等纯本地状态。
- **派生可见性**：热点 `requires`、密信 `when`、portal 门禁/顺序锁均由共享 state 推导，不新增共享字段；`updateAfterRemoteChange` 在 `location / 可见热点 / 可见密信 / 门禁 / 顺序锁 / 道具` 变化时执行完整重渲染，确保旧房间动态出现的新热点与密信红点同步到其他端。联机暗室/暗格等隐藏热点不得提前下发或渲染。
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

### 9.1 Case 003《绣春刀》资源清单

目录：`co-detectives/assets/case-003/`

| 类别 | 文件 | 数量 | 状态 |
| --- | --- | --- | --- |
| 封面 | `cover.jpg` | 1 | **已生成** |
| 失踪者肖像 | `portraits/yan-hanshan.jpg` | 1 | **已生成** |
| 证物图 | `evidence/{E01..E30}.jpg` | 30 | **已生成** |
| 道具图 | `items/{bronze-key,jade-fish}.jpg` | 2 | **已生成** |
| 2D 降级场景 | `{gate,hall,library,pharmacy,tower}.jpg` | 5 | **已生成** |
| 背景音乐 | `XiuChunDao.m4a` | 1 | **已生成** |

美术风格：明代古风 / 电影写实摄影（与 case1/case2 一致）/ 青灰砖木 / 暖黄灯火与冷月光；所有图片为本地 JPEG，BGM 为本地 M4A，无外部依赖。

---

## 10. 校验与测试计划

### 10.1 `check-case.js` 扩展

- 自动加载全部 `case-*.js`（或显式 require case-001 与 case-002），两卷都跑现有校验。
- 新增校验：
  - `items` / `doors` / `panorama.nodes` / `exits` 引用一致性；`pano.node` 必须存在于所在 location 的 `panorama.nodes`，`yaw ∈ [-180,180]`、`pitch ∈ [-90,90]`；
  - `hotspot.item` / `requiresItem` 引用合法道具，道具不可重复产出；
  - 可达性模拟：从 `startLocation` 出发，反复收集可搜查热点（不限制 role）、道具、flags，按 `doors.steps` 顺序解锁门禁并扩展可达地点，直至收敛；要求所有地点、所有证物（含问话 `requires` 链）可达，`solution.requireFlags` 均能由某热点产出；
  - `clock.deadline` 与 `clock.budget` 合法；`solution.requireFlags` 引用的 flag 有产出来源；
  - puzzle 的 `reward` 不重复、`length === code.length`（沿用现有）；
  - `roomFlow`：对象、`mode === 'sequence'`、`order` 非空且覆盖全部地点无重复、首地点等于 `startLocation`、`unlock` 仅配置非首地点、每项条件数组非空且引用存在；并检查 `spot:` / 证物 / 道具来源地点在顺序中早于目标地点，防止软锁；`order.slice(1)` 每项都必须有 `unlock`；`visited:` 条件需引用现存地点；
  - `suspects[].unlock`：可选非空条件数组，引用需存在（证物 / `spot:` / `ask:` / `item:` / `visited:`），不得依赖该嫌疑人自己的问话，且至少保留 1 名初始可问话的嫌疑人。
- Case 003 扩展校验：`victim.label` / `noInterrogation` / `navMode:'doors'` 合法性；每个地点 `portals` 非空且 `to` 存在、`doorId` 引用存在；热点 `requires` 数组非空且通用条件引用（含 `flag:`/`door:`）合法；顶层 `letters` 的 `when` 条件数组与唯一 id 校验；`roomFlow.unlock` 支持 `flag:`/`door:` 条件，可达性模拟按 `hotspot.requires` 过滤隐藏热点；`noInterrogation` 时允许省略 `suspects/interrogations`、`solution.culprit/weaponEvidence` 与传统问话题，并跳过相关校验。当前全量结果：`4275 项检查，0 错误，0 张资源待生成`。
- 现有 `rainy-study` / `zero-shelter` 校验项保持通过。

### 10.2 自动化测试

| 文件 | 覆盖 |
| --- | --- |
| `test-core.js` | 新增 case2 纯逻辑：拾取/使用道具、`requiresItem` 门槛不误标 searched、B2 门三步（保险丝/门禁卡/错误密码扣时/正确解锁）、`moveTo` 锁定拒绝与解锁后首次移动扣时、`abandoned-valve` 写 flag、`submitReport` 缺 `oxygen-restored` 拒绝、超时后动作拒绝、恢复后不超时、幂等重放、`normalizeState` 存档兼容（case1 旧档仍可读）；第 16 节覆盖 case1/case2 顺序解锁、旧存档已访问地点不追溯、顺序满足但门禁未开仍被拦截、从物资库不可绕过门禁；第 17 节覆盖 case1 嫌疑人逐步开放、引擎拒绝锁定问话、走访走廊/客厅后逐批解锁与旧存档已问话题幂等回看。 |
| `test-online.js` | `inventory/flags/doors/timeOps` 合并、并发拾取/开门、主机漂移补推、超时各端一致、无相机字段进入 state。 |
| `test-e2e.js` | 案件列表出现《零号避难所》卡片；`?case=zero-shelter` 进入；case1 开局仅周福可问话、点击锁定嫌疑人只提示不切换、走访全部地点后全部开放；2D 降级模式下按顺序解锁完整通关：初始顺序锁标签/点击提示、控制室台历/办公桌 400 → 拾取道具 → 补搜解锁条件 → 依次生活舱/医疗舱/物资库 → 回到控制室开门（保险丝+卡+0400）→ 废弃区 → 恢复供氧 → 提交结案；失败路径（构造超时状态）提示；超时重开后顺序锁仍生效；case1 原有 2D 流程回归（第 1~12 节关闭 3D 偏好）+ 第 23/24 节 case1 五地点 3D 漫游回归（通过测试存档注入顺序前置）。 |
| `test-online-e2e.js` | 房主/成员选择 zero-shelter 建房、邀请链接带 `case=zero-shelter` 直达、顺序未解锁时无法发起换场提议且不弹提议层、道具与门禁共享、成员角色门禁（记录员话题）一致、供氧恢复同步；case1 回归；第 15 节延迟旧推送不回退覆盖新的解锁流程。 |
| 全景烟测（可并入 `test-e2e.js`） | 有 WebGL 时 `canvas` 存在、热点按钮可点击、场景内无任何玩家/队友模型节点；`?pano=0` 强制 2D 降级正常；3D 初始化失败时自动回退 360° 全景并保留 2D 切换入口。 |
| 3D 房间烟测（`test-e2e.js` 第 18 节） | 未设置偏好时默认挂载 `room3d.js` + `room3d-control.js`：8 个热点投影、出生点全部隐藏/靠近才显示光标（远处热点保持隐藏）、点击热点打开检查点、拖动（含从热点起拖）转向且不误触弹层、W 前进被碰撞体阻挡、刷新回出生点、相机字段不落盘、全屏按钮进入/退出与画布尺寸同步、全屏中点热点自动退出并弹出检查点、3D 模式下隐藏退出按钮与视图切换行、3D 关闭时提供开启入口并写回偏好、临时移除地点 3D 定义后自动卸载/恢复、320px 窄屏不溢出且热点 ≥ 44px、`?room3d=0` 强制关闭、无 WebGL 降级 2D 并提示「3D 房间不可用」、非 WebGL 3D 初始化失败回退 360° 全景、独立触屏上下文展示虚拟摇杆且可拖动前进。 |
| 3D 房间烟测（`test-e2e.js` 第 19 节，生活舱） | 从控制室切到生活舱复用同一 3D 层、6 个热点与地点检查点一一对应、叠加层无实体节点、出生点全部隐藏、走近公告板光标才出现且远处热点保持隐藏、点击公告板/净水器打开对应检查点、从热点拖动转向不误触、刷新回出生点、W 前进被北墙阻挡、绕开餐桌走到净水器并拖动转向后光标可见、临时移除 3D 定义卸载后切回恢复、320px 窄屏不溢出且热点 ≥ 44px、相机字段不落盘。 |
| 3D 房间烟测（`test-e2e.js` 第 20 节，医疗舱） | 复用同一 3D 层与 canvas、5 个热点与地点检查点一一对应、叠加层无实体节点、出生点全部隐藏、走近观察床光标才出现且远处热点保持隐藏、点击观察床打开对应检查点、从热点拖动转向不误触、刷新回出生点、320px 窄屏不溢出且热点 ≥ 44px、W 前进被观察床碰撞体阻挡。 |
| 3D 房间烟测（`test-e2e.js` 第 21 节，物资库） | 复用同一 3D 层与 canvas、7 个热点与地点检查点一一对应、叠加层无实体节点、出生点全部隐藏、A 左移靠近遗体后光标才出现且远处热点保持隐藏、点击遗体打开对应检查点、从热点拖动转向不误触、刷新回出生点、320px 窄屏左移靠近后热点 ≥ 44px 且不溢出、回中轴 W 前进被北侧货架碰撞体阻挡。 |
| 3D 房间烟测（`test-e2e.js` 第 22 节，废弃区 B2） | 测试存档注入已解锁 `b2-door` 与道具后进入废弃区 B2 并复用同一 3D 层与 canvas、6 个热点与地点检查点一一对应、叠加层无实体节点、出生点全部隐藏、走近休眠舱组光标才出现且远处热点保持隐藏、点击休眠舱组打开对应检查点、从热点拖动转向不误触、刷新回出生点、320px 窄屏不溢出且热点 ≥ 44px、W 前进被休眠舱护栏碰撞体阻挡、相机字段不落盘。 |
| 3D 房间烟测（`test-e2e.js` 第 23 节，雨夜书房·书房） | 5 个地点均注册 3D 定义；未设置偏好时默认挂载 3D 层、9 个热点与地点检查点一一对应、叠加层无实体节点、藏 2D 场景图与全景、出生点全部隐藏、W 走近书桌光标才出现且远处热点保持隐藏、点击镇纸打开检查点、从热点拖动转向不误触、刷新回出生点、W 前进被书桌碰撞体阻挡、相机字段不落盘。 |
| 3D 房间烟测（`test-e2e.js` 第 24 节，雨夜书房·其余地点） | 切到走廊/客厅/客房/庭院复用同一 3D 层与 canvas、热点数 3/3/5/3 且与地点检查点一一对应、叠加层无实体节点、出生点全部隐藏且初始位姿来自场景定义、320px 窄屏客厅不溢出、W 走近牌桌后热点 ≥ 44px 可见。 |
| `test-core.js` 第 18 节（绣春刀） | 无问话/走门声明、开局仅第一封密信与 5 个初始热点、隐藏热点拒绝搜查不计时、未开门/顺序锁拦截、完整通关（开门码 7395/3975/4319/3752、铜钥消耗、玉鱼符不消耗、药炉 flag 使古井与暗渠铁栅出现热点、井底玉鱼符使书阁暗格出现、药庐取药签使书阁医案匣出现、书架使万剑厅暗格出现、星盘 2955 使暗室出现、救出庄主写 `master-rescued`）、14 封密信按节点解锁、30/30 证物、复盘无遗漏、6 组新增干扰推理配对、缺 `master-rescued` 拒绝结案、提交后关闭、无 deadline 不超时、全流程用时不超预算。 |
| `test-online.js` 第 19 节（绣春刀） | 联机开局密信与 5 个初始/隐藏热点派生、未开正门提议被门禁锁拦截、联机搜查与开门、双人提议/确认进入万剑厅、密信可见性随共享状态更新、已访问前院可回退、`mergeState` 保留门禁与 flags 且无需额外密信字段。 |
| `test-e2e.js` 第 25/26 节（绣春刀） | 第 25 节：无 `.loc-tabs`、无问话入口、有密信入口与初始红点、无供氧 UI；2D portal 走门（锁定→门禁面板→密码）、刷新恢复在厅、旧房间动态暗格、铜钥/玉鱼符门禁、药炉→古井/暗渠→书阁暗格/医案匣链、星盘→暗室→救庄主、剧情密信红点与 14 封密信收集、8-bit 夜莺音效（新密信触发、关闭音乐静默、重新开启恢复）、结案前置与 6 题全对/30 证物/S 评级、320px 不溢出；重开后 3D 前院 `.room3d-portal` 与 5 个 `.room3d-spot`、隐藏热点过滤、3D 320px 不溢出。第 26 节：注入全门开启与已访问状态后，在 3D 中依次经门传送点切换前院→万剑厅→藏书阁→药庐→听风塔，校验各房间可见热点/门户锚点一一对应（含新增剧情热点锚点）、隐藏热点过滤、叠加层无实体节点、全程无地点标签栏与 320px 不溢出。 |
| `test-online-e2e.js` 第 16 节（绣春刀） | 联机案卷选择第 3 张卡与邀请链接 `case=xiuchun-dao`、等待室 2 人、开局无地点标签/无问话/有密信红点、双端锁定 portal、双端查看密信清红点、双角色分工搜查 4 热点、双人确认开门进入万剑厅、开门密信推送、解锁藏书阁并调查书架后返回万剑厅双端动态出现供桌暗格、密信累计 4 封、320px 不溢出、服务端共享状态保留门禁且无额外 `letters` 字段。 |

### 10.3 验收标准

1. 1~4 人单机/联机均可完成《零号避难所》完整流程并得到评分/复盘。
2. B2 门禁、道具门槛、供氧倒计时/失败结局、恢复供氧前置均按本规范生效；case1/case2 地点按 `roomFlow` 顺序解锁，已访问可回访、旧存档不锁定，全部解锁后自由进出。
3. 全景模式第一人称 360° 观看 + 节点间走动；不出现自己或队友的任何实体/位置标记；相机状态不进入共享 state。
4. 无 WebGL 或 `?pano=0` 时 2D 降级完整可玩。
5. 《绣春刀》1~4 人单机/联机可完整通关：仅通过门/传送点切换房间、无 `.loc-tabs`、上一房间未解门禁不能进入下一房间、旧房间动态热点与 14 封密信按进度出现、新密信播放 8-bit 夜莺音效并遵循音乐开关、无问话且线索全部落在场景/书证中，剧情/干扰线索不阻断主流程，结案与 30/30 证物可达；`test-e2e.js` 第 25 节与 `test-online-e2e.js` 第 16 节通过。
6. `node co-detectives/check-case.js`、`test-core.js`、`test-online.js`、`test-e2e.js`、`test-online-e2e.js` 全绿；《雨夜书房》《零号避难所》无回归。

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
10. **雨夜书房 3D 房间**：`room3d-study.js` / `room3d-corridor.js` / `room3d-parlor.js` / `room3d-guestroom.js` / `room3d-courtyard.js` 覆盖 case1 全部 5 个地点，入口 HTML 引入脚本 + `SPEC.md` 6.5 节 + `test-e2e.js` 第 23/24 节烟测，原 2D 流程通过关闭 3D 偏好保留回归。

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
3. **数据与契约**：写 `case-00N-<slug>.js`，需要按序走访时补 `roomFlow`（见 3.5），跑 `node co-detectives/check-case.js` 到 0 error。
4. **引擎（如需要）**：可选项 schema → `game.js` → `test-core.js`，保证旧案不回归。
5. **UI 与美术**：2D 场景/封面/证物/道具/BGM，再补全景与 3D（如需），逐热点校准坐标；`?v=` 同步。
6. **文案审计**：专门一遍排查答案泄露与可达性。
7. **测试五件套**：全绿、无 `pageerror`/`console.error`/HTTP≥400，`shots/` 不入库。
8. **文档收尾**：更新本文件对应章节；仅当对外目录变化时才改根 `README.md`。

### 12.3 可直接复用的资产

- 标准案样板：`case-001-rainy-study.js`；密室/道具/门禁/倒计时/全景/3D 样板：`case-002-zero-shelter.js`；走门/无问话/动态热点与密信样板：`case-003-xiuchun-dao.js`（见第 13 节）。
- 数据契约：`check-case.js`（自动扫描 `case-*.js`）。
- 3D 房间规范：`.qoder/skills/room3d-escape-room/SKILL.md` 与 6.4 节。
- 联机同步约束：本文件第 8 节与 `online-boilerplate` skill。

---

## 13. Case 003《绣春刀》设计与落地 SPEC

> 定位：古风合作密室逃脱 / 纯解谜（方案 A：庄主失踪而非以凶案为核心），1~4 人，30~50 分钟。
> 重点：走门切换、线性房间解锁、旧房间动态出现新热点/道具、10 条剧情/干扰线索（每房 2 条）、14 封进度密信（含未读红点与 8-bit 夜莺音效）、全程无 NPC 问话。

### 13.1 故事与真相（含剧透）

- **id**：`xiuchun-dao`；**标题/副标题**：绣春刀 / 听风庄四门机括；**时代**：天启年间 · 京师听风庄；**难度**：困难；**模式**：`mode:'escape'`、`startLocation:'gate'`、`noInterrogation:true`、`navMode:'doors'`。
- **失踪者**：燕寒山（58 岁，听风庄庄主 · 前锦衣卫千户），`victim.label:'失踪者'`。
- **玩家身份**（固定 4 个 id）：`inspector` 锦衣卫百户、`forensic` 随行医官、`expert` 机关匠师、`reporter` 案牍书吏。`privateNotes` 随进度解锁线索提示，不直接写答案。
- **一句话真相**：大弟子叶知秋为盗《偷天换日》真本与御赐绣春刀，尾随庄主入听风塔并将其封死在塔顶暗室；药庐医女苏青鸾发现庄主未归，每夜经暗渠上塔、由窗棂送续命汤暗中维持其性命。玩家需解开四道机括门与塔顶星盘，救出庄主并以真本、取药签与庄主手书还原真相。
- **核心诡计**：
  1. 四门分别以四象、剑诀、医典、药方设数：正厅门 7395、藏书阁门 3975、药庐门 4319、听风塔门 3752；每个密码均可由对应房间内的书证/刻文推导。
  2. 塔顶星盘 2955 取自四门密码末位，由内而外排列（「四门既开，取四钥之末，由内而外，合为一锁」）。
  3. 动态链条：药炉改道（`well-drained`）→ 前院古井退水出现井底油布包 → 取得玉鱼符（`jade-fish`）→ 藏书阁出现暗匣取得 E13；藏书阁书架（`spot:library-shelf`）→ 万剑厅供桌暗格出现并取得药庐铜钥；解开星盘（`spot:tower-array`）→ 塔顶暗室出现并救出庄主（`master-rescued`）。
  4. 「绣春刀失窃」为叶知秋撬空剑匣制造的假象；真本与刀早已被庄主封存。
- **时间线**：三日前申时叶知秋借走抄本且未填归还日期 → 酉时庄主察觉调包，封存真本与绣春刀后独入听风塔查看星盘 → 戌时叶知秋尾随封死塔顶暗室、取走抄本并撬空剑匣 → 亥时苏青鸾循暗渠上塔听见暗室敲击声，未敢惊动 → 两日前起每夜三更经塔窗送续命汤并留取药签 → 今日清晨北镇抚司密令送达，调查组入庄。

### 13.2 地点、门禁与线性推进

| 顺序 | 地点 id | 名称 | 初始可见热点 | 隐藏热点（出现条件） | 相邻 portal（门禁） |
| --- | --- | --- | --- | --- | --- |
| 1 | `gate` | 前院 | `gate-east-lantern`(inspector,E01) / `gate-south-well`(E02) / `gate-west-rack`(expert,E03) / `gate-north-screen`(reporter,E04) / `gate-west-wall`(E21) | `gate-well-bundle`（`flag:well-drained`，E05+`jade-fish`）；`gate-drain-grate`（`flag:well-drained`，E22） | `gate-to-hall`（`hall-door` 7395） |
| 2 | `hall` | 万剑厅 | `hall-scroll`(reporter,E06) / `hall-altar`(E07) / `hall-missing`(inspector,E09) / `hall-ledger`(E23) | `hall-compartment`（`spot:library-shelf`，E08+`bronze-key`，expert）；`hall-guard-post`（`spot:hall-missing`，E24） | `hall-to-gate`；`hall-to-library`（`library-door` 3975） |
| 3 | `library` | 藏书阁 | `library-shelf`(E10) / `library-medbooks`(forensic,E11) / `library-ladder`(reporter,E12) / `library-burnt-scrap`(E25) | `library-cache`（`item:jade-fish`，E13）；`library-medcase`（`spot:pharmacy-cabinet`，E26） | `library-to-hall`；`library-to-pharmacy`（`pharmacy-door`：`bronze-key` 消耗 + 4319） |
| 4 | `pharmacy` | 药庐 | `pharmacy-prescription`(forensic,E14) / `pharmacy-cabinet`(E15) / `pharmacy-furnace`(expert,E16 + `flag:well-drained`) / `pharmacy-herb-jars`(E27) / `pharmacy-pawn-note`(E28) | 无 | `pharmacy-to-library`；`pharmacy-to-tower`（`tower-door`：`jade-fish` 不消耗 + 3752） |
| 5 | `tower` | 听风塔 | `tower-inscription`(E17) / `tower-window`(inspector,E20) / `tower-array`（puzzle 2955，奖励 E18） / `tower-lamp-oil`(E29) | `tower-chamber`（`spot:tower-array`，E19 + `flag:master-rescued`）；`tower-old-plan`（`spot:tower-inscription`，E30） | `tower-to-pharmacy` |

- `roomFlow`：`mode:'sequence'`、顺序 `gate→hall→library→pharmacy→tower`，`unlock` 依次为 `door:hall-door`、`door:library-door`、`door:pharmacy-door`、`door:tower-door`。已访问房间可回退，未访问的后续房间必须前一房间已访问且对应门已开；门禁锁优先于顺序锁提示。
- `portals` 同时驱动 2D 门按钮、3D portal 光标与联机提议；`quest` 无地点标签栏。

### 13.3 道具、证物与推理

- **道具**：`bronze-key` 药庐铜钥（开门消耗）、`jade-fish` 玉鱼符（开门不消耗，同时开启书阁暗匣）。
- **证物 E01~E20（主线与原有线索）**：E01 东灯七字 / E02 南井三字 / E03 西架九字 / E04 北屏五字 / E05 井底玉鱼符 / E06 四诀剑谱 / E07 供桌灰痕 / E08 药庐铜钥与短笺 / E09 空剑匣 / E10 药典卷次与夹层短笺 / E11 针脉卷次 / E12 借阅簿 / E13《偷天换日》真本与藏刀图 / E14 青鸾药方 / E15 药柜取药签 / E16 地火渠闸 / E17 塔顶铭碑 / E18 星盘机括匣 / E19 燕寒山手书 / E20 塔窗绳痕与药渍。
- **证物 E21~E30（新增剧情 / 干扰线索，每房 2 条，不计入结案关键证物）**：E21 西墙断箭与鞋印 / E22 暗渠铁栅碎篾 / E23 侧案账册与当票 / E24 顾铁衣值夜木牌 / E25 铜盆残纸 / E26 苏青鸾医案 / E27 炉边乌头药罐 / E28 购参字条与便签 / E29 塔梯长明灯与参片 / E30 塔壁旧机括图。
  - 叙事作用：E21+E24 洗清顾铁衣监守自盗嫌疑（被叶知秋调离并击晕夺牌）；E23+E28 解释柳三娘账目亏空与典簪购参是为庄主配续命汤；E27+E26 说明乌头减半入汤意在止痛安神而非下毒；E25 暗示叶知秋夺书献刀动机；E22+E29 串起每夜经暗渠提篮上塔送药路线；E30 说明暗室原为可自外锁闭的闭关静室。
- **推理配对（18 组）**：原 12 组 `inf-gate-ew`(E01,E03) / `inf-gate-sn`(E02,E04) / `inf-hall`(E06,E07) / `inf-key`(E10,E07) / `inf-med`(E10,E11) / `inf-pharm`(E14,E15) / `inf-drain`(E16,E05) / `inf-truebook`(E12,E13) / `inf-fish`(E05,E13) / `inf-alive`(E15,E19) / `inf-fake`(E09,E13) / `inf-rule`(E17,E18)；新增 6 组 `inf-guard`(E21,E24) / `inf-account`(E23,E28) / `inf-sedative`(E27,E26) / `inf-scrap`(E25,E12) / `inf-basket`(E22,E29) / `inf-plan`(E30,E19)。

### 13.4 密信（`letters`，14 封）

| id | 标题 | 来源 | 可见条件 |
| --- | --- | --- | --- |
| `letter-order` | 密令：查听风庄 | 北镇抚司 | 开局（`[]`） |
| `letter-gate` | 门后留笺：万剑厅 | 门缝短笺 | `door:hall-door` |
| `letter-ledger` | 账房留笺 | 柳三娘 | `spot:hall-ledger` |
| `letter-guard` | 护院自述 | 顾铁衣 | `spot:hall-guard-post` |
| `letter-library` | 书阁借阅条 | 听风庄旧仆 | `door:library-door` |
| `letter-hall-key` | 书架夹层短笺 | 无名短笺 | `spot:library-shelf` |
| `letter-pharmacy` | 药庐门签 | 门侧药签 | `door:pharmacy-door` |
| `letter-medcase` | 青鸾医案 | 苏青鸾 | `spot:library-medcase` |
| `letter-well` | 药庐急笺 | 苏青鸾 | `flag:well-drained` |
| `letter-cache` | 书阁暗匣提醒 | 苏青鸾 | `item:jade-fish` |
| `letter-tower` | 塔前铭文抄录 | 塔门石刻 | `door:tower-door` |
| `letter-tower-plan` | 匠作旧录 | 听风庄匠作 | `spot:tower-old-plan` |
| `letter-array` | 星盘暗室 | 塔顶机括 | `spot:tower-array` |
| `letter-rescue` | 庄主手书 | 燕寒山 | `flag:master-rescued` |

密信负责阶段目标与下一步引导（如开门后提示新区域、书架后提示回厅暗格、药炉后提示古井、取得玉鱼符后提示书阁暗匣、救出庄主后收束真相），并穿插柳三娘、顾铁衣、苏青鸾、匠作等剧情补完；文案不直接写出密码。新密信出现时播放 8-bit 夜莺音效，红点未读数累加，打开密信后清零。

### 13.5 结案表与评分

| 题 id | 答案 | 要点 |
| --- | --- | --- |
| `truth` | `tower` | 庄主被叶知秋困在听风塔暗室，苏青鸾暗中送药续命 |
| `who` | `ye` | 叶知秋（大弟子） |
| `motive` | `steal` | 欲盗真本与绣春刀，被庄主察觉后先下手 |
| `supply` | `medicine` | 苏青鸾借暗渠与窗棂药篮送续命汤 |
| `codesSource` | `a` | 四象方位、剑谱四诀、医典卷次、药方君臣佐使 |
| `keyEvidence` | `['E13','E15','E19']` | 真本与藏刀图、取药签、庄主手书（干扰项 E05/E02/E07） |

- `solution.requireFlags:['master-rescued']`、`requireFlagsText:'请先解开听风塔青铜星盘，进入暗室救出庄主'`。
- `clock`：`budget:100`，无 `deadline`；耗时 `search:2 / question:2 / move:2 / wrongCode:3`；时间档 S≤86 / A≤96 / B≤110 / C；评分 `question 60 + time 20 + evidence 20`，S≥90 / A≥75 / B≥60 / C≥0。全流程 30 次搜查（60）+ 主线最小折返 9 次移动（18）共 78 分钟；E2E 含额外回访路径 12 次移动共 84 分钟，仍在 S 时间档与 100 分钟预算内；10 条剧情/干扰线索只影响全收集与推理配对，不改变 `keyEvidence` 计分；解题失败按 wrongCode 扣时且受玩家座位隔离。
- **音效**：`app.js` 使用惰性 `AudioContext` 方波振荡器播放三声短促夜莺啼叫（1.2 秒防抖），仅在 `musicEnabled()` 为真时触发；关闭音乐时保持密信红点与 toast，但不播放音效。

### 13.6 测试与验收补充

- `node co-detectives/check-case.js`：4275 项检查，0 错误，0 张资源待生成。
- `node co-detectives/test-core.js`：556 项断言（含第 18 节绣春刀全流程、30 证物、14 密信与 6 组新增干扰推理配对）。
- `node co-detectives/test-online.js`：426 项断言（含第 19 节联机走门/密信）。
- `node co-detectives/test-e2e.js`：606 项断言（含第 25 节绣春刀单人 2D/刷新/3D 走门/BGM/夜莺音效与第 26 节五地点 3D 切换及新增锚点）。
- `node co-detectives/test-online-e2e.js`：257 项断言（含第 16 节绣春刀联机走门/双端动态暗格/密信/BGM）。
- 关键验收：全程无 `.loc-tabs`、无问话入口；未开门不能进入下一房间；旧房间动态热点/密信仅由共享状态推导，联机合并后双端同步；剧情/干扰线索不阻塞主线且全部可收集；夜莺音效仅在新密信出现且音乐开启时播放；320px 无横向溢出；页面无 `pageerror` / `console.error` / HTTP≥400。
