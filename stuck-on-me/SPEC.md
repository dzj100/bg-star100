# 贴我头上（Stuck On Me）— 额头贴词派对推理 规格说明（v1.0 已确认）

纯文字版额贴猜词联机桌游，接入本站 Supabase 房间体系。
每位玩家额头贴一个词（自己看不到，别人都看得到），面前有 24 张候选词卡牌架；
轮流用"是/否"问题提问、全桌回答、本地翻倒排除，抢先猜中自己额头词得分；猜错玩偶爆炸。

- 项目目录：`stuck-on-me/`
- 房间前缀：`stuckonme-`（用户可见 4 位房间号），最多 8 人
- 命名空间：`window.SOM`（规则层 `game.js`，词库 `words.js`）/ `window.SOR`（渲染层 `render.js`）/ `window.SON`（联机层 `online.js`）
- 参考原作：Steam《Stuck On Me》（Flintfeather，2026-12-10），规则见 §1
- **核心改动**：原作语音提问/口头回答 + 图片卡牌 → 本站**纯文字词库**，同时提供两种提问模式：
  - **线下语音（默认）**：玩家自行口头提问/回答，系统只负责回合、计时、翻牌、猜词与跳过，不记录问题和答案；
  - **线上文字**：打字/快捷问题提问 + 全桌各自按钮回答。
- 状态：**v1.0 已确认（2026-12-18），下一步按 §12 并行开工**

---

## 1. 原作规则拆解（复刻依据）

- 2~8 人围桌，每人额头贴一张自己看不到的牌，全桌其他人都能看到。
- 每人面前有 24 张候选牌卡牌架，自己的额头牌一定在这 24 张中。
- 发牌后先看别人额头的牌：别人额头的牌不可能是自己，可直接在卡牌架上翻倒。
- 回合：当前玩家问一个关于自己额头牌的"是/否"问题 → 全桌其他玩家给出四种回答之一（是 / 不是 / 算吧 / 不知道）→ 提问者翻倒被排除的卡牌 → 跳过（轮到下一位）或猜测。
- 猜测：选一张仍立着的牌确认。猜对 → 撒彩带、得分，本局剩余时间只负责回答别人；猜错 → 玩偶爆成棉花，标准规则每局仅 1 次猜测机会，之后只能回答。
- 卡牌架只剩 1 张时自动提示"仅剩最后一张"（可重新立起任意一张取消）。
- 最后机会：场上只剩最后一名未猜中玩家时，该玩家只有最后一次提问 + 猜测机会；跳过则本局结束。
- 计分：猜中得分，越快分越高；标注第一个猜中、第二个猜中、快速猜中加分；每局结算颁发"最快猜测 / 最少提问"奖励；整场按总分定胜负。
- 生命模式（可选）：每人 3 个气球，猜错只破 1 个，气球未破完可继续猜，破了 3 次才成为"只能回答"。
- 每局获胜者戴王冠；无人猜中则王冠空缺。
- 卡包：20 个主题卡包 + 大杂烩（汇总全部词条）。

---

## 2. 产品范围

### 2.1 本期做

- 2~8 人联机房间（4 位房间号、邀请链接、复制/分享），仅等候室可加入。
- 纯文字词库（内置多个主题词包 + 大杂烩），房主在等候室选卡包。
- 24 张候选牌卡牌架（本地翻牌，不共享翻牌状态），含"仅剩最后一张"本地提示。
- 线下语音模式（默认）：口头提问/回答，系统只保留回合、计时、翻牌、猜词/跳过与结算；行动者无需提问即可直接猜词或跳过，不设「我问完了」按钮。
- 线上文字模式：文本提问 + 全桌四选一按钮回答。
- 轮转回合、猜中 / 猜错（爆炸）、标准模式（1 次机会）与生命模式（3 气球）。
- 最后机会、局间结算、整场结算、每局王冠、最终排名。
- 计分：极简计分——猜中 +1，本局首个猜中者额外 +1（+2）；奖项仅展示（见 §3.5）。
- 再来一局、刷新重连、断线补拉、房主推进、成员离席处理。
- 移动端优先布局、轻量动效（翻牌、爆炸、彩带）。

### 2.2 不做

- 不内置语音聊天 / 文字聊天频道（线上文字模式用结构化的"问题 + 四选一回答"；线下语音模式由玩家自行面对面或使用其他语音工具交流，系统不录音、不记录问答）。
- 图片卡牌 / 美术素材（纯文字词卡 + CSS/SVG）。
- 创意工坊 / 自定义卡包 / 照片卡组。
- 观战席、中途加入（开局后不可加入）、排行榜持久化。
- 服务端权威反作弊：词随共享状态广播，采用本站"朋友间信任模式"（UI 只渲染自己的私有视图）。

---

## 3. 规则模型

### 3.1 基础定义

- 昵称：1~12 个 Unicode 码点，允许重名，以座位区分；存 `localStorage['stuckonme-name']`。
- 座位号 `0..n-1`（2≤n≤8），房主永远 seat 0；座位按 `seatIndex` 映射。
- 发牌（`dealRound`）：
  - 从所选卡包词池（去重后）随机取 n 个**互不相同**的词作为各座位秘密牌 `cards[seat]`。
  - 每人的卡牌架 `racks[seat]`：24 张互不相同的词（词池不足 24 时取全池），且必含自己的 `cards[seat]`；其余从卡包剩余词中随机抽取。
  - 所有玩家共用同一词池，卡牌架各自独立（可出现与他人的候选重叠）。
- 状态角色（每人本局之一）：
  - `solving` 求解中（默认）
  - `solved` 已猜中：不再获得回合；线上文字模式仍可回答按钮，线下语音模式可继续口头帮大家回答
  - `out` 已出局（标准模式猜错，或生命模式气球耗尽）：不再获得回合；同样保留回答能力
  - `departed` 已离席：不获得回合、不参与计分；从当前状态跳过
- "活跃求解者" = 未离席且处于 `solving` 的玩家。
- 回答资格：
  - 线上文字模式 = 未离席且不是当前提问者的**所有**玩家（含 solved / out），写 `answers[seat]`；
  - 线下语音模式 = 系统不收集回答，`answers` 始终为空、`canAnswer` 恒为 false。
- 回合行动者 = 当前 `turn.seat`；只有行动者可提问（仅线上文字）、跳过、猜测；只有行动者提交的问题/行动会被 host 采纳。

### 3.2 卡牌架（本地私有）

- 翻牌状态**不进入共享状态**，仅保存在本人设备 `localStorage['stuckonme-rack']`（按 `房号+gameNo+round+seat` 分组，开新局时清理旧键；可加"重置卡架"）。
- 初始全部立着；点击单张翻倒/重新立起；支持按住拖过多张连续翻倒（移动端可逐张点击）。
- 立着只剩 1 张时高亮该牌并弹「仅剩最后一张卡牌」轻提示；重新立起任意一张即取消提示。
- 发出猜测时只能选当前仍立着的牌（UI 约束）；**引擎校验**只校验猜的词属于 `racks[seat]`（见 §3.4）。

### 3.3 回合流程（host 状态机）

设置项 `settings.askMode` 控制提问模式：`'voice'`（线下语音，默认）或 `'text'`（线上文字）。
一局内维护当前回合 `turn = { n, seat, step, lastChance, question }`，`n` 从 1 递增；
线下语音沿用 `step='ask'` 作为初始结构兼容，但 host tick 与 UI 完全忽略提问/回答阶段，不设「我问完了」按钮。

**线上文字模式**：

1. **ask（提问阶段）**：轮到行动者 seat。
   - 行动者输入问题（1~40 码点，去首尾空白）或点快捷问题芯片填入后发送 → 写自己的 `asks[seat] = { n, text, at }`；或直接跳过 → 写 `acts[seat] = { n, type:'pass', at }`。
   - host tick 检测到 `asks[seat].n === turn.n` → 进入 `step='answer'`，`qCount[seat]++`，记录 `turn.question`，重置 `deadline = hostNow + turnTime*1000`。
2. **answer（回答阶段）**：展示问题给全桌。
   - 所有有资格的回答者各自从 `是 / 不是 / 算吧 / 不知道` 选一个（可改选，直到本回合结束）→ 写 `answers[seat] = { n, value, at }`。
   - 行动者在本地翻牌；任意时刻可提交行动：
     - 跳过 → `acts[seat] = { n, type:'pass', at }`
     - 猜测 → `acts[seat] = { n, type:'guess', word, at }`（`word` 必须是 `racks[seat]` 中的词；必须先提问进入 answer 阶段）
   - host tick 处理行动：
     - `pass` → 结束本回合，轮到下一位活跃求解者；若 `turn.lastChance` 为真则直接结算本局（原因 `lastChancePass`）。
     - `guess` → 判定（§3.4），写入 `lastReveal`，按结果更新状态/计分，再结束本回合或本局。
3. **超时**（房主时钟）：
   - `deadline = 本回合开始/进入 answer 时 + turnTime*1000`（进入 answer 时重置；每回合开始设一次）。若到 `deadline` 行动者仍未提交任何 action → host 代按 `pass` 处理（若 `lastChance` 则结算本局）。
   - 回答者在回合结束前未作答视为未回答，不阻塞回合推进（行动者可随时行动，不必等齐）。
   - 行动者提交问题进入 answer 后，若想直接猜也必须先提交过问题（保证 `qCount≥1`）；跳过不要求提问。

**线下语音模式**：

- 行动者不写 `asks`，其他玩家不写 `answers`，`canAnswer` 恒为 false；`ask` / `answer` 接口返回 `{ ok:false, error:'VOICE_MODE' }`。
- 系统只处理行动者的 `acts[seat]`（`pass` / `guess`）：
  - 行动者可在回合初始 `step='ask'` 直接提交 `guess` 或 `pass`，无需先提问；
  - `pass` → `lastChance ? endRound('lastChancePass') : advanceTurn`；
  - `guess` → 同 §3.4 判定；
  - 到 `deadline` 无有效 action → 代 `pass`（`lastChance` 则结算本局）。
- `asks` / `answers` 始终为空，`qCount` 始终为 0；`solved[seat].questions` / `rows[].questions` 为 0。
- 最后机会：依次只剩一名活跃求解者时 `lastChance=true`；行动者仍可直接口头提问后猜词，跳过或超时直接结束本局。
- 结算奖项 `awards.fewest` 固定为 `[]`，UI 不展示「最少提问」；结果行显示「线下语音模式」。

4. **下一回合**：从当前 seat 之后循环找下一位"活跃求解者"；找到则新建 `turn`，`lastChance = (活跃求解者数量 === 1)`；找不到（无活跃求解者）→ 结算本局（原因 `clear`）。
5. **猜错的后续**：
   - 标准模式：立即 `out`（爆炸）。
   - 生命模式：`lives[seat]--`；>0 则仍为 `solving`（可继续轮转，下一轮还会轮到他），=0 则 `out`。
6. **本局结算条件**：
   - 所有活跃求解者都已 solved/out（`clear`）；
   - 或最后机会回合行动者跳过/超时（`lastChancePass`）；
   - 或最后一位活跃求解者离席（`clear`）。
   - 本局结束后 `phase='roundend'`，host 计算并写入 `roundResult`（§3.5），显示答案揭示与得分；再按 §3.6 推进。

### 3.4 猜测判定

- host 校验：`racks[seat]` 包含 `word`（不合法则忽略该 action，保持等待，到超时按 pass 处理；UI 也不可能产生）。
- 线上文字模式必须先提问进入 `answer` 阶段才能猜（否则 `NOT_ASKED`）；线下语音模式可在回合任意时刻直接猜。
- `word === cards[seat]` → **猜中**：
  - `solved[seat] = { word, at, turnN, questions: qCount[seat], order: (本局第几个猜中) }`
  - `lastReveal = { n, seat, type:'correct', word, at }`
- 否则 → **猜错**：
  - `lastReveal = { n, seat, type:'wrong', guess: word, answer: cards[seat], at }`
  - 标准模式：`out[seat] = { at }`；生命模式：`lives[seat]--`，扣到 0 时 `out[seat] = { at }`。
- 猜中/猜错的 `lastReveal` 仅用于各端播放一次动画（`n` 去重），不阻塞状态推进。

### 3.5 计分与局间结算（极简计分）

**猜中得分 = 基础 1 分 + 首个猜中额外 1 分**：

| 项 | 规则 |
|---|---|
| 猜中基础分 | 每猜中一人 +1 |
| 首个猜中奖 | 本局第 1 个猜中者额外 +1（即第 1 个猜中者本局 +2） |
| 第 2 个及以后猜中 | 各 +1 |
| 未猜中 / 出局 / 离席 | 本局 0 分 |

- 不设提问次数、名次权重；下列项目仅作**展示型奖项**不给分：
  - 「最快猜测」：本局第 1 个猜中者（已拿首个猜中奖）。
  - 「最少提问」：仅线上文字模式计算——本局猜中者中 `questions` 最小者（并列都列出）；线下语音模式固定 `[]` 且界面不展示。
- `S.scores[seat]` 为整场累计分（跨局累加）。
- `roundResult` 结构：
  ```js
  {
    round, endedAt, reason: 'clear' | 'lastChancePass',
    rows: [{ seat, word, status: 'solved'|'out'|'unsolved', questions, pts }],
    awards: { fastest: seat|null, fewest: [seat...] },
    crown: seat|null,   // 本局得分最高者 = 首个猜中者；无人猜中则 null
  }
  ```
- `awards.fastest` = 本局第一个猜中者；`awards.fewest` = 线上文字模式中猜中者提问次数最少者列表；线下语音模式固定 `[]`。
- `crown` = 本局 `pts` 最高者（即首个猜中者；无人猜中为 `null`）。
- 本局结果同时 push 进 `S.history`。

### 3.6 局数、终局与再来一局

- 局数 `settings.rounds`：3 / 5 / 8（默认 5）。
- `roundend`：全员点「准备好了」→ `ready` 全员为 on → host 自动进入下一局（`round++`，重新发牌 `dealRound`，清空本局 per-round 字段）；若已是最后一局 → `phase='finished'`。host 可「直接下一局 / 直接结算」强制推进；可在局间「结束整场」（二次确认）→ `finished`（`result='giveup'`）。
- `finished`：
  - 最终排名按 `scores` 降序，同分并列占位（5,5,2 → 1,1,3）。
  - 冠军称号「推理大师」；其余按名次展示总分（称号可扩展，见 §13）。
  - 全部在座玩家点「再来一局」→ host 开新场：`gameNo++`、`round=1`、清 `scores/history/roundResult/lastReveal/ready`、重新发牌。
  - 人数不足（<2）不可再开。
- host 可在任意阶段「解散房间」→ 成员收到 `host-left` 提示回首页。
- 成员离席（关页面/主动离开）：
  - 房主检测到座位消失 → `onPlayerLeft` → `markDeparted(seat)` 并推送（与 same-word 一致，UI 不重复处理）。
  - 若离席者是当前行动者/正在回答/等待被回答 → host tick 自动推进（跳过其回合，不算其回答）。
  - 未离席在座人数 < 2 → 结束整场（`finished`, `result='giveup'`）。
  - 本局无活跃求解者 → 结算本局。

---

## 4. 流程与页面

### 4.1 首页（着陆）

- 标题「贴我头上」+ 英文副标 `STUCK ON ME`，副标「2~8 人 · 额头贴词推理」。
- 主按钮：`创建房间` / `加入房间`；右上角「规则」。
- 创建弹层：昵称（预填本地存储）+ 说明（卡包/局数等在等候室设置）→ 创建。
- 加入弹层：4 位房间号 + 昵称；支持 `?room=1234` 直达加入弹层。
- 规则弹层：说明线上文字 / 线下语音双模式、两种模式的提问与回答差异、计分表、生命模式、隐私/信任模式说明。
- 首页文案明确支持线上文字四选一问答与线下语音口头提问。

### 4.2 等候室

- 顶部：大号 4 位房间号 + 邀请链接复制/分享。
- 座位区：8 席位卡（已入座显示昵称+房主标记+座位色，空位虚线）；2 人即可开局。
- 房主设置（同步到成员只读展示）：
  - 卡包下拉（名称 + 词数：动物王国 40 / 厨房大乱斗 36 / … / 大杂烩 N）
  - 提问模式：线下语音（默认）/ 线上文字（`askMode: 'text' | 'voice'`）
  - 局数：3 / 5 / 8
  - 回合时间：45 / 60 / 90 秒（每回合行动者的总时限；线上文字包含提问与回答阶段，线下语音为口头问答 + 猜词/跳过时限）
  - 生命模式：关（标准：猜错即爆）/ 开（3 气球）
- 房主「开始游戏！」（≥2 人）；成员「等 XX 开始游戏…」。
- 说明文案：随模式切换——线上文字说明打字/快捷问题与全桌按钮回答；线下语音说明口头提问与回答、系统只负责计时/翻牌/猜词/跳过。

### 4.3 对局页（`phase='playing'`）

顶部 HUD：`第 r 局 / 共 N 局`、当前回合玩家、倒计时（环形/数字，≤5s 变红脉冲）。

**牌桌区（所有玩家可见）**：座位列表/围桌排列，每个玩家显示：
- 他人：额头词直接显示（如「苹果」）；自己：`?`（未揭晓），猜中/本局结算后揭示。
- 状态徽章：求解中 / 已猜中 ✓ / 爆炸 💥 / 生命模式剩余气球数 / 离席。

**我的卡牌架（仅自己可见的私有视图）**：
- 24 张文字词卡（4 列网格），立着/翻倒两态；点击切换；支持拖动连续翻倒。
- 剩余张数计数；仅剩 1 张高亮 + 轻提示。
- 已猜中/已爆炸后卡牌架只读（灰显）。

**提问/回答区（按模式、角色与 step 变化）**：

- **线上文字模式**：
  - 我是行动者 · `step='ask'`：问题输入框（≤40 字）+ 快捷问题芯片（通用：我是动物吗？/ 我能吃吗？/ 我比椅子大吗？/ 我能装进兜里吗？/ 我是人造的吗？/ 我会飞吗？/ 我是交通工具吗？ + 当前卡包主题芯片若干）+「发送问题」+「跳过本回合」。
  - 我是行动者 · `step='answer'`：我的问题文本；各回答者回答实时列表（头像/昵称 + 是/不是/算吧/不知道 + 未答显示"思考中"）；主按钮「翻好了，跳过本回合」；次按钮「我猜是…」（点击卡牌架仍立着的牌 → 二次确认弹层 → 提交猜测）。
  - 我是其他玩家 · `step='ask'`：等待 XX 提问…（我的牌架与牌桌照常可操作）。
  - 我是其他玩家 · `step='answer'`：大号问题文本 + 四个回答按钮（是 / 不是 / 算吧 / 不知道），点击即提交、可改选；行动者行动后本回合关闭（不可再改）。
  - 我是已猜中/已爆炸玩家：提示「你已猜中/爆炸，本局继续帮大家回答问题」，仍显示回答按钮，不获得回合。
- **线下语音模式**：
  - 行动者：显示「轮到你行动 · 线下语音」，提示口头向全桌提问并听取回答；系统不记录问题和答案；提供「我猜是…」与「跳过本回合」，**不设**问题输入框、快捷问题、回答列表或「我问完了」按钮；可直接猜词/跳过。
  - 非行动者：显示「等待 XX 线下提问…」与直接口头回答提示；**不显示**四个回答按钮或输入框。
  - 已猜中/已爆炸玩家：提示「本局继续在语音里帮大家回答」，不显示回答按钮，不获得回合。
- 最后机会：`turn.lastChance` 时顶部横幅——线上文字「最后机会！XX 还能再问一次，跳过或超时将直接结束本局」；线下语音「最后机会！XX 还能再行动一次，跳过或超时将直接结束本局」。

**揭晓动画层（按 `lastReveal.n` 只播一次）**：
- 猜中：彩带 + 「XX 猜中了！=【苹果】」+ 本回合得分飘字。
- 猜错：玩偶膨胀→「砰！」棉花粒子 + 「原来是【玉米】」（标准模式显示"出局"；生命模式扣气球）。
- `prefers-reduced-motion` 下降级为静态提示条。

### 4.4 局间结算（`phase='roundend'`）

- 标题「第 r 局结束」+ 结束原因（全员完成 / 最后机会放弃）。
- 答案揭示：全部玩家额头词与结果（猜中/出局/未猜中）。
- 本局得分明细表：每人 `猜中 +1 / 首个猜中 +1 / 合计`；未猜中 0 分；线下语音模式下结果行副标题显示「线下语音模式」。
- 展示型奖项：本局王冠 👑（最高分）、最快猜测；「最少提问」仅在线上文字模式展示。
- 顶部/摘要显示当前提问模式（线上文字 / 线下语音）。
- 累计总分条。
- 底部：全员「准备好了」→ 全员 ready 自动下一局（或最后一局进终局）；房主额外「直接下一局」（不等准备）与「结束整场」（二次确认）。

### 4.5 终局结算（`phase='finished'`）

- 冠军主视觉（👑 推理大师 + 昵称 + 总分），并列展示。
- 排名表（名次、昵称、总分）。
- 每局回顾（可折叠/滚动）：各局答案与得分要点。
- 「再来一局」（全员确认，同座位同设置重开新场）、「回到首页」。

### 4.6 状态页与异常

- 房间不存在/已满/已开始/已解散、断线中、房主离开：给提示 +「回首页 / 重试」。
- 房间开放中：`status` 转换 `waiting → playing → roundend/playing → finished`；`pushState` 维护房间行 `status`（roundend 视为 playing）。

---

## 5. 状态结构

共享状态 `rooms.state`：

```js
S = {
  schema: 1,
  settings: {
    packId: 'mixed',      // 卡包 id
    rounds: 5,            // 3 | 5 | 8
    turnTime: 60,         // 45 | 60 | 90 秒
    lifeMode: false,      // 是否生命模式
    lifeCount: 3,
    askMode: 'voice',     // 'voice' 线下语音（默认）| 'text' 线上文字
  },
  seatNames: ['阿山', '小海', '橙子'],     // 开局快照；离席仍保留
  cards: { 0: '苹果', 1: '乌龟', 2: '牙刷' },   // 本局额头词（共享但 UI 隐藏自己的）
  racks: { 0: ['苹果', ...24], ... },          // 本局各座位候选牌架（顺序即展示顺序）
  phase: 'playing' | 'roundend' | 'finished',
  gameNo: 1,
  round: 1,

  // ── 本局回合状态（host-owned）──
  turn: {
    n: 1,               // 本局回合序号，从 1 递增
    seat: 0,            // 当前行动者
    step: 'ask' | 'answer',
    lastChance: false,
    question: '',       // 已提交的问题文本
  },
  deadline: 1710000060000,   // 房主时钟；当前回合截止时间
  hostNow: 1710000000000,    // 房主写状态时的 Date.now()，用于校时

  // ── 玩家本人字段（按座位归属，仅本人写）──
  asks:    { 0: { n: 1, text: '我是动物吗？', at: 1710000000000 } },
  answers: { 1: { n: 1, value: 'yes'|'no'|'sorta'|'idk', at: ... } },
  acts:    { 0: { n: 1, type: 'pass'|'guess', word?: '苹果', at: ... } },
  ready:   { 0: { on: true, at: ... } },   // roundend / finished 准备

  // ── 本局结果（host-owned）──
  qCount: { 0: 2 },
  solved: { 0: { word: '苹果', turnN: 2, questions: 2, order: 1, at: ... } },
  out:    { 1: { at: ... } },
  lives:  { 0: 3, 1: 2 },
  lastReveal: null | { n: 2, seat: 0, type: 'correct'|'wrong', word?, guess?, answer?, at },
  roundResult: null | { /* 见 §3.5 */ },
  scores: { 0: 21, 1: 0 },       // 整场累计
  history: [ /* roundResult[] */ ],
  result: null | 'done' | 'giveup' | 'limit',
  resultBy: 0 | null,
  departed: [2],

  rev: 12, _ts: 1710000000000, _pushId: '0-1710000000000-12',
};
```

本地（不共享）：

```js
L = {
  screenKey, roomCode, seat, token, name,
  rackState: { word -> standing:boolean },   // 持久化在 localStorage
  pendingFields: {...},
  timerOffset, lastRev, lastEventKey,
}
```

等待室 `rooms.state`（开局前）：`{ schema:1, pending:{ packId, rounds, turnTime, lifeMode, lifeCount, askMode }, rev, _ts, _pushId }`。
`seatNames` 在开局时由房间 `seats` 生成。
线下语音模式下共享状态中 `asks` / `answers` 始终为空对象、`qCount` 全为 0；`turn.step` 仍以 `'ask'` 初始化，但规则与 UI 忽略提问/回答阶段。

---

## 6. 联机架构（复用 same-word 在产方案）

### 6.1 房间与配置

- 复制 `same-word/net.js` → `stuck-on-me/net.js`：`ROOM_PREFIX='stuckonme-'`、`MAX_PLAYERS=8`；复用已部署的 `join_room_free` / `leave_room` RPC（`p_max_players` 传 8，无需新 SQL）。
- 复制 `same-word/online.js` → 改造为 `SON`：sessionKey `stuckonme-online`、prefsKey `stuckonme-prefs`、title「贴我头上」、maxPlayers 8、pending 默认值 `{ packId:'mixed', rounds:5, turnTime:60, lifeMode:false, lifeCount:3, askMode:'voice' }`。
- `SEAT_COLORS` 扩展到 8 色。
- 加入仅限 `waiting`；开局后拒绝加入（"游戏已开始"）。
- 房主 = seat 0；`status: waiting → playing → finished`；`roundend` 仍记 `playing`。

### 6.2 字段所有权与合并协议（同 same-word）

- **host-owned 字段**（合并时 `isHost ? local : remote`）：
  `schema, settings, seatNames, cards, racks, phase, gameNo, round, turn, deadline, hostNow, qCount, solved, out, lives, lastReveal, roundResult, scores, history, result, resultBy, departed`。
- **本人字段**（按座位 `at` 新旧合并，仅本人写）：`asks[seat], answers[seat], acts[seat], ready[seat]`。
- `remote.gameNo/round` 与本机不同 → 丢弃本机的 per-round 字段（asks/answers/acts/ready/racks 本地状态随 round 重建），以远端为准。
- 翻转卡牌状态纯本地，不进共享状态。
- rev 乐观锁：`rev = remote.rev+1`，`netUpdateGameState(..., expectRev)` 条件更新；冲突重读重合并最多 3 次（200/500/1000ms）；PostgREST 不支持时按 same-word 自动降级；收到 `rev <= lastRev` 丢弃。
- 任何在座玩家都可推送（merged push）；host 600ms tick 是唯一自动推进入口；成员只写自己的字段。
- 推送串行化、2.5s 轮询兜底、visibility/pageshow/online 重建、重订阅 2s。

### 6.3 房主 tick（`SOM.hostTick(S, now)`，600ms）

按顺序（有变化返回 true）：
1. `departed` 处理后的推进（若当前行动者/回答者离席）。
2. `phase='playing'`：
   - **线下语音**：跳过 ask/answer 阶段，直接检查当前行动者 `acts[turn.seat].n === turn.n`：
     - `pass` → 推进（`lastChance` 则 `endRound('lastChancePass')`）；
     - `guess` → 校验词在牌架后判定（§3.4）；非法词忽略并等超时；
     - `now >= deadline` 且无有效 action → 代 pass（`lastChance` 则结算本局）。
   - **线上文字**：
     - `step='ask'`：若 `asks[turn.seat].n === turn.n` → 进入 answer（`qCount++`、`turn.question` 落库）；若 `acts[turn.seat].n === turn.n` → 处理 pass（或忽略非法 guess）；若 `now >= deadline` → 代 pass。
     - `step='answer'`：若存在 `acts[turn.seat].n === turn.n` → 处理（pass / guess 判定）；若 `now >= deadline` 且无 action → 代 pass。
   - 处理 pass/guess 后按 §3.3 推进下一回合或结算本局。
   - 无活跃求解者 → 结算本局（`clear`）。
3. `phase='roundend'`：
   - 全员 ready（在座非离席）→ 若 `round < settings.rounds` 开下一局 `dealRound`；否则 `finished`（`result='done'`）。
   - 房主显式按钮通过成员/host 自身写字段或专用 host action 触发（实现沿用 same-word：host 按钮直接改 S 并 push）。
4. `phase='finished'`：全员 ready（再来一局）→ 新一场 `restartGame`。
5. 在座未离席人数 < 2 → `finish('giveup', 0)`。
6. 同一 `turn.n` 的处理必须幂等（重复 tick 不重复计分/推进）。

### 6.4 倒计时

- host 每回合开始/进入 answer 时写 `deadline` 与 `hostNow = Date.now()`；成员 `timerOffset = hostNow - Date.now()` 并持久化（同 same-word）。
- 显示剩余 = `deadline - (Date.now()+timerOffset)`，到 0 由 host 代 pass。
- 超时不是成员自行推进；成员看到 `deadline + 6s` 仍未推进可显示「房主暂时离线，等待恢复…」。

### 6.5 离席与房主离开

- 成员离开：`netLeaveRoom` 移除 seat；host 检测座位消失 → `onPlayerLeft` → `SOM.markDeparted(S, seat, now)` + push。
- 被标记 departed 的玩家字段（ask/answer/act/ready）全部失效；不计分、不占回合、不回答。
- 房主离开：成员 `onClosed('host-left')`，提示后回首页。
- 刷新恢复：`localStorage['stuckonme-online']={room,token,seat,name,at}` 同 token 回原座位；本地卡牌架状态按 round 恢复；未确认字段补发。

### 6.6 信任模型

- `cards` 与 `racks` 在共享状态广播（工程限制），理论上可通过开发者工具偷看自己额头词；与 same-word「朋友间信任模式」一致，UI 绝不渲染自己的 `cards[mySeat]`（未揭晓时）。
- 规则弹层注明。

### 6.7 埋点与房间列表集成

- `net.js` 中沿用 same-word 的 `BG.onlineStart` / `BG.onlineEnd`：房主真正开局（含再来一局）记起点；`status==='finished'` 时 `BG.onlineEnd(result)`（`done/giveup`）；`../track.js?v=...` 带 `data-mode="online"`。
- 根 `index.html` 的 `GAMES` 末尾追加 + 定义 `ICO_SOM`；`rooms.html` 的 `GAMES` 追加 `{ key:'stuckonme-', name:'贴我头上OL', short:'贴我头上', icon:ICO_SOM, max:8, url:'stuck-on-me/index.html' }`。

---

## 7. 视觉规范：温馨毛毡小屋 · 文字牌面

### 7.1 设计语言

- 意象：暖光乡间小屋、毛毡布偶、胡桃木圆桌、奶油布料、缝线虚线边、圆形木牌。
- 关键词：暖奶油、木色、毛毡红/芥末黄/森林绿、虚线缝边、微旋转、圆润。
- 无图片素材：全部 CSS/内联 SVG/CSS 粒子。

### 7.2 色板（CSS 变量，暂定）

```css
:root {
  --bg-1: #FBF3E4;      /* 奶油布 */
  --bg-2: #F3E4CC;      /* 暖木雾 */
  --card: #FFFBF2;      /* 词卡纸 */
  --ink: #3B2A1E;       /* 深棕墨 */
  --wood: #9A6B3F;      /* 胡桃木 */
  --wood-d: #6E4A28;
  --felt-red: #D9534F;  /* 毛毡红（主行动/爆炸） */
  --felt-red-d: #B33B37;
  --felt-green: #3E7C59;/* 森林绿（正确/能量） */
  --felt-yellow: #E9B949;/* 芥末黄（高亮/王冠） */
  --felt-blue: #4E8FA8; /* 雾蓝（回答"是"） */
  --line: rgba(59,42,30,.16);
  --outline: rgba(59,42,30,.55);
  --shadow: 0 2px 0 rgba(59,42,30,.28);
  --seat: #D9534F,#3E7C59,#4E8FA8,#E9B949,#9B6BB0,#D98A4E,#5B8C7A,#8A6E52; /* 8 色 */
}
```

### 7.3 字体、比例与布局

- 系统字体栈；标题 700，正文 500~600；词卡文字大（≥18px，2~4 字单行居中，长词自动缩放/换行）。
- 移动优先：内容 `min(100%, 480px)` 居中；`padding` 含 `env(safe-area-inset-*)`；`100dvh`。
- 触控目标 ≥44px；输入框 ≥16px；320/390/480px 无横向滚动。
- 信息双编码：回答四选项固定配色 + 文字；状态用图标+文字（✓ 已猜中 / 💥 爆炸 / 🎈 气球）。

### 7.4 动效

| 事件 | 反馈 |
|---|---|
| 翻牌（本地） | 卡片 rotateY + 下坠旋转 280ms |
| 发送问题 | 气泡升起 + 轻微 squash |
| 回答被提交 | 按钮确认态 + 头像旁小气泡弹入 |
| 猜中 | 彩带粒子 60~80 片 + 大印章「猜中！」+ 得分飘字，2.2s |
| 猜错 | 玩偶膨胀（scale 1→1.25）→「砰！」白色棉花径向粒子 + 屏幕轻震 120ms，1.8s |
| 局间/终局入场 | 主视觉上浮 12px + 淡入 380ms |
| 最后 5 秒倒计时 | 变红 + 脉冲（不抖数字） |

- 同一时刻只播一个强动画；关键信息有静态兜底；`prefers-reduced-motion` 全部降级为静态/淡入；不引入位图/GIF（可不做音效，或可选 WebAudio 合成音效 + 静音开关）。

---

## 8. 词库（纯文字）

`words.js` 导出 `window.SOM_WORDS = { packs:[{ id, name, icon, desc, words:[...] }] }`，词条为 1~4 字常用中文名词（去重），主题与原作对齐：

| id | 名称 | 目标词数 | 示例 |
|---|---|---|---|
| `animals` | 动物王国 | 40 | 大象、长颈鹿、企鹅、乌龟、蝴蝶 |
| `kitchen` | 厨房大乱斗 | 36 | 烤面包机、平底锅、沥水篮、电饭煲 |
| `jobs` | 职业百宝箱 | 36 | 牙医、消防员、宇航员、厨师 |
| `home` | 温馨家居 | 36 | 洗衣机、椅子、台灯、枕头 |
| `fruits` | 果蔬天地 | 40 | 香蕉、胡萝卜、西瓜、蘑菇 |
| `vehicles` | 交通工具 | 36 | 潜水艇、直升机、消防车、热气球 |
| `school` | 校园时光 | 30 | 显微镜、地球仪、黑板擦、书包 |
| `sports` | 体育运动 | 32 | 足球、国际象棋、篮球、羽毛球 |
| `legends` | 神话与传说 | 32 | 恶龙、神灯、独角兽、凤凰 |
| `toys` | 玩具世界 | 36 | 泰迪熊、积木、风筝、魔方 |
| `nature` | 天气与自然 | 40 | 彩虹、仙人掌、火山、龙卷风 |
| `mixed` | 大杂烩大乱斗 | 全部合并去重 | — |

- 约束：每个主题包去重后 ≥24 词（不足 24 时卡牌架张数自动取词池数量）；`mixed` 为其余所有包合并去重。
- 词条规范化：仅中文/字母数字与少量常见符号，去首尾空白。
- 快捷问题芯片按卡包大类配置（如动物包给"我是动物吗？/我会飞吗？/我生活在水里吗？"等），仅作填入提示，可自由改写。

---

## 9. 文件结构与平台集成

```
stuck-on-me/
├── index.html      # 着陆 + 游戏容器 + 弹层骨架；脚本顺序 game.js → words.js → render.js → supabase.min.js → net.js → online.js + 末尾初始化 + ../track.js
├── style.css       # 毛毡小屋主题样式（独立）
├── words.js        # 文字词库（window.SOM_WORDS）
├── game.js         # 纯逻辑 SOM：发牌、回合机、判定、计分、合并、hostTick（不碰 DOM）
├── render.js       # 界面 SOR：首页/等候室/对局/局间/终局/规则/动画
├── net.js          # 由 same-word/net.js 复制改前缀/人数
├── online.js       # 由 same-word/online.js 改造为 SON
├── supabase.min.js # 本地库（复制）
├── SPEC.md         # 本文件
├── DEV-CONTRACT.md # 并行开发接口契约（spec 确认后产出）
├── test-core.js    # node 单测（vm，无浏览器依赖）
└── test-e2e.js     # Playwright 多端联机测试
```

- 根 `index.html`：新增 `ICO_SOM` 内联 SVG 图标；`GAMES` 末尾追加：
  ```js
  { mode:'online', name:'贴我头上OL', players:'2~8人', min:2, max:8,
    type:'额贴词卡推理', icon:ICO_SOM, url:'stuck-on-me/index.html', released:'YYYY-MM-DD' }
  ```
- `rooms.html`：`GAMES` 追加 `{ key:'stuckonme-', name:'贴我头上OL', short:'贴我头上', icon:ICO_SOM, max:8, url:'stuck-on-me/index.html' }`。
- 无需新增 Supabase SQL（复用已部署 `join_room_free` / `leave_room`）。
- localStorage：`stuckonme-name`（昵称）、`stuckonme-online`（会话）、`stuckonme-prefs`、`stuckonme-rack`（本地卡牌架状态）。

---

## 10. 边界情况清单

1. 2 人局：提问者提问，仅 1 人回答；同样可正常推进。
2. 8 人局：7 人可回答；行动者不等齐可随时跳过/猜；未答视为未回答。
3. 词池 < 24：卡牌架张数 = 词池去重数量；仍保证含自己的牌且互不重复。
4. 抽牌去重：各座位秘密牌互不相同；卡牌架内不重复。
5. 猜测词不在自己卡牌架：引擎忽略该 action 并保持等待（UI 也不可能产生）。
6. 猜中后该玩家不再获得回合，但仍出现在回答者名单中。
7. 标准模式猜错立即出局；生命模式扣气球，>0 继续参与轮转，=0 出局。
8. 本局最后一名活跃求解者：`lastChance=true`；其跳过/超时 → 本局结束；其猜中/出局 → 本局结束。
9. 本局无人猜中：全员 0 分、无奖项、王冠为空。
10. 同一回合重复 tick 不重复计分、不重复推进（按 `turn.n` 幂等）。
11. 行动者在 ask 阶段超时 / 在 answer 阶段超时 → host 代 pass；`lastChance` 时代 pass → 结算本局。
12. 行动者提交问题后回答者全部未答仍可行动。
13. 玩家在回合中离席（无论是行动者还是回答者）→ host 跳过其相关字段并推进。
14. 剩余在座人数 < 2 → 结束整场（giveup），已产生分数保留展示。
15. 房主离开 → 房间解散，成员提示回首页。
16. 刷新/切后台 → 会话恢复；卡牌架翻牌状态按 round 恢复；倒计时用 `hostNow` 校准。
17. 并发写不同座位字段 → rev 乐观锁 + 重合并重试，不丢字段。
18. 并发写同座位字段 → `at` 大者胜。
19. 局间结算全员 ready 自动下一局；房主可强制推进；最后一局自动进终局。
20. 终局再来一局需全员确认；有人离开后人数不足禁止重开。
21. 房间状态 waiting 时写入 pending 设置；开始后 `seatNames` 快照不可变。
22. 旧 round/旧 turn 的字段（asks/answers/acts）一律忽略。
23. `roundResult` 与 `scores` 只由 host 写入，成员端只读展示。
24. 隐藏自己的额头词：除 guess 正确揭晓 / 本局结算外，UI 任何位置不得显示 `cards[mySeat]`。
25. 线下语音模式：不写 `asks` / `answers`，`qCount` 保持 0；行动者未提问即可直接猜词或跳过；超时/最后机会与线上文字一致推进。
26. 线下语音结算：`awards.fewest = []`，不显示「最少提问」与提问次数；已猜中/出局玩家仍可在语音中帮大家回答但不显示回答按钮。
27. 旧房间/旧设置缺少 `askMode` 时统一回退为 `'voice'`（默认模式）；显式 `'text'` 保持线上文字。

---

## 11. 测试计划

### 11.1 单元测试（`node --check` + `test-core.js`）

- 发牌：n 个秘密牌互异且属于词池；每个卡牌架 24 张互异且包含自己的牌；词池 <24 降级。
- 回合机：ask→answer→pass/guess 推进；下一活跃求解者轮转（solved/out/departed 跳过）；lastChance 判定与 pass 结束。
- 判定：猜中 / 猜错 / 非法词忽略；标准模式出局；生命模式 3→2→1→0 出局；猜错后有生命仍可再获回合。
- 计分（极简）：猜中 +1；本局首个猜中者 +2；其余猜中者 +1；未猜中 0；无人猜中全员 0；总分累加；crown = 首个猜中者；awards.fastest / awards.fewest（含并列、无人猜中时为空）。
- 阶段迁移：roundend → 下一局 / finished；ready 全员自动推进；restartGame 清零；giveup；人数不足。
- 离席：markDeparted、当前行动者离席自动推进、离席不计分不回答。
- 合并：并发不同座位字段收敛；同座位 at 旧值被拒；旧 round/turn 字段丢弃；host 字段不被成员覆盖。
- 超时：deadline 到点代 pass（含 lastChance）。
- 提问模式：`normalizeSettings` 的 `askMode` 默认/合法/非法回退；`isVoiceMode`；线下语音下 `ask`/`answer` 返回 `VOICE_MODE`、`canAnswer=false`、可直接 `guess`、`pass` 与超时推进/最后机会结算、`awards.fewest=[]`、`qCount` 保持 0；线上文字模式回归不受影响。

### 11.2 E2E（Playwright，移动视口）

- 2 人全流程：建房 → 加入 → 等待室改设置 → 开始 → 提问/回答 → 猜中得分 → 局间 → 终局 → 再来一局。
- 2 人线下语音模式：等待室切换模式并同步成员 → 规则/首页包含双模式文案 → 开局无输入框/快捷问题/回答按钮/「我问完了」 → 直接猜中/跳过 → 最后机会「还能再行动一次」 → 结算无「最少提问」且显示「线下语音模式」 → 第 2 局猜错出局 → 刷新恢复语音模式。
- 3 人：全桌回答显示各自选择；猜错爆炸出局仍可回答；剩余玩家最后机会；本局结算明细。
- 生命模式：猜错扣气球可继续；气球耗尽出局。
- 刷新重连：ask/answer/roundend/finished 刷新恢复座位与卡牌架状态。
- 离席：成员离开后推进与结算不炸；人数不足结束整场。
- 并发：两端同时操作不丢字段（回答与提问交错）。
- 视觉回归：320/390/480px 无横向滚动；`prefers-reduced-motion` 下流程可完成。

---

## 12. 里程碑

| 阶段 | 内容 | 验收 |
|---|---|---|
| M0 | SPEC 确认 + DEV-CONTRACT | 规则/计分/交互确认 |
| M1 | 目录/首页/创建加入/等候室/联机基础 | 2 端建房入座、设置同步、刷新恢复 |
| M2 | 对局核心闭环（2~3 人） | 提问→回答→翻牌→猜中/猜错→结算→下一局 |
| M3 | 生命模式、最后机会、局间奖励、终局排名、再来一局 | 规则全量可用 |
| M4 | 词库补全、视觉主题、动效、断线/离席健壮性 | 体验与健壮性达标 |
| M5 | 单测 + E2E + 注册表接入（首页/rooms） | 全绿并上线入口 |

**并行开发计划（spec 确认后）**：先产出 `DEV-CONTRACT.md`，随后 3 个 agent 并行：Core（`game.js` + `test-core.js`）｜Net（`net.js` + `online.js` + `supabase.min.js`）｜UI（`index.html` + `style.css` + `words.js` + `render.js`），最后由集成 agent 做 `test-e2e.js` 与根目录注册表改动并验收。

---

## 13. 已确认决策（2026-12-18 定稿）

1. **游戏名与目录**：「贴我头上OL」/ 目录 `stuck-on-me/` / 前缀 `stuckonme-` / 首页图标内联 SVG 词卡（暂用 `📇` 或 `ICO_SOM`）。
2. **回答方式**：全桌其他玩家**各自点四选一按钮**（是 / 不是 / 算吧 / 不知道，可改选），行动者实时看到每个回答，翻牌后可随时跳过/猜，不必等齐。
3. **计分**：**极简计分**——猜中 +1 分，本局第一个猜中额外 +1（首个猜中者本局 +2）；最快猜测/最少提问仅作展示奖项，不加分。
4. **默认设置**：局数默认 5（可选 3/5/8）；回合时间默认 60 秒（可选 45/60/90）；生命模式默认关（开启为 3 气球）；卡包默认 `mixed` 大杂烩，房主在等候室可改。
5. **提问方式**：自由文字（≤40 字）+ 快捷问题芯片（芯片仅填入输入框，可自由改写）。
6. **最后机会**：最后一名活跃求解者若跳过/超时，本局直接结束；否则照常判定。
7. **范围取舍**：不内置语音/聊天频道、图片卡牌、创意工坊、观战、中途加入；信任模式（同 same-word）。
8. **提问模式（2026-12-21 增补，2026-12-22 默认调整）**：等候室提供 `askMode: 'text' | 'voice'`，默认 `'voice'`（线下语音）；`'text'` 仍可显式切换为线上文字。`'voice'` 下由玩家口头提问/回答，系统仅保留回合、计时、翻牌、猜词/跳过与结算；不设「我问完了」按钮；规则弹层、首页与等候室文案同步说明双模式。

```
