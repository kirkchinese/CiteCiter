<div align="center">

<img src="https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/hero/citeciter-hero.webp" alt="CiteCiter：选中一句话，让 DeepSeek 讲明白" width="100%" />

# CiteCiter

<h3>让 DeepSeek 给你上网课，哪里不会点哪里</h3>

[![npm](https://img.shields.io/npm/v/%40kirkchinese%2Fdsh-citeciter?label=npm&color=2f6feb)](https://www.npmjs.com/package/@kirkchinese/dsh-citeciter) [![DSH](https://img.shields.io/badge/DSH-0.3%20%7C%200.4-0b2a5b)](#安装) [![License: MIT](https://img.shields.io/badge/license-MIT-3fb950)](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/LICENSE)

**中文** · [English](README.md) · [使用指南](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.zh.md) · [更新记录](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/CHANGELOG.md) · [QQ 群](#交流)

</div>

CiteCiter（界面里叫 Citer）是 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）的插件。选中没看懂的那句话，点「上黑板讲」，DeepSeek 就在黑板上边写边讲，讲完考你一题，你随时可以打断。这句话可以是 AI 的回答、它刚改的代码，也可以是论文和课本里的一段。想自己提问，就点「问 Citer」。

上课在右侧栏单独的一段对话里，Citer 叫它 Topic，不会打乱主对话。Topic 记得你引用的话出自哪里；讲代码时，代码行由 Citer 从改动里取出来；读论文时，回答里的页码点一下就回到原文。

![在主对话里选中极限的 ε-δ 定义，点「上黑板讲」。黑板自己打开，写出定义，画出曲线、黄色的 ε 误差带和蓝色的 δ 窗口，最后出一道选择题，选对以后给出讲解](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/demo.zh.gif)

<sub>这节课是 DeepSeek Flash 讲的。两分多钟的备课和两分钟的讲解，在这里压成了十几秒。</sub>

## 安装

需要 DSH 0.3.0-rc.4 及以上、0.5 以前的版本，以及一个能用的模型。请尽量用最新版 DSH，Citer 只在最新版上维护。

**桌面版**：在 DSH 插件页安装 `@kirkchinese/dsh-citeciter`。

**Web 版**：下面的命令只装进 Web 配置，桌面版里看不到。

```sh
dsh plugin --profile web add @kirkchinese/dsh-citeciter
```

新版发布后的头一天，这样装到的还是上一版。想马上用新版，就在名字后面加上 `@` 和版本号。

按 DSH 的提示重启（Web 版再刷新一下页面）。装好后有两个入口：左侧导航的「Citer」打开大界面，对话页右侧栏的「Citer」在对话旁边开 Topic。

主对话还空着时，先在主输入框选好模型，再打开「右侧栏 → Citer → 新 Topic」直接提问。第一次打开时，Citer 会先问你想怎么讲：「工程」先给结论，「学习」从头讲，跳过就是「均衡」。

从旧版升级的话，Topic 列表里会提示转换旧数据。转换是复制，原文件不动。

不用了，就在 DSH 插件页移除它。Citer 的数据留在 `$DSH_HOME/citeciter/v1/`，删掉这个文件夹才会消失。

## 什么时候用

### 有个东西一直没弄懂

新建一个 Topic 直接问，例如：「ε-δ 到底在说什么？画给我看，讲完考我一题。」课本有 PDF 的话，用 Citer 打开，选中那一段再问。

问题发出去以后，DeepSeek 先备课，一般要一到三分钟，难的题更久，然后一边讲一边在黑板上写。没跟上就暂停，或者拖回去重看。点「就此刻提问」，眼前这一步会放进输入框，补上问题再发。题目直接出在黑板上，点一个选项，答完告诉你为什么。

点「上课模式」全屏看。想听它念出来，点播放栏的扬声器，语音按字数另外计费。

### 助手的解释，你不太信

选中那句话，点「问 Citer」。右侧栏打开你最近用的 Topic（没有就新建一个），你选的那句话已经作为引用放进输入框，带着它在主对话里的位置。补上你的问题，例如：「你说请求丢了，哪条日志能证明？」

Topic 不出现在会话列表里，其余和普通 DSH 对话一样。工具、技能和项目指令都和主对话一样，它能读文件、跑命令，权限也沿用主对话。

想看过程，就选中那句话，点「上黑板讲」，不用打字。

弄清楚以后，点「回传主对话」。结论作为引用放进主对话的输入框，发不发由你决定。

### 助手改了代码，你没跟上

助手改了文件的那一轮回答下面，DSH 会列出改过的文件，清单下有「讲讲这次改动」。点下去会新开一个 Topic。模型说讲哪个文件的哪几行，Citer 从这一轮的改动里把代码取出来，显示在黑板或编辑器里。

讲解里有两个入口。「为什么这么改」跳回主对话里说这件事的原话，只在能核对原话时出现。「会影响到」列出可能也要跟着改的调用位置，模型逐个标「要确认」或「不用改」。行号和原话由 Citer 核对，解释和判断仍然是模型的。

改动少于 12 个文件、增删不到 800 行时，点下去就开讲，代码会发给模型并消耗 token。想先看范围和模型，点旁边的「选择文件」。

![黑板圈出修自动保存那次改动里的三行代码，旁边写着「版本相等才写回」](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/change-board.zh.webp)

### 要读一篇论文

在 Citer 的文库（Topic 列表里，或大界面的主页上）导入 PDF，或者在文件预览里点「用 Citer 阅读」。选中一句话或框出一块区域，点「问 Citer」。回答里的页码是链接，点一下就回到原文那一处。

「看重点」把方法、结论和限制标在原页上，卡片排在旁边。「对照代码」把公式和实现它的代码行并排放。点按钮时，两者都先告诉你范围和模型，你点「开始」才运行。在 Topic 里直接说「把前三页的重点标出来」也行。

![左侧导航打开的 Citer 页面：左边是论文原页和重点卡片，右边的对话讲同一页，句末带着页码链接](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/page.zh.webp)

<sub>图中论文：Kross 等（2013），[*Facebook Use Predicts Declines in Subjective Well-Being in Young Adults*](https://doi.org/10.1371/journal.pone.0069841)，PLOS ONE，CC BY。</sub>

### 还有这些

- 模型会把你的背景和哪里还没弄懂记进一份学习档案，所有 Topic 共用。你能改、能删，也能关掉模型的更新。
- 连上 Obsidian 笔记库后，模型先查你的笔记再回答。一次黑板讲解和其中的问答能存成一篇笔记，不调用模型。
- DSH 装在你自己电脑上时，黑板还能在浏览器里打开，拖到第二块屏幕上看。
- 教师模式（默认关闭）在本地标出主对话里「命令先失败后成功」这类值得回头看的时刻，不调用模型。你点「复盘」看过以后，再决定问不问。

每一项怎么用，见[使用指南](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.zh.md)。

## 花费

模型在你动手时才运行：发送消息、点「上黑板讲」（一点就发送）、点「讲讲这次改动」、点「看重点」或「对照代码」面板里的「开始」，或者用你在设置里改成直接发送的选区动作（默认只放进输入框）。你在 Topic 里设的目标和定时任务，按你定的时间运行。

费用按你的模型服务计，和普通对话一样，重复的部分大多命中模型服务的缓存。我们测过的几次：

- 用 DeepSeek Flash 上一节课，提问、几页黑板、考一道题：大多在 15 万到 50 万 token 之间，输入的九成左右命中缓存。按 DeepSeek [2027 年 1 月的 API 价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing)，空闲时段一节课约一毛五，高峰时段约三毛。
- 用 DeepSeek-V4.1-Flash 讲一次 4 个文件、增 49 行删 1 行的改动：约 25 万 token，九成命中缓存，36 秒后讲解的材料就齐了。
- 用 DeepSeek-V4-Pro 给一篇论文的 4 页标重点：约 18.6 万 token，用时 3 分 18 秒。运行时阅读器会显示已用的 token，旁边有「停止」。

语音旁白另按字数计费。建议追问（回答末尾给两三个可以接着问的问题）会多用一些 token。两者都默认关闭。存进 Obsidian 和教师模式的标记不调用模型。

## 数据和权限

模型服务会收到你的问题、引用，以及模型为回答读到的对话、文件和工具结果。新 Topic 的第一条消息还带着主对话的工作目录、分支和最近改过的文件。你的学习背景和相关的档案条目会随问题发过去。连了 Obsidian 时，还有库路径和读到的笔记。

默认每次发送还会附上仓库里变动文件的清单，只有文件名和增删行数，不带代码。这个功能叫「代码库感知」。仓库里有敏感内容时，请在第一次发送前[把它关掉](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.zh.md#控制代码库感知范围)。

即使把 Topic 设成只读，它能读到的也和主对话一样多，因为 DSH 的只读只限制改文件。详见[数据与权限](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.zh.md#了解数据与权限)。

Citer 的数据存在运行 DSH 的那台机器上的 `$DSH_HOME/citeciter/v1/`，远程 DSH 就在远程机器上。Citer 从不写进你的主对话。Topic 打开期间，输入 `@` 时可能看到它。

## 已知限制

- 扫描页没有文字层，要框选区域提问，并用能看图的模型。
- PDF 的文字层有时会把负号、小数点认错，重要数字请对照原页。
- DSH 重启后，「讲讲这次改动」要从对话记录里重建改动，助手用命令行改的文件不在里面。
- Citer 核对过的引文和位置都能对上原页，但模型的解释会错。抽查里，Flash 标的重点约每十条有一条不够准，比如把相关说成因果。

## 交流

<table>
<tr>
<td width="236"><img src="https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/qq-group.png" alt="QQ 群 DSH-Citeciter 交流群的二维码" width="220" /></td>
<td>QQ 群：DSH-Citeciter 交流群<br />群号：1108040435<br /><br />在手机上看这一页时扫不了自己的屏幕，在 QQ 里搜群号就能找到。</td>
</tr>
</table>

问题和建议也可以发到 [GitHub Issues](https://github.com/kirkchinese/CiteCiter/issues)。请写明 DSH 和 Citer 的版本、你做了哪几步、期望看到什么、实际看到什么。截图前请遮住密钥和私人对话。

同作者的[自整理上下文](https://github.com/kirkchinese/dsh-self-curation)：上下文快满时，让模型自己决定留什么。

开发说明见 [CONTRIBUTING.md](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/CONTRIBUTING.md)。代码用 MIT 许可。
