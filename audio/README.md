# 烬誓 · 原创配乐与战斗音效

三首乐曲用 [score.py](score.py) 编写音符、节奏和分轨，再将对应的乐器录音按音高、力度和左右位置混合。每首 32 小节，拍号 4/4。输出为 44.1 kHz 双声道 MP3。录音包含各自的空间信息，混音时额外加入左右不同的早期反射和混响尾音，结尾余响折回开头。

| 游戏场地 | 曲目 | 速度 | 编配 |
| --- | --- | --- | --- |
| 落日回廊 | [风过城垣](wind.mp3) | 119 BPM | 圆号主旋律、大提琴跳弓、弦乐与军鼓 |
| 星轨圣堂 | [潮汐星图](tides.mp3) | 104 BPM | 长笛、竖琴、钟琴与弦乐铺底 |
| 黑日王座 | [黑日行军](umbra.mp3) | 144 BPM | 长号、圆号、小号应答，低音提琴与密集鼓点 |

[foley.py](foley.py) 将打击乐录音、滤波噪声与扫频低音分层，生成 [13 段音效](foley.mp3)，每段槽位 2 秒。前三段轮换用于普通命中，随后依次为重击、碎裂、挥动、喷发、三种场地脚步、危险预警、提示音和突进。运行时由 [audio.js](../src/audio.js) 在命中瞬间叠加短瞬态，用画面横坐标和相对距离调整左右声像、增益与低通截止频率，突进时声像沿移动方向平移。重击降低背景音乐音量后自动恢复。立体声耳机能听到左右变化。

## 录音来源

配乐和音效使用 Versilian Studios 的 [VS Chamber Orchestra 2 Community Edition](https://versilian-studios.com/vsco-community/)。[源仓库与许可](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e) 标明 CC0 1.0，Sam Gossner 和 Simon Dalzell 录音，Elan Hickler / Soundemote 剪辑。选用 72 个 WAV 文件，路径由 [samples.py](samples.py) 固定版本和选音规则生成。没有嵌入参考游戏的曲目或音效。

## 重新渲染

日常开发只需要仓库中的四个 MP3，直接运行 `npm.cmd run build`。如需修改乐谱，在项目根目录使用装有 numpy、scipy、soundfile 和 imageio-ffmpeg 的 Python 环境，依次执行以下命令。

```powershell
python audio/samples.py
python audio/score.py
python audio/foley.py
npm.cmd run build
```

仅第一步需要联网。音源及下载清单缓存在 `node_modules/.orchestra/`，重新安装 npm 依赖后可能需要重新获取。
