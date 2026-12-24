# CiteCiter

[English](README.md) · [使用指南](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.3/docs/guide.zh.md) · [更新记录](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.3/CHANGELOG.md)

Citer 是 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）的插件。比如，自动保存把新草稿换成了旧的。你想弄清楚为什么：

1. 选中助手的解释，点「问 Citer」。
2. 在右侧的 Topic 里追问，不打断主对话。
3. 请助手在黑板上画出两次请求的时间线。
4. 需要核对资料时，在阅读器里选中原文提问。
5. 把有用的结论放回主对话的草稿。

![选中关于自动保存的解释，浮出「问 Citer」按钮](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.3/assets/docs/select.zh.webp)

## 安装

需要 DSH 0.3.0 和可用的模型。支持范围从 0.3.0-rc.4 开始，不含 0.3.1 的预发布版。

**桌面版**：在 DSH 插件页安装 `@kirkchinese/dsh-citeciter@next`。

**Web 版**：下面的命令只安装到 Web 配置，不会安装到桌面版。

```sh
dsh plugin --profile web add @kirkchinese/dsh-citeciter@next
```

按 DSH 提示重启并刷新页面。**第一次用，先在主输入框选模型，再打开右侧栏 → Citer → 新 Topic。** 可以直接输入问题，不用先在主对话里发消息。

## 从哪里打开

已有对话时，点会话标题栏的 **Citer** 查看它的 Topic。想问一整条回答，点回答下方的「在 Citer 中讲解」。文件预览里有「用 Citer 阅读」。[指南](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.3/docs/guide.zh.md) 还列出了快捷键。

## 在 Topic 里追问

在同一个 Citer 标签页里新建和切换 Topic。点标题就能搜索标题和引用。想并排对照，打开 Topic 菜单，选「在新标签页中打开」。

新 Topic 默认只读。点「解释最近一轮回答」等提示只会填入草稿。普通提问由你发送，也可选择设为「发送」的动作。「回传主对话」只插入带 Topic 标题和时间的引用。

想让模型在回答后给出下一步问题，可开启[建议追问](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.3/docs/guide.zh.md#使用建议追问)。默认关闭。

![在右侧 Topic 里追问如何用两个 Promise 复现请求乱序](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.3/assets/docs/topic.zh.webp)

## 选择讲解方式

初次使用时选「工程」先看结论，选「学习」从头学，也可以跳过。以后在「设置 → Citer → 讲解」里修改。在「我的档案」里可以修改各个 Topic 共用的学习笔记。

可以[连接 Obsidian 笔记库](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.3/docs/guide.zh.md#连接-obsidian-笔记库)。模型只读不写，库路径和读到的摘录会发送给模型服务。另行开启「存进 Obsidian」后，一键保存讲解和板书，不消耗 token。

## 听黑板讲解

试着问：「用黑板画出这两个请求，标出谁先写入。」拉高黑板窗口，点提纲跳到某一步。遇到题卡，回答后立即继续，不答也会在倒计时结束后继续。

点扬声器可开启语音旁白，按字数计费。关掉黑板后，点 Topic 标题旁的黑板按钮即可重新打开。DSH 在本机运行时，还可以[把黑板放到第二块屏幕](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.3/docs/guide.zh.md#在第二块屏幕上看黑板)。

![黑板用两条时间线演示旧请求如何覆盖新草稿](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.3/assets/docs/board.zh.webp)

## 讲讲改动

助手改过文件后，点文件清单下的「讲讲这次改动」。小改动会直接开讲，想先核对模型和范围请点「选择文件」。所选代码片段和本轮对话摘录会发给新 Topic 的模型，受保护文件不附正文。

在黑板或编辑器里看真实代码，点「为什么这么改」回到主对话原句。再看「会影响到」，检查哪些调用方也要改。

![黑板圈出自动保存改动后的三行代码，旁边写着「版本相等才写回」](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.3/assets/docs/change-board.zh.webp)

## 用阅读器核对原文

从 Citer 的「文库」导入 PDF、Markdown 或纯文本。选中文字或框选 PDF 区域后，「引用」只提供选段；「问 Citer」还允许读取所选页或段落。点回答下的引用按钮可返回原文。

![在 PDF 中选中关于振子的句子，查看引用和提问的范围](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.3/assets/docs/reader.zh.webp)

打开 PDF，点「看重点」，在原页旁逐条看方法、结论和限制。想知道公式对应哪几行实现，点「对照代码」。两者都先显示范围、模型和预计 token，等你点开始才运行。

![论文原页上标出三句话，右侧卡片解释其中一条结果](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.3/assets/docs/paper-marks.zh.webp)

图中论文：Kross 等（2013），[*Facebook Use Predicts Declines in Subjective Well-Being in Young Adults*](https://doi.org/10.1371/journal.pone.0069841)，PLOS ONE，CC BY。

## 用教师模式复盘

在「设置 → Citer → 更多 → 教师模式」中开启。保持 Citer 标签页打开，它会在本地标出命令先失败后成功等变化。点「复盘」先看证据，再决定是否提问。标记本身不调用模型。

## 转换旧数据

有旧数据时，在 Topic 列表点「开始转换」，复制旧版 Topic、黑板和文档。原文件不变。转换结束后不再提示。未转换的项目可在「设置 → Citer → 更多 → 旧版 Citer 数据」里查看原因并重试。

## 数据与隐私

Citer 把 Topic 日志、引用、学习档案和文库存放在 DSH 宿主的 `$DSH_HOME/citeciter/v1/`。Topic 不出现在普通会话列表里，但加载期间宿主仍能看到它，例如输入 `@` 时。

默认会把变动文件清单发给模型服务。仓库含有敏感内容时，建议先[关闭代码库感知](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.3/docs/guide.zh.md#控制代码库感知范围)。

发送前请查看[数据与权限说明](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.3/docs/guide.zh.md#了解数据与权限)。

## 使用限制

扫描页没有文字层时请用框选，模型需支持看图。PDF 里的数字和正负号请对照原页。重启后从对话记录还原的改动不含命令行做的修改。Citer 核对代码行和引文，模型的解释仍可能出错。

## 反馈

请在 [GitHub Issues](https://github.com/kirkchinese/CiteCiter/issues) 提供 DSH 和 Citer 版本、复现步骤及预期结果。截图前请遮住密钥和私人对话。
