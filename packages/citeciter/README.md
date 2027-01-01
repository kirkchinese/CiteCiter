<div align="center">

<img src="https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/hero/citeciter-hero.webp" alt="CiteCiter: select a sentence and let DeepSeek explain it" width="100%" />

# CiteCiter

<h3>Let DeepSeek teach you. Point at whatever you don't get.</h3>

[![npm](https://img.shields.io/npm/v/%40kirkchinese%2Fdsh-citeciter?label=npm&color=2f6feb)](https://www.npmjs.com/package/@kirkchinese/dsh-citeciter) [![DSH](https://img.shields.io/badge/DSH-0.3%20%7C%200.4-0b2a5b)](#install) [![License: MIT](https://img.shields.io/badge/license-MIT-3fb950)](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/LICENSE)

[中文](README.zh.md) · **English** · [User guide](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.en.md) · [Changelog](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/CHANGELOG.md) · [QQ group](#community)

</div>

CiteCiter (called Citer in the interface) is a plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH). Select the sentence you didn't understand and choose **Teach me**: DeepSeek explains it on the blackboard, writing while it talks, and then asks you a question to see whether you got it. You can interrupt at any moment. The sentence can come from an answer, from code the assistant just changed, from a paper or from a textbook. If you have a question of your own, choose **Ask Citer** instead.

The lesson happens in a conversation of its own in the right sidebar, which Citer calls a Topic, so it never disturbs the main conversation. The Topic knows where your quote came from; in a code lecture, Citer takes the lines from the change itself; when you read a paper, each page number in an answer takes you back to the source.

![Selecting the ε-δ definition of a limit in the main conversation and choosing Teach me. The Blackboard opens by itself, writes the definition, draws a graph with an ε band and a δ window, asks a multiple-choice question and explains the right answer](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/demo.en.gif)

<sub>DeepSeek Flash taught this lesson. Its 83 seconds of preparation and 102 seconds of teaching are cut to a few seconds here.</sub>

## Install

You need DSH 0.3.0-rc.4 or later, before 0.5, and a working model. Use the newest DSH if you can: Citer is maintained for that version only.

**Desktop:** install `@kirkchinese/dsh-citeciter` from the DSH Plugins page.

**Web:** this command installs Citer into the Web profile only; Desktop does not see it.

```sh
dsh plugin --profile web add @kirkchinese/dsh-citeciter
```

For the first day after a release, this still installs the version before it. To get the new one at once, add `@` and its version number to the name.

Restart when DSH asks you to (on Web, also refresh the page). Citer then has two entrances: **Citer** in the left navigation opens the large page, and **Citer** in a conversation's right sidebar opens Topics beside it.

While the main conversation is still empty, choose a model in its composer first, then open **Right sidebar → Citer → New Topic** and ask. The first time, Citer asks how it should explain: **Engineering** gives the conclusion first, **Learning** starts from the beginning, and skipping picks **Balanced**.

If you upgrade from an earlier Citer, the Topic list offers to convert its data. Conversion copies; the originals stay as they are.

To stop using it, remove it on the DSH Plugins page. Citer's data stays in `$DSH_HOME/citeciter/v1/` until you delete that folder.

## When to use it

### There is something you never quite got

Open a new Topic and ask, for example: “What is ε-δ really about? Draw it for me, then test me.” If you have the textbook as a PDF, open it with Citer, select the passage and ask from there.

After you send the question, DeepSeek prepares the lesson, usually for one to three minutes, longer for a hard one. Then it explains while the Blackboard writes. Pause when you lose track, or drag back to see it again. **Ask about this moment** puts the current step into the composer for you to add your question. The test question appears on the board itself: pick an answer and it tells you why.

**Class mode** fills the screen. To hear the lesson, click the speaker in the playback bar; voice is billed per character on top.

### You don't quite believe an explanation

Select the sentence and choose **Ask Citer**. The right sidebar opens the Topic you used last (or a new one), with your sentence already in the composer as a quote that remembers its place in the main conversation. Add your question, such as “You said a request got lost. Which log entry shows that?”

A Topic stays out of the session list; otherwise it is an ordinary DSH conversation. It has the same tools, skills and project instructions as the main conversation, so it can read files and run commands, with the same permission.

To see how it happens, select the sentence and choose **Teach me**; no typing needed.

Once it is clear, choose **Send to main conversation**. The conclusion goes into the main composer as a quote, and you decide whether to send it.

### The assistant changed code and you lost track

Below a reply that edited files, DSH lists the changed files, and under that list is **Explain these changes**. It opens a new Topic. The model names the file and lines to explain, and Citer takes the code from that turn's change and shows it on the Blackboard or in the Editor.

The lecture has two links. **Why this change?** jumps to the words in the main conversation that explain it, and appears only when Citer can verify them. **Affected code** lists callers that may need to change too, each marked **Check** or **No change needed** by the model. Citer checks the line numbers and the quoted words; the explanation and the judgement are still the model's.

With fewer than 12 files and fewer than 800 lines added and deleted, the lecture starts at once, which sends code to the model and uses tokens. To check the scope and the model first, choose **Select files** next to it.

![The Blackboard strikes out the old autosave check and points at the new line that only the newest save passes](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/change-board.en.webp)

### You need to read a paper

Import a PDF into Citer's **Library** (in the Topic list, or on the large page), or choose **Read with Citer** in a file preview. Select a sentence or draw a box around an area and choose **Ask Citer**. Page numbers in the answer are links back to that place in the paper.

**Key points** marks methods, results and limits on the original pages, with cards beside them. **Compare code** puts formulas next to the lines that implement them. From their buttons, both show the range and the model first and run only when you choose **Start**. You can also just say in the Topic, “Mark the key points of the first three pages.”

![The page that Citer in the left navigation opens: a paper with cards for its key points on the left, and a conversation about the same page with page links on the right](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/page.en.webp)

<sub>Paper shown: Kross et al. (2013), [*Facebook Use Predicts Declines in Subjective Well-Being in Young Adults*](https://doi.org/10.1371/journal.pone.0069841), PLOS ONE, CC BY.</sub>

### And also

- The model records your background and what is still unclear to you in one learning profile that all Topics share. You can edit it, delete entries or stop the model from updating it.
- With an Obsidian vault connected, the model looks in your notes before it answers. A Blackboard lecture with its questions and answers can be saved as a note, without a model call.
- When DSH runs on your own computer, the Blackboard can open in a browser that you drag to a second screen.
- Teacher mode (off by default) marks moments in the main conversation worth a second look, such as a command that failed and then worked. It does this on your computer, without a model. After **Review** you decide whether to ask about them.

The [user guide](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.en.md) explains each of them.

## Cost

The model runs when you act: sending a message, choosing **Teach me** (one click sends), choosing **Explain these changes**, choosing **Start** in the panel of **Key points** or **Compare code**, or using a selection action you set to send directly (by default it only fills the composer). Goals and scheduled tasks you set in a Topic run when you scheduled them.

Your model provider bills it like any conversation, and repeated parts mostly hit the provider's cache. Some runs we measured:

- A lesson with DeepSeek Flash, from your question through a few boards to a test question: mostly 150,000 to 500,000 tokens, about 90 % of the input from the cache. At DeepSeek's [API prices of January 2027](https://api-docs.deepseek.com/quick_start/pricing), a lesson costs about 2 US cents off-peak and 4 cents at peak hours.
- A lecture on a change of 4 files, 49 lines added and 1 deleted, with DeepSeek-V4.1-Flash: about 250,000 tokens, 90 % from the cache, with the material ready after 36 seconds.
- Key points on 4 pages of a paper with DeepSeek-V4-Pro: about 186,000 tokens in 3 minutes 18 seconds. While it runs, the Reader shows the tokens used next to **Stop**.

Voice narration is billed per character on top. Suggested follow-ups (two or three questions at the end of an answer) use a few more tokens. Both are off by default. Saving to Obsidian and the marks of Teacher mode call no model.

## Data and permissions

The model provider receives your questions, your quotes, and the conversation, files and tool results the model reads to answer. The first message of a new Topic also carries the working folders, branch and last changed files of the main conversation. Your learning background and matching profile entries go along with your questions. With Obsidian connected, it also gets the vault path and the notes read.

By default each message also carries the list of changed files in your repository: names and line counts, no code. This is called codebase change reports. If the repository holds sensitive material, [turn it off](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.en.md#control-codebase-change-reports) before you send the first message.

Even a read-only Topic can read as much as the main conversation, because DSH's read-only mode only stops changes. See [data and permissions](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.en.md#understand-data-and-permissions).

Citer keeps its data under `$DSH_HOME/citeciter/v1/` on the machine that runs DSH, which is the remote machine for a remote DSH. Citer never writes into your main conversation. While a Topic is open, it may show up when you type `@`.

## Known limits

- Scanned pages have no text layer: draw a box to ask, and use a model that accepts images.
- A PDF's text layer sometimes gets minus signs or decimal points wrong, so check important numbers against the page.
- After a DSH restart, **Explain these changes** rebuilds the change from the conversation log, which misses files the assistant changed with shell commands.
- The quotes and places Citer checked matched the page, but the model's explanations can be wrong. In a sample, about one in ten key points by Flash was imprecise, for example mistaking correlation for causation.

## Community

<table>
<tr>
<td width="236"><img src="https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/qq-group.png" alt="QR code of the QQ group DSH-Citeciter 交流群" width="220" /></td>
<td>QQ group: DSH-Citeciter 交流群<br />Group number: 1108040435<br /><br />On a phone you can't scan your own screen; search for the number in QQ instead.</td>
</tr>
</table>

Questions and ideas are also welcome on [GitHub Issues](https://github.com/kirkchinese/CiteCiter/issues), in English or Chinese. Please give your DSH and Citer versions, the steps you took, what you expected and what you saw. Hide keys and private conversations in screenshots.

By the same author: [Self-curation](https://github.com/kirkchinese/dsh-self-curation) lets the model decide what stays when the context fills up.

Developer notes are in [CONTRIBUTING.md](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/CONTRIBUTING.md). The code is under the MIT license.
