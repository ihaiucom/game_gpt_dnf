# 烬誓 · 原创配乐与战斗音效

[试听三幕配乐](music-preview.mp3)（30 秒）。回廊、圣堂和王座各 10 秒，取自游戏使用的音轨，只对选段边界做淡入淡出。游戏内的音乐滑块和重击时的自动压低音量会进一步影响听感。

[score.py](score.py) 编写三首乐曲的旋律与配器，每首 24 小节，拍号 4/4。低弦在小节交界处交替换弓，独奏乐器在乐句间轮流进入，鼓声只在段落和重音处出现。各声部按距离调整高频和声像，混响使用左右不同的早期反射。渲染时用上一轮的末尾预先填充混响，保留首尾衔接的余音。

| 游戏场地 | 曲目 | 速度与时长 | 编配 |
| --- | --- | --- | --- |
| 落日回廊 | [风过城垣](wind.mp3) | 72 BPM · 80 秒 | 低弦铺底，圆号和大提琴遥相呼应 |
| 星轨圣堂 | [潮汐星图](tides.mp3) | 64 BPM · 90 秒 | 长笛、竖琴分解和弦，留出较长的厅堂回声 |
| 黑日王座 | [黑日行军](umbra.mp3) | 80 BPM · 72 秒 | 低音提琴保持长音，长号、圆号与间歇的低鼓营造压迫感 |

三首均为 44.1 kHz 双声道 MP3。解码后用 FFmpeg 的 `ebur128` 测得整体响度依次为 −18.3、−18.2 和 −18.5 LUFS。

[foley.py](foley.py) 将打击乐录音、滤波噪声与扫频低音分层，生成 [13 段音效](foley.mp3)，每段槽位 2 秒。前三段轮换用于普通命中，随后依次为重击、碎裂、挥动、喷发、三种备用脚步、危险预警、提示音和折返风声。运行时由 [audio.js](../src/audio.js) 在命中瞬间叠加短瞬态，用画面横坐标和相对距离调整左右声像、增益与低通截止频率，突进时声像沿移动方向平移。重击降低背景音乐音量后自动恢复。立体声耳机能听到左右变化。

## 移动音效

[试听三幕移动音效](movement-preview.mp3)（约 17 秒，无配乐）。依次是落日回廊、星轨圣堂和黑日王座，每幕约 5.6 秒，按起步、走路、奔跑、急停、起跳、落地、瞬步排列。试听单独编排并提高了音量，不随游戏打包。

[movement.py](movement.py) 把录音按触地点对齐，混合鞋跟、前掌、砂砾、衣料和皮带扣，加入不同的早期反射与混响。回廊有细小的砂石摩擦，圣堂反射更明亮、余响较长，王座以较低沉的落脚为主。瞬步另加从高到低扫过的风声。[移动音效包](movement.mp3) 包含 72 段，每段 0.6 秒，每幕的 24 段按下表排列。

| 每幕序号 | 动作 |
| --- | --- |
| 0–5、6–11 | 行走、奔跑，每种各有左右脚各 3 段 |
| 12–14、15–17 | 起跳、落地 |
| 18–19、20–21、22–23 | 急停或急转、瞬步、起步 |

[footsteps.js](../src/footsteps.js) 根据实际步幅和速度选取录音，左右脚分别打乱顺序，换轮时也避开刚播放的录音。落地力度控制音高与音量，普通敌人的密集脚步会让出玩家的落脚声。移动音效和音乐使用独立的场地状态。

## 录音来源

移动录音选自 Kenney 的 [RPG Audio](https://kenney.nl/assets/rpg-audio) 和 [Impact Sounds](https://kenney.nl/assets/impact-sounds)，以及 Fantozzi 录制、qubodup 整理的 [Grass/Sand & Stone](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone)。三套素材均按 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 提供。使用了脚步、衣物与软碰撞音，经过裁剪、变速、均衡、混音和空间处理。


配乐和音效使用 Versilian Studios 的 [VS Chamber Orchestra 2 Community Edition](https://versilian-studios.com/vsco-community/)。[源仓库与许可](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e) 标明 CC0 1.0，Sam Gossner 和 Simon Dalzell 录音，Elan Hickler / Soundemote 剪辑。选用 72 个 WAV 文件，路径由 [samples.py](samples.py) 固定版本和选音规则生成。没有嵌入参考游戏的曲目或音效。

## 重新渲染

日常开发只需要仓库中的五个游戏 MP3，直接运行 `npm.cmd run build`。如需修改乐谱，在项目根目录使用装有 numpy、scipy、soundfile 和 imageio-ffmpeg 的 Python 环境，依次执行以下命令。

```powershell
python audio/samples.py
python audio/score.py
python audio/foley.py
python audio/movement.py
npm.cmd run build
```

执行 `python audio/score.py` 会重新生成三首完整配乐和试听片段，试听文件不随游戏打包。首次渲染时，`samples.py` 和 `movement.py` 需要联网获取录音。移动音效可单独运行 `python audio/movement.py` 重建，需要支持 7z 格式的 `tar`（本机使用 Windows 自带的 bsdtar）。源音频缓存在 `node_modules/.orchestra/`。移动音效脚本按 SHA-256 校验三个压缩包，源站若换版，请先核对授权、归档路径和录音内容再更新摘要。
