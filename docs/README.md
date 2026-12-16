# DNF 与 Project OVERKILL 战斗参考

**[打开本地图册](index.html)** · [端游机制与动作笔记](dnf/README.md) · [3D 演示时间点与对照](overkill/README.md) · [来源和校验清单](sources.json)

2026-12-16 整理。用浏览器打开本目录的 `index.html`，可按职业、动作或编号搜索。播放器停在建议观察点，点「回到开头」看完整动作。切换至 0.25 倍速或按帧步进时，建议先盯着地板和脚下阴影，再看特效。进入「OVERKILL」可看实机图，页面下方有 29 个时间入口。

## 先看这四组

| 要回答的问题 | 2D 端游 | 3D 参考 |
| --- | --- | --- |
| 突进结束后，玩家和目标各在哪边？ | [S02 猛龙断空斩](dnf/skills/02-dragon-dash.mp4) 在 1.12、1.67、2.22 秒暂停 | [00:05 横向轨迹](https://www.bilibili.com/video/BV11vjZzaEU6/?t=5) 和 [O4 拉开距离](overkill/screens/boss-gap.jpg) |
| 身体腾空和特效上升怎么区分？ | [S07 升龙拳](dnf/skills/07-rising-fist.mp4) 与 [S15 飓风拳套](dnf/skills/15-rising-vp2.mp4) | [00:48 脚底圈](https://www.bilibili.com/video/BV11vjZzaEU6/?t=48) 和 [O3 贴身位置](overkill/screens/boss-close.jpg) |
| 爆炸遮住地面时还能看清哪里危险吗？ | [F10 关闭轮廓](dnf/feedback/warning-before.jpg) 与 [F11 开启轮廓](dnf/feedback/warning-after.jpg) | [O2 屏障底面](overkill/screens/dome.jpg) 和 [01:16 圆形平台](https://www.bilibili.com/video/BV11vjZzaEU6/?t=76) |
| 何时拉近镜头，何时保留全场？ | [K4 巨型敌人入场](dnf/dungeons/04-boss-dragon.mp4) 的 5、9、13 秒 | [01:12 近景](https://www.bilibili.com/video/BV11vjZzaEU6/?t=72) 与 [01:38 全景](https://www.bilibili.com/video/BV11vjZzaEU6/?t=98) |

## 本地内容

| 目录 | 内容 | 主要来源 |
| --- | --- | --- |
| [dnf/skills](dnf/skills/) | S01–S15，15 段 1080p、60 fps 训练场 MP4，含两组技能定制对比 | [腾讯技能定制系统站](https://dnf.qq.com/cp/a20250612vp/) |
| [dnf/dungeons](dnf/dungeons/) | K1–K5，5 段 1080p MP4，涵盖连段、换位、首领及场景演出 | [Nexon 韩服游戏介绍](https://df.nexon.com/pg/aboutdnf) |
| [dnf/feedback](dnf/feedback/) | F01–F13，6 张静态图、4 张 GIF、3 张动态 PNG | [韩服战斗指南](https://df.nexon.com/guide?no=1179) 和 [国际服更新说明](https://www.dfoneople.com/news/updates/2979/Character/Character-System) |
| [dnf/screens](dnf/screens/) | P1–P6，6 张端游截图 | [Neople 的 Steam 商店页](https://store.steampowered.com/app/495910/Dungeon_Fighter_Online/) |
| [overkill/screens](overkill/screens/) | O1–O5，4 张战斗截图和 1 张过场图 | [游民星空 G-Star 2024 报道](https://www.gamersky.com/news/202411/1846005.shtml) |
| [overkill](overkill/) | T1，1 张平台时间轴预览合图，含 29 个有效画面 | [指定的 B 站原片](https://www.bilibili.com/video/BV11vjZzaEU6/) |

共 45 个本地媒体文件，约 240 MiB。20 段视频合计约 3 分 04 秒，均为 2D 端游演示。3D 原片需要联网播放，B 站页面标明未经授权禁止转载，库内仅保留预览、原片入口和观察笔记。

## 如何使用这些证据

- 国服技能定制、韩服操作指南、国际服历史更新和开发中演示分别标注来源。版本和模式会影响技能效果、冷却与界面，不能把它们拼成一套现行数值表。
- 视频秒数是相对各自文件的观察点。录制帧率、剪辑、慢镜和特效持续时间都会影响判断。这里没有测得输入缓冲、攻击判定帧、真实碰撞体或服务器逻辑频率。
- [sources.json](sources.json) 用 `assets[].source` 关联 `sources` 中的发布页，每项还记录原始直链、本地路径、尺寸、字节数和 SHA-256。视频附带帧率、帧数、时长与观察点。B 站条目只记录无追踪参数的页面和公开预览地址。
- 本目录供内部研究。媒体权利归原权利方，收集不代表取得分发或游戏内使用许可。后续原型可借鉴动作节奏与反馈方法，另做角色、场景、音效和界面。
