# CiteCiter

[English](README.md) · [使用指南](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.0/docs/guide.zh.md) · [更新记录](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.0/CHANGELOG.md)

Citer 是 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）的插件。假设助手修好了一个测试，你想知道它为什么会失败：

1. 选中助手的解释，点「问 Citer」。
2. 在右侧的 Topic 里追问，不打断主对话。
3. 请助手在黑板上画出出错的步骤。
4. 需要核对资料时，在阅读器里选中原文提问。
5. 把有用的结论放回主对话的草稿。

![选中关于自动保存的解释，浮出「问 Citer」按钮](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.0/assets/docs/select.zh.webp)

## 安装

需要 DSH 0.3.0 和可用的模型。支持范围从 0.3.0-rc.4 开始，不含 0.3.1 的预发布版。

在 DSH 插件页安装 `@kirkchinese/dsh-citeciter@next`，或为 Web 配置运行：

```sh
dsh plugin --profile web add @kirkchinese/dsh-citeciter@next
```

按 DSH 提示重启并刷新页面。

## 从哪里打开

点会话标题栏的 **Citer** 查看这个会话的 Topic。想问一整条回答，点回答下方的「在 Citer 中讲解」。文件预览里有「用 Citer 阅读」。[指南](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.0/docs/guide.zh.md) 还列出了快捷键。

## 在 Topic 里追问

默认接着最近使用的未归档 Topic 提问。要换个问题，展开「问 Citer」旁的菜单，选「在新 Topic 中提问」。新 Topic 默认只读。

**默认只填草稿。** 你手动发送，或选择设为「发送」的动作，才会询问模型。「回传主对话」也只插入引用。

![在右侧 Topic 里追问如何用两个 Promise 复现请求乱序](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.0/assets/docs/topic.zh.webp)

## 听黑板讲解

试着问：「用黑板画出这两个请求，标出谁先写入。」旁白和板书按节拍播放。你可以暂停、回看，或点「就此刻提问」。语音旁白默认关闭，开启后按字数计费。

![黑板用两条时间线演示旧请求如何覆盖新草稿](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.0/assets/docs/board.zh.webp)

## 用阅读器核对原文

从 Citer 的「文库」导入 PDF、Markdown 或纯文本。选中文字或框选 PDF 区域后，「引用」只提供选段；「问 Citer」还允许读取所选页或段落。点回答下的引用按钮可返回原文。

![在 PDF 中选中关于振子的句子，查看引用和提问的范围](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.0/assets/docs/reader.zh.webp)

## 用教师模式复盘

在「设置 → Citer → 教师模式」中开启。保持 Citer 标签页打开，它会在本地标出命令先失败后成功等变化。点「复盘」先看证据，再决定是否提问。标记本身不调用模型。

## 转换旧数据

在 Citer 首页点「开始转换」，把旧版 Topic、黑板和文档复制到新目录。原文件不变。中途停止后可以继续。

## 数据与隐私

Citer 把 Topic 日志、引用和文库存放在 DSH 宿主的 `$DSH_HOME/citeciter/v1/`。Topic 不出现在普通会话列表里，但加载期间宿主仍能看到它，例如输入 `@` 时。

发送前请查看[数据与权限说明](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.0/docs/guide.zh.md#了解数据与权限)。

## 使用限制

扫描页没有文字层时请用框选。看图需要支持图像输入的模型。黑板自查只检查版面与时间，不验证推导是否正确。

## 反馈

请在 [GitHub Issues](https://github.com/kirkchinese/CiteCiter/issues) 提供 DSH 和 Citer 版本、复现步骤及预期结果。截图前请遮住密钥和私人对话。
