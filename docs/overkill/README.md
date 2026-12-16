# Project OVERKILL · 3D 战斗参考

[剑魂与气功双职业演示笔记](dual-demo.md) · [资料总览](../README.md) · [29 格时间轴](../index.html#timeline) · [端游机制](../dnf/README.md)

主参考是大奔爱玩游戏在 2025-05-27 发布的[《（DNF2）地下城与勇士overkill新副本新职业演示》](https://www.bilibili.com/video/BV11vjZzaEU6/)，长 02:25。下文沿用视频中的项目名 **Project OVERKILL**。关于项目及开发商，可参照 [Gematsu 的 G-Star 2024 演示报道](https://www.gematsu.com/2024/11/project-overkill-g-star-2024-gameplay)。

**最值得对照的是脚底定位。** 00:48 的小蓝圈让玩家在连续火光中仍有明确位置。01:16 的石台地纹则给了大范围动作一个参照，可以看出双方离场地边缘多远。换成 3D 表现时，保留这些稳定参照才能读懂前后距离。

## 按时间回看

播放器可以观看，但未能下载完整视频。已在网页抽看下表所列实播片段，并检查原站公开的[进度条预览合图](BV11vjZzaEU6-preview.jpg)。合图每格 480 × 270，按行从左到右，前 29 格有效。图册只显示有内容的部分。标为「预览」的条目用于定位，不足以确认动作先后和判定时间。

| 跳转原片 | 依据 | 能看见什么 | 建议对照 |
| --- | --- | --- | --- |
| [00:05](https://www.bilibili.com/video/BV11vjZzaEU6/?t=5) | 实播 | 土色场地上出现横向蓝白轨迹，轨迹一端贴近右侧敌人。 | [S02 猛龙断空斩](../dnf/skills/02-dragon-dash.mp4) 在移动结束前后暂停，用地面固定物检查角色实际停点。 |
| [00:11](https://www.bilibili.com/video/BV11vjZzaEU6/?t=11) / [00:20](https://www.bilibili.com/video/BV11vjZzaEU6/?t=20) | 实播 / 预览 | 开阔石板上多名敌人聚在一处，后面换成暗色木质通道。 | [P2 群怪分布](../dnf/screens/mob-field.jpg) 对比宽场地和窄通道里还剩多少纵深可绕行。 |
| [00:23](https://www.bilibili.com/video/BV11vjZzaEU6/?t=23) / [00:27](https://www.bilibili.com/video/BV11vjZzaEU6/?t=27) | 实播 | 紫色场地里，小角色和大型敌人局部重叠。亮色轮廓、放射火花与头顶数字分布在不同高度。 | [F09 遮挡剪影](../dnf/feedback/silhouette.png) 比较重叠时靠什么找回玩家。 |
| [00:40](https://www.bilibili.com/video/BV11vjZzaEU6/?t=40) / [00:48](https://www.bilibili.com/video/BV11vjZzaEU6/?t=48) | 实播 | 同一类围场内，先看到左侧玩家和右侧火光，之后左右关系反转。玩家脚下有浅蓝圆圈。 | 对比 [O3](screens/boss-close.jpg) 与 [O4](screens/boss-gap.jpg)。不要仅凭剪辑断言角色自动追踪或瞬移。 |
| [00:50](https://www.bilibili.com/video/BV11vjZzaEU6/?t=50) / [01:00](https://www.bilibili.com/video/BV11vjZzaEU6/?t=60) | 预览 | 火焰集中在外沿，另一格出现围绕目标的金色弧光。 | 观察场地边缘、贴身特效与脚下标记各占的范围。不能据此判断火焰是否带伤害。 |
| [01:12](https://www.bilibili.com/video/BV11vjZzaEU6/?t=72) / [01:16](https://www.bilibili.com/video/BV11vjZzaEU6/?t=76) | 实播 | 兜帽近景之后回到能看见大部分平台的斜俯视。圆形石纹在屏幕上呈椭圆。 | [K4 入场](../dnf/dungeons/04-boss-dragon.mp4) 对比特写与可读全景。单凭镜头无法判断控制权切换。 |
| [01:20](https://www.bilibili.com/video/BV11vjZzaEU6/?t=80) / [01:30](https://www.bilibili.com/video/BV11vjZzaEU6/?t=90) | 预览 | 冷色地面上有分离的亮点与红色斜向轨迹。 | 先沿地砖估计纵深，再看红色拖尾，区分地面运动和屏幕特效。 |
| [01:34](https://www.bilibili.com/video/BV11vjZzaEU6/?t=94) / [01:38](https://www.bilibili.com/video/BV11vjZzaEU6/?t=98) | 实播 | 红色背景中突出空中剪影，另一镜头以蓝色圆阵和周围大量竖向光点围住中心。 | [K1 剑魔](../dnf/dungeons/01-demon-slayer.mp4) 比较爆发时能否找到目标及回到战场后的朝向。 |
| [02:00](https://www.bilibili.com/video/BV11vjZzaEU6/?t=120) / [02:05](https://www.bilibili.com/video/BV11vjZzaEU6/?t=125) / [02:20](https://www.bilibili.com/video/BV11vjZzaEU6/?t=140) | 预览 | 两侧红色区域、窄桥、分散的橙色落点分别出现在不同画面。 | 用作边缘压缩和多点落地的构图样本。发生顺序、预警时长和安全区应回原片核对。 |

## 带界面的实机截图

以下图片取自[游民星空 2024-11-15 报道](https://www.gamersky.com/news/202411/1846005.shtml)，与上方 B 站视频是不同来源。截图包含界面，适合补足混剪中看不到的信息。

| [O1 群怪与伤害数字](screens/mob-hit.jpg) | [O2 半透明屏障](screens/dome.jpg) |
| --- | --- |
| ![多个目标上方叠加的伤害数字](screens/mob-hit.jpg) | ![半透明护罩与地面接触圈](screens/dome.jpg) |
| 看数字如何向人物上方堆叠，底部中央集中放技能和资源。 | 看弧顶、地面椭圆与人物脚圈。屏障外观不能直接当成地面命中区。 |

| [O3 贴近首领](screens/boss-close.jpg) | [O4 拉开距离](screens/boss-gap.jpg) |
| --- | --- |
| ![贴身时玩家的蓝色脚圈和头顶首领血条](screens/boss-close.jpg) | ![同一类场地中沿对角线分开的玩家与敌人](screens/boss-gap.jpg) |
| 角色与敌人轮廓重叠，蓝圈仍能指示玩家位置。 | 双方沿对角分开。用地砖和两侧边界估计距离，避免只看屏幕水平差。 |

[O5 对话镜头](screens/dialogue.jpg)可作为过场对照。人物占屏高度明显增加，地面和技能栏信息减少，适合对比叙事构图和常规战斗构图的差别。

## 2D 和 3D 可以共用的验证方法

这是后续原创原型的建议，无法从视频还原原作内部参数。

| 实验 | 做法 | 观察标准 |
| --- | --- | --- |
| 同招错位 | 在地面定义左右和纵深两条轴，高度单算。让目标先后站在同排、前移半个身位、后移一个身位，再让它跳起。 | 切换侧视和斜俯视后，同一组世界坐标仍得到相同的命中结果。 |
| 穿身与回身 | 用地砖固定起止点。关掉特效看一次，再开拖尾看一次。 | 两次停点、朝向和受击对象一致。换边后能找到下一次输入的方向。 |
| 巨型敌人遮挡 | 让玩家从首领身前走到身后，再加一次环形地面提示和爆炸。 | 脚底标记能看见，危险区边界连续，伤害数字不盖住最短离开方向。 |
| 特写结束 | 在近身、远离、场边三种位置分别播放一次短演出。 | 回到操作镜头时能同时看到双方脚位、迫近的地面效果和可移动空间。 |

## 延伸视频

这些是 B 站页面列出的补充入口，仅作后续长镜头研究索引，未下载或逐段核验。

- [格斗家与鬼剑士实机演示](https://www.bilibili.com/video/BV1ZSjyzyEFQ/)适合对比两种职业的接敌方式。
- [剑魂实机演示](https://www.bilibili.com/video/BV1Vs5LzpELM/)可与 2D 训练场 S01–S03 并排观察。
- [气功师完整试玩](https://www.bilibili.com/video/BV1HG7fzcEaa/)适合看跑图、进房和正常战斗时的镜头。
- [G-Star 2024 首领战](https://www.bilibili.com/video/BV1hjUVYJE4X/)可继续核对预警、闪避和首领体型遮挡。
