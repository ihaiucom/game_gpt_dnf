# PC 端游战斗笔记

[资料总览](../README.md) · [本地图册](../index.html) · [与 OVERKILL 对照](../overkill/README.md)

建议先看 **[升龙拳](skills/07-rising-fist.mp4)**，在 0.88、1.45、2.03 秒分别暂停。把角色脚下的影子、身体的高度和敌人倒地的位置分开记。再看 **[飓风拳套](skills/15-rising-vp2.mp4)** 的 1.11 秒，角色仍在地面，向上飞的是风压。这组对比能直接帮助判断哪些位移应改变角色位置。

## 操作、衔接与脱离

| 项目 | 资料说明 | 本地证据 |
| --- | --- | --- |
| 移动与基础动作 | 韩服指南以方向键控制上下左右，地下城中双击左或右跑动。X 连按可连续普攻，C 跳跃，Z 和空格参与技能指令。技能也能放到快捷栏。[操作说明](https://df.nexon.com/guide?no=1296) | [F01 键位分区](feedback/keyboard.jpg) |
| 快捷栏和指令 | 国际服更新中可配置命令、锁定与冷却提醒。另一次更新对重复指令规定了技能选择顺序，并移除了手搓的部分消耗和冷却优惠。[技能窗口](https://www.dfoneople.com/news/updates/4388/Character) · [指令调整](https://www.dfoneople.com/news/updates/4890/Character-and-Systems/Character) | 记录是哪种输入触发动作，单看视频无法识别玩家按键。 |
| 技能链 | 韩服指南介绍同一快捷键最多挂四个符合条件的技能，依次选可施放项。需要再次输入的技能先完成自身操作，冷却影响下一项。这个功能解决选招问题，动作能否在当前时刻中断还须单独判断。[技能链指南](https://df.nexon.com/guide?no=1525) | [F12 配置](feedback/chain-ui.png) · [F13 连续施放](feedback/chain-action.gif) |
| 主动撤退与受击脱离 | 国际服后跳强化说明区分非觉醒技能中使用、受击或倒地时使用，并按场景设定独立于基础后跳的冷却。历史版本数据只适合说明设计差异。[后跳强化](https://www.dfoneople.com/news/updates/2979/Character/Character-System) | [F02 技能中](feedback/backstep-skill.gif) · [F03 受击后](feedback/backstep-hit.gif) |
| 决斗场 | 第二赛季更新展示了连招重力修正提示、快速起身可用状态与持续条。研究防止无限连时可参照这套反馈，副本需另行测试。[决斗场说明](https://www.dfoneople.com/news/updates/622/Arena-System/Arena-Season-2-Changes) | 只收录文字来源，未推断触发阈值。 |

## 如何读懂受击

韩服[战斗系统指南](https://df.nexon.com/guide?no=1179)给出了状态定义和显示方式。下表最后一列是后续原创原型可用的测试问题。

| 状态 | 屏幕证据与规则 | 测试问题 |
| --- | --- | --- |
| 霸体 | [红色描边](feedback/armor.png)表示受击时动作可继续。伤害是否减免还要看其他效果。 | 攻击同一动作的霸体段和普通段，受击反馈与动作打断是否能分别判断？ |
| 无敌 | [白色描边](feedback/invulnerable.png)和[生命球效果](feedback/invulnerable-hp.gif)标示可避开怪物攻击的阶段。 | 角色被完全遮住时，界面能否继续告知状态？ |
| 破招 | 怪物攻击或处于特定状态时，受到的伤害可能上升，右侧有[倍率提示](feedback/counter.png)。 | 即使首领没有踉跄，玩家能否看出自己抓住了时机？ |
| 韧性耗尽 | [双层进度条](feedback/stagger.png)区分怪物韧性与角色点火进度。前者耗尽后出现限时虚弱，后者影响削韧效率，玩家挨打会损失点火进度。 | 强敌能否抵抗普通打断，同时让玩家从进度条看出何时可以集中输出？ |
| 持续伤害与控制 | 指南分别描述伤害型与限制行动型异常。伤害跳字本身不能证明发生了硬直。 | 中毒伤害、冻结、击飞、倒地是否可以分别记录起止？ |

### 遮挡时保留哪些信息

| 预警轮廓关闭 | 预警轮廓开启 |
| --- | --- |
| ![爆炸遮住地面内圈](feedback/warning-before.jpg) | ![轮廓穿过爆炸和黑烟](feedback/warning-after.jpg) |

看人物脚左侧的内圈弧线。国际服将[危险区轮廓](https://www.dfoneople.com/news/updates/4796/Other-Changes)和角色、怪物轮廓分开设置。韩服另有[遮挡剪影示意](feedback/silhouette.png)及[显示设置指南](https://df.nexon.com/guide?no=1428)。可以用 [P1 交叉预警](screens/boss-warning.jpg) 和 [3D 护罩](../overkill/screens/dome.jpg)复查三个问题：能否看见自己的脚，能否判断哪一圈仍在生效，能否找到最近的空隙。

## 训练场片段

全部为腾讯技能定制站的 1080p、60 fps 视频。原站按[男鬼剑士](https://dnf.qq.com/cp/a20250612vp/page.html?roleType=gjsNan)、[女格斗家](https://dnf.qq.com/cp/a20250612vp/page.html?roleType=gdjNv)和[男神枪手](https://dnf.qq.com/cp/a20250612vp/page.html?roleType=sqsNan)分组。下表秒数从每段视频开头计算，部分短片会重复演示。

| 片段 | 建议暂停时间 | 观察方法 |
| --- | --- | --- |
| [S01 拔刀斩](skills/01-draw-slash.mp4) | 0.75 / 1.75 s | 分开看出手弧线、目标闪光和倒地。 |
| [S02 猛龙断空斩](skills/02-dragon-dash.mp4) | 1.12 / 1.67 / 2.22 s | 第一次穿身后比较双方左右顺序，回身后再找最终停点。背景卷动时要对齐地板。 |
| [S03 幻影剑舞](skills/03-sword-dance.mp4) | 1.13 / 1.90 s | 近身多段之后，末段效果向前延伸。国际服曾将连按影响的段数改为速度，见[职业调整](https://www.dfoneople.com/news/updates/4649/Character)。 |
| [S04 嗜魂封魔斩](skills/04-vortex.mp4) | 0.40 / 1.20 / 2.00 s | 先观察目标被拉近，再观察斩击后双方间距。 |
| [S05 崩山裂地斩](skills/05-eruption.mp4) | 1.58 / 2.65 s | 区分落地、裂纹和延后喷发。 |
| [S06 爆炎波动剑](skills/06-fire-wave.mp4) | 1.70 / 2.40 s | 比较地表残留与人物恢复站姿的先后。 |
| [S07 升龙拳](skills/07-rising-fist.mp4) | 0.88 / 1.45 / 2.03 s | 从地面阴影观察离地、高点、落地与目标倒地。 |
| [S08 寸拳](skills/08-short-punch.mp4) | 0.82 / 1.35 s | 短距离的接触亮点和受击动作比大范围轨迹更显眼。 |
| [S09 闪电之舞](skills/09-lightning-dance.mp4) | 1.00 / 1.67 / 2.33 s | 盯住目标脚底，看连续闪光如何换方向，最后双方在哪里分开。 |
| [S10 螺旋彗星落](skills/10-spiral-throw.mp4) | 1.42 / 2.37 / 3.30 s | 观察抓取、双方同步旋转、落地后分离。 |
| [S11 移动射击](skills/11-moving-shot.mp4) | 3.92–10.40 s | 用地板和目标作参照，分别观察朝向、移动和连续命中。 |

### 同一技能的两个分支

- **[S02 原招](skills/02-dragon-dash.mp4) → [S12 猛龙过江](skills/12-dragon-vp1.mp4) / [S13 闪龙破空](skills/13-dragon-vp2.mp4)**。前者在 2.37 秒能看到扩大的旋风，后者约 0.92 秒即可观察单次突进的停点。腾讯页面列出追踪、范围和强制中断等差异。测试时可分别调整移动路径、可取消动作和残留效果。
- **[S07 原招](skills/07-rising-fist.mp4) → [S14 升龙破](skills/14-rising-vp1.mp4) / [S15 飓风拳套](skills/15-rising-vp2.mp4)**。前者约 0.86 秒能看见更高的腾空，后者 1.11 秒可看见地面出拳和上升风压。比较施放者高度、作用范围与目标被聚拢的方式。

## 实战和场地

以下五段来自 [Nexon 游戏介绍](https://df.nexon.com/pg/aboutdnf)。存在剪辑和特写，适合研究构图与节奏。怪物纵深分布和攻击霸体也曾作为独立调整项，见[地下城改动](https://www.dfoneople.com/news/updates/3129/Dungeon-Play-Improvement)。

| 片段 | 重点 |
| --- | --- |
| [K1 剑魔](dungeons/01-demon-slayer.mp4) | 5.4 秒多人同屏，9.7 秒全屏演出。看画面给操作和演出各留多少空间。 |
| [K2 蓝拳](dungeons/02-monk.mp4) | 3.4 秒群体命中，10.4 秒单体前的蓝色残影。比较密集打击时人物是否仍可辨认。 |
| [K3 特工](dungeons/03-agent.mp4) | 5.3 与 7.5 秒观察双方位置变化。看同一背景内快速换边的效果。 |
| [K4 巨型敌人](dungeons/04-boss-dragon.mp4) | 约 5 秒完整战场、9 秒近景、13 秒大范围效果。注意哪些时刻能同时看见自己和首领。 |
| [K5 屏障](dungeons/05-boss-zone.mp4) | 5.9–7.6 秒观察黄色屏障、紫色中心和外缘。颜色和遮挡能否说明不同区域？ |

截图还可对照 [P2 小怪纵深](screens/mob-field.jpg)、[P3 交错弧光](screens/impact.jpg)、[P4 爆发顶栏](screens/burst.jpg)、[P5 多人脚位](screens/formation.jpg) 和 [P6 过场分层](screens/room.jpg)。这些图来自 [Steam 商店](https://store.steampowered.com/app/495910/Dungeon_Fighter_Online/)。

## 后续原型可以先验证的三件事

1. **错位能否躲开近战。** 固定横向距离，只改变地面前后距离，再让同一目标跳起。分别记录横向覆盖、纵深容差和离地高度条件。特效外沿不能代替判定边界。
2. **普通命中、霸体和无敌是否可辨。** 让一个动作依次接触三种状态，分别观察伤害、动作中断、位移、描边和音画反馈。增加一次挥空作为对照。
3. **连段能否读懂并结束。** 让训练目标经历站立受击、浮空、追击、落地、起身。再加一次中途撤离，记录每次输入是否被接收、延后或拒绝，以及原因。不同模式可单独试验保护规则。

以上为设计实验。具体时间窗、重力和伤害倍率需要在原创原型中测量和调校。
