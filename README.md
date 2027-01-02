# bg-star100 — 桌游助手合集

多人聚会桌游在线助手合集，部署于 [bg-star100.pages.dev](https://bg-star100.pages.dev/)。

## 项目一览

| 游戏 | 说明 | 位置 |
|------|------|------|
| 🌕 月面探险 | 2~5人合作角色扮演，收集物资返回基地 | `moon-adventure/` |
| ⚔️ 弑君者 | 1~4人合作扑克闯关 | `regicide/` |
| 🐙 深渊回响 | 深海克苏鲁合作肉鸽卡牌构筑 | `abyss-echo/` |
| 🗡️ 无赖勇者 | 1人 单人扑克闯关 | `scoundrel/` |
| 🕵️ 神探缉凶 | 1人 人机对战推理 | `fugitive/` |
| ⏳ 煞有其时 | 2人 时空推挤悖论棋 | `that-time-you-killed-me/` |
| 🏔️ 登山家 | 2人叠棋策略 | `mountaineer/` |
| 🐠 海底探险 | 2~6人骰子聚会冒险 | `undersea-explorer/` |
| 🃏 UNO | 1人手牌管理 | `uno-single-player/` |
| 🕶️ 渗透因子 | 1人 人机协作推理缉凶 | `infiltraitors/` |
| 🎫 车票收藏家 | 3~6人 传手机抢票收藏 | `ticket-collector/` |
| 🧙 巫师牌 | 3~6人 吃墩预测博弈（人机） | `wizard/` |
| 🐂 牛头王 | 1人 人机吃墩，可选 2~9 个 AI 对手 | `six-nimmt/` |
| 🎭 面具摔跤手 | 1人 人机面具博弈，可选 1~5 个 AI 对手 | `maskmen/` |
| 🌴 棕榈岛 | 1人 卡牌循环构筑 | `palm-island/` |
| 🧊 流冰航路 | 1人 单人冰山航路解谜 / 2~4人联机合作 | `frozen-passage/` |
| 🐺 狼人真言 | 4~10人欢乐聚会猜词 | `werewords/` |
| 🐶 夺狗囧事 | 2~5人吹牛博弈 | `dog-joker/` |
| 💎 印加宝藏 | 3~8人赌狗冒险 | `incan-gold/` |
| 🐱 捉虫猫日记 | 2人策略竞争 | `cat-diary/` |
| 🏮 大宋百商图 | 1~4人资源管理 | `dasong-merchants/` |
| 🧪 女巫的毒药 | 2~4人同屏翻牌下毒，道具互坑 | `witch-poison/` |
| 🐦 方鸟 | 2~5人 3D 桌面卡牌收集，人机对战 | `cubirds/` |
| 🕰️ 时序谜局 | 2~4人 联机合作默契解谜 | `take-time/` |
| 💣 炸弹克星 | 2~5人 联机合作推理解谜 | `bomb-busters/` |
| 💬 同词相遇 | 2~4人 联机默契猜词 | `same-word/` |
| 🔮 出包魔法师 | 2~5人 联机魔法推理 | `abraca/` |
| 🏷️ 贴我头上 | 2~8人 联机额贴词卡推理 | `stuck-on-me/` |
| 🎭 谁是卧底 | 4~10人 联机语言推理，平民/卧底/可选白板 | `undercover/` |
| 🌉 驴桥 | 3~6人 联机编故事记词，新版规则（叙事+回忆，手动输入猜词） | `lvqiao/` |
| 🎨 冒牌艺术家闯纽约 | 3~10人 联机绘画推理，房主定主题、每人每回合 1 笔、两圈后讨论投票 | `fake-artist/` |
| 📓 传情画意 | 3~10人 联机绘画猜词，写一句→画出来→猜一猜，自动计分结算、本子独立翻看可存长图 | `telestrations/` |
| 📜 迷你剧本杀 | 3~6人 联机短本推理，读本/本地翻牌搜证/讨论/投票/复盘，含 4 人情感还原本，收录 22 本 | `mini-jubensha/` |
| 🔎 合议侦探 | 1~4人合作本格推理，共用证据板与时间预算，分身份搜证问话，联机需全员确认才能换场景 | `co-detectives/` |
| 🏮 密室逃脱·纸新娘 | 1~6人合作中式微恐解谜，45°俯视 3D 房间探索，5 个房间 13 个谜题，联机各自探索、全员同意换房、夹道单线任务 | `escape-room/` |
| 🌃 密室逃脱·子夜上载 | 密室逃脱第二章（科幻都市），2089 永昼城第 88 层找回身份，5 房间 11 谜题 + 单线竖井，入口列表选章节 | `escape-room/` |
| 🎭 密室逃脱·夜戏台 | 密室逃脱第三章（中式梨园），民国封箱老戏楼夜探，7 房间 18 谜题 + 地窖/跑马廊单线，结局计分评级，入口列表选章节 | `escape-room/` |

**联机对战版**（基于 Supabase Realtime，共 18 款）：
- 弑君者OL — `regicide/index_ol.html`（2~4人合作扑克闯关）
- 月面探险OL — `moon-adventure/index_ol.html`（2~5人合作角色扮演）
- 时序谜局OL — `take-time/index.html`（2~4人合作默契解谜）
- 神探缉凶OL — `fugitive/index_ol.html`（2人 1v1对战策略推理）
- 渗透因子OL — `infiltraitors/index_ol.html`（2~5人合作推理）
- 炸弹克星OL — `bomb-busters/index.html`（2~5人合作推理解谜）
- 流冰航路OL — `frozen-passage/index_ol.html`（2~4人合作策略解谜）
- 同词相遇OL — `same-word/index.html`（2~4人联机默契猜词）
- 狼人真言OL — `werewords/index_ol.html`（4~10人欢乐聚会猜词）
- 出包魔法师OL — `abraca/index.html`（2~5人联机魔法推理）
- 贴我头上OL — `stuck-on-me/index.html`（2~8人额贴词卡推理）
- 谁是卧底OL — `undercover/index.html`（4~10人联机语言推理）
- 驴桥OL — `lvqiao/index.html`（3~6人编故事记词，新版规则，手动输入猜词）
- 冒牌艺术家OL — `fake-artist/index.html`（3~10人聚会绘画推理，房主定主题、每人一笔、找出伪画家）
- 传情画意OL — `telestrations/index.html`（3~10人画猜接龙，自动计分结算、传话本独立翻看可存长图）
- 迷你剧本杀OL — `mini-jubensha/index.html`（3~6人 1 小时左右短本，搜证本地翻牌、讨论自动公开线索、投票复盘）
- 合议侦探OL — `co-detectives/index_ol.html`（1~4人合作本格推理，共享证据板与视角，全员确认后切换场景）
- 密室逃脱OL — `escape-room/index.html`（1~6人合作解谜，章节入口列表：纸新娘 / 子夜上载 / 夜戏台，各自探索 45° 俯视 3D 房间，全员到门口同意后换房，夹道/竖井为单线任务）

## 共享模块

- `shared/online/` — 共享联机 SDK：`transport.js`（请求/房间 CRUD/乐观锁）、`room.js`（房间客户端）、`sync.js`（订阅/轮询/同步控制器）
- `rooms.html` — 联机大厅，汇总等待中的房间并支持按游戏筛选
- `admin.html` — 数据看板（本地统计页，未纳入 Git）
- `track.js` — 平台访问、游戏打开、联机开局与时长埋点
- `about-data.js` — 关于弹窗与更新日志数据
- `online-boilerplate/` — 旧版联机模板（新游戏接入请使用 `shared/online/`）
- `.shots/` — 截图存档

## 技术栈

- 纯前端 HTML/CSS/JS，无框架依赖
- Supabase Realtime 实现联机同步
- Cloudflare Pages 部署