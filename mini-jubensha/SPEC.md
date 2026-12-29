# 迷你剧本杀 OL · 设计与剧本 SPEC

> 定位：3~6 人、单本 30~90 分钟、线索卡尽可能简单的小体量在线剧本杀合集。
> 非商用，供熟人朋友局自用；纯静态无构建，运行在 `mini-jubensha/`，复用 `shared/online/` 联机 SDK 与项目共用 Supabase `rooms` 表。

---

## 1. 框架与状态机

### 1.1 流程

```
claiming（认领角色，state.claiming = true）
  → reading（读本）
  → [ search(round r) → discuss(round r) ] × searchRounds
  → vote（投票）
  → reveal（复盘）
```

- 开局先进入认领角色阶段：展示本局全部角色，每位玩家点击认领一个角色；点击自己已认领的角色可取消认领，也可直接点击其他未认领角色换认领。全部角色被认领后，由房主点击「开始读本」才进入 `reading`（此时把认领结果写入 `state.roles` 并把 `claiming` 置为 `false`）。
- 所有推凶本共用同一套流程；`searchRounds` 可取 1 或 2；DSH 4 人短本统一为 1 轮 `public` 公开线索。
- 情感还原本（`kind: 'story'`，如 03《没拆的那封信》）走 `reading → discuss(1) 分享 → reveal`，跳过搜证与投票，复盘展示故事真相与信件原文。
- `state.step` 指向流程数组下标，房主通过 `MMG.advance` 推进；认领阶段不可推进 `step`，到达 `reveal` 后封顶不再前进。
- 进入 `discuss(round r)` 后线索不会自动全部公开：线索默认仅持有者可见，持有者可通过 `state.publicClues` 选择公开给全场或暂不公开；`reveal` 阶段 UI 才展示全部线索。
- 一局结束（`reveal`）后，房主可选择「回到房间」或「解散房间」：回到房间会把房间行状态改回 `waiting`（保留原房号、座位与当前剧本），房主与所有成员一起回到房间大厅，可重新选本再开一局；解散房间则关闭房间并让全员回首页。
- 每个阶段都有独立 ready 槽位（`ready[seat] = { step, at }`），推进到下一步后旧 ready 自动失效。

### 1.2 关键文件

| 文件 | 作用 |
| --- | --- |
| `scripts-data.js` | 全部剧本静态数据（`window.MMJ_SCRIPTS`），搜证阶段不请求网络 |
| `game.js` | 纯逻辑 `window.MMG`：校验、状态创建、确定性发牌、ready/投票/推进、合并、漂移检测、结果推导 |
| `net.js` | 薄适配器：`jbs-` 房间前缀、最大 6 人、Supabase 凭据、兼容全局网络函数与 `BG.onlineState` 埋点 |
| `online.js` | `window.MMN`：`createSyncController` + hooks、等待室视图、房主自动选本、离席处理、`BG.onlineStart/onlineEnd` 埋点 |
| `render.js` | `window.MMR`：首页 / 等待室 / 对局各阶段 / 线索簿 / 角色一览 / 弹层 / 本地翻牌记录 |
| `index.html` / `style.css` | 移动端优先页面与样式（390×844 基准，兼容 320px） |
| `test-core.js` | Node 单测：数据校验、流程、发牌、ready/投票/结算、合并与补推判定 |
| `check-scripts.js` | Node 剧本质量校验：线索长度/地点分布、推理链支撑、时间线一致性、Wall Test 剧透检查、确定性发牌模拟（`<scriptId> --strict` 用于新本/重写本） |
| `test-e2e.js` | Playwright 端到端：真实 Supabase 建房/加入/开局/角色认领与取消/开始读本/翻牌零写请求/刷新恢复/离席/投票/复盘/回到房间 |

---

## 2. 低延迟搜证设计（核心）

Supabase 有延迟，因此把搜证阶段尽量做成本地行为：

1. **剧本与线索静态打包**：全部角色本、线索、真相都在 `scripts-data.js` 中，打开页面后搜证、讨论、复盘均不再请求剧本内容。
2. **确定性发牌，零同步**：
   - 分配种子：`deal:<state.seed>:<scriptId>:<gameNo>:<round>`；
   - 每轮线索先经种子化 Fisher-Yates 洗牌，再按座位轮流分配（默认每人每轮 1 条）；
   - 各端使用同一份 `state.seed` 计算，结果天然一致，不需要传输发牌表。
   - `searchMode: 'public'`（如 6 人本《夜场》）不做分配，本轮线索直接作为可翻牌卡片展示。
3. **翻牌纯本地**：翻牌状态只写 `localStorage`（key 形如 `mj:flip:<scriptId>:<gameNo>:<seed>:<round>:<clueId>`），不触发任何网络请求；刷新后本地翻牌记录保留。
4. **最少网络动作**：
   - 每个阶段每人最多 1 次 `ready` 推送；所有玩家（含房主）点击「我读完本了」后立即通过 `sync.pushState` 提交，保证各端「已读」计数一致；
   - 房主自己的 `vote` 只存在本地 state，直到房主点「推进阶段」时随新状态一次推送；
   - 成员 `vote` 通过 `sync.pushState` 提交，按 `at` 时间戳合并，冲突自动重试；
   - 持有者切换线索「公开给全场 / 暂不公开」时立即通过 `sync.pushState` 提交，按 `clueId` + `at` 合并；
   - 玩家认领 / 取消认领 / 换认领角色时立即通过 `sync.pushState` 提交，按 `roleId` + `at` 合并；全部认领后房主点「开始读本」写入 `roles` 与 `claiming: false`；
   - 房主点击推进阶段（`advance`）时一次性写入新 `step`（以及房主本地暂存的 vote）；
   - 复盘页房主点击「回到房间」时通过 `sync.returnToWaiting` 把房间行改回 `waiting`（保留座位并预选本局剧本），所有成员收到等待室状态后自动回到大厅。
5. **不把结算写入 state**：`reveal` 的结果由 `MMG.resultInfo(state, script)` 基于 `state.votes` 与静态剧本实时计算，避免揭晓先后竞态与额外写入。
6. **选择性公开**：`searchMode: 'deal'` 的线索默认仅持有者可见；持有者可在搜证或讨论阶段公开给全场、或收回为暂不公开，其他玩家看不到未公开线索内容与正文。`discuss(round)` 展示已公开线索与自己的暂不公开线索；「线索簿」同理，`reveal` 阶段才展示全部线索回顾。
7. **公开线索短本**：DSH 01/02/04/05/06 原剧本线索仅 3~5 条，采用 `searchMode: 'public'` 单轮公开全部线索，不再拆分发牌；这 5 本已完成线索扩写至各 8 条（4 人平均每人 2 条），翻牌依然只写本地 `localStorage`，无任何网络请求。
8. **情感还原本**：03《没拆的那封信》标记 `kind: 'story'`，流程为读本 → 分享 → 复盘，状态机与其他剧本一致（仅流程长度不同），不产生搜证、投票字段写入。

### state 结构（对局中）

房主权威字段（`MMG.HOST_FIELDS`）：

```js
{
  schema: 1,
  scriptId: 'stopped-clock',
  phase: 'playing',
  claiming: true,          // true = 认领角色中；房主开始读本后为 false
  step: 2,                 // 流程下标
  seed: 123456789,         // 发牌种子
  gameNo: 1,
  startedAt: 1766800000000,
  seats: ['甲', '乙', '丙'], // 下标 = 座位
  roles: ['lu', 'shen', 'gu'], // 认领完成后与座位对齐的角色 id
  departed: { 2: true },   // 离席座位
  ready: { 1: { step: 2, at: 1766800010000 } }, // 成员动作（房主本地可暂存自己的）
  votes: { 0: { target: 'shen', at: 1766800020000 } },
  publicClues: { c2: { by: 1, on: true, at: 1766800030000 } }, // 线索公开状态，by 为持有座位
  claims: { gu: { by: 0, on: true, at: 1766800005000 } } // 角色认领状态，by 为认领座位
}
```

- 共享 state 中**不包含** `truth` / `result` / `culpritId` 等剧透字段。
- 认领阶段 `roles` 为空、`claiming: true`，所有角色展示给玩家自行认领；每人同时只能持有一个有效认领，取消认领保留 `on: false` 时间戳防止旧快照复活。
- 等待室 state 只有 `{ schema: 1, pending: { scriptId } }`。
- 合并规则：`MMG.mergeState` 主机字段（含 `claiming` / `roles` / `step` 等）以权威端为准（房主本地 / 成员远端）；`ready` / `votes` 按座位、`publicClues` 按 `clueId`、`claims` 按 `roleId` 逐个取 `at` 较新者，相等时保留本地；`departed` 取并集。只有 `publicClues` 条目 `by` 与线索实际持有座位一致且 `on: true` 时才视为公开；只有 `claims` 条目 `on: true` 时才视为有效认领。
- 补推判定：
  - 房主 `checkHostDrift` 对比 `HOST_FIELDS`（键顺序无关），远端被旧快照覆盖时自动补推；
  - 成员 `checkOwnMismatch` 检查自己的 `ready` / `votes` 以及 `publicClues` / `claims` 中 `by === 自己座位` 的条目是否在远端丢失或更旧，必要时补推。
- 等待室保护：`beforeWaitingPush` 阻止等待室状态覆盖已 `phase: 'playing'` 的房间。

---

## 3. 数据 schema

```js
{
  id: 'slug',                 // 唯一 id
  title: '名称',
  players: 3,                 // 3~6，必须等于 roles.length
  kind: 'story',              // 可选：仅情感还原本填写，流程跳过搜证与投票
  duration: '35~45 分钟',
  difficulty: '新手友好',
  category: '本格推凶',
  tags: ['本格', '推凶'],
  genre: '推凶',
  description: '列表简介',
  source: { author, license, repo, note },
  searchRounds: 2,            // 1 或 2
  searchMode: 'deal',         // 'deal' 按座位分配 | 'public' 全部公开翻牌
  cluesPerPlayer: 1,
  voteQuestion: '谁杀害了……？',
  story: { title, setting, background, incident, victim, scope, rules }, // scope 保留在配置中，当前不在读本页渲染
  roles: [{
    id, name, age, profession, gender,
    desc,           // 公开简介
    now,            // 现状
    background,     // 当晚经历
    secret,         // 秘密（仅自己可见）
    knows: [],      // 你知道的事
    goals: [],      // 目标
    play: ''        // 扮演提示（可选）
  }],
  clues: [{ id, round, location, title, text }],
  truth: {
    culpritId,      // 对应 roles[].id
    accident: false,
    recap,          // 真相叙述
    chain: [],      // 关键证据链
    timeline: [{ at, who, doing }], // who 可为角色 id 或留空
    after: [],      // 后续（可选）
    closing: '',    // 收尾语（可选）
    letterTitle: '',// 情感还原：复盘信件标题（可选）
    letter: ''      // 情感还原：复盘信件原文（可选）
  }
}
```

校验要求（`test-core.js` 自动检查）：

- `roles.length === players`，角色 id 唯一且包含 `truth.culpritId`（情感还原 `kind: 'story'` 的 `culpritId` 为空字符串）；
- 线索 id 唯一，`round` 在 `1..searchRounds` 内；情感还原 `searchRounds: 0` 且 `clues: []`；
- `searchMode: 'deal'` 时每轮线索数 = `players × cluesPerPlayer`（6 本原创 3 人本已完成线索扩写：`thirteenth-floor` 每人每轮 3 条、其余 5 本每人每轮 2 条，线索正文控制在 80 字内；3 个 fusion 4 人本也已扩写至各 16 条（每人每轮 2 条，正文 ≤80 字）；6 本原创 5 人本已扩写至各 20 条（每人每轮 2 条，正文 ≤80 字）；新本/重写本推荐每人每轮 2~3 条）；`searchMode: 'public'` 的 DSH 01/02/04/05/06 与 6 人本《夜场》均已扩写（DSH 各 8 条、4 人平均每人 2 条；《夜场》18 条、6 人平均每人 3 条，正文均 ≤80 字）；
- 每个角色至少具备 `name / profession / background / secret`。

质量校验（`check-scripts.js`，新本/重写本跑 `node check-scripts.js <id> --strict`）：

- 线索正文 ≤ 80 字、地点不集中在单一房间、无近似重复线索；
- 每条 `truth.chain` 至少被 1 条线索字面支撑；
- `truth.timeline` 按时间升序、`who`/`doing` 完整、真凶出现在时间线中且覆盖死亡时间窗口；
- 剧透隔离启发式：非凶手角色本不出现断言式凶手表述，单角色文本对推理链覆盖 < 55%（Wall Test）；
- 确定性发牌模拟：同 seed 每座位获得 `cluesPerPlayer` 条、覆盖本轮全部线索且不重不漏。

现有 3 个 fusion 4 人本角色仅提供 `background / secret` 等基础字段；DSH 01~06 角色包含完整 `now / knows / goals / play`。UI 已做空值兼容。

---

## 4. 已收录剧本（22 本，覆盖 3/4/5/6 人）

| id | 名称 | 人数 | 轮次/模式 | 类型 | 来源/许可 |
| --- | --- | --- | --- | --- | --- |
| `stopped-clock` | 停摆的钟表店 | 3 | 2 轮 / deal | 本格推凶 | 本项目原创 |
| `glass-greenhouse` | 玻璃花房 | 3 | 2 轮 / deal | 情感推理 | 本项目原创 |
| `paper-moon` | 纸月亮 | 3 | 2 轮 / deal | 治愈系推理 | 本项目原创 |
| `rented-memory` | 租借回忆 | 3 | 2 轮 / deal | 软科幻推凶 | 本项目原创 |
| `thirteenth-floor` | 第十三层 | 3 | 2 轮 / deal | 本格推凶 | 本项目原创 |
| `twilight-ferry` | 末班渡船 | 3 | 2 轮 / deal | 本格推凶 | 本项目原创 |
| `audit-midnight` | 商业谋杀案：零点审计 | 4 | 2 轮 / deal | 现代商战推凶 | MIT · 人生海海内容组（`w93139/ai-jubensha-fusion`） |
| `ash-locked-room` | 神秘的书房：灰烬密室 | 4 | 2 轮 / deal | 古宅密室推凶 | MIT · 人生海海内容组（`w93139/ai-jubensha-fusion`） |
| `seventh-code` | 校园谜案：第七码 | 4 | 2 轮 / deal | 校园绑架还原 | MIT · 人生海海内容组（`w93139/ai-jubensha-fusion`） |
| `dsh-photo-studio` | 拾光照相馆 | 4 | 1 轮 / public | 照相馆推凶 | MIT · MaxNull（`Max-Null/dsh-jubensha` 01） |
| `dsh-midnight-radio` | 深夜电台 | 4 | 1 轮 / public | 电台推凶 | MIT · MaxNull（`Max-Null/dsh-jubensha` 02） |
| `dsh-unopened-letter` | 没拆的那封信 | 4 | 情感还原（无搜证/投票） | 情感还原 | MIT · MaxNull（`Max-Null/dsh-jubensha` 03） |
| `dsh-three-medicines` | 三支药 | 4 | 1 轮 / public | 医院推凶 | MIT · MaxNull（`Max-Null/dsh-jubensha` 04） |
| `dsh-vault-copper-tape` | 金库的铜带 | 4 | 1 轮 / public | 金库密室推凶 | MIT · MaxNull（`Max-Null/dsh-jubensha` 05） |
| `dsh-annual-party` | 年会那晚 | 4 | 1 轮 / public | 职场推凶 | MIT · MaxNull（`Max-Null/dsh-jubensha` 06） |
| `blackout-inn` | 白塔民宿·停电夜 | 5 | 2 轮 / deal | 台风夜推凶 | 本项目原创 |
| `echo-ward` | 回声病房 | 5 | 2 轮 / deal | 医疗情感推凶 | 本项目原创 |
| `flooded-gallery` | 涨潮的画廊 | 5 | 2 轮 / deal | 闭展夜推凶 | 本项目原创 |
| `midnight-bakery` | 午夜面包房 | 5 | 2 轮 / deal | 老街午夜推凶 | 本项目原创 |
| `silent-auction` | 无声拍卖会 | 5 | 2 轮 / deal | 暗标调包推凶 | 本项目原创 |
| `snowbound-border` | 雪封驿站 | 5 | 2 轮 / deal | 暴风雪山庄 | 本项目原创 |
| `night-show` | 夜场 | 6 | 1 轮 / public（全部公开） | 剧团推凶/还原 | MIT · MaxNull（`Max-Null/dsh-jubensha` 07） |

> 原创 3 人本共 6 本（`stopped-clock` + 5 本扩充）、原创 5 人本共 6 本（`blackout-inn` + 5 本扩充），均按 2 轮发牌设计，用于补齐人数覆盖；6 本原创 3 人本已全部完成线索扩写（`thirteenth-floor` 每人每轮 3 条、共 18 条；其余 5 本每人每轮 2 条、共 12 条），6 本原创 5 人本已全部完成线索扩写（每人每轮 2 条、共 20 条）。3 个 fusion 4 人本为两轮确定性发牌，已扩写至各 16 条（每人每轮 2 条）；DSH 01/02/04/05/06 按 1 轮公开线索收录并已扩写至各 8 条（4 人平均每人 2 条），6 人本《夜场》保留 1 轮公开模式并已扩写至 18 条（6 人平均每人 3 条），二者均保留原短本的真相时间线；其中 03《没拆的那封信》为无凶手/无搜证的情感还原本，走独立的“读本 → 分享 → 复盘”流程，复盘额外展示信件原文。
>
> 说明：网盘渠道的 3/5 人本仅完成目录探测（百度网盘返回 31360、夸克网盘返回 31001，访客身份无法下载），因此本轮 10 本均为原创；如后续获得可下载的授权/自用文件，可按第 2 节 schema 转换后增量收录。

---

## 5. 其他待采集资源

### 5.1 Max-Null/dsh-jubensha（已全部收录）

该仓库 MIT 许可下的 `cases/01`~`cases/06` 四本已全部转换收录（id 见第 4 节），`cases/07-夜场` 为 6 人本已收录为 `night-show`。转换中仅做结构归一：去除 markdown 加粗、将 `supports` 推理留在 `truth`、将 03 的 `object_text` 放入复盘信件原文；未新增原剧本设定；后续《夜场》线索扩写与时间线逻辑修订见 §10。后续如原仓库更新，可按下述流程增量同步并跑 `test-core.js` / `test-e2e.js`。

### 5.2 其他公开/来源资源（待核验许可与质量）

- **AGPL 许可的 6 人本**（`murderMysteryGame` 类仓库）：体量大、规则偏欧美派对式，若引入需评估与本框架形态差异（通常更适合 DM 主持）；仅朋友自用可接受，但仓库内保留 notice。
- **无明确许可的 5 人本**（如 `lockedroom-ai` 类仓库）：技术/内容可参考，但无 LICENSE 时默认保留所有权利；仅个人自用了解，不建议直接打包分发。
- **网盘 / 民间盗版资源**（用户明确非商用、自用可接受）：优先仅做本地离线参考，不入库分发；如需入库，建议只保留改写后的剧本骨架、注明来源，并避免公开转发原始文件。
- **原创扩充（已落地）**：3 人本、5 人本已各扩充至 6 本（新增 5 本 3 人本 + 5 本 5 人本），体量约 35~90 分钟；6 本原创 3 人本已完成线索扩写（每人每轮 2~3 条、正文 ≤80 字）；4 人本中 DSH 01/02/04/05/06 已扩写至各 8 条（单轮公开，4 人平均每人 2 条），3 个 fusion 4 人本已扩写至各 16 条（每人每轮 2 条）；6 本原创 5 人本已扩写至各 20 条（每人每轮 2 条）；6 人本《夜场》已扩写至 18 条（单轮公开，6 人平均每人 3 条）。

### 5.3 资源筛选标准

- 人数 3~6，单局 1~2 小时内（小体量优先 30~70 分钟）；
- 推凶本或还原本均可，但结构要能拆成「读本 → 1~2 轮搜证 → 讨论 → 投票 → 复盘」；
- 线索卡尽量简单：单卡一段文字、信息点单一、不依赖复杂道具/音频/视频；
- 无 DM 也能玩：真相、时间线、证据链齐全；角色秘密不依赖主持人临场给信息。

---

## 6. 后续迭代计划

1. **剧本扩充**：当前 3/4/5/6 人本分别为 6/9/6/1 本；下一步优先补充 6 人本，使各人数至少 2~3 本可选，并继续参考 `dsh-jubensha` 的 03 情感还原本模式引入非推凶短本。
2. **角色分配选项**：等待室增加“随机/手动选角”或允许房主重掷角色（需谨慎处理剧透与公平）。
3. **轻量计时**：读本/讨论阶段可选 5/10/15 分钟本地倒计时（仅房主控制，不增加高频同步）。
4. **搜证体验**：可选显示其他玩家已翻牌数量（本地显示，不强同步）；支持线索卡“标记/收藏”本地筛选。
5. **复盘增强**：支持复制复盘文本、导出本局投票统计、生成结局海报（纯本地 canvas）。
6. **6 人本适配**：继续支持 `searchMode: 'public'` 与多轮公开搜证，降低 6 人局网络动作数。
7. **测试**：补充 5/6 人 e2e 与多人并发投票/离席竞态用例；在弱网（延迟 500ms+）下回归搜证阶段写请求为 0。

---

## 7. 信任模型与剧透说明

- 本游戏面向熟人朋友局：**共享房间状态只包含公共信息**（谁在座、角色分配、当前阶段、ready、投票），不写入真凶、真相或任何人的角色秘密。
- 但全部剧本数据静态打包在浏览器可读取的 `scripts-data.js` 中，懂技术的人可以在源码/网络面板看到所有角色本与真相。这是为了搜证零延迟与零后端成本所做的取舍，**不是防作弊系统**；请玩家自觉只看自己的角色本。
- 投票结果在揭晓前不会暴露给其他玩家界面；但底层 `state.votes` 在 Supabase 房间行中可被同房间技术用户读取，同样按熟人信任模型处理。
- 房主离开会解散房间；成员离席后会被房主标记 `departed`，其未完成的 ready / 投票不再阻塞流程。

---

## 8. 测试方式

```bash
# 单测（无需服务）
node mini-jubensha/test-core.js

# 剧本质量校验（新本/重写本跑严格模式；全量可接受旧本风格提醒）
node mini-jubensha/check-scripts.js
node mini-jubensha/check-scripts.js thirteenth-floor --strict
node mini-jubensha/check-scripts.js glass-greenhouse paper-moon rented-memory twilight-ferry stopped-clock --strict

# 端到端（真实 Supabase，需要先启动本地静态服务 8123 端口）
node take-time/serve.js
node mini-jubensha/test-e2e.js
```

验收要求：

- `test-core.js` 全部通过（剧本字段完整性、流程、发牌确定性、ready/投票/结算、合并/漂移/补推判定、state 无剧透字段）；
- `test-e2e.js` 所有场景通过，且 `pageerror = 0`、`console.error = 0`、无 `HTTP >= 400`；
- e2e 明确验证：3 人本翻牌阶段**零网络写请求**、刷新后本地翻牌与座位恢复、线索默认仅持有者可见、公开/收回同步给其他玩家、未公开线索不泄露、离席后不计入投票、复盘揭示真凶、320px 无横向溢出、房主回到房间后全员同步回等待室且保留房号与座位、房主解散通知成员；4 人情感还原本（03）独立验证读本 → 分享 → 复盘、跳过投票与线索簿、复盘展示信件原文与回到房间。
- 截图输出在 `mini-jubensha/shots/`（已被 `.gitignore` 忽略，不提交）。

---

## 9. 平台登记清单（AGENTS.md SOP）

- 根 `index.html`：`GAMES` 末尾追加 `mini-jubensha` 条目（联机模式）。
- `rooms.html`：`GAMES` 追加 `{ key: 'jbs-', ... }`，与 `net.js` 的 `ROOM_PREFIX: 'jbs-'` 和 `MAX_PLAYERS: 6` 一致。
- `about-data.js`：更新 `updated`，在当前月份 `items` 顶部加入上线记录。
- `README.md`：项目一览表加行，联机对战版列表补条目并更新计数。
- `admin.html`（本地文件，不在版本库）：`NAMES` 加 `'mini-jubensha': '迷你剧本杀OL'`。
- `.gitignore`：追加 `mini-jubensha/shots/*`。
- 页面已引入 `../track.js?v=YYYYMMDD` 并标记 `data-mode="online"`（`track.js` 仅在 `pages.dev` 域名真正发送请求）；房主端在真正开局时调用 `BG.onlineStart(玩家数)`、进入复盘时调用 `BG.onlineEnd(solved/unsolved/done)`、局中解散补报 `left`，并用 `mini-jubensha-track` 记录当前局 `room + startedAt + ended`，刷新恢复不重复上报，回到房间再开一局会重新上报。

---

## 10. 编剧心得与线索扩展指南

> 来源：《第十三层》线索扩充试点复盘（6 条 → 18 条，每人每轮 1 条 → 3 条，并补齐其他角色住处线索）。
>
> 落地进展：6 本原创 3 人本已全部按本指南完成扩写并通过严格校验——`thirteenth-floor` 18 条（每人每轮 3 条），`glass-greenhouse` / `paper-moon` / `rented-memory` / `twilight-ferry` / `stopped-clock` 各 12 条（每人每轮 2 条），并补齐住处/私人空间线索；4 人本中 DSH 01/02/04/05/06 已由 3~5 条长线索拆补为各 8 条短线索（单轮公开，4 人平均每人 2 条），3 个 fusion 4 人本已由 8 条补至各 16 条（每人每轮 2 条）并补齐真相时间线；6 本原创 5 人本已由 10 条拆补至各 20 条（每人每轮 2 条），补齐各本时间线缺失的行动者；6 人本《夜场》已由 5 条长线索拆补至 18 条（单轮公开，6 人平均每人 3 条），补齐角色行踪/秘密线索，并修正时间线行动者误标、21:40 散场与 22:00 谢幕时间冲突以及武斌口供不一致；以上均已通过严格校验。

### 10.1 核心心得

1. **扩线索的本质是拆信息密度，不是堆字数**。把一条 100+ 字、包含多个事实的长线索拆成多条 30~60 字、单卡只讲一个事实的短线索，玩家更容易复述、转述与交换，讨论中的信息差也更清晰；单纯拉长文案不会增加搜证乐趣。
2. **线索地点要覆盖所有嫌疑人住处**。旧版把雨衣撕口和画筒放在同一条 1204 室线索里，等于直接把嫌疑钉向真凶；给其余角色住处补上与其秘密/行动相符的线索（如周启明的旧门牌与收据、沈砚的测绘草图与相机照片），怀疑才会在玩家间流动起来，角色也更有被围攻/自证的压力。
3. **每人每轮 2~3 条是短本体量的上限附近**。3 人本每人每轮 3 条意味着一局个人手牌 6 条、全场 18 条；对 35~45 分钟短本已接近信息上限，再多会摊薄单条线索的存在感。扩展到 4~5 人本时建议优先每人每轮 2 条，让总池子随人数线性增长，而非一律拉到 3 条。
4. **每条线索要么服务推理链，要么服务人物关系**。新增线索前先问：它推进 `truth.chain` 的哪一步，或者让哪个角色多出可隐瞒/可交换的筹码？两者都不沾的线索大概率只是噪音。
5. **工具兜底不能替代通读**。`check-scripts.js` 严格模式能发现超长、地点集中、推理链缺支撑、时间线漏窗口、单角色本过度剧透，但它依赖字面重合，换种说法仍可能漏检。编剧仍要自己走一遍完整流程：只读一个角色本、只拿自己那几条手牌，看能否推出结论、会不会一眼锁死凶手。
6. **分步推广节奏**。先按试点模板改 1~2 本原创 3/5 人本，收集试玩反馈（重点看线索是否读不完、卡面是否过多、公开环节是否混乱），再批量推进；`public` 单轮公开本（DSH 01/02/04/05/06 与 6 人本《夜场》均已处理）的问题是“一轮看完”，优先拆长卡片并补足单点线索，而不是单纯增加总条数；3 个 fusion 4 人本则按 `deal` 两轮发牌补至每人每轮 2 条，并同步补齐了真相时间线；6 本原创 5 人本同样按 `deal` 两轮补至每人每轮 2 条（各 20 条），并顺带修复了时间线缺失 `who` 与个别物证描述不一致的问题。
7. **不硬扩，只在失衡时平衡**。不要为了追平其他本的条数强行加线索；只有在某名玩家的住处/秘密/关键物证明显过度集中时，才做平衡调整（移址、拆分或给其他角色补对应线索），且仍以满足推理链与人物关系为前提。

### 10.2 线索扩展操作清单

- **先拆后补**：把原有长线索按事实拆成单点短线索（每条正文尽量 ≤ 80 字），拆出的卡片要能独立阅读，避免“同上”“另一处”之类依赖上下文的措辞。
- **补齐住处/支线**：至少为每个主要角色安排 1~2 条与其住处、职业、秘密相符的线索；旧线索指向过于集中时，把其中一部分事实移到其他地点或角色身上。
- **数量对齐**：`deal` 模式每轮线索数 = `players × cluesPerPlayer`；改完同步更新 `story.rules`（写明每人每轮抽几条）与 `story.scope`（列出可搜地点）。
- **事实不越界**：新线索只使用角色本、真相与时间线中已有的事实，不引入与现有时间线或动机冲突的新设定。
- **保持冗余**：核心推理步骤至少 2 条路径可达（线索 + 角色公开信息也算），红鲱鱼要能被逻辑排除而不是靠猜。
- **强制校验**：`node mini-jubensha/check-scripts.js <id> --strict` 0 error 0 warn 后再跑 `node mini-jubensha/test-core.js`；涉及 UI/流程改动再跑 `test-e2e.js`。
- **试玩重点观察**：玩家是否有耐心读完手牌、是否出现“某条线索没人提”、公开线索阶段是否过载、真凶是否被单条住处线索一秒锁定、复盘时推理链能否逐条对应到线索。
