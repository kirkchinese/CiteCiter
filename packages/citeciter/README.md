<div align="center">

<img src="https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.1/assets/hero/citeciter-hero.webp" alt="CiteCiter: select a sentence and let DeepSeek explain it" width="100%" />

# CiteCiter

<h3>Let DeepSeek teach you. Point at whatever you don't get.</h3>

[![npm](https://img.shields.io/npm/v/%40kirkchinese%2Fdsh-citeciter?label=npm&color=2f6feb)](https://www.npmjs.com/package/@kirkchinese/dsh-citeciter) [![DSH](https://img.shields.io/badge/DSH-0.3%20%7C%200.4-0b2a5b)](#install) [![License: MIT](https://img.shields.io/badge/license-MIT-3fb950)](https://github.com/kirkchinese/CiteCiter/blob/v1.0.1/LICENSE)

[中文](README.zh.md) · **English** · [User guide](https://github.com/kirkchinese/CiteCiter/blob/v1.0.1/docs/guide.en.md) · [Changelog](https://github.com/kirkchinese/CiteCiter/blob/v1.0.1/CHANGELOG.md) · [QQ group](#community)

</div>

CiteCiter (Citer for short) is a plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH). Select any text in DSH and choose **Teach me**: DeepSeek prepares a lesson and explains it on the blackboard, writing while it talks. The text can be an answer, code the assistant just changed, or a passage from a paper or a textbook.

Citer comes with a complete interface of its own, made to keep studying convenient.

![Selecting the ε-δ definition of a limit in the main conversation and choosing Teach me. The Blackboard opens by itself, writes the definition, draws a graph with an ε band and a δ window, asks a multiple-choice question and explains the right answer](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.1/assets/docs/demo.en.gif)

<sub>DeepSeek Flash taught this lesson. Its 83 seconds of preparation and 102 seconds of teaching are cut to a few seconds here.</sub>

## Install

Requires DSH 0.3.0-rc.4 or later.

**Desktop:** install `@kirkchinese/dsh-citeciter` from the DSH Plugins page.

**Web:** run this command:

```sh
dsh plugin --profile web add @kirkchinese/dsh-citeciter
```

To uninstall Citer completely, remove it on the DSH Plugins page and delete the folder `$DSH_HOME/citeciter/v1/`. This clears all its data, including Topics, the learning profile and the Library.

## Typical uses

### Explain

Open a new Topic and ask, for example: “What is ε-δ really about? Draw it for me.” You can also open a PDF textbook, select a passage and ask from there.

After you send the question, DeepSeek prepares the lesson, then explains while it writes on the board. Choose **Ask about this moment** at any point to ask about what is on the board. Voice is off by default; turn it on with the speaker in the playback bar. It is billed per character on top, see [DeepSeek API pricing](https://api-docs.deepseek.com/quick_start/pricing#speech-pricing).

### Check

Select the text you want to check, choose **Ask Citer** and ask your question, for example: “You said a request got lost. Which log entry shows that?” Like any DSH conversation, the Topic investigates, calculates, uses tools and reports its conclusion. It has the same permission as the main conversation.

Once it is clear, choose **Send to main conversation**. The conclusion goes into the main composer as a quote.

### Understand code

Below a reply that edited files, DSH lists the file diffs, and under that list is **Explain these changes**. It opens a new Topic. The model names the file and lines to explain, and Citer takes the code from that turn's change and shows it on the Blackboard or in the Editor.

The lecture has two links. **Why this change?** jumps to the words in the main conversation that explain it, and appears only when Citer can verify them. **Affected code** lists callers that may need to change too, each marked **Check** or **No change needed** by the model.

![The Blackboard strikes out the old autosave check and points at the new line that only the newest save passes](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.1/assets/docs/change-board.en.webp)

### Read papers

Citer's **Library** imports PDFs, and a file preview offers **Read with Citer**. Select a sentence or draw a box around an area and choose **Ask Citer**. Answers link their page numbers automatically; click one to go back to the source.

**Key points** marks methods, results and limits on the original pages, with cards beside them. **Compare code** puts formulas next to the lines that implement them. From their buttons, both show the range and the model first and run only when you choose **Start**. You can also just say in the Topic, “Mark the key points of the first three pages.”

![The page that Citer in the left navigation opens: a paper with cards for its key points on the left, and a conversation about the same page with page links on the right](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.1/assets/docs/page.en.webp)

<sub>Paper shown: Kross et al. (2013), [*Facebook Use Predicts Declines in Subjective Well-Being in Young Adults*](https://doi.org/10.1371/journal.pone.0069841), PLOS ONE, CC BY.</sub>

### More

- The model records your background and what is still unclear to you in one learning profile that all Topics share. You can edit it, delete entries or turn it off.
- With an Obsidian vault connected, the model looks in your notes before it answers. A Blackboard lecture with its questions and answers can be saved as a note.
- The Blackboard can open in a browser that you drag to a second screen.
- Teacher mode (off by default) marks moments in the main conversation worth a second look, such as a command that failed and then worked. It does this on your computer, without a model. Choose **Review** to see them.

For details, see the [user guide](https://github.com/kirkchinese/CiteCiter/blob/v1.0.1/docs/guide.en.md).

## Cost

The model runs when you act: sending a message, choosing **Teach me** (one click sends), choosing **Explain these changes**, choosing **Start** in the panel of **Key points** or **Compare code**, or using a selection action you set to send directly (by default it only fills the composer). Goals and scheduled tasks you set in a Topic run when you scheduled them.

Your model provider bills it like any conversation, and repeated parts mostly hit the provider's cache. Some runs we measured:

- A lesson with DeepSeek Flash, from your question through a few boards to a test question: mostly 100,000 to 350,000 tokens, about 90 % of the input from the cache. At DeepSeek's [API prices of January 2027](https://api-docs.deepseek.com/quick_start/pricing), a lesson costs about 2 US cents off-peak and 4 cents at peak hours.
- A lecture on a change of 4 files, 49 lines added and 1 deleted, with DeepSeek-V4.1-Flash: about 250,000 tokens, 90 % from the cache, with the material ready after 36 seconds.
- Key points on 4 pages of a paper with DeepSeek-V4-Pro: about 186,000 tokens in 3 minutes 18 seconds. While it runs, the Reader shows the tokens used next to **Stop**.

Voice narration is billed per character on top. Suggested follow-ups (two or three questions at the end of an answer) use a few more tokens. Both are off by default. Saving to Obsidian and the marks of Teacher mode call no model.

## Data and permissions

The model provider receives your questions, your quotes, and the conversation, files and tool results the model reads to answer. The first message of a new Topic also carries the working folders, branch and last changed files of the main conversation. Your learning background and matching profile entries go along with your questions. With Obsidian connected, it also gets the vault path and the notes read.

By default each message also carries the list of changed files in your repository: names and line counts, no code. This is called codebase change reports. If the repository holds sensitive material, [turn it off](https://github.com/kirkchinese/CiteCiter/blob/v1.0.1/docs/guide.en.md#control-codebase-change-reports) before you send the first message.

For the permissions of a Topic, see [data and permissions](https://github.com/kirkchinese/CiteCiter/blob/v1.0.1/docs/guide.en.md#understand-data-and-permissions).

Citer keeps its data under `$DSH_HOME/citeciter/v1/`. It does not change your main conversation on its own. While a Topic is open, it may show up when you type `@`.

## Known limits

- Scanned pages have no text layer: draw a box to ask, and use a model that accepts images.
- A PDF's text layer sometimes gets minus signs or decimal points wrong, so check important numbers against the page.
- After a DSH restart, **Explain these changes** rebuilds the change from the conversation log, which misses files the assistant changed with shell commands.
- The quotes and places Citer checked matched the page, but the model's explanations can be wrong. In a sample, about one in ten key points by Flash was imprecise, for example mistaking correlation for causation. The figure depends on the model.

## Community

<table>
<tr>
<td width="236"><img src="https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.1/assets/docs/qq-group.png" alt="QR code of the QQ group DSH-Citeciter 交流群" width="220" /></td>
<td>QQ group: DSH-Citeciter 交流群<br />Group number: 1108040435<br /><br />On a phone you can't scan your own screen; search for the number in QQ instead.</td>
</tr>
</table>

Questions and ideas are also welcome on [GitHub Issues](https://github.com/kirkchinese/CiteCiter/issues), in English or Chinese. Please give your DSH and Citer versions, the steps you took, what you expected and what you saw. Hide keys and private conversations in screenshots.

Other DSH plugins by the same author:

- [Self-curation](https://github.com/kirkchinese/dsh-self-curation) lets the model decide what stays when the context fills up.
- [Harness Forge](https://github.com/kirkchinese/harness-forge) brings plugins, skills and settings from Claude Code, Codex, OpenCode and other tools into DSH.
- [Recollect](https://github.com/kirkchinese/DSH-Recollect) is a memory system compatible with Claude Code: layered `CLAUDE.md` and `AGENTS.md` instructions, and lasting memory in `MEMORY.md`.
- [Capability Catalog](https://github.com/kirkchinese/dsh-capability-catalog) loads the definitions of tools and skills on demand, which saves tokens in every request.

Developer notes are in [CONTRIBUTING.md](https://github.com/kirkchinese/CiteCiter/blob/v1.0.1/CONTRIBUTING.md). The code is under the MIT license.
