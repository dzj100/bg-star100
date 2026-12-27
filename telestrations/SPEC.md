# 传情画意OL（Telestrations）— 传话本接龙绘画猜词联机版 规格说明

3~10 人在线传话本桌游，接入本站 Supabase 房间体系。
每人先在自己的传话本上写一句题目，然后本子按座位顺序往下传：下一位照着上一页画出来，再下一位只看画猜词，如此画猜交替，直到每本传回主人手里；随后各自独立翻看本子（从自己的本子看起，按钮显示「看 xxx 的作品」，最后一下显示「查看全场结算」），翻看与全场汇总全部在本机完成，共享阶段保持 `REVEAL`，直到房主点「再来一局」回等候室；引擎按官方竞技规则严格归一化自动计分（传到了 / 一半一半 / 跑偏了），全自动评出本册 MVP 与全场积分榜，并可把本子存成一张长图。

- 项目目录：`telestrations/`
- 房间前缀：`cqhy-`（用户可见 4 位房间号），3~10 人
- 命名空间：`window.CQGame`（规则引擎 `game.js`）/ `window.CQ_WORDS`（词库 `words.js`）/ `window.CQCanvas`（画布与绘画编码 `canvas.js`）/ `window.CQR`（界面 `render.js`）/ `window.CQN`（联机 `online.js`）
- 参考实现：`https://dbd-boardgame-8qky.onrender.com/?game=tp`（Socket.IO + 服务端权威的线上改编版，客户端包 `Tale-*.js` + 共享绘画模块 `drafts-*.js`）
- 参考桌游：《Telestrations》（中文常译《传情画意》，俗称「画猜接龙」），无主持人的线上自动主持改编：出题可挑词卡或自由写，猜词/看本子不限时，房主负责开局设置与结束本局
- 状态：**规格 v2.3（已实现：信任模式本机交互 — 开局预发每人 9 张词卡，换一组纯本机；`REVEAL` 翻看、直接结算与全场汇总全部本机完成，共享阶段保持 `REVEAL`，仅房主「再来一局」过网络回 `waiting`）**

### 与 v1 规格的差异（本轮反馈）

| 项目 | v1 规格 | v2 修订 |
| --- | --- | --- |
| 主题 | 全员投票（经典/网络/成语/童话与神话/动漫/随机/自定义）选主题，词卡按主题发 | **删除主题投票与主题约束**；词卡从 5 个分类合并后的总词池随机发，题目随便写 |
| 修改已提交内容 | 全员交齐前可「拿回来改」（`withdraw`） | **不支持修改**：一旦提交立即锁定，不可撤回、不可重交 |
| 猜词阶段限时 | 40 秒 | **不限时**；所有在座玩家提交猜测后自动传到下一步 |
| 限时设置 | 固定 30/60/90/40/30/30 秒 | 等候室由房主二选一：**限时 90 秒**（出题、作画各 90 秒，到点自动交已有内容/未交记缺失页）或**无限**（出题、作画也不限时，等全员提交） |
| 换词卡 | 参考实现服务端续发换牌 | **开局一次预发每人 9 张（3 组 × 3 张）**；「换一组」只在本机切换分组，不写 `acts`、不推送状态、不改共享 `wordOffers`；选词阶段只提交一次 `submit` | 信任模式下尽量减少网络交互与等待 |
| 揭晓翻看 | 房主翻页游标落服务端，全员同步跟随 | **各端从自己的本子开始本机翻看**，翻页、翻下一本、直接结算全部不写状态；个人进度只存本机内存（按 `room|gameNo|stageSeq|seat` 隔离）；按钮为「看 {下一位} 的作品」，最后一本为「查看全场结算」；共享阶段始终保持 `REVEAL`，不再有共享 `revealSeen`、等待面板或全员看完自动结算 | 本机交互零网络开销；避免等待/卡局 |
| 揭晓翻回放 | 文字逐字打出、画作逐笔回放、「看 TA 怎么画的」重播 | **不做回放动画**；只展示每次提交的最终文字与画作（画作以最终矢量笔画保存并渲染成图），不记录过程/时间戳 |
| 过程数据 | 只存最终结果（无分片/直播） | 不变：只记录每次提交出去的猜测词语与最终画作 |
| 判定与计分 | 盖章、MVP 均靠全员投票自评 | **严格归一化文本匹配自动计分 + 全自动结算**：猜词提交后静默判定，全场结果页统一展示传话结论（居然传到了 / 一半一半 / 跑偏了）、本册 MVP 与全场积分榜；**取消盖章投票、盖章结果、颁奖投票、颁奖结果四个阶段，也取消房主「去盖章 / 翻下一本」操作** |
| 计时范围 | 盖章/颁奖也有 30s 倒计时 | 猜词、看本子、全场结果均**不限时**（出题/画按房主设置限时或无限），无自动托管 |

---

## 1. 范围与关键决策

### 1.1 复用参考实现的机制

- 对局阶段：`PROMPT（各自出题）→ TASK × (N-1) 步（画 / 猜交替）→ REVEAL（本机翻看 + 本机结算）→ waiting`（正常线上流程不落共享 `RESULT`；引擎/渲染仍兼容旧的共享 `RESULT` 状态；无 `STAMP` 与逐本盖章阶段）。
- 传本子规则：每人一本传话本（共 N 本，按座位顺序）；第 0 页为出题；第 k 步（`k = 1 .. N-1`）时，座位 p 拿到的是本子 `(p 位置 - k)`（模 N）；奇数步作画、偶数步猜词；每本共 N 页（出题 / 画 / 猜 / 画 / 猜 …）。
- 出题方式：等候室由房主选择「给词卡 / 自由出题」；给词卡模式下开局一次性为每人预发 9 张词卡（来自全部词条合并后的词池，3 组 × 3 张），界面每次展示当前组 3 张；「换一组」最多 2 次，纯本机切换，不经过 `acts`/网络层，也不改动共享 `wordOffers`；可选卡填充也可自定义改写，最多 40 字；自由出题模式无词卡。
- 限时：等候室由房主选择「限时 90 秒 / 无限」；限时模式下出题、作画各 90 秒，剩余不足 1.3s 时客户端自动提交当前已写/已画内容，到点仍未提交的页记为缺失页（`missing: true`）；猜词、看本子、全场结果始终不限时。
- 不可修改：任何提交（出题、画、猜）一经落盘立即锁定，不可撤回/重交；`stageSeq` 过期动作直接丢弃。
- 落盘即最终结果：不记录落笔过程、不存时间戳、不做回放动画。画作以最终矢量笔画压缩保存，渲染时画成图片；每页只存最终文字或最终画作。
- 绘画能力（对齐参考 `drafts` 模块）：4:3 画纸；13 色（10 支彩笔 + 肤色 + 棕色 + 白色橡皮）；画笔 4 档粗细（`4/8/16/28`），橡皮 4 档（`16/28/48/80`）；撤销 / 重做 / 清空（二次确认）；键盘 `Ctrl+Z` / `Ctrl+Shift+Z`、`Ctrl+Y` / `E` 换橡皮 / `[` `]` 调粗细 / 数字键换色；本地草稿持久化（IndexedDB），刷新不丢。
- 本机翻看与结算：进入 `REVEAL` 后，每名玩家从**自己的本子**开始，按座位循环依次查看全部 N 本；各端在自己本机翻页（上一页/下一页、缩略图跳页），查看本子全部页的最终文字/画作与缺失占位；每看完一本点「看 {下一位} 的作品」，个人进度 +1 并展示下一本；最后一本按钮文案为「查看全场结算」，点击后本机直接进入全场结果页。任意时刻也可点「直接查看结算」立即进入本机结果页。上述交互均不写共享状态、不产生网络请求；共享阶段保持 `REVEAL`，房主在结果页点「再来一局」才通过 `hostControl('endGame')` 过网络回到 `waiting`（成员显示等待房主）。
- 自动计分（严格归一化匹配，见 §2.5 / §3.5）：每个猜词页一次性判定，猜词者、画手、本子主人分别按命中项得分；不向猜词者即时反馈，全场结果/本子查看器统一展示。
- 自动结算：
  - 传话结论由引擎按最后一猜判定：最后一猜与原题严格归一化一致 → 「居然传到了」（success）；不一致但最后一猜忠实还原了它所依据的上一句 → 「一半一半」（half）；否则 → 「跑偏了」（offtrack）。
  - 本册 MVP = 本册「画得传神」得分最高且 > 0 的玩家（并列全列；无人得分则「这本没人拿 MVP」）。
- 全场结算：传到的本数 = 传话结论为 success 的本数；全部传到 → 「全都传到了」/ 副标题「你们是不是会读心」；否则「{c} 本传到了 {d} 本」（c = 总本数、d = 传到本数；d = 0 时为「一本都没传到」）/ 副标题「跑偏的才最好笑」；积分榜按各本累计得分降序（并列按座位升序）；全场 MVP = 总分最高且 > 0 的玩家（并列全列）。
- 每本长图存图：把一本传话本（封面 + N 页画/文字 + 本册得分明细 + 传话结论 + 本册 MVP + 页脚）合成一张竖向长图并下载。
- 文案、阶段标题、按钮文案对齐参考实现（见 §2.7）。

### 1.2 与参考实现的主要差异

| 项目 | 参考实现 | 本平台实现 | 原因 |
| --- | --- | --- | --- |
| 实时通信 | Socket.IO + 服务端权威 + 每次动作 `act → ack` | Supabase Realtime（`rooms` 表 + rev 乐观锁）+ 房主权威推进 + 2.5s 轮询兜底 | 复用本站 `shared/online`，不新部署服务端 |
| 主题投票 | 7 个主题投票 + 随机/自定义 | **删除主题投票与主题约束**；词卡统一从总词池发放，出题随便写 | 需求明确去掉主题约束 |
| 画作存储 | 每本每页独立画作 blob，笔画分片流式上传 `chunks` | **画作只存最终结果**，压缩编码后内联在 `rooms.state`（`albums[i].pages[k].drawing`）；提交时一次写入 | 平台只有 `rooms.state` 一行且轮询拉整行；不分片、不流式 |
| 落笔过程 | 绘画中分片上传，其他人可实时围观落笔 | 不直播草稿，只有提交后其他人才能看到整页 | 简化同步、控制状态体积与轮询流量；需求明确不记录过程 |
| 修改已提交 | 全员交齐前可「拿回来改」 | **不支持**：提交即锁定，不可撤回/重交 | 需求明确 |
| 倒计时 | 服务端时钟权威，30/60/90/40/30/30 秒 | 状态存 `deadline` + `hostNow`，客户端按 `hostNow` 校准时钟；限时 90 秒仅作用于出题与作画，猜词/看本子/全场结果不限时；超时由房主 `hostTick` 在 `deadline + GRACE(4s)` 后托管记缺失页 | 无服务端；沿用站内 `same-word` 的时钟校准与宽限模式 |
| 揭晓翻页 | 房主翻页游标落服务端，全员同步跟随 | **各端从自己的本子开始本机翻看**，翻页/换本/直接结算均不写状态；个人进度只存本机内存；共享阶段保持 `REVEAL`，房主「再来一局」才回等候室，无逐本推进与全员看完等待 | 需求明确本机交互、减少网络往返 |
| 判定与计分 | 揭晓后全员投票盖章、投 MVP | **引擎自动结算**：严格归一化文本比对（对齐官方竞技计分：猜得准 / 画得传神 / 保真收尾），自动得出传话结论、本册得分与 MVP；无任何投票 | 需求明确系统自动打分、全自动结算；官方默认不计分，可选竞技计分最易自动化 |
| 揭晓动效 | 逐字打出、逐笔回放、「看 TA 怎么画的」重播 | **不做动画回放**，直接展示最终文字/画作 | 需求明确只记录最终结果 |
| 行动通道 | 任意玩家直接发 act 给服务端 | 成员只写 `acts[seat]` 意图，房主应用并推状态；房主自己的操作直接落盘 | 沿用 `fake-artist` 的 `acts` + hostTick 模型 |
| 等候室 | 满员（默认 4 人）+ 全员准备才可开始；房主可踢人；房主掉线可 `TAKE_HOST` | **不要求准备/满员/踢人/转移房主**；3~10 人房主即可点「开始」；房主离开即解散房间 | 沿用站内 `shared/online` 与其他联机游戏交互，无在线状态检测 |
| 断线/掉线 | 检测 connected，可接管房主、跳过掉线玩家 | 不检测在线状态；限时阶段到点记缺失页；**不限时的阶段（翻看/结果为本机交互，不推进共享状态；猜词/无限模式出题与画）掉线者会卡住推进**，需等其回来或房主「结束本局」/离席处理 | 平台无 presence 能力，已在 §9 说明 |
| 盖章/颁奖 | 投票自评（盖章三选一；MVP 点选） | **全自动结算**：见「判定与计分」；全场结果页一次展示传话结论、积分榜、全场 MVP 与本子书架，点开本子查看器可看逐页得分明细与本册 MVP | 减少等待与卡局点；与自动计分一致 |
| 贴纸/音效/撒花/奖杯拖拽 | 有贴纸飞出、WebAudio 音效、撒花、拖奖杯 | **v1 不做贴纸、撒花、拖拽**；音效列为 P1 可选本地实现；长图存图列为 v1 必须 | 优先保证完整可玩与状态体积；贴纸需要广播通道且不落库 |
| 词库 | 服务端各主题词库（规模未知，客户端包内未包含） | 自建本地词库 `words.js`（5 个分类约 1000 词、统一 2~4 字，合并为总词池使用，见 §2.9） | 静态站无服务端；参考站词库在服务端，未随客户端下发 |
| 隐私 | 服务端按玩家裁剪视图（只看得到上一页） | 状态整行共享，仅 UI 隔离隐藏信息（信任模式，同站内其他联机游戏） | 沿用平台架构，不部署权威反作弊 |

### 1.3 不做（本期明确排除）

- 站内语音、文字聊天、贴纸、表情、旁观席、中途加入对局（仅等候室可加入）、踢人、准备状态、托管、机器人、房主迁移。
- 主题投票、主题约束、随机/自定义主题选项；盖章投票、颁奖投票等一切人工评分/投票阶段。
- 模糊/近义/包含匹配、人工改判分数；自动计分只做严格归一化精确匹配。
- 「拿回来改」/撤回/重交已提交内容。
- 绘画过程录制、笔画分片/流式同步、落笔过程实时围观、逐字/逐笔回放动画。
- 独立画作 blob / Storage 上传、服务端权威反作弊、房间密码、排行榜持久化。
- 自定义词库。
- 贴纸、撒花、奖杯拖拽；音效（P1 可选）；分享卡片到社交平台（仅下载 PNG 长图）。

---

## 2. 规则与流程

### 2.1 人数、传话本与座位

- 人数：**3~10 人**；开局要求房间内至少 3 个在座玩家，满 10 席锁定。
- 座位：沿用房间 `seats`（`seatIndex` 升序）；本局参与者 `order` = 开局时全部在座座位升序数组，`N = order.length`；`names` 为座位昵称快照。
- 传话本（`albums`）：共 N 本，`albums[j].owner = order[j]`（按座位顺序，从上往下传）；每本固定 N 页：
  - 第 0 页：出题（文字，由本子主人写）；
  - 第 k 页（`k = 1 .. N-1`）：奇数页「画」，偶数页「猜」。
- 传本规则：第 k 步（`k = 1 .. N-1`，即 TASK 的第 k 步）时，座位 `p` 拿到并填写本子 `j = (indexOf(p) - k mod N)`，即本子 j 的第 k 页作者是 `order[(j + k) % N]`；每本每一页恰好由一名玩家填写，每位玩家每一步恰好填写一页。
- 传本方向：本子从座位顺序上一位传给下一位（`0 → 1 → … → N-1 → 0`）。出题页（PROMPT）由每人在自己的本子上完成，写好后「传给下一位」。
- 每人只应看到自己当前要填的那一页所依据的上一页内容（画看上一页的文字，猜看上一页的画）；界面上同时只展示当前任务的「依据页」和自己的作答区。

### 2.2 阶段流转

| 阶段 | 进入条件 | 限时 | 可行动者 / 动作 | 推进条件（房主落盘） |
| --- | --- | --- | --- | --- |
| 等候室 `waiting` | 建房 / 结算后「再来一局」/ 房主「结束本局」 | 无 | 房主切换出题方式（给词卡 / 自由出题）与限时模式（限时 90 秒 / 无限）；成员加入/离开 | 房主点「开始」且 3~10 人在座 → `PROMPT` |
| 出题 `PROMPT`（step 0） | 房主开局 | 限时模式 90s；无限模式无 | 每人在自己的本子第 0 页写一个题目（≤40 字）；给词卡模式展示预发的当前组 3 张词卡，可点卡、点「换一组」本机切到下一组（最多 2 次，不经过网络）；**提交即锁定，不可修改** | 全部在座玩家已提交 → `TASK` step 1；或限时模式到点（含宽限，未交记缺失页）→ `TASK` step 1 |
| 传本子 · 画 `TASK` 奇数步（step k） | 上一步完成 | 限时模式 90s；无限模式无 | 每人在自己拿到的本子第 k 页作画（4:3 画布）；**提交即锁定** | 全部在座玩家已提交 → 下一步/`REVEAL`；或限时模式到点（含宽限，未交记缺失页）→ 下一步/`REVEAL` |
| 传本子 · 猜 `TASK` 偶数步（step k） | 上一步完成 | **不限时** | 每人在自己拿到的本子第 k 页写猜测（≤40 字）；**提交即锁定** | 全部在座玩家已提交 → 下一步/`REVEAL`（最后一步 k = N-1 进入 `REVEAL`） |
| 本机翻看与结算 `REVEAL` | 全部 TASK 完成 | 无 | 每人从自己的本子开始本机翻页（上一页/下一页/缩略图跳页）查看全部 N 本；每看完一本点「看 {下一位} 的作品」本机展示下一本，最后一本按钮为「查看全场结算」；任意时刻可点「直接查看结算」本机进入全场结果页；本机进度与翻页不写共享状态 | 共享阶段保持 `REVEAL`；房主在本机结果页点「再来一局」→ `waiting`（引擎 `hostControl('endGame')` / `toWaiting`） |
| 全场结果（本机视图 / 旧版 `RESULT`） | 本机翻看计数达到 N 或点击「直接查看结算」时本机进入 | 无 | 所有人查看积分榜、全场 MVP 与各本传话本（点开查看器看逐页得分/存长图）；房主「再来一局」，成员显示等待房主 | 房主点「再来一局」→ `waiting`（保留在座玩家，沿用本局出题方式与限时模式作默认）；正常线上流程不写共享 `RESULT` |

补充流转：

- 本局从房主点「开始」起房间 `status = 'playing'`，对局期间（含 `REVEAL` 本机结果视图）禁止新玩家加入；回到 `waiting` 后 `status = 'waiting'`，可再加入。
- 房主可在任意对局阶段点「结束本局」（二次确认）：放弃本局回到 `waiting`，不产生结果，保留 `gameNo`（下一局 `gameNo + 1`）。
- 不存在 `STAMP` 阶段与房主「去盖章 / 翻下一本」操作；`REVEAL` 期间不单独切换共享子阶段，本机翻看/直接结算只更新本机状态。
- `stageSeq` 在阶段/步切换时 `+1`（TASK 最后一步进入 `REVEAL` 时 +1）；`REVEAL` 内的本机翻页、切换下一本、直接查看结算均**不写状态、不改变 `stageSeq`**；正常流程不再由翻看触发 `stageSeq + 1` 或写入共享 `result`。
- 全员在座人数 < 2 时（离席导致）无法继续，房主将房间置回等候室（不产生结果）。
- 全场结果由渲染层按当前共享状态调用 `CQGame.resultInfo(state)` 实时汇总（只读，无投票、无人工改判）；引擎仍保留对旧版共享 `RESULT`（`result` 落盘、`hostAdvance` 兼容）的支持。

### 2.3 等候室与开局

**等候室**

- 房主可切换两项设置（通过等待态 `pending` 约 160ms 防抖同步，成员只读）：
  - **出题方式**（`wordMode`）：
    - `cards` 给词卡 —— 副说明「挑一张，或者自己写」（默认）；
    - `free` 自由出题 —— 副说明「全靠自己想」。
  - **限时**（`timed`）：
    - `true` 限时 90 秒 —— 副说明「出题、画画各 90 秒」（默认）；
    - `false` 无限 —— 副说明「等所有人交卷再传」。
- 固定说明：「本子按座位顺序，从上往下传。」「由房主来选。」
- 在座 ≥3 人房主可点「开始」；3~10 人在座均可开局；满 10 席锁定。

**开局**

- 房主点「开始」：校验 `waiting`、在座 3~10 人 → `createGame({ seats/names, wordMode, timed, bank, rng, now })`：
  - `order` = 在座座位升序；`names` 快照；`departed = []`；
  - 初始化 N 本传话本（每本 `owner`、`pages: [null × N]`）；
  - 直接进入 `PROMPT`（无主题投票、无主题结果阶段）：
    - `step = 0`、`wordMode`、`timed` 落库；
    - `deadline = timed ? now + 90000 : null`、`hostNow = now`；
    - 若 `wordMode === 'cards'`：一次性为每名在座玩家预发 9 张词卡 `wordOffers[seat] = [{ id:'w0', text }, ... ×9]`（3 组 × 3 张，组内不重复，组间可重洗复用词池；`id` 顺序唯一）；`free` 模式 `wordOffers = {}`；不再保存 `deck` / `deckCursor` / `wordRerolls`；
  - 房间 `status = 'playing'`。

### 2.4 出题与传本子（PROMPT / TASK）

**出题（PROMPT，step 0）**

- 每人界面展示自己的本子与作答区：
  - 标题固定「写一句给朋友画」，副标题「越有画面越好玩」；
  - 横线纸文本框，占位符「例如：骑着恐龙去上班」；单行化（换行符剥离）；`maxLength = 60`（硬上限），有效长度按 `trim` 后字符数计，1~40 字；计数显示 `n/40`，超过 40 变红且按钮文案「太长了，最多 40 字」并禁用；
  - 给词卡模式展示词卡区：「没主意就挑一张」+ 当前组 3 张词卡 +「换一组（剩 N 次）」/「换完了」（本机剩余次数为 0 时禁用）；每名玩家预发 9 张分成 3 组，初始展示第 1 组；点击「换一组」纯本机切到下一组（剩余次数 = 最大组下标 - 当前组下标），**不写 `acts`、不推送、不修改共享状态**，若此前点选过旧卡且文本框仍等于该词，则清空文本框；3 张词卡点击后把词填入文本框（可继续修改）；不消耗提交机会；
  - 提交按钮「写好了，传给 {下一位玩家名}」（下一位 = 自己位置 +1 模 N），回车亦提交（输入法组合中不提交）；无效文本时禁用；选词阶段唯一一次网络交互是最终 `submit`；
  - **提交后文本框只读、显示「已提交，等其他人…」，没有任何修改入口**（不可撤回、不可重交）。
- 提交：`submit` 写入 `albums[i].pages[0] = { author: seat, missing: false, text }`（`i` 为自己的在座位置）。同一 `stageSeq` 同一座位只接受一次提交；重复提交被拒。
- 推进：全部在座玩家都在本步有非缺失页 → 房主立即推进到 `TASK` step 1；限时模式下到 `deadline + GRACE_MS` 仍有在座玩家未提交 → 房主为所有尚无页的座位（含离席者）写入缺失页 `{ author, missing: true, text: null }` 后推进。
- 无限模式（`timed === false`）：`deadline = null`，没有超时与缺失页，必须等全部在座玩家提交（或掉线者离席/房主结束本局）。

**传本子（TASK，step k = 1 .. N-1）**

- 进入 step k：
  - 页面类型：`k` 为奇数 → `draw`（画）；`k` 为偶数 → `guess`（猜）；
  - 限时：仅**奇数步（画）**在 `timed === true` 时设置 `deadline = now + 90000`、`hostNow = now`；**偶数步（猜）始终 `deadline = null`**；无限模式下所有步 `deadline = null`；
  - `stageSeq + 1`。
- 当前任务归属：座位 p（在座）→ 本子 `j = ((indexOf(p) - k) % N + N) % N`，页下标 `k`；依据页 = 同本子第 `k-1` 页。
- **画（draw）界面**：
  - 看到依据页（上一页文字）：「画出」+ 文字内容（长文本自动缩小字号；依据页缺失或文字为 null 时显示「对方没来得及出题，随便画」——上一页为猜测缺失时也使用该通用占位）；
  - 4:3 画纸绘制作答；工具条：颜色（13 色，含肤色/棕/白橡皮，默认墨色）、橡皮、粗细 4 档（细/中/粗/特粗，画笔与橡皮分别使用各自档位）、撤销、重做、清空（首次点击变「确定？」，再点生效，约 2s 后复原）；
  - 提交按钮「画好了，传给 {下一位玩家名}」；至少 1 笔才可提交；**提交后画纸只读并盖「收好了」章，没有任何修改入口**（不可撤回、不可重交）；
  - 进入新任务时画纸为空，显示占位「在这里画」。
- **猜（guess）界面**：
  - 看到依据页（上一页画）：以只读画纸展示最终画作（静态图片，无回放动画），标题「画的是什么」，副标题「只有你看得到这幅画」；若依据页缺失或没有画：标题「这页是空的」，副标题「对方没来得及画，瞎编一句吧」，不显示画纸内容；
  - 文本作答规则同出题：占位符「大胆猜，跑偏才好玩」、`n/40`、提交按钮「就猜这个」、回车提交；**提交后只读 +「已提交，等其他人…」**，不可修改；
  - 猜词不限时，界面不显示倒计时。
- 提交：`submit` 写入 `albums[j].pages[k]`；`draw` 需通过绘画校验（§3.5），`guess` 为 1~40 字文本；提交后锁定。
- 推进（房主 `hostAdvance`）：
  - 全部在座玩家本步均有非缺失页 → 立即推进；推进时为仍缺页的座位（离席者）写入缺失页；
  - 限时画步到 `deadline + GRACE_MS` 仍未全员提交 → 为所有尚无页的座位写入缺失页（draw：`{ author, missing: true, drawing: null }`；猜测步不存在超时缺失，仅离席者可产生缺失页 `{ author, missing: true, text: null }`），然后推进；
  - 若 `k < N-1` → 进入 step `k+1`；若 `k = N-1` → 进入 `REVEAL`：`deadline = null`、`stageSeq + 1`（不再写入 `revealSeen` / `result`）。

**缺失页的展示文案（对齐参考）**

| 页类型 | 缺失展示 |
| --- | --- |
| 出题页 `missing` | 占位文字「未出题」+ 说明「（没来得及出题）」 |
| 画页 `missing` | 占位「（这页没来得及画）」 |
| 猜页 `missing` | 占位「（没来得及猜）」 |

### 2.5 本机翻看、本机结算与自动计分

**本机翻看与结算（REVEAL）**

- 进入 `REVEAL` 时 `deadline = null`、`stageSeq + 1`；不写 `revealSeen` / `result`；不再有 `state.album`、`stampResults` 与 `STAMP` 阶段。
- **个人翻看顺序**：`revealOrder(S, seat)` = 以该玩家在 `order` 中的位置为起点，按座位循环排列全部 N 本；例如 3 人局 seat0 顺序 `[0,1,2]`、seat1 `[1,2,0]`、seat2 `[2,0,1]`。每人先从**自己的本子**看起，点一次「看 {下一位主人} 的作品」后本机展示顺序中的下一本，直到看完全部 N 本。
- **翻页与换本均为各端本机行为**：每端用本机内存保存 `_revealCount`（已看完本数）与 `localPage`（当前页，切本归零，不写入共享状态）；进度键为 `room|gameNo|stageSeq|seat`，仅在该键变化（新局/新阶段/换座）时重置，因此在 REVEAL 内本机切到结果再刷新界面不会丢进度；整页刷新后进度回到本机自己的本子（信任模式取舍）。每端浏览当前本子 `albums[当前本子]` 的 N 页：
  - 页眉：本子主人「{主人名} 的传话本」、页码「第 {page+1} / N 页」、页类型标签与作者名（出题 / 画 / 猜 + 作者）；
  - 文字页：直接展示最终文字（无逐字动画）；缺失页显示缺失占位文案；
  - 画页：直接展示由最终笔画渲染的画作（无逐笔回放动画）；缺失页显示「（这页没来得及画）」；点击画纸可放大查看，再点关闭；
  - 底部缩略图条：本子 N 页小图（缺失页为占位）；点击任意小图跳到该页；
  - 翻页控件：「上一页」/「下一页」（首尾禁用）+ 缩略图跳页；翻页只更新本机 `localPage`，不产生网络请求、不推进 `stageSeq`。
- **确认区**：展示主按钮 + 次按钮「直接查看结算」：
  - 主按钮文案：未看完时显示「看 {下一位主人名} 的作品」（下一位 = `revealOrder(state, seat)[count + 1]` 对应玩家名）；看完全部 N 本后显示「查看全场结算」；点击仅本机 `count + 1` 并重置 `localPage`，没有任何网络请求或 `acts`；达到 N 后本机直接切换为全场结果页。
  - 「直接查看结算」：点击仅本机把 `count` 记为 N（`done`），立即渲染全场结果页；不改共享状态。
  - 本机结果页与 `REVEAL` 期间其他客户端互相独立；共享状态始终保持 `phase === 'REVEAL'`，不等待全员看完，也不自动进入共享 `RESULT`。
  - 全部交互（翻页、换本、看下一位、查看全场结算、直接查看结算、查看器/长图）均无需网络层，直到房主点「再来一局」才通过 `hostControl('endGame')` → `toWaiting` 过网络回到 `waiting`。
- **兼容旧版共享 `RESULT`**：引擎与渲染层仍保留 `phase === 'RESULT'`（带 `result`）的读取路径；正常线上流程不再产生该状态。任何 `seen` / `rerollWords` 动作均为非法动作（`INVALID_ACT`）。
- 本子顺序：`album = 0 .. N-1` 对应 `order[0] .. order[N-1]`。

**自动计分规则（严格归一化匹配，对齐官方 Telestrations 可选竞技计分）**

- 归一化比较键 `normalizeKey(raw)`：`String(raw).normalize('NFKC')`（全角转半角）→ `.toLowerCase()`（英文小写）→ 去除所有空白与标点/符号（`/[\s\p{P}\p{S}]+/gu`）。**只认归一化后完全相等**，不做包含、错字、近义、同音、编辑距离等模糊匹配；任一侧归一化后为空串则不命中。
- 设当前本子 `j`（页数 N，页下标 `0 .. N-1`）：
  - 猜词页 k 为所有偶数 `k ∈ [2, N-1]`；其作者（猜词者）为 `authorOf(j, k) = order[(j+k)%N]`；该画作所依据的上一句为第 `k-2` 页文字（`sourceText`）；原题为第 `0` 页文字（`originalText`）。
  - **「猜得准」**（猜词者 +1）：猜词页 k 未缺失，且 `normalizeKey(guess)` 等于 `normalizeKey(sourceText)` 或 `normalizeKey(originalText)`；两项同时命中也只 +1。任一侧缺失/为空则不命中。
  - **「画得传神」**（画手 +1）：画页 `k-1` 未缺失且含有画作，且第 k 页猜词命中其来源 `sourceText`（即 `matchSource`；只因命中原题不算画手得分）。画手 = `authorOf(j, k-1)`。
  - **「保真收尾」**（本子主人 +1）：令 `kLast` = 本子最后一个猜词页（不超过 `N-1` 的最大偶数，`kLast ≥ 2`）；若第 `kLast` 页未缺失且命中 `originalText`，本子主人 `order[j]` +1。
  - 缺失页（`missing: true`）不能得分；作为来源或原题缺失时对应比较不命中；已被离席处理的玩家所填页面照常参与计分。
- **传话结论**（按最后一个猜词页 `kLast`）：
  - 最后一猜命中原题 → `success`「居然传到了」；
  - 未命中原题但命中其来源 `sourceText`（`matchSource`）→ `half`「一半一半」；
  - 其余（缺失或两项都不命中）→ `offtrack`「跑偏了」。
- **本册得分**：每个玩家（`order` 全部座位，含已离席者）本册得分为上述三类得分之和。
- **本册 MVP**：本册「画得传神」得分最高且 > 0 的座位（升序，并列全列）；无人获得画手分则为空（`mvp = []`）。
- 计分不落盘 `stampResults`：`scoreAlbum(state, j)` 按页面确定性计算，`sumAlbumScores(state)` 与 `resultInfo(state)` 遍历全部 N 本实时汇总；因此各端本机结果页展示一致。

**本册展示（全场结果页书架 + 本子查看器）**

- 每本摘要：传话结论标签（居然传到了 / 一半一半 / 跑偏了）、首尾对照（首：原题，末：最后一猜）、本册 MVP 简称。
- 本子查看器（点开书架任意一本）：
  - 标题「{主人名}的传话本」+ 传话结论 + 页数；
  - 逐页展示最终文字/画作与得分标记：猜词页命中来源标「猜得准 +1」、仅命中原题标「猜得准 +1」、未命中无分；画页对应下一猜词命中来源标「画得传神 +1」，否则标「没传到位」；出题页命中保真收尾时标「保真收尾 +1」；缺失页显示缺失占位；
  - 本册得分榜与 MVP 文案：`mvp.length > 0` →「MVP 是 {名字、名字}（画得传神）」，否则「这本没人拿 MVP」；
  - 翻页/缩略图/放大与长图下载。

### 2.6 全场结果（RESULT）

- 本机翻看完成（`_revealCount >= N`）或点击「直接查看结算」后，**本机**进入全场结果页；渲染层直接调用 `G.resultInfo(state)` 实时汇总，共享状态不落盘 `result`、不切 `phase`：
  ```js
  resultInfo(state) = {
    successAlbums, totalAlbums,       // 传话结论为 success 的本数 / N
    scores: { "0": 5, "1": 3 },        // 各座位全部本子累计得分（order 全部座位，含 0 分）
    ranking: [ { seat, score } ],      // 按 score 降序，同分按座位升序
    mvpWinners: [seat...],             // 总分最高且 > 0（并列全列；全 0 则 []）
    headline, subline
  }
  ```
- 结果页顶部 HUD：阶段标签显示「全场结果」、进度「传到 {d}/{N} 本」、轮次「共 {N} 本」；房主始终显示「再来一局」按钮，成员始终显示「等房主开下一局，点开本子可以存图」。
- 标题与副标题（`total = N`，`d = successAlbums`）：
  - `d === total` →「全都传到了」/「你们是不是会读心」；
  - `0 < d < total` →「{total} 本传到了 {d} 本」/「跑偏的才最好笑」；
  - `d === 0` →「一本都没传到」/「跑偏的才最好笑」。
- 全场奖项（全自动）：
  - 全场 MVP：`mvpWinners` 非空 →「全场 MVP：{名字、名字}（{总分} 分）」；否则「这局没人得分」；
  - 全场 MVP 为空时显示「这局谁都没拿奖」。
- 积分榜：按 `ranking` 列出每名玩家名次（按 score 降序、同分座位升序）、昵称、总分；各分项（猜得准 / 画得传神 / 保真收尾）可在展开项中查看，数值由 `sumAlbumScores(state)` 遍历全部 N 本逐页 `scoreAlbum` 汇总得到。
- 本子书架：列出全部 N 本，每项显示「{主人名}的传话本」+ 传话结论标签（居然传到了 / 一半一半 / 跑偏了）+ 本册首尾摘要（首：出题文字，末：最后一个猜词页文字或占位）+ 本册 MVP 简称；点击打开本子查看器（翻页看全本 + 逐页自动得分标记 + 传话结论 + MVP 徽章），查看器内提供「存长图」下载 PNG。
- 本机结果页无任何网络前置条件：无论是看完最后一下进入、还是途中点「直接查看结算」，都展示同一份完整结果（标题/奖项/积分榜/书架/查看器/存长图）；不再显示「还有 {k} 位玩家在看本子」之类的等待提示，也不用等其他人。
- 「再来一局」：本机结果页仅房主可见；房主点击 → `hostControl('endGame')` → `toWaiting`（回 `waiting`，`status = 'waiting'`，保留在座玩家，`pending.wordMode` / `pending.timed` 沿用本局设置），这是流程到达结果后唯一的联网动作。成员显示「等房主开下一局，点开本子可以存图」；提示文案「看完就回房间，喜欢的本子先点开存图」。旧版共享 `RESULT` 状态也按相同界面展示。
- 长图合成（客户端 canvas，宽度 720px）：
  - 头部：标题「传情画意」、本子主人「{名}的传话本」、日期；
  - 每页一张卡片：页码 + 类型标签（出题/画/猜）+ 作者名（作者色点）+ 内容（文字页原样排版；画页重绘为图片；缺失页灰底占位文案）+ 自动得分标记（`猜得准 +1` / `画得传神 +1` / `保真收尾 +1` / 未命中不加分）；
  - 末页附：传话结论（居然传到了 / 一半一半 / 跑偏了）+ 本册得分榜 + 本册 MVP 徽章；
  - 页脚：「传情画意 · 画猜接龙」；
  - `canvas.toBlob('image/png')` → `<a download="传情画意-{主人名}的传话本-{YYYYMMDD-HHmmss}.png">` 触发下载（移动端不支持下载时提示长按保存/打开新窗口）。
- 结果只需展示与下载，不再写回状态；刷新后从共享 `state` 恢复本子数据，本机翻看进度重置回自己的本子（可重新翻看或直接查看结算）。

### 2.7 阶段界面文案（对齐参考实现）

| 阶段 | 界面标题 / 主提示 | 副标题 / 说明 |
| --- | --- | --- |
| `waiting` 等候室 | 房间号 / 邀请 | 「本子按座位顺序，从上往下传。」「出题方式：给词卡 / 自由出题」「限时：限时 90 秒 / 无限」「由房主来选。」房主可点「开始」（≥3 人） |
| `PROMPT` | 「写一句给朋友画」 | 「越有画面越好玩」；词卡区「没主意就挑一张」「换一组（剩 N 次）」「换完了」；占位「例如：骑着恐龙去上班」；按钮「写好了，传给 {下一位}」；超长「太长了，最多 40 字」；已交「已提交，等其他人…」 |
| `TASK` 画 | 「画出」+ 上一页文字 | 缺失时「对方没来得及出题，随便画」；占位「在这里画」；工具「颜色 / 橡皮 / 粗细（细 中 粗 特粗）/ 撤销 / 重做 / 清空（确定？）」；提交「画好了，传给 {下一位}」；已交盖章「收好了」+「已提交，等其他人…」 |
| `TASK` 猜 | 「画的是什么」；上一页缺失时「这页是空的」 | 「只有你看得到这幅画」；缺失「对方没来得及画，瞎编一句吧」；占位「大胆猜，跑偏才好玩」；按钮「就猜这个」；已交「已提交，等其他人…」 |
| `REVEAL` | 「{主人} 的传话本」+「第 x / N 页」；HUD「已看 {k} / N 本」「第 {k+1} / N 本」 | 主按钮「看 {下一位主人} 的作品」，最后一本为「查看全场结算」+ 次按钮「直接查看结算」；本机翻页「上一页」「下一页」+ 缩略图条；无回放动画；点主按钮直接本机展示下一本，最后一下直接本机进入全场结果 |
| 本机结果 / `RESULT` | 「全都传到了」/「{N} 本传到了 {d} 本」/「一本都没传到」；HUD「全场结果」「传到 {d}/{N} 本」「共 {N} 本」 | 「你们是不是会读心」/「跑偏的才最好笑」；「全场 MVP：{名}（{分} 分）」/「这局没人得分」；「积分榜」；「这局谁都没拿奖」；房主「再来一局」；成员「等房主开下一局，点开本子可以存图」 |

其他固定文案：

- 规则说明（对齐参考并同步本轮修订）：「不投票，系统自动计分结算：猜得准、画得传神、原题传到最后一棒都能得分。」「看本子：每人先看自己的传话本，点『看 xxx 的作品』翻到下一位的本子，最后一本看完直接进入全场结算；也可以随时点『直接查看结算』先看全场结果。」「出题和画画默认各 90 秒，猜词、翻看本子不限时；到点时写了、画了多少算多少。不想赶时间可以在等候室选『无限』。」「所有提交交出去就不能改了。」「电脑上可以用快捷键：Ctrl+Z 撤销，E 换橡皮，方括号调粗细，数字键换颜色。」「本子按座位顺序，从上往下传。」
- 房主菜单：「结束这一局」（首次点击提示「再点一下就结束，画不会保留」，二次确认后执行）、「对局中座位会留着，关掉网页后用原来的链接就能回来。」「退出房间」；提示「网站更新时对局会清掉，喜欢的画记得存下来。」（可保留）。
- 缺失页：「未出题 /（没来得及出题）」「（这页没来得及画）」「（没来得及猜）」。
- 长图：「存长图」。

### 2.8 离席、房主离开与异常处理

- **玩家离席**：房间 `seats` 移除该座位后，房主调用 `CQGame.markDeparted(state, seat, ctx)` 并推送：
  - `departed` 追加该座位；删除其 `acts`；已提交的页保留，其作者仍显示昵称（从 `names` 快照取）；不再有共享 `revealSeen` 需要清理。
  - 阶段推进判定：`all done`（提交）只统计在座（未离席）玩家；`PROMPT`/`TASK` 离席后若在座已全部提交则立即推进（缺页补缺失页）；`REVEAL` 阶段离席保持 `REVEAL`、不改 `stageSeq`（本机结果按当前 `albums` 实时汇总）；`RESULT` 阶段（兼容旧状态）离席不改阶段与 `result`。
  - 自动计分：已离席玩家的页面照常参与计分与传话结论，计入本册得分与全场积分榜；本机结果实时计算，`albums` 中其页面仍在，结果一致。
  - 若离席导致在座人数 < 2：房主将状态置回 `waiting`（`toWaiting`，不产生结果），房间 `status = 'waiting'`。
- **临时断网/切后台**：不检测在线状态；座位保留。限时模式的出题/画步到点记缺失页，不会卡局；**不限时的环节（猜词，以及「无限」模式的出题/画）若有人掉线不提交会卡住推进**，需等其回来或由房主「结束本局」；`REVEAL` 翻看与结果均为本机交互，不阻塞任何人。重连后拉取最新状态继续。
- **房主离开**：沿用共享 `sync.leave()`，房间标记 `finished` + `state.closed = 'host-left'`；成员进入「房主已离开」状态页。
- **重复/过期动作**：非当前阶段、非本座位、`stageSeq` 不匹配、重复 `id`、已提交后再次提交的动作一律拒绝并丢弃（无撤回动作）；`seen` / `rerollWords` 等非 `submit` 类型一律 `INVALID_ACT`。
- **页面刷新/重连**：通过 `localStorage['cqhy-online']` 恢复会话并拉取房间状态；全部阶段数据从 `state` 恢复。**正在写/画的草稿持久化在本地 IndexedDB**（键含房间号、`gameNo`、`stageSeq`、座位），刷新后若仍是同一阶段同一任务则恢复草稿与撤销历史；阶段推进或换局后清理旧草稿。已提交但未被房主确认/未被合并的状态以远端为准。
- **跨端重复提交**：同一座位同一 `stageSeq` 仅接受一条 `submit`；已提交后再次 `submit` 拒绝。

### 2.9 词库（`words.js` / `window.CQ_WORDS`）

参考站客户端包内只包含主题名称与说明，**词库在服务端，未随前端下发**，因此本地自建。词库按 5 个分类维护，但游戏内**不做主题约束**：所有词条合并为一个总词池，洗牌后按序发词卡。

```js
window.CQ_WORDS = {
  defaultMode: 'cards',
  categories: [                      // 仅用于维护与统计，不限制游戏
    { id: 'classic',  name: '经典',       words: [/* ≥300，2~4 字，日常具象好画 */] },
    { id: 'internet', name: '网络',       words: [/* ≥100，2~4 字，影视、游戏、热梗 */] },
    { id: 'idiom',    name: '成语',       words: [/* ≥100，四字成语 */] },
    { id: 'fairy',    name: '童话与神话', words: [/* ≥90，2~4 字，妖怪和公主 */] },
    { id: 'anime',    name: '动漫',       words: [/* ≥90，2~4 字，作品和角色 */] },
  ],
  allWords(),      // 合并去重后的总词池
  categoryById(id), categoryName(id),
};
```

- 总词条约 1000 个（当前 1049），全局去重；词条统一 2~4 字，必须是大家耳熟能详、可用简笔画表现的词汇（具象名词、常见动作、经典角色等），不收录长句、生僻词和抽象概念；不收录需要版权图片才能猜的内容（纯文字词条即可）。
- 发卡：开局 `_dealWordOffers` 从总词池洗牌后的动态词堆取词，为每名玩家一次预发 3 组 × 3 张 = 9 张；每组内 3 词不重复，词堆不足 3 张时重新洗牌续取；组间仅本机切换，不需要续发接口；词池少于 3 词时无法开始给词卡模式。
- 文件同时以 CommonJS 导出（`module.exports`）供 `test-core.js` 使用。

---

## 3. 状态模型（`game.js`）

`game.js` 为纯规则引擎 `window.CQGame`，不依赖 DOM、网络、存储；所有随机通过注入 `rng`（默认 `Math.random`），时间通过参数注入（`now` 毫秒），便于测试。词库由调用方传入（浏览器为 `window.CQ_WORDS`）。

### 3.1 共享状态结构

状态整体写入 `rooms.state`，由 `shared/online` 附加 `rev` / `_ts` / `_pushId`。业务字段：

```js
{
  schema: 1,
  gameNo: 1,                         // 递增局号（每开一局 +1）
  phase: 'PROMPT' | 'TASK' | 'REVEAL' | 'RESULT' | 'waiting',
  stageSeq: 2,                       // 阶段/步切换递增；动作携带并校验
  order: [0, 1, 2, 3],               // 本局参与座位，按 seatIndex 升序
  names: { "0": "房主", "1": "玩家B" }, // 本局座位昵称快照
  departed: [],                      // 本局已离席座位

  wordMode: 'cards' | 'free',        // 本局出题方式（waiting pending 决定）
  timed: true,                       // 本局限时模式：true=出题/画各 90 秒；false=无限
  wordOffers: {                      // cards 模式：开局预发每人 9 张（3 组 × 3，组内不重复，id 顺序唯一）；free 时 {}
    "0": [{ "id": "w0", "text": "长颈鹿" }, ... 共 9 张],
    "1": [{ "id": "w9", "text": "..." }, ... 共 9 张]
  },

  deadline: 1730000000000,           // 仅限时模式的 PROMPT / TASK 奇数步有值；其余阶段为 null
  hostNow: 1730000000000,            // 与 deadline 同时写入的房主时钟基准（客户端校准用）
  step: 0,                           // 0 = PROMPT；1 .. N-1 = TASK 第 step 步

  albums: [                          // N 本传话本，albums[j].owner = order[j]
    {
      owner: 0,
      pages: [                       // 长度 N；未落盘为 null（仅进行中）；页类型由下标决定：0 出题，奇=画，偶(≥2)=猜
        { author: 0, missing: false, text: '骑着恐龙去上班' },
        { author: 1, missing: false, drawing: { v: 1, strokes: [ { c: 0, w: 1, p: '...' } ] } },
        { author: 2, missing: true, text: null },
        null
      ]
    }
  ],

  acts: {                            // 成员待房主处理的意图，按座位存最新一条；仅 submit 类型
    "1": { id: "1-2-1730000000000", seat: 1, stageSeq: 2, type: "submit",
           payload: { kind: "draw", drawing: { v: 1, strokes: [...] } }, at: 1730000000000 }
  },
  closed: null                       // 仅供共享层关闭标记，见 shared/online
}
```

说明：

- 每名玩家当前翻到哪一本、翻到第几页：由渲染层本机状态 `_revealCount` 与 `localPage` 计算（`revealOrder(state, seat)[_revealCount]`），**不进入共享状态**；`wordOffers` 只由引擎在开局一次写入，之后不再修改。
- 没有 `deck` / `deckCursor` / `wordRerolls` / `revealSeen` / `result` 字段（正常流程）；旧版共享 `RESULT` 若存在 `result`，引擎与渲染仅作兼容读取。没有 `theme` / `themeVotes` / `reveal` / `album` / `stampResults` 字段；没有撤回记录；已提交页只增不改；没有任何投票字段（`verdictVotes` / `awardVotes` 等已取消），本册得分与全场结果全部由 `scoreAlbum` / `sumAlbumScores` / `resultInfo` 按页面确定性推导。
- 等待态（`phase: 'waiting'`）结构：

```js
{
  schema: 1,
  phase: 'waiting',
  gameNo: 1,                         // 已完成的局号（新开局 gameNo + 1）
  pending: { wordMode: 'cards', timed: true } // 房主选择的出题方式与限时模式，等候室期间实时同步
}
```

等候室座位、昵称与房主仍由房间行 `seats` / `host_name` 提供；`pending` 由房主维护，成员只读。

### 3.2 派生信息（不落库，引擎函数计算）

- `activeSeats(state)`：`order` 去掉 `departed`。
- `isActive(state, seat)`、`orderIndex(state, seat)`（`order.indexOf`，-1 表示非法）。
- `pageKind(step)`：`step === 0 ? 'prompt' : (step % 2 === 1 ? 'draw' : 'guess')`。
- `pageFor(state, seat, step)`：座位 `seat` 在 `step` 步要填写的 `{ albumIndex, pageIndex, ownerSeat, kind }`：
  `j = ((orderIndex(seat) - step) % N + N) % N`，`pageIndex = step`，`ownerSeat = order[j]`。
- `authorOf(state, albumIndex, pageIndex)`：`order[(albumIndex + pageIndex) % N]`。
- `prevPage(state, pageFor)`：同本子第 `pageIndex - 1` 页（`null` 或缺省时表示缺失）。
- `submittedSeats(state, step)`：在座中其 `pageFor(seat, step)` 已落盘且 `missing: false` 的座位集合；`pendingSeats` 为其余在座座位。
- `allSubmitted(state)`：在座全部已提交（`pendingSeats.length === 0`）。
- `revealOrder(state, seat)`：该玩家本机翻看的本子顺序（以自己本子为起点的循环数组）。本机进度与当前展示本子由渲染层维护（不导出 `revealProgressOf` / `revealCurrentAlbum` / `seenSeats` / `unseenSeats` / `allSeen`）。
- `pageCount(state)`：`order.length`（每本页数）。
- `lastGuessPageIndex(state)`：不超过 N-1 的最大偶数（`kLast ≥ 2`），即本子最后一个猜词页下标。
- `normalizeKey(raw)`：严格归一化比较键（§3.5）。
- `scoreAlbum(state, albumIndex)`：返回本册自动结算明细：
  ```js
  {
    outcome: 'success'|'half'|'offtrack',
    lastGuess: { page: kLast, seat, text, missing, matchOriginal },
    guesses: [ { page, seat, text, missing, sourceText, originalText, matchSource, matchOriginal, point } ],
    draws:   [ { page, seat, nextGuessPage, missing, credited } ],
    owner:   { seat, credited },
    scores:  { seat: n },           // 三类得分合计；order 全部座位
    drawCredits: { seat: n },       // 画得传神得分（用于本册 MVP）
    mvp:     [seat...]
  }
  ```
- `sumAlbumScores(state)`：遍历全部 N 本 `scoreAlbum` 累计各座位三项分项与总分，供积分榜/结果页展示（不依赖落盘 `stampResults`）。
- `resultInfo(state)`：全场结果摘要（同 `result` 结构：`successAlbums`、`totalAlbums`、`scores`、`ranking`、`mvpWinners`、`headline`、`subline`）。
- `canStart(seats)`（房主、`waiting`、在座 3~10 人）。
- `normalizePending(pending)`：校验并补齐 `{ wordMode, timed }`，非法值回退 `'cards'` / `true`。
- `deadlineFor(state, now)`：PROMPT 或 TASK 奇数步且 `timed === true` → `now + 90000`；其余 → `null`。

### 3.3 待处理动作 `acts` 与房主权威

- **成员**不直接改写共享状态中的业务字段，只把意图写入 `acts[seat]`（同一座位只保留最新一条；提交后 UI 进入锁定态）；**唯一允许的类型是 `submit`**：
  - `submit`：`payload: { kind: 'prompt'|'draw'|'guess', text?, drawing? }`；
  - `rerollWords` / `seen` 等其他类型一律非法：`submitAct` 返回 `INVALID_ACT`，`applyAct` 返回 `accepted:false, reason:'INVALID_ACT'`。
- **房主**在自己的 `hostTick` 中逐个应用 `acts`：清理幂等/过期动作，再 `applyAct`，应用后删除该 `acts[seat]`；校验座位/阶段/`stageSeq`/内容后推进并 `sync.pushState`。房主自己的动作（选 wordMode/timed、开始游戏、提交）直接由引擎处理（`sendAct` → `hostPump` 同步应用）并推送，不写 `acts`；`hostControl` 仅保留 `endGame`。词卡换组与 `REVEAL` 翻看/结算均为纯本机交互，不经过 `sendAct`/`acts`/`hostPump`。
- `acts` 只是传输意图，不是规则真相；`applyAct(state, act, ctx)` 返回 `{ state, accepted, reason }`。任何非法/过期/重复动作返回 `accepted: false`，房主仅清除该 act、不推进状态。
- 成员写入 `acts` 时若已有未处理动作（同 `stageSeq` 的任意待处理 act），`submitAct` 返回 `{ ok:false, error:'PENDING' }` 拒绝覆盖；客户端等待房主处理后再发起下一次操作。
- **没有 `withdraw`**：`submit` 落盘后对应页非空，同 `stageSeq` 的任何再次 `submit` 都返回 `accepted: false, reason: 'already-submitted'`（`submitAct` 对已有 pending submit 返回 `PENDING`）。
- 房主运行 `hostAdvance(state, ctx)`（幂等）处理「已满足推进条件但尚未推进」的情况：全员提交、限时步骤到 `deadline + GRACE_MS`（为未提交座位补缺失页）；`REVEAL` 阶段 `hostAdvance` 直接保持原状态（不自动进入 `RESULT`）。

### 3.4 合并规则与防回退

- `CQGame.mergeState(local, remote, { isHost, seat })`：
  - `gameNo` 大者为准；同局内房主视图以房主字段（`phase/stageSeq/order/names/departed/wordMode/timed/wordOffers/deadline/hostNow/step/albums`）为准。
  - 房主合并：保留本地房主字段，合并远端 `acts`（按座位取 `at` 较新者；同 `at` 取 `id` 字典序较大者）与 `departed` 并集，再执行本地待处理动作。
  - 成员合并：采用远端房主字段；只保留仍与远端状态相关的 `acts`（`stageSeq` 已过期或其他座位旧动作直接丢弃，避免回推后被房主误应用）；本地尚未被远端确认的 `acts[seat]` 保留供 `checkOwnMismatch` 补推，直到远端出现相同 `id` 或状态推进使其过期。
  - 等候室（`phase === 'waiting'`）：`pending` 以房主为准，成员以远端为准；房主本地修改 `pending.wordMode` / `pending.timed` 防抖推送，成员只读展示；`beforeWaitingPush` 保护——房主本地仍为 `waiting` 而远端已开局时拒绝推送等待态。
- `online.js` 的 `checkHostDrift` 按上述房主字段（含等待态 `pending.wordMode` / `pending.timed`）做键顺序无关深度比较；`checkOwnMismatch` 比较成员自己 `acts[seat]` 的 `at/id` 与 `stageSeq`；被旧快照覆盖时由 `shared/online/sync.js` 自动补推。
- 推送成功回调 `onPushApplied` 会把同步层合并后的状态回灌渲染层：房主发现推送里带回远端待处理 `acts` 时立即触发 `hostPump`；成员的补推若合并到了更新的远端状态（如新一局）也立即应用。
- `gameNo` 不同（新一局）时丢弃旧局 `acts`，本地草稿、`localPage`、本机换词组 `_wordGroup`、本机翻看进度 `_revealCount` 等局部 UI 状态清空。

### 3.5 文本与画作数据校验、上限

**文本（出题 / 猜词）**

- 归一化：`String(raw).replace(/[\r\n]+/g, '')` 后 `trim()`；内部连续空白折叠为单个空格；归一化后长度为 1~40 个字符（按 `Array.from(text).length` 计 Unicode 字符），为 0 或超过 40 视为无效（`reason: 'text-invalid'` / 超长提示）。
- 引擎只接收归一化后文本；`text` 必须为字符串且长度 ≤ 40。
- **自动计分比较键**（与展示文本归一化分开）：`normalizeKey(raw)` 仅用于严格匹配判定：
  1. 非字符串返回 `''`；`String(raw).normalize('NFKC')`；
  2. `.toLowerCase()`；
  3. `.replace(/[\s\p{P}\p{S}]+/gu, '')` 去除所有空白、标点与符号（保留文字、字母、数字）；
  4. 结果为空串时永不命中；否则仅当 `keyA === keyB` 判为一致。
  - 不做包含、错字、近义、同音、拼音、繁简转换、编辑距离等模糊匹配；用于「猜得准 / 画得传神 / 保真收尾 / 盖章结论」全部自动判定。

**画作（drawing）**

逻辑画布固定为**方形逻辑坐标 `1024 × 1024`**，渲染到 4:3 画纸时 `x` 映射到宽、`y` 映射到高（`x_px = x/1024*W`，`y_px = y/1024*H`，与参考实现一致，无变形）。坐标为 `0..1024` 的整数。

- 颜色盘（索引 `c`）：
  - `0..9` 彩笔：`['#242333', '#ed5368', '#e6a52d', '#25a78c', '#4576dc', '#a658c7', '#ce6f30', '#45a9bf', '#d6408f', '#6f9a2a']`
  - `10` 肤色：`#f3c19a`；`11` 棕色：`#7a4a2b`；`12` 白色（橡皮）：`#ffffff`（白色不透明笔画，直接覆盖，随撤销恢复）
- 粗细档位（索引 `w`）：彩笔/肤色/棕色 `[4, 8, 16, 28]`，橡皮 `[16, 28, 48, 80]`，默认 `w = 1`；提交前可随时切换（只影响新笔画）。
- 存储格式（每页，只存最终结果）：
  ```js
  drawing = { v: 1, strokes: [ { c: 0..12, w: 0..3, p: '<base64url>' } ] }
  ```
  - `p` 为点列无损压缩串：旧版为固定 20 bit/点（`x` 10 bit + `y` 10 bit，小端位流打包后 base64url，无 `=` 填充）；新版以 `~` 开头，后接压缩位流的 base64url（9 bit 头：2 bit 模式 + 7 bit 点数-1；模式 0 bbox 局部坐标、模式 1 一阶差值 Rice、模式 2 二阶预测差值 Rice），每笔自动选择旧版/压缩中最短者；两种格式坐标往返完全一致，解码函数 `decodePoints(p)` 严格校验字符、长度、填充位与取值范围；不允许额外字段。
  - 不存时间戳 `t`、不存 `chunks/seq/id`、不存指针轨迹/时间过程数据。
- 限制：
  - 单笔画点数 `2 .. 128`（去重后不足 2 点视为无效）；
  - 单页笔画数 `≤ 160`；
  - 单页总点数 `≤ 1000`（含橡皮笔画）；
  - 全状态画作总数 `≤ N × ceil((N-1)/2) ≤ 50`，总点数上限 ≤ 50000（10 人局），正常远低于此值。
- 客户端在提交前处理草稿：
  - 指针采样最小间距：彩笔 2.5 逻辑像素、橡皮 5 逻辑像素（相邻采样不足阈值忽略）；
  - 提交前逐笔抽稀/RDP 简化到 ≤ 128 点并保证总点数 ≤ 1000（超限时每笔至少保留首尾 2 点，剩余预算按各笔复杂度加权公平分配并压缩，避免整笔丢弃）；引擎仍按上述上限做最终校验，非法画作拒绝（不推进，`reason: 'drawing-invalid'`）。
- 引擎提供纯函数 `encodePoints([[x,y]...]) → base64url`、`decodePoints(str) → [[x,y]...]`、`validateDrawing(drawing) → { ok, error?, drawing? }`，便于 `canvas.js` 与 `test-core.js` 共用。

### 3.6 引擎 API（约定）

```js
CQGame = {
  PHASES, TIMERS, LIMITS, GRACE_MS, AUTO_SUBMIT_LEAD_MS,
  normalizePending(pending),                       // → { wordMode, timed }
  createWaitingState({ gameNo, wordMode, timed }), // 等候态
  createGame({ seats, names, wordMode, timed, gameNo, bank, rng, now }), // 校验 → 直接 PROMPT 状态（发词卡/设 deadline）
  pageKind(step), pageFor(state, seat, step), authorOf(state, albumIndex, pageIndex),
  activeSeats(state), submittedSeats(state, step), pendingSeats(state, step), allSubmitted(state),
  revealOrder(state, seat),
  normalizeText(raw) → string,                     // 展示文本归一化；空返回 ''
  normalizeKey(raw) → string,                      // 严格匹配比较键（NFKC + lower + 去空白/标点/符号）
  encodePoints(points) → string, decodePoints(str) → [[x,y]],
  validateDrawing(drawing) → { ok, error?, drawing? },
  lastGuessPageIndex(state) → number,              // 最大偶数页下标（≥2）
  scoreAlbum(state, albumIndex) → {...},           // 自动计分/传话结论/本册 MVP 明细
  sumAlbumScores(state) → {...},                   // 遍历全部本子的分项与总分累计
  applyAct(state, act, { bank, rng, now, seat? }) → { state, accepted, reason? }, // 仅 submit
  hostControl(state, action, { rng, now, seat }) → { state, accepted, reason? },  // 仅房主：endGame，校验调用者座位 === 房主
  hostAdvance(state, { bank, rng, now }) → state,  // 幂等：全员提交/限时到点+宽限推进；REVEAL 保持原状态
  markDeparted(state, seat, { now }) → state,
  toWaiting(state),                                // 结束/再来一局 → waiting（保留 gameNo 与 pending 设置）
  mergeState(local, remote, { isHost, seat }),
  resultInfo,
  startAllowed(seats),                             // 3~10 人
}
```

`applyAct` 只接受 `type === 'submit'`（阶段 `PROMPT`/`TASK` 且 `stageSeq` 匹配）；`rerollWords`、`seen` 等其他类型返回 `INVALID_ACT`。属于流程自动推进的时机（全员提交、限时到点）由房主 `hostAdvance` 处理（幂等）；`REVEAL` 的翻看/结果全部在本机完成，`hostAdvance` 不推进。`hostControl` 仅支持 `endGame`（任意对局阶段（含 `REVEAL`）的「再来一局」/结束本局 → `waiting`）；`confirmSeen` / `stampAlbum` / `nextAlbum` 已移除并返回 `INVALID_ACT`。`REVEAL` 内任何本机交互不改变 `stageSeq`。

### 3.7 计时与客户端时钟校准

- 常量（`CQGame.TIMERS`）：`answer: 90000`（限时模式下出题与画各 90s）、`grace: 4000`、`autoSubmitLead: 1300`。猜词、看本子、全场结果阶段无时限。
- 每个限时步骤开始时由房主写入 `deadline = now + 90000` 与 `hostNow = now`（同一笔状态）；`deadline` 仅在 `timed === true` 且阶段为 `PROMPT` 或 `TASK` 奇数步时为数字，其余一律 `null`。
- 客户端时钟校准（沿用 `same-word` 模式）：
  - 房主 `clockOffset = 0`；成员首次看到某组 `(gameNo, hostNow)` 时 `clockOffset = hostNow - Date.now()`，并按 `hostNow` 缓存到 `sessionStorage`（刷新后沿用同一 `hostNow` 的旧校准；`hostNow` 变化——即进入新限时步骤——重新校准）；缺失 `hostNow` 时用 `_ts` 兜底；
  - 剩余时间 `remain = deadline - (Date.now() + clockOffset)`；界面倒计时显示 `Math.ceil(remain / 1000)`；`deadline === null` 时不显示倒计时；剩余 ≤ 5s 可触发滴答提示（可选）；
  - 自动提交：仅在 `deadline` 存在、本人尚未提交、`0 < remain < 1300`、本地有非空草稿时触发一次（每个 `stageSeq` 仅一次），发送与手动提交相同的 `submit` 意图；无草稿不提交（到点由房主记缺失页）。
- 房主超时判定：`state.deadline && now >= state.deadline + GRACE_MS` 才由 `hostAdvance` 托管（为所有尚无页的座位写缺失页并推进；给自动提交与网络延迟留出宽限；房主 `hostTick` 在倒计时阶段约每 250ms~500ms 运行一次）。`deadline === null` 时不做任何超时判断。

---

## 4. 画布与绘画同步（核心）

### 4.1 坐标与渲染（`canvas.js` / `window.CQCanvas`）

- 画纸 4:3（`aspect-ratio: 4 / 3`），CSS 宽度自适应容器（桌面最大约 720~820px；移动端竖屏可操作，画纸不会被压缩变形）。
- 逻辑坐标：`x, y ∈ [0, 1024]` 整数；渲染映射 `x_px = x / 1024 * W`、`y_px = y / 1024 * H`；线宽渲染 `width / 1024 * W`（或按参考等比缩放，保证各端视觉一致）。
- 高 DPI：按 `devicePixelRatio`（上限 2）设置 backing store，`ResizeObserver` 触发重算并重绘。
- 路径平滑：相邻点中点二次贝塞尔（`quadraticCurveTo`），`lineCap/lineJoin = 'round'`；单点（点按）绘制圆点；橡皮为白色不透明笔画（`#ffffff`），按绘制顺序覆盖。
- 两种模式：
  - **只读渲染**（猜词依据页、揭晓、缩略图、长图查看器）：给定最终 `drawing`，一次渲染为静态画作（无逐笔回放动画）；点击可放大查看；
  - **编辑画布**（当前作答者）：本地草稿 `strokes = [{ c, w, points: [[x,y]...] }]` + `undone` 栈；实时绘制当前笔画；每次操作后写入本地草稿持久化（防抖约 300ms）。
- 指针采样：
  - `pointerdown`（仅当可编辑且未提交；鼠标仅主键）捕获指针；`pointermove` 优先读取 `getCoalescedEvents()`，与上一采样点距离 ≥ 阈值（彩笔 2.5 / 橡皮 5 逻辑像素）才追加；`pointerup/pointercancel` 结束当前笔画（点数 < 2 的笔画丢弃）；支持鼠标、触屏、触控笔；`touch-action: none` 防止滚动；离开画布区域仍结束当前笔画。
- 工具与快捷键：
  - 颜色：10 支彩笔 + 肤色 + 棕色（12 个色点）+ 橡皮；选橡皮后再点颜色回到画笔；`1..9`、`0` 对应 10 支彩笔（`0` = 第 10 支）；`E` 切换橡皮（再按恢复上一支笔）；
  - 粗细：4 档（细/中/粗/特粗），`[` 变细、`]` 变粗；画笔与橡皮各自记住档位；
  - 撤销/重做：`Ctrl+Z` 撤销、`Ctrl+Shift+Z` 或 `Ctrl+Y` 重做；按钮在栈空时禁用；快捷键在输入框聚焦或弹层打开时不拦截；
  - 清空：点击「清空」变「确定？」（约 2s 后复原），再点清空全部笔画（清空进撤销栈，可撤销恢复）；
  - 快捷键仅在「可编辑且未提交且无弹层」时生效。
- 编码与解码：提交时将草稿 `points` 抽稀后 `encodePoints` → `drawing`；读取状态渲染时 `decodePoints` 并校验（非法笔画跳过或整体按异常状态不绘制，不抛错）。

### 4.2 本地草稿状态机（当前作答者）

```
idle ──落笔──▶ drafting（strokes 非空）
drafting ──撤销全部/清空──▶ idle
drafting ──点击提交/回车/自动提交──▶ submitting（写 act，锁定编辑）
submitting ──房主落盘（当前步自己的页出现）──▶ submitted（只读 + 「已提交，等其他人…」；不可修改）
submitting ──提交被拒且远端仍在同一 stageSeq──▶ drafting（保留草稿可重试；toast 提示）
任意 ──提交被拒（如已推进）──▶ 按远端最新状态重新渲染（草稿属于旧 stageSeq 时丢弃）
任意 ──提交成功/阶段推进/离开/切局──▶ 清空本地草稿
```

- 文本任务（出题/猜词）同理：`draft = text`（本地输入 + 草稿持久化），提交后只读。
- 已提交状态的判定以「远端状态中本步自己的页存在且 `missing: false`」为准，不以本地 `submitting` 为准；已提交后整步内不再允许任何修改。
- 草稿持久化（IndexedDB，库名 `cqhy-drafts`，store `drafts`；不可用时回退 `localStorage`，再不可用则仅内存）：
  - 键：`cqhy:{roomId}:{gameNo}:{stageSeq}:{seat}`；值：`{ kind, text?, strokes?, undone?, color, widthIdx, eraser, savedAt }`；
  - 进入任务时读取并恢复（同 `stageSeq` 才恢复）；提交成功后即清理该键（无撤回）；阶段推进/换局时清理本房间旧键；
  - 同一浏览器多标签页（测试/邀请链接另开）使用不同座位键，互不覆盖。

### 4.3 提交流程与并发安全

1. 成员本地作答完成 → 提交时抽稀并构造 `submit` 意图 `{ id, seat, stageSeq, type:'submit', payload }` → 写入 `state.acts[seat]`，乐观进入 `submitting`，推送状态（rev 乐观锁，冲突自动重试）。
2. 房主收到（Realtime 或 2.5s 轮询兜底）→ `hostTick` 清理/应用 `acts` → `applyAct` 校验：
   - `stageSeq` 与当前一致；阶段为 `PROMPT`/`TASK`；`kind` 与 `pageKind(step)` 一致；
   - 目标页位（`pageFor(seat, step)`）尚未落盘（`null`）；若已有页则拒绝（`already-submitted`）；
   - 文本/画作校验通过；
   - 通过 → 写入 `albums[j].pages[step]` → 删除该 act → `hostAdvance`（若在座全员已提交 → 推进阶段/下一步）→ 推新状态。
3. 其他玩家收到新状态 → 仅在需要时重绘（当前步已提交进度、阶段切换、新任务依据页）；全程看不到他人草稿。
4. 幂等与冲突：
   - 同一座位同一 `stageSeq` 只接受一次 `submit`；已落盘后重复 `submit` 因目标页非空被拒；
   - 房主顺序处理 act，`stageSeq`/`step` 单调递增，迟到动作被 `stageSeq` 校验丢弃；
   - 成员之间不直接修改共享字段，房间 rev 乐观锁 + `acts` 按座位合并避免互相覆盖；
   - 两名玩家同时提交不同页互不冲突（各自写入本步对应页位）；最后一位提交者触发推进。
5. 为何无需分片/流式/Broadcast：每步每人只写一页一次且不可修改，最终结果一次写入即可；状态体积可控，天然支持晚到/刷新恢复。

### 4.4 状态体积与性能

- 旧版编码后每点约 3.34 个字符（20 bit → base64url）；新版无损压缩（bbox/差值 Rice，短笔画保留旧版）对平滑笔画通常可省 20%~45%，1000 点上限约 2~3.4 KB（取决于笔画复杂度）；典型一页 100~300 点 ≈ 0.25~1 KB。
- 10 人局画作最多 50 页，典型全状态约 10~50 KB，理论上限约 170 KB（低于 Supabase 行限制）；3~4 人局远小于此。
- 每次提交/确认/阶段推进只推一次状态；词卡换组、揭晓翻页/换本/直接结算、草稿绘制与查看全场结果均为零网络请求。缩略图/画作使用缓存解码结果，避免重复解码；`decodePoints` 结果按 stroke 引用缓存。

---

## 5. 联机同步与平台接入

### 5.1 复用 `shared/online`（不新增服务端）

- `transport.js`：Supabase 客户端、`no-store` 超时请求、`join_room_free` / `leave_room` RPC（未部署自动回退）、房间 CRUD、`state->>rev` 乐观锁、Realtime `UPDATE/DELETE` 订阅。
- `room.js`：会话恢复、`joinGuard`、房间操作封装。
- `sync.js`：Realtime + 2.5s 轮询、推送串行队列、冲突合并重试、等待室防抖、离席/解散等；**不改动**（与 fake-artist 一致的使用方式）。
- 不部署任何服务端；仅静态站点 + 现有 Supabase。

### 5.2 `net.js`

- `NET_CONFIG`：
  - `SUPABASE_URL` / `SUPABASE_ANON`：沿用站内现有配置（抄自 `fake-artist/net.js`）；
  - `ROOM_PREFIX: 'cqhy-'`、`MAX_PLAYERS: 10`、`LOG_TAG: '[cqhy]'`。
- 使用 `OnlineSDK.createTransport` + `OnlineSDK.createRoomClient`；保留与站内其他游戏一致的 `netCreateRoom / netJoinRoom / netLeaveRoom / netGetRoom / netSubscribeRoom / netUpdateGameState` 兼容函数；`netUpdateGameState` 保留 `BG.onlineState` 与终局 `BG.onlineEnd(result)` 埋点。
- 房间号：`cqhy-` + 4 位数字；邀请链接 `telestrations/index.html?room=XXXX`；会话 key `cqhy-online`；埋点 key `cqhy-track`。
- 房间 `status`：`waiting`（等候室，可加入）→ `playing`（房主开局；含 `RESULT`）→ `waiting`（「再来一局」/「结束本局」）或 `finished`（房主离开，`closed: 'host-left'`）。

### 5.3 `online.js`（`OnlineSDK.createSyncController` + hooks）

对外导出 `window.CQN`，包含 `init({...})` 与 `CQGame` 相关的同步适配：

- `getState` / `mergeState`：委托 `CQGame.mergeState`。
- 等待室设置：`PENDING_KEYS = ['wordMode', 'timed']`，`getPending` / `normalizePending` / `makeWaitingState` 输出 `{ schema:1, phase:'waiting', gameNo, pending:{ wordMode, timed } }`；房主切换以约 160ms 防抖推送；`_viewSig` 包含 `wordMode` 与 `timed`；成员只读。
- `isWaitingPush` / `beforeWaitingPush`：房主本地等待态不覆盖远端已开局的对局。
- `statusFor` / `onNet`：网络状态胶囊与重连提示（同站内其他联机游戏）。
- `checkHostDrift`：按 §3.4 的房主字段做深度比较，被旧快照覆盖时自动补推。
- `checkOwnMismatch`：成员比较自己 `acts[seat]` 的 `at/id/stageSeq`，自己的动作未被房主确认时补推。
- `hostTick`（房主）：状态每次更新、轮询 tick、本地动作后运行——清理/应用 `acts`、调用 `CQGame.hostAdvance` 处理全员完成/限时超时自动推进（必要时）→ 推状态；保证幂等。
- 房主计时器：仅当 `state.deadline` 存在时以约 250ms~500ms 周期运行 `hostTick`；无 `deadline`（猜词、看本子、结果、无限模式）不设周期计时器。
- 客户端计时器（所有端，含房主）：倒计时与自动提交检查约每 200ms 一次，仅在 `state.deadline` 存在时运行；`remain < 1300` 且本地有非空草稿且未提交 → 触发一次自动提交；阶段切换时重置。
- 房主开局：校验 `waiting`、在座 3~10 人 → `CQGame.createGame({ seats, names, wordMode: pending.wordMode, timed: pending.timed, gameNo: (state.gameNo||0)+1, bank: CQ_WORDS, rng, now })` → 推送新状态并将房间置为 `playing`。
- 房主控制动作（`hostControl`）：仅结束本局 (`endGame` → `toWaiting`，房间回 `waiting`)。不再有 `confirmSeen` / `stampAlbum` / `nextAlbum`。`REVEAL` 中翻下一页、最后一本直接结算、直接查看结算均在本机完成，不写 `acts`、不调用 `sendAct`；本机结果页房主点「再来一局」也复用 `hostControl('endGame')` 回等候室。`hostPump` 仅处理 `PROMPT`/`TASK` 的 `submit` acts 与限时推进；`hostAdvance` 在 `REVEAL` 不再推进。
- 房主埋点：渲染层在本机结果视图（共享 `phase === 'REVEAL'` 且本机翻看/直接结算完成，或旧版 `RESULT`）调用 `CQN.noteLocalResult(state)`；`noteLocalResult` 仅在房主端生效，用 `state.result || CQGame.resultInfo(state)` 计算结果标签并调用 `_noteGameStart` 与一次性 `_recordResult`（写入 `cqhy-track`、`BG.onlineEnd(tag)`，防重复），保证不再落盘共享 `RESULT` 也能正确上报。
- 房主对成员 act 的处理：`hostPump` 在每次合并到远端 `acts`、每次 `hostTick` 时调用（防重入），逐个应用 `CQGame.applyAct` → 推进 → 一次性推送。
- `onSeatLeft`：房主在等候室仅刷新座位；对局中调用 `CQGame.markDeparted(state, seat, { now })`（若在座 < 2 则 `toWaiting` 并把房间置回 `waiting`），随后 `pushState`；成员仅提示。
- `onPushApplied`：房主首次进入新对局（`phase` 由 waiting 进入 PROMPT 且 `gameNo` 更新）时记录 `cqhy-track` 并 `BG.onlineStart(players)`；旧版共享 `RESULT` 落盘时记 `BG.onlineEnd(...)`；本机结果通过 `noteLocalResult` 记录；结束本局回等候室记 `BG.onlineEnd('abort')`。
- `onBeforeLeave`：对局中房主/成员离开时 `BG.onlineEnd('left')`；房主离开走共享 `sync.leave()` 解散逻辑。
- `tryRestore`：从 `localStorage['cqhy-online']` 恢复会话；恢复后拉取最新状态。
- `getRoomView`：`{ code, seat, isHost, status, hostName, seats, pending, canStart }`；`canStart` 要求房主、`waiting`、在座 3~10 人。
- 会话与状态页：`not-found` / `host-left` / `closed` 沿用平台现有页面与文案结构。

### 5.4 平台注册点（按 AGENTS.md 新游戏上线登记 SOP）

- 页面入口 `telestrations/index.html` 末尾：`<script src="../track.js?v=YYYYMMDD" data-mode="online"></script>`（日期取上线日）。
- 根目录 `index.html`：新增 SVG 图标 `ICO_CQ`（传话本/铅笔，色值取游戏调色板：纸色 `#fbf4e4`、墨蓝 `#232f44`、印章红 `#e0524c`、金黄 `#ffc840`）与 `GAMES` 末尾条目：
  `{ mode:'online', name:'传情画意OL', players:'3~10人', min:3, max:10, type:'聚会绘画猜词', icon:ICO_CQ, url:'telestrations/index.html', released:'2026-12-26' }`（`released` 以上线当日为准；`HEAT_BY_FOLDER` 可后续按热度补 `telestrations`）。
- 根目录 `rooms.html`：`GAMES` 追加 `{ key:'cqhy-', name:'传情画意OL', short:'传情画意', icon:ICO_CQ 或 '📓', max:10, url:'telestrations/index.html' }`，`key` 必须与 `ROOM_PREFIX` 一致，`max` = 10。
- `about-data.js`：更新 `updated` 日期；在当前月份 `items` 顶部插入 `{ d:'MM.DD', t:'新游戏《传情画意》上线' }`（跨月则新增月份块）。
- `README.md`：「项目一览」表格加一行（传情画意OL（Telestrations），3~10 人，传话本画猜接龙，联机）；「联机对战版」列表补一条并把「共 14 款」更新为「共 15 款」；共享模块无变化则不动。
- `.gitignore`：追加 `telestrations/shots/*`。
- `admin.html`（本地、不入库）：`NAMES` 添加 `'telestrations': '传情画意OL'`。
- 提交前自检：`rg "telestrations" index.html rooms.html about-data.js README.md admin.html`；跑 `node telestrations/test-core.js` 与 `node telestrations/test-e2e.js`；本地起服务检查首页/大厅可进入、无 `pageerror`/`console.error`/HTTP ≥ 400；`git status` 确认截图未入库、未带其他游戏改动。

---

## 6. 界面与交互（`render.js` / `canvas.js` / `index.html` / `style.css`）

### 6.1 页面与布局

移动端优先，最大宽度约 480px（画纸区域在横屏/桌面可加宽至约 820px）。视觉主题采用「暖夜书桌 + 米黄横线传话本」：深墨蓝 `#232f44` 作为页面底色，米黄纸张 `#fbf4e4` 作为卡片与画纸底色，墨色 `#242333` 文字，金黄 `#ffc840` 主按钮，印章红 `#e0524c` 用于盖章与倒计时告急，辅以绘画色盘中的青绿/玫红/钴蓝作为玩家色点；全界面纯色（无渐变），纸张使用细横线格纹（CSS 重复线性背景）营造作业本质感，与 `fake-artist/` 的亮紫画室区分。遵循 `prefers-reduced-motion`。

- **首页（着陆）**：标题「传情画意」、英文副标「Telestrations」、`OL` 标签、3~10 人 / 画猜接龙 / 每人一本传话本 摘要；创建房间 / 加入房间入口；规则说明（§2.7 规则文案）；支持 `?room=XXXX` 自动弹出加入；底部 `@imStar100` 落款。
- **规则弹窗**：怎么玩（出题、画画限时 90 秒或无限可选，猜词不限时，到点写了/画了多少算多少；提交不可修改；快捷键；本子按座位顺序传；看本子先从自己的本子看起，点「看 xxx 的作品」翻到下一位，最后一本看完直接进入全场结算，也可随时点「直接查看结算」先看结果；系统按猜得准 / 画得传神 / 保真收尾自动计分并评本册/全场 MVP）；声音开关（P1 可选本地）。
- **创建/加入弹层**：昵称 1~12 字；加入输入 4 位房间号；邀请链接复制/系统分享/手动复制。
- **等候室**：房间号与邀请链接；最多 10 个座位（房主/自己/空位标记）；房主可切换出题方式（给词卡 / 自由出题）与限时（限时 90 秒 / 无限），各带副说明，成员只读显示当前设置；固定说明「本子按座位顺序，从上往下传。」「由房主来选。」；≥3 人房主可「开始」，否则显示「还差 N 人」；成员「等房主开始」；任务中途加入者自动进等候室等待下一局；离开房间。
- **对局页**：
  - 顶部 HUD：阶段标签（出题 / 画 / 猜 / 揭晓 / 全场结果等，含进度与第几本/已看几本）、倒计时（仅限时出题/画步显示；剩余 ≤5s 变印章红；猜词与其他阶段不显示或显示「不限时」）、网络状态胶囊、规则按钮、房主菜单（结束本局/退出）、离开；
  - 传话本视角：任务阶段展示当前本子是谁的（「{主人} 的传话本 · 第 k 页」）、自己的作答区、已提交进度（如「已交 2 / 4」）；揭晓阶段展示当前本子主人、页码、缩略图条与翻页控件、「看 {下一位} 的作品」（最后一本为「查看全场结算」）+「直接查看结算」按钮；本机结果视图用「全场结果」阶段标签与「传到 d/N 本」进度；
  - 局部更新：状态更新（他人提交、阶段切换、成员离席）只刷新变化的区域与画布，不整页替换 DOM；画纸节点在任务期间保持稳定，避免丢失指针捕获；本机翻页/换本/进入结果由本机状态直接触发局部重绘。
  - 操作区固定在底部 dock（画布工具条 + 提交按钮 + 词卡区等），小屏可滚动。
- **状态页**：`not-found`、`host-left`、`closed`：提示 + 返回首页/看规则入口。

### 6.2 交互细节

- 画布仅当前作答者可绘制；非当前任务、已提交、只读展示（猜词依据页、揭晓、缩略图、查看器）不响应指针绘制。绘制期间禁止页面滚动/缩放误触（`touch-action: none`）。
- 清空需二次确认（「清空」→「确定？」）；撤销/重做/清空只影响本地草稿，不写网络。
- 文本输入回车提交（`isComposing` 时不提交）；输入框换行剥离；超长（>40）显示红字并可继续删减。
- 词卡点击只填充文本框（不直接提交）；「换一组」本机切到预发的下一组（最多 2 次），旧卡被替换，不经过网络；若此前点选的词仍留在输入框则清空；换词不消耗提交机会。
- 提交即锁定：提交后本地立刻只读并显示「已提交，等其他人…」，无任何修改/撤回入口；被拒/过期以 toast 提示（如「已经翻页了」）并刷新界面；不阻塞查看。
- 房主「结束本局」按站内风格二次确认；结束时清空本地草稿；成员收到回等候室状态。
- 所有远端状态通过统一 `applyRemote` 进入渲染；切换阶段/新步/新局自动关闭旧弹层、清空不属于当前任务的选区/放大状态、重置 `localPage`；阶段切换动效 1.5s 内完成。
- 揭晓页：`_revealCount` 与 `localPage` 只存在本机；各端翻看/换本/结果互不影响；点主按钮换本或直接进入结算时归零到第 0 页；缩略图跳页；缺失页显示对应占位；点击画纸放大查看再点关闭。
- 直接查看结算 / 最后一本「查看全场结算」：点击后该玩家本机切到全场结果页（HUD 显示「全场结果」与传到进度），无任何网络请求；其他玩家不受影响继续看本子或已在本机结果页；共享阶段保持 `REVEAL`。本机结果页房主点「再来一局」→ 回等候室（联网），成员显示等待房主。
- 键盘可操作所有按钮与选项；提供 `aria-label`（如「画纸」「颜色」「橡皮」「粗细」「撤销」「重做」「清空」「上一页」「下一页」）与明确焦点样式；长图下载在移动端若无法直接下载则新窗口打开 PNG 提示长按保存。
- 网络异常/动作被拒通过 toast 提示（沿用站内文案风格），不阻塞画布查看；推送中显示轻量状态。

---

## 7. 文件结构与实现顺序

```
telestrations/
  index.html      页面骨架、脚本加载顺序（含 ../track.js + data-mode="online"、shared/online 脚本）
  style.css       暖夜书桌 + 传话本主题、移动端优先布局、画布/HUD/dock/揭晓/长图查看器样式
  words.js        5 个分类词库 window.CQ_WORDS（总词池约 1000 词、2~4 字，全局去重）与 allWords/category 辅助
  game.js         纯规则引擎 window.CQGame（无 DOM/网络/存储）
  canvas.js       逻辑坐标映射、本地草稿/撤销重做/抽稀、只读渲染、点列编码解码、长图合成辅助 window.CQCanvas
  render.js       页面渲染与交互 window.CQR（首页/等候室/各阶段/规则/局部更新/长图下载）
  net.js          shared/online 薄适配器（ROOM_PREFIX:'cqhy-'、MAX_PLAYERS:10、BG 埋点）
  online.js       联机控制器 window.CQN（OnlineSDK.createSyncController + CQ hooks + hostTick + 计时器）
  supabase.min.js Supabase 客户端副本（从 fake-artist/ 复制）
  test-core.js    Node 规则引擎单测
  test-e2e.js     Playwright 真实 Supabase 房间端到端测试
  shots/          e2e 截图（不提交）
  SPEC.md         本文件
```

加载顺序（`index.html` 底部）：

```
words.js → game.js → canvas.js → render.js →
supabase.min.js →
../shared/online/transport.js?v=YYYYMMDD → room.js → sync.js →
net.js → online.js → 内联初始化 → ../track.js?v=YYYYMMDD（data-mode="online"）
```

建议实现顺序：

1. `words.js` + `game.js` + `test-core.js`（先跑通完整状态机、限时/超时、传本映射、开局预发 9 张词卡、本机翻看顺序、严格归一化自动计分与全场奖项、merge、编码校验，纯 Node）。
2. `canvas.js`（草稿绘制、撤销重做、抽稀、只读渲染、编码；可配最小测试页手动验证）。
3. `index.html` + `style.css` + `render.js`（首页/规则/等候室/各阶段 UI 骨架、本机翻页、结果与长图）。
4. `net.js` + `online.js`（等待室两项设置、出题/传本 acts、hostTick 与限时托管、时钟校准、离席、刷新恢复草稿、再来一局回等候室）。
5. 平台注册（根 `index.html` / `rooms.html` / `README.md` / `about-data.js` / `.gitignore` / 本地 `admin.html`）。
6. `test-e2e.js` 真实三端联机验证 + 修复，`SPEC.md` 状态更新为已实现。

---

## 8. 测试与验收

### 8.1 自动测试

```bash
node telestrations/test-core.js
node --check telestrations/words.js
node --check telestrations/game.js
node --check telestrations/canvas.js
node --check telestrations/render.js
node --check telestrations/net.js
node --check telestrations/online.js

# e2e 前置：node take-time/serve.js（8123 端口服务项目根）
node telestrations/test-e2e.js
```

`test-core.js` 至少覆盖：

1. 词库：5 个分类、每类 ≥90 词（经典 ≥300，网络/成语 ≥100，童话与神话/动漫 ≥90）、总词池 900~1200、全局词条唯一、2~4 字、`allWords()` 去重正确。
2. 等候态与设置：`createWaitingState` 默认 `{ wordMode:'cards', timed:true }`；`normalizePending` 合法/非法归一；`startAllowed` 3~10 人；`createGame` 拒绝 2 人/11 人/非法 wordMode/非法 timed/重复座位；`order` 升序、`gameNo` 递增、直接进入 `PROMPT`（无 THEME/THEME_RESULT 阶段）、`stageSeq` 初始化；`timed=true` 时 `deadline = now+90000`、`hostNow = now`，`timed=false` 时 `deadline === null`。
3. 预发词卡 / 本机换一组：cards 模式开局每人预发 9 张（3 组 × 3 张，组内不重复、27 个唯一 id、区间来自总词池）；不保存 `deck`/`deckCursor`/`wordRerolls`/`revealSeen`/`result`；`ACT_TYPES` 仅 `['submit']`；`rerollWords`/`seen` 动作均被拒 `INVALID_ACT` 且状态不变；提交/阶段推进后 `wordOffers` 不变；词池不足 3 或词池 3 词循环续发时每组仍组内不重复；free 模式 `wordOffers = {}`；选卡/自定义文本均可提交；`stageSeq` 不匹配被拒。
4. 文本校验：去换行/trim/折叠空白；空、纯空白、41 字、非字符串被拒；40 字通过。
5. 画作编码与校验：`encodePoints`/`decodePoints` 往返一致（含边界 0/1024、1 点、奇数/偶数点、128 点、随机/平滑/闭环点无损往返、`game.js` 与 `canvas.js` 编码一致）；兼容旧版固定 20 bit 编码（如 `CihAAQU`），新版 `~` 压缩编码拦截空载荷/截断/保留模式/非法 base64url；非法 base64url/越界坐标/颜色索引/粗细索引/空笔画/单点笔画/>128 点/ >160 笔/ >1000 点被拒；橡皮使用橡皮宽度档位与颜色 12。
6. 传本映射：`pageFor(seat, step)` 与 `authorOf(album, page)` 互逆且覆盖全部 N×N 页；每本每页唯一作者；第 0 页为 prompt、奇数页 draw、偶数页 guess；`prevPage` 正确指向上一页（含 k=1 指向 prompt）。
7. PROMPT/TASK 流程（注入 now）：提交写入正确页位；非当前步/错误 kind/非本人被拒；**重复提交 / 同 stageSeq 二次提交被拒且原页不变（不可修改）**；全部在座提交立即推进并 `stageSeq+1`；错位提前推进被拒；无限模式 `deadline === null`；限时模式 `deadline`、`deadline` 未过 `deadline+GRACE` 不推进、过 `deadline+GRACE` 为所有尚无页座位写缺失页（text/drawing null、missing:true）并推进；猜词步即使 `timed=true` 也无 deadline，只等全员提交；k=N-1 后进入 `REVEAL`（`deadline === null`、无 `revealSeen`/`result`）；`REVEAL` 不在状态中保存页码与个人进度。
8. 本机翻看与本地结算：`revealOrder` 以自己本子为起点循环；旧导出 `revealProgressOf`/`revealCurrentAlbum`/`seenSeats`/`unseenSeats`/`allSeen` 已移除；`REVEAL` 不写 `revealSeen`/`result`、`stageSeq` 不变；`seen`/`rerollWords` 动作被拒 `INVALID_ACT`；`submit` 在 REVEAL 被拒 `WRONG_PHASE`，旧 `stageSeq` 被拒 `STALE_STAGE`；`hostAdvance`/`hostTick` 在 REVEAL 保持原状态且不改 `stageSeq`/`deadline`；任意时刻 `resultInfo` 可直接由 `albums` 计算且不修改状态；旧版共享 `RESULT`（含 `result`）仍可读取/计分；`hostControl` 仅支持 `endGame`（任意对局阶段含 REVEAL → waiting），已移除的 `stampAlbum`/`nextAlbum`/`confirmSeen` 返回 `INVALID_ACT`；不存在 `STAMP` 阶段、`album`、`stampResults`、`not-all-seen`。
9. 归一化与严格匹配：`normalizeKey` 对非字符串返回 `''`，NFKC 归一（全角转半角）、小写、去掉空白/标点/符号（`[\s\p{P}\p{S}]`）；空串永不匹配；完全相等才匹配，包含/近似/错字/同义/拼音/繁简/编辑距离均不匹配；测试覆盖全半角、大小写、标点、空格、emoji/符号、繁体不等简体、近义词不等、空串不匹配。
10. 自动计分（`scoreAlbum`）：猜页 k（偶数页，2..N-1）按源页 k-2 判定；`matchSource`（猜==源）或 `matchOriginal`（猜==原题）给猜测者 +1 且每猜页最多 +1（两者都中仍 +1）；画页 k-1 非缺失且含画作且 `matchSource` 成立时画者（`authorOf(j,k-1)`）画得传神 +1，仅 `matchOriginal` 不给画者加分；最后一猜页 `lastGuessPageIndex` 匹配原题时本子主人 `order[j]` 保真收尾 +1；缺失页/空文本不得分且对应匹配为 false；离席玩家已存页照常参与；`scores` 为各座位 0 起步的累加；`drawCredits` 仅统计画得传神。
11. 传话结论与全自动奖项：`outcome` 三分支正确——最后一猜匹配原题 `success`、否则匹配源页 `half`、否则 `offtrack`；缺失最后一猜不匹配任何目标；`mvp` 取 `drawCredits` 最高且 >0 的座位、并列全列按座位升序、无人 >0 为 `[]`。
12. 全场结果：`sumAlbumScores` 与 `resultInfo` 遍历全部本子（不依赖 `stampResults` / `album`）汇总；`REVEAL` 下可直接计算本机结果且不落盘 `result`；`successAlbums` = outcome 为 success 的本数，`totalAlbums` 正确；`scores` 覆盖全部在座座位（含 0 分）并累加各本；`ranking` 按总分降序、同分座位升序；`mvpWinners` 为总分最高且 >0 的座位并列全列（全 0 为 `[]`）；`headline`/`subline` 三分支文案正确；旧版共享 `RESULT` 兼容。
13. 离席：`markDeparted` 清理 `acts[seat]`，保留已提交页；推进时为离席者缺页补缺失页；全员判定忽略离席者在座要求并可立即推进（`PROMPT`/`TASK`）；`REVEAL` 阶段离席保持 `REVEAL`、`stageSeq` 不变、不写共享字段，本机结果仍纳入离席者已交页；旧版 `RESULT` 阶段离席不改阶段与 `result`；在座 <2 转等候室。
14. `toWaiting` / 再来一局：清空对局字段、保留 `gameNo`、`pending` 沿用；随后 `createGame` 得到 `gameNo+1` 的全新状态（无 `revealSeen`/`result`/`deck`/`deckCursor`/`wordRerolls`；cards 模式重新预发每人 9 张，free 模式 `wordOffers = {}`）。
15. `mergeState`：房主字段以房主为准；成员保留未确认 `acts`，过期 `acts` 丢弃；acts 按 `at/id` 合并；跨局丢弃旧 acts；等待态 `pending.wordMode` / `pending.timed` 以房主为准且防覆盖；房主字段含 `wordOffers` 且不含 `deck`/`deckCursor`/`wordRerolls`/`revealSeen`/`result`/`album`/`stampResults`/投票字段。
16. 文案：各阶段标题/按钮/缺失页/结果文案与 §2.7 一致；缺失占位辅助输出正确。

`test-e2e.js`（Playwright Chromium + 真实 Supabase 房间，3 个独立上下文玩家）：

- 首页/规则弹窗/320·390·480 宽度无横向溢出；创建房间、2 人不可开局、3 人可开局；等候室房主切换给词卡/自由出题与限时 90 秒/无限，成员只读同步；不存在主题投票 UI。
- 出题：给词卡模式各端看到当前组 3 张词卡（共享 `wordOffers` 每人 9 张），房主与成员点击「换一组」后**立即本机切换**：剩余次数 2→1→0，词卡立即变化，第二次点完按钮变「换完了」禁用；若已点选旧词则换组后输入框清空；全程不产生 `acts`、不改变共享 `wordOffers`；可点卡填充并修改；提交后立即只读且**没有「拿回来改」/修改入口**；另一人未提交前状态保持 PROMPT；全员提交后自动进入 step 1。
- 传本子：3 人 N=3 → step1 画（校验 4:3 画纸、可撤销/重做/清空、橡皮/颜色/粗细切换）、提交后其他玩家才收到页内容、提交后锁定不可改；step2 猜（无倒计时显示，全员提交后才推进）；某一端刷新后当前任务草稿从 IndexedDB 恢复；非作答者不显示他人当前页内容与草稿。
- 本机翻看与结算：进入 REVEAL 后**各端从自己的本子开始本机翻看**（3 人局分别看到自己的传话本；翻页互不影响；无回放动画）；主按钮文案依次为「看 {下一位} 的作品」，最后一本为「查看全场结算」；点击后本机展示下一本/直接进入本机结果页，共享状态始终为 `REVEAL` 且 `stageSeq`、`acts`、`wordOffers` 均不变，不出现 `revealSeen`/`.reveal-waiting`；各端本机结果页均正常展示标题/奖项/积分榜/书架；房主有「再来一局」，成员显示「等房主开下一局，点开本子可以存图」。
- 直接查看结算：任一玩家在翻看过程中点「直接查看结算」立即本机进入全场结果页（标题/奖项/积分榜/书架与传到进度均正常，房主同样有「再来一局」），其他玩家仍停留本机翻看，共享状态保持 `REVEAL`；成员本机进入结果后也无「再来一局」。
- 全场结果：标题与传话结论统计一致；总分排名、全场 MVP 并列或空缺显示正确；点开本子查看器（校验逐页得分标记如未命中/没传到位）并触发长图下载（Playwright `download` 事件，文件非空且为 PNG）；房主点「再来一局」从本机结果页直接回等候室并保留座位与出题方式/限时设置，再开一局 `gameNo+1`（共享状态仍是 `REVEAL` 时即可回 `waiting`）。
- 离席与刷新：成员离开后流程可继续/自动计分正确；席位刷新恢复对局；房主离开成员进入状态页；等候室/对局局部更新不整页替换关键 DOM 节点（画布节点保持）；无 `pageerror`、`console.error` 与 HTTP ≥400。
- 限时托管：建议用较长阶段难在 e2e 实等，主要覆盖规则层单测；e2e 至少校验限时模式下出题与画步显示倒计时、猜词步不显示倒计时。

### 8.2 验收标准

- 3~10 人可建房/加入，2 人不可开局；满 10 席锁定；房间可在 `rooms.html` 列表与根首页进入，`cqhy-` 房间号正确生成。
- 完整一局可走通：等候室选出题方式与限时 90 秒/无限 → 出题（预发词卡本机换组/自定义）→ N-1 步画猜交替传本子 → 各端本机翻看传话本（从自己的本子开始，点「看 xxx 的作品」翻到下一本，最后一本「查看全场结算」或随时「直接查看结算」进入本机全场结果）→ 房主本机结果页点「再来一局」回等候室；每本 N 页、每人每步一页、传本方向与页类型正确；翻看与结果阶段共享状态保持 `REVEAL`。
- 不可修改：任何提交后无撤回/重交入口，重复提交被引擎拒绝；无主题投票、无回放动画、不记录落笔过程。
- 自动计分与结算：每次猜测提交按严格归一化匹配自动计分，无人工投票/评审；传话结论（居然传到了/一半一半/跑偏了）、各本分数、本子 MVP 与全场总分排名/MVP 均由引擎确定性计算，重启/合并状态后结果一致。
- 限时与容错：限时模式仅出题/画步有 90 秒倒计时，剩余 <1.3s 自动提交非空草稿，到点未交记缺失页且流程继续；猜词/本机翻看/本机结果不限时；成员离席后流程与自动计分仍正确；刷新后状态与当前任务草稿可恢复（本机翻看进度重置回自己的本子）。
- 绘画：13 色 + 橡皮、4 档粗细、撤销/重做/清空（二次确认）、键盘快捷键可用；4:3 画纸；提交后所有人看到相同画作；草稿不泄露给他人；状态体积在 §4.4 预算内。
- 揭晓/互动：各端独立翻页、缩略图跳页、长图存图为有效 PNG；文案与 §2.7 一致。
- 隐私仅界面隔离：任务阶段界面只显示依据页与本人作答，不渲染他人当前页；揭晓前不在 UI 暴露后续页（信任模式局限见 §9）。
- 无服务端新增依赖（仅静态站点 + 现有 Supabase）；无 `pageerror`/`console.error`/HTTP ≥400；未提交截图目录。

---

## 9. 已知限制与后续可选扩展

- **信任模式**：完整状态（所有传话本的全部页、每人预发的 9 张词卡等）存于公共 `rooms.state`，技术玩家可通过开发者工具/网络请求提前看到后续页与全部词卡；与站内其他 Supabase 房间游戏一致，不额外加密或服务端裁剪。界面层严格只渲染当前依据页与本人当前组词卡。
- **本机状态不跨端持久**：词卡当前换到第几组、翻看进度 `_revealCount`、当前页码 `localPage` 只存本机内存；刷新/重开链接后回到第 1 组词卡或自己的本子第 1 页（已提交的词卡选择/页面不受影响）。
- **不限时环节会卡局**：猜词以及「无限」模式的出题/画只等全员提交；若有人掉线但未离开，会停在这一步，需要其重开链接回来，或房主「结束本局」/等待其离席。限时模式的出题/画步不受影响（到点记缺失页）；`REVEAL` 本机翻看/结算不阻塞任何人。
- **严格自动计分只认字面一致**：归一化仅做全半角、大小写、空白/标点/符号清洗；近义词、同音字、拼音、繁简差异、错字、创意改写一律判为不匹配（按跑偏计），不评估画作质量或笑点，也不会给「神还原」的主观加分；这是为保证确定性全自动结算与官方竞技计分对齐的取舍。
- **轮询流量**：`shared/online` 每 2.5s 拉取整行 `rooms.state`，画作内联后 10 人局整局状态可达约 50~170 KB，10 人长局的轮询流量与 Realtime 广播体积高于站内其他游戏；若实测压力大可后续把画作拆到 Storage/独立表或降低画作上限（当前 §3.5 已限制 1000 点/页）。
- **无准备/踢人/房主迁移/在线检测**：等候室 ≥3 人房主即可开局；房主离开即解散房间。
- **草稿仅本机**：草稿持久化在本机 IndexedDB，换设备或清除站点数据后丢失；提交后的页不受影响。已提交内容不可修改。
- **画作存储为矢量笔画而非 PNG**：每页存最终矢量笔画（压缩编码），渲染为图片用于展示与长图；不记录落笔过程/时间戳；不存位图。
- **贴纸/撒花/奖杯拖拽/音效**：v1 不做（P1 可选）：音效可用纯本地 WebAudio（可开关）；贴纸需要广播通道或 `rooms.state` 临时字段，暂不做；全场结果页（含提前查看结算）仅展示系统判定，不支持人工改判或点选偏好奖。
- **固定词库**：词卡来自 `words.js` 内置总词池（约 1000 词、2~4 字），无主题约束，无自定义词库；参考站词库在服务端未公开。
- **长图**：生成为固定 720px 宽的竖图，文字使用系统字体渲染（不同设备字形略有差异）；不支持自定义模板。

---

## 10. 待确认事项（实现前请拍板）

本轮反馈已全部落入规格（§「与 v1 规格的差异」）。剩下几个实现细节请确认，无异议就按默认实现：

1. **限时范围**：默认只在「出题」与「画」上生效（选 90 秒时各 90 秒；选无限时都不限时）；「猜词」「本机翻看」「本机结果」始终不限时。（当前实现：不加翻看限时；本机翻看/结果无需等待他人，猜词掉线由房主「结束本局」兜底）
2. **本机翻看 → 本机结算（v2.3 已调整）**：各端从自己的本子开始本机翻看（翻到哪一页/第几本只在本机）；主按钮显示「看 {下一位} 的作品」，最后一本为「查看全场结算」，最后一下直接进入本机全场结果页；任意时刻可点「直接查看结算」直接进入本机结果页；共享阶段始终保持 `REVEAL`，不写 `revealSeen`/`result`；房主在结果页点「再来一局」才过网络回 `waiting`（成员等待房主）。
3. **自动计分与全自动结算（已确认：严格归一化匹配 + 全自动结算）**：每次猜测提交即按严格归一化完全相等判定自动计分（猜得准/画得传神/保真收尾），取消所有人工投票阶段；传话结论（居然传到了/一半一半/跑偏了）、本子 MVP、全场总分排名与 MVP 均由引擎计算，结果只读不可改判。
4. **无主题后的词卡来源（v2.3 已调整）**：5 个分类合并成一个总词池，开局一次为每人预发 9 张（3 组 × 3 张，组内不重复，词堆不足重洗续牌）；「换一组」最多 2 次纯本机切换，不经过网络层；`words.js` 仍分 5 类维护方便扩充。
5. **过程数据的颗粒度**：每页只存最终提交的文字或最终画作（矢量笔画压缩编码，渲染成图），不存时间戳、笔迹轨迹、分片、回放；长图与查看器都用这份最终结果渲染。是否认可（或希望画作压成 PNG 位图存储）？
6. **掉线卡局的处理**：不限时环节有人掉线不提交会一直等待，房主只能「结束本局」或等其回来/离席。是否接受？（备选：给房主一个「跳过该玩家 / 记弃权」按钮）
7. **命名（已确认）**：目录 `telestrations/`、房间前缀 `cqhy-`、游戏名「传情画意OL」、分类「聚会绘画猜词」、命名空间 `CQGame` / `CQ_WORDS` / `CQCanvas` / `CQR` / `CQN`、会话 key `cqhy-online`、埋点 key `cqhy-track`；v1 含长图存图，不含贴纸/撒花/奖杯拖拽/音效（音效可 P1 本地加）。
