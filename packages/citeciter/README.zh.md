<div align="center">

<img src="https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/hero/citeciter-hero.webp" alt="CiteCiter" width="100%" />

# CiteCiter

<h3>让 DeepSeek 给你上网课，哪里不会点哪里</h3>

[![npm](https://img.shields.io/npm/v/%40kirkchinese%2Fdsh-citeciter?label=npm&color=2f6feb)](https://www.npmjs.com/package/@kirkchinese/dsh-citeciter) [![DSH](https://img.shields.io/badge/DSH-0.3%20%7C%200.4-0b2a5b)](#安装) [![License: MIT](https://img.shields.io/badge/license-MIT-3fb950)](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/LICENSE)

**中文** · [English](README.md) · [使用指南](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.zh.md) · [更新记录](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/CHANGELOG.md) · [QQ 群](#交流)

</div>

CiteCiter（界面里叫 Citer）是 [DeepSeek Harness（DSH）](https://github.com/deepseek-ai/deepseek-harness)的学习插件。选中对话、代码或论文里的一段内容，DeepSeek 会在黑板上边写边讲，讲完出一道题。

![在主对话里选中极限的 ε-δ 定义，点「上黑板讲」。黑板自动打开，写出定义，画出曲线、黄色的 ε 误差带和蓝色的 δ 窗口，最后出一道选择题，选对以后给出讲解](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/demo.zh.gif)

<sub>DeepSeek Flash 讲的一节课，动图经过剪辑和加速。</sub>

## 功能

- **黑板讲课**：选中一段内容，点一下就开讲。公式、函数图像、几何图和代码边讲边画，支持暂停、回看、全屏和语音旁白。
- **随堂练习**：讲完出一道选择题，作答后显示解析。
- **独立追问**：每个问题在右侧栏有单独的 Topic，不影响主对话。Topic 能查阅主对话、读取文件、运行命令，结论可以传回主对话。
- **代码改动讲解**：逐段讲解 AI 刚做的改动，包括改了什么、为什么改、可能影响哪里。代码和行号直接取自改动记录。
- **论文和课本阅读**：导入 PDF，选中文字或框选图表提问，回答里的页码可以跳回原文。「看重点」标出方法、结论和限制，「对照代码」并排显示公式和对应的实现。
- **学习档案**：记录你的基础和还没掌握的内容，供所有 Topic 参考，可以编辑、删除或关闭。
- **Obsidian 笔记**：回答前检索你的笔记库，讲过的课可以保存为笔记。
- **第二屏**：在浏览器里单独打开黑板，放到另一块屏幕上。
- **教师模式**：标出主对话里值得复盘的时刻，例如命令先失败后成功。

**代码改动讲解**

![黑板圈出修自动保存那次改动里的三行代码，旁边写着「版本相等才写回」](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/change-board.zh.webp)

**论文阅读**

![左侧导航打开的 Citer 页面：左边是论文原页和重点卡片，右边的对话讲同一页，句末带着页码链接](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/page.zh.webp)

<sub>图中论文：Kross 等（2013），[*Facebook Use Predicts Declines in Subjective Well-Being in Young Adults*](https://doi.org/10.1371/journal.pone.0069841)，PLOS ONE，CC BY。</sub>

## 安装

环境要求：DSH 0.3.0-rc.4 及以上、0.5 以下，并已配置可用的模型。

### 桌面版

在 DSH 插件页安装 `@kirkchinese/dsh-citeciter`。

### Web 版

```sh
dsh plugin --profile web add @kirkchinese/dsh-citeciter
```

安装后按提示重启 DSH。

## 使用

1. 在对话里选中一段内容。
2. 点「上黑板讲」。DeepSeek 备课一到三分钟后开讲，黑板自动打开。
3. 随时可以暂停，点「就此刻提问」追问当前这一步。
4. 讲完后在黑板上答题。

其他入口：

| 入口 | 用途 |
| --- | --- |
| 选中内容 →「问 Citer」 | 带着引用提出自己的问题 |
| 右侧栏 →「Citer」→「新 Topic」 | 直接提问，从头学一个概念 |
| 回答下方 →「讲讲这次改动」 | 讲解这一轮的代码改动 |
| 文件预览 →「用 Citer 阅读」 | 打开 PDF，边读边问 |
| 左侧导航 →「Citer」 | 大界面，查看文库、黑板和全部 Topic |

## 文档

- [使用指南](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.zh.md)：全部功能和设置
- [费用](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.zh.md#费用)：用 DeepSeek Flash 上一节课约 0.12 元，附各项操作的实测用量
- [数据与权限](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.zh.md#了解数据与权限)：发送给模型的内容、本地数据和权限
- [架构](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/architecture.md)：代码结构和设计
- [更新记录](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/CHANGELOG.md)

## 交流

<table>
<tr>
<td width="236"><img src="https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/qq-group.png" alt="QQ 群 DSH-Citeciter 交流群的二维码" width="220" /></td>
<td>QQ 群：DSH-Citeciter 交流群<br />群号：1108040435</td>
</tr>
</table>

问题和建议也可以提交到 [GitHub Issues](https://github.com/kirkchinese/CiteCiter/issues)，请附上 DSH 和 Citer 的版本以及复现步骤。

## 参与开发

开发环境、代码结构和发布步骤见 [CONTRIBUTING.md](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/CONTRIBUTING.md)。

## 相关项目

- [自整理上下文](https://github.com/kirkchinese/dsh-self-curation)：上下文快满时，让模型自己决定留什么。

## 许可证

[MIT](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/LICENSE)
