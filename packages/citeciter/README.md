<div align="center">

<img src="https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/hero/citeciter-hero.webp" alt="CiteCiter: select a sentence and let DeepSeek explain it" width="100%" />

# CiteCiter

<h3>Let DeepSeek teach you. Point at whatever you don't get.</h3>

[![npm](https://img.shields.io/npm/v/%40kirkchinese%2Fdsh-citeciter?label=npm&color=2f6feb)](https://www.npmjs.com/package/@kirkchinese/dsh-citeciter) [![DSH](https://img.shields.io/badge/DSH-0.3%20%7C%200.4-0b2a5b)](#install) [![License: MIT](https://img.shields.io/badge/license-MIT-3fb950)](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/LICENSE)

[中文](README.zh.md) · **English** · [User guide](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.en.md) · [Changelog](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/CHANGELOG.md) · [QQ group](#community)

</div>

CiteCiter (called Citer in the interface) is a plugin for [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness).

An answer, code the AI just changed, a paper, a textbook: select the part you don't understand and choose **Teach me**. DeepSeek explains it on the blackboard, writing while it talks, and then asks you a question. If you have a question of your own, choose **Ask Citer**.

The lesson happens on its own in the right sidebar and never disturbs your main conversation.

![Selecting the ε-δ definition of a limit in the main conversation and choosing Teach me. The Blackboard opens by itself, writes the definition, draws a graph with an ε band and a δ window, asks a multiple-choice question and explains the right answer](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/demo.en.gif)

<sub>DeepSeek Flash taught this lesson. Its 83 seconds of preparation and 102 seconds of teaching are cut to a few seconds here.</sub>

## Install

**Desktop:** install `@kirkchinese/dsh-citeciter` from the DSH Plugins page.

**Web:**

```sh
dsh plugin --profile web add @kirkchinese/dsh-citeciter
```

Restart when DSH asks you to. **Citer** then appears in the left navigation and in the right sidebar of a conversation.

You need DSH 0.3.0-rc.4 or later, before 0.5; the newest is best. Coming from 0.9, your old data is copied over and the originals stay as they are.

<sub>For the first day after a release, this still installs the version before it. To get the new one at once, add its number: `@kirkchinese/dsh-citeciter@1.0.0`.</sub>

## What it does

### Understand a concept

Open a new Topic and ask: “What is ε-δ really about? Draw it for me, then test me.”

DeepSeek prepares the lesson, usually for one to three minutes, and then draws while it explains. Pause when you lose track, drag back to see it again, or interrupt with a question. **Class mode** fills the screen, and it can read the lesson aloud.

### Question something the AI said

Select the sentence, choose **Ask Citer** and add your doubt: “You said a request got lost. Which log entry shows that?”

It knows where the sentence was said and goes through files and runs commands to find out. Once it is clear, choose **Send to main conversation** and carry on with the answer.

### Follow the code the AI changed

Below a reply that changed code you will find **Explain these changes**. It goes through the change piece by piece: what changed, why, and what else it may affect.

Citer takes the code and the line numbers from the change itself, not from the model's memory.

![The Blackboard strikes out the old autosave check and points at the new line that only the newest save passes](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/change-board.en.webp)

### Read papers and textbooks

Import a PDF, then select a sentence or draw a box around a figure and ask. Each page number in the answer takes you back to that place.

**Key points** marks methods, results and limits on the original pages. **Compare code** puts a formula next to the code that implements it.

![The page that Citer in the left navigation opens: a paper with cards for its key points on the left, and a conversation about the same page with page links on the right](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/page.en.webp)

<sub>Paper shown: Kross et al. (2013), [*Facebook Use Predicts Declines in Subjective Well-Being in Young Adults*](https://doi.org/10.1371/journal.pone.0069841), PLOS ONE, CC BY.</sub>

### And also

- **It remembers what you know.** Your background and what is still unclear go into one learning profile. You can edit it, delete entries or switch it off.
- **Obsidian.** It looks in your notes before it answers, and a lecture can be saved as a note.
- **A second screen.** The Blackboard opens in a browser that you can drag to another screen.
- **Teacher mode.** It points out moments in the main conversation worth a second look. Off by default.

The [user guide](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.en.md) explains each of them.

## What it costs

The plugin is free. You pay for the model, and only after you click or send something.

A lesson with DeepSeek Flash costs about 2 to 4 US cents: 150,000 to 500,000 tokens at the [API prices of January 2027](https://api-docs.deepseek.com/quick_start/pricing), twice as much at peak hours. Reading aloud is billed per character on top.

A few lessons cost several times more, because DeepSeek sometimes searches your files for how the blackboard works. The next version fixes that.

More measurements are in the [user guide](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.en.md#what-it-costs).

## Before you use it

- **It can be wrong.** Citer checks quotes, page numbers and line numbers; the explanation is the model's. Check what matters against the original.
- **What the model gets.** Your question, your quotes, and the conversations and files it reads to answer. Each message also carries a list of the changed files in your repository, names and line counts only. If the repository holds sensitive material, [switch that off](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.en.md#control-codebase-change-reports) first.
- **A read-only Topic can still read files;** it only can't change them. See [data and permissions](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.en.md#understand-data-and-permissions).
- **Scanned PDFs have no text:** draw a box to ask, and use a model that accepts images.
- **Citer never changes your main conversation.** Its data is on the machine that runs DSH, in `$DSH_HOME/citeciter/v1/`. Removing the plugin does not delete it.

## Community

<table>
<tr>
<td width="236"><img src="https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/qq-group.png" alt="QR code of the QQ group DSH-Citeciter 交流群" width="220" /></td>
<td>QQ group: DSH-Citeciter 交流群<br />Group number: 1108040435<br /><br />On a phone, search for the number in QQ.</td>
</tr>
</table>

Questions and ideas are also welcome on [GitHub Issues](https://github.com/kirkchinese/CiteCiter/issues), in English or Chinese. Please give your DSH and Citer versions, what you did and what you saw. Hide keys and private conversations in screenshots.

To work on the code, see [CONTRIBUTING.md](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/CONTRIBUTING.md). The code is under the [MIT license](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/LICENSE).
