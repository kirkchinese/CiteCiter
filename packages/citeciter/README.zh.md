<div align="center">

<img src="https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/hero/citeciter-hero.webp" alt="CiteCiter：选中一句话，让 DeepSeek 讲明白" width="100%" />

# CiteCiter

<h3>让 DeepSeek 给你上网课，哪里不会点哪里</h3>

[![npm](https://img.shields.io/npm/v/%40kirkchinese%2Fdsh-citeciter?label=npm&color=2f6feb)](https://www.npmjs.com/package/@kirkchinese/dsh-citeciter) [![DSH](https://img.shields.io/badge/DSH-0.3%20%7C%200.4-0b2a5b)](#安装) [![License: MIT](https://img.shields.io/badge/license-MIT-3fb950)](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/LICENSE)

**中文** · [English](README.md) · [使用指南](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.zh.md) · [更新记录](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/CHANGELOG.md) · [QQ 群](#交流)

</div>

CiteCiter（界面里叫 Citer）是 [DeepSeek Harness（DSH）](https://github.com/deepseek-ai/deepseek-harness)的插件。

AI 的回答、它刚改的代码、论文、课本，哪里没看懂就选中哪里，点「上黑板讲」。DeepSeek 在黑板上边写边讲，讲完考你一题。想自己提问，就点「问 Citer」。

讲课在右侧栏里单独进行，不会打乱你的主对话。

![在主对话里选中极限的 ε-δ 定义，点「上黑板讲」。黑板自己打开，写出定义，画出曲线、黄色的 ε 误差带和蓝色的 δ 窗口，最后出一道选择题，选对以后给出讲解](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/demo.zh.gif)

<sub>这节课是 DeepSeek Flash 讲的。备课两分多钟，讲了两分钟，动图里压成了十几秒。</sub>

## 安装

**桌面版：** 在 DSH 插件页安装 `@kirkchinese/dsh-citeciter`。

**Web 版：**

```sh
dsh plugin --profile web add @kirkchinese/dsh-citeciter
```

装好后按提示重启，左侧导航和对话右侧栏里都会多出一个「Citer」。

需要 DSH 0.3.0-rc.4 以上、0.5 以前的版本，建议用最新的。从 0.9 升级，旧数据会复制过来，原文件不动。

<sub>新版发布的头一天，这样装到的还是上一版。想马上用，就在名字后面写上版本号，例如 `@kirkchinese/dsh-citeciter@1.0.0`。</sub>

## 能做什么

### 弄懂一个概念

新建一个 Topic，直接问：「ε-δ 到底在说什么？画给我看，讲完考我一题。」

DeepSeek 先备课，一般一到三分钟，然后边讲边画。没跟上就暂停，或者拖回去重看，也可以随时打断它提问。想专心听，就点「上课模式」全屏，还能让它念出声来。

### 追问 AI 说的一句话

选中那句话，点「问 Citer」，写上你的疑问。例如：「你说请求丢了，哪条日志能证明？」

它知道这句话是在哪儿说的，会自己去翻文件、跑命令。弄清楚以后，点「回传主对话」，把结论带回去接着做事。

### 看懂 AI 改的代码

AI 改完代码，回答下面会出现「讲讲这次改动」。点一下，它就把改过的地方一段一段摆出来讲：改了什么，为什么这么改，还可能影响哪里。

代码和行号是 Citer 从这次改动里直接取的，不靠模型回忆。

![黑板圈出修自动保存那次改动里的三行代码，旁边写着「版本相等才写回」](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/change-board.zh.webp)

### 读论文和课本

导入 PDF，选中一句话，或者框住一张图，就能问。回答里的页码点一下，就回到原文那一处。

「看重点」把方法、结论和限制标在原页上。「对照代码」把公式和实现它的代码并排放在一起。

![左侧导航打开的 Citer 页面：左边是论文原页和重点卡片，右边的对话讲同一页，句末带着页码链接](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/page.zh.webp)

<sub>图中论文：Kross 等（2013），[*Facebook Use Predicts Declines in Subjective Well-Being in Young Adults*](https://doi.org/10.1371/journal.pone.0069841)，PLOS ONE，CC BY。</sub>

### 还有

- **记得你会什么。** 你的基础、哪里还没弄懂，会记进一份学习档案。你能改，能删，也能关掉。
- **接 Obsidian。** 先查你的笔记再回答，讲过的课也能存成一篇笔记。
- **第二块屏幕。** 黑板可以在浏览器里单独打开，拖到另一块屏幕上看。
- **教师模式。** 主对话里有值得回头看的地方，它会提醒你。默认关闭。

具体怎么用，看[使用指南](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.zh.md)。

## 花多少钱

插件免费。花的是模型的钱，而且只在你点了、发了以后才花。

用 DeepSeek Flash 上一节课，大约一毛五到三毛：15 万到 50 万 token，按 [2027 年 1 月的 API 价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing)，高峰时段贵一倍。让它念出声，另外按字数算。

个别课会贵好几倍：DeepSeek 有时会去翻电脑里的文件，找黑板该怎么用。下一版会修。

更多实测数字在[使用指南](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.zh.md#花多少钱)里。

## 用之前请知道

- **它会讲错。** 引文、页码和行号由 Citer 核对，解释是模型写的。要紧的地方，请对照原文。
- **哪些内容会发给模型。** 你的问题、引用的话，还有它为了回答去读的对话和文件。每次还会附上仓库里改过哪些文件的清单，只有文件名和增删行数。仓库里有敏感内容，请先[关掉它](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.zh.md#控制代码库感知范围)。
- **设成只读，它仍然能读文件，** 只是不能改。详见[数据与权限](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.zh.md#了解数据与权限)。
- **扫描版 PDF 没有文字，** 要框住区域再问，模型也得能看图。
- **Citer 不会改动你的主对话。** 它的数据在运行 DSH 的那台机器上，位置是 `$DSH_HOME/citeciter/v1/`。卸载插件不会删掉这些数据。

## 交流

<table>
<tr>
<td width="236"><img src="https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/qq-group.png" alt="QQ 群 DSH-Citeciter 交流群的二维码" width="220" /></td>
<td>QQ 群：DSH-Citeciter 交流群<br />群号：1108040435<br /><br />在手机上看这一页，就在 QQ 里搜群号。</td>
</tr>
</table>

问题和建议也可以提到 [GitHub Issues](https://github.com/kirkchinese/CiteCiter/issues)。请写明 DSH 和 Citer 的版本，还有你做了哪几步、看到了什么。截图前请遮住密钥和私人对话。

想改代码，看 [CONTRIBUTING.md](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/CONTRIBUTING.md)。代码用 [MIT](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/LICENSE) 许可。
