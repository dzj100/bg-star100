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
| 🏷️ 贴我头上 | 2~8人 联机额贴词卡推理 | `stuck-on-me/` |
| 🎭 谁是卧底 | 4~10人 联机语言推理，平民/卧底/可选白板 | `undercover/` |
| 🌉 驴桥 | 3~6人 联机编故事记词，新版规则（叙事+回忆，手动输入猜词） | `lvqiao/` |

**联机对战版**（基于 Supabase Realtime）：
- 弑君者OL — `regicide/index_ol.html`
- 月面探险OL — `moon-adventure/index_ol.html`
- 流冰航路OL — `frozen-passage/index.html`（2~4人合作）
- 贴我头上OL — `stuck-on-me/index.html`（2~8人额贴词卡推理）
- 谁是卧底OL — `undercover/index.html`（4~10人语言推理）
- 驴桥OL — `lvqiao/index.html`（3~6人编故事记词，新版规则，手动输入猜词）

## 共享模块

- `online-boilerplate/` — 联机模板，封装 Supabase Realtime 房间管理，新游戏接入复制即可
- `.shots/` — 截图存档

## 技术栈

- 纯前端 HTML/CSS/JS，无框架依赖
- Supabase Realtime 实现联机同步
- Cloudflare Pages 部署