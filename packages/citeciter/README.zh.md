<div align="center">

<img src="https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.1/assets/hero/citeciter-hero.webp" alt="CiteCiter：选中一句话，让 DeepSeek 讲明白" width="100%" />

# CiteCiter

<h3>让 DeepSeek 给你上网课，哪里不会点哪里</h3>

[![npm](https://img.shields.io/npm/v/%40kirkchinese%2Fdsh-citeciter?label=npm&color=2f6feb)](https://www.npmjs.com/package/@kirkchinese/dsh-citeciter) [![DSH](https://img.shields.io/badge/DSH-0.3%20%7C%200.4-0b2a5b)](#安装) [![License: MIT](https://img.shields.io/badge/license-MIT-3fb950)](https://github.com/kirkchinese/CiteCiter/blob/v1.0.1/LICENSE)

**中文** · [English](README.md) · [使用指南](https://github.com/kirkchinese/CiteCiter/blob/v1.0.1/docs/guide.zh.md) · [更新记录](https://github.com/kirkchinese/CiteCiter/blob/v1.0.1/CHANGELOG.md) · [QQ 群](#交流)

</div>

CiteCiter（下称 Citer）是 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）的插件。选中 DSH 中任意一段文字，点「上黑板讲」，DeepSeek 就会开始备课，在黑板上边写板书边讲解。文字可以是 AI 的回答、它刚改的代码，也可以是论文或课本里的一段。

Citer 具备完善的交互界面，相信能为你的学习提供便捷的操作。

![在主对话里选中极限的 ε-δ 定义，点「上黑板讲」。黑板自己打开，写出定义，画出曲线、黄色的 ε 误差带和蓝色的 δ 窗口，最后出一道选择题，选对以后给出讲解](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.1/assets/docs/demo.zh.gif)

<sub>这节课是 DeepSeek Flash 讲的。两分多钟的备课和两分钟的讲解，在这里压成了十几秒。</sub>

## 安装

版本要求 DSH 0.3.0-rc.4 及以上。

**桌面版**：在 DSH 插件页安装 `@kirkchinese/dsh-citeciter`。

**Web 版**：在命令行中输入：

```sh
dsh plugin --profile web add @kirkchinese/dsh-citeciter
```

彻底卸载 Citer：请在 DSH 插件页移除，并删除 `$DSH_HOME/citeciter/v1/` 文件夹，以清除 Topic、学习档案和文库等全部数据。

## 典型使用场景

### 解释

新建一个 Topic 并提问，例如：「ε-δ 到底在说什么？画给我看。」也可以打开 PDF 课本，选中文字提问。

问题发出去以后，DeepSeek 先备课，然后一边讲一边写板书。任意时刻点击「就此刻提问」，即可就当前板书提出问题并寻求解答。语音讲解默认关闭，点播放栏的扬声器即可开启。语音按字数另外计费，详情请参见 [DeepSeek API 价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing#speech-pricing)。

### 核对

选中要核对的文字，点「问 Citer」，问出你的问题，例如：「你说请求丢了，哪条日志能证明？」和普通 DSH 对话一样，Topic 会调查、计算、使用工具，得出结论并回报。权限沿用主对话。

弄清楚以后，点「回传主对话」。结论作为引用放进主对话的输入框。

### 理解代码

助手改了文件的那一轮回答下面，DSH 会列出文件 DIFF，清单下有「讲讲这次改动」。点下去会新开一个 Topic。模型说讲哪个文件的哪几行，Citer 从这一轮的改动里把代码取出来，显示在黑板或编辑器里。

讲解里有两个入口。「为什么这么改」跳回主对话里说这件事的原话，只在能核对原话时出现。「会影响到」列出可能也要跟着改的调用位置，模型逐个标「要确认」或「不用改」。

![黑板圈出修自动保存那次改动里的三行代码，旁边写着「版本相等才写回」](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.1/assets/docs/change-board.zh.webp)

### 读文献

Citer 的文库支持导入 PDF，也可以在文件预览里点「用 Citer 阅读」。选中一句话或框出一块区域，点「问 Citer」。回答会自动创建页码链接，点击可以回到原文。

「看重点」功能会把方法、结论和限制标在原页上，卡片排在旁边。「对照代码」把公式和实现它的代码行并排放。点按钮时，两者都先告诉你范围和模型，你点「开始」才运行。在 Topic 里直接说「把前三页的重点标出来」也行。

![左侧导航打开的 Citer 页面：左边是论文原页和重点卡片，右边的对话讲同一页，句末带着页码链接](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.1/assets/docs/page.zh.webp)

<sub>图中论文：Kross 等（2013），[*Facebook Use Predicts Declines in Subjective Well-Being in Young Adults*](https://doi.org/10.1371/journal.pone.0069841)，PLOS ONE，CC BY。</sub>

### 更多

- 模型会把你的背景和哪里还没弄懂记进一份学习档案，所有 Topic 共用。你可以自行修改、删除，或关闭。
- 连上 Obsidian 笔记库后，模型先查你的笔记再回答。一次黑板讲解和其中的问答可以存成笔记。
- 黑板可以在浏览器里打开，拖到第二块屏幕上查看。
- 教师模式（默认关闭）在本地标出主对话里「命令先失败后成功」这类值得回头看的时刻，不调用模型。点击「复盘」可以查看。

更多详情，见[使用指南](https://github.com/kirkchinese/CiteCiter/blob/v1.0.1/docs/guide.zh.md)。

## 花费

模型在你动手时才运行：发送消息、点「上黑板讲」（一点就发送）、点「讲讲这次改动」、点「看重点」或「对照代码」面板里的「开始」，或者用你在设置里改成直接发送的选区动作（默认只放进输入框）。你在 Topic 里设的目标和定时任务，按你定的时间运行。

费用按你的模型服务计，和普通对话一样，重复的部分大多命中模型服务的缓存。我们测过的几次：

- 用 DeepSeek Flash 上一节课，提问、几页黑板、考一道题：大多在 10 万到 35 万 token 之间，输入的九成左右命中缓存。按 DeepSeek [2027 年 1 月的 API 价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing)，空闲时段一节课约一毛二，高峰时段约两毛四。
- 用 DeepSeek-V4.1-Flash 讲一次 4 个文件、增 49 行删 1 行的改动：约 25 万 token，九成命中缓存，36 秒后讲解的材料就齐了。
- 用 DeepSeek-V4-Pro 给一篇论文的 4 页标重点：约 18.6 万 token，用时 3 分 18 秒。运行时阅读器会显示已用的 token，旁边有「停止」。

语音旁白另按字数计费。建议追问（回答末尾给两三个可以接着问的问题）会多用一些 token。两者都默认关闭。存进 Obsidian 和教师模式的标记不调用模型。

## 数据和权限

模型服务会收到你的问题、引用，以及模型为回答读到的对话、文件和工具结果。新 Topic 的第一条消息还带着主对话的工作目录、分支和最近改过的文件。你的学习背景和相关的档案条目会随问题发过去。连了 Obsidian 时，还有库路径和读到的笔记。

默认每次发送还会附上仓库里变动文件的清单，只有文件名和增删行数，不带代码。这个功能叫「代码库感知」。仓库里有敏感内容时，请在第一次发送前[把它关掉](https://github.com/kirkchinese/CiteCiter/blob/v1.0.1/docs/guide.zh.md#控制代码库感知范围)。

关于 Topic 的权限，详见[数据与权限](https://github.com/kirkchinese/CiteCiter/blob/v1.0.1/docs/guide.zh.md#了解数据与权限)。

Citer 的数据存储于 `$DSH_HOME/citeciter/v1/`。Citer 不会主动更改你的主对话，但在 Topic 打开期间，输入 `@` 时可能看到该 Topic。

## 已知限制

- 扫描页没有文字层，要框选区域提问，并用能看图的模型。
- PDF 的文字层有时会把负号、小数点认错，重要数字请对照原页。
- DSH 重启后，「讲讲这次改动」要从对话记录里重建改动，助手用命令行改的文件不在里面。
- Citer 核对过的引文和位置都能对上原页，但模型的解释会错。抽查里，Flash 标的重点约每十条有一条不够准，比如把相关说成因果。具体数据与模型能力有关。

## 交流

<table>
<tr>
<td width="236"><img src="https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.1/assets/docs/qq-group.png" alt="QQ 群 DSH-Citeciter 交流群的二维码" width="220" /></td>
<td>QQ 群：DSH-Citeciter 交流群<br />群号：1108040435<br /><br />在手机上看这一页时扫不了自己的屏幕，在 QQ 里搜群号就能找到。</td>
</tr>
</table>

问题和建议也可以发到 [GitHub Issues](https://github.com/kirkchinese/CiteCiter/issues)。请写明 DSH 和 Citer 的版本、你做了哪几步、期望看到什么、实际看到什么。截图前请遮住密钥和私人对话。

同作者的其他 DSH 插件：

- [自整理上下文](https://github.com/kirkchinese/dsh-self-curation)：上下文快满时，让模型自己决定留什么。
- [Harness Forge](https://github.com/kirkchinese/harness-forge)：把 Claude Code、Codex、OpenCode 等工具的插件、技能和设置搬进 DSH。
- [Recollect](https://github.com/kirkchinese/DSH-Recollect)：兼容 Claude Code 的记忆系统，支持 `CLAUDE.md`、`AGENTS.md` 分层指令和 `MEMORY.md` 持久记忆。
- [能力目录](https://github.com/kirkchinese/dsh-capability-catalog)：按需加载工具和技能的定义，减少每次请求的 token。

开发说明见 [CONTRIBUTING.md](https://github.com/kirkchinese/CiteCiter/blob/v1.0.1/CONTRIBUTING.md)。代码用 MIT 许可。
