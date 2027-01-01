<div align="center">

<img src="https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/hero/citeciter-hero.webp" alt="CiteCiter" width="100%" />

# CiteCiter

<h3>Let DeepSeek teach you. Point at whatever you don't get.</h3>

[![npm](https://img.shields.io/npm/v/%40kirkchinese%2Fdsh-citeciter?label=npm&color=2f6feb)](https://www.npmjs.com/package/@kirkchinese/dsh-citeciter) [![DSH](https://img.shields.io/badge/DSH-0.3%20%7C%200.4-0b2a5b)](#install) [![License: MIT](https://img.shields.io/badge/license-MIT-3fb950)](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/LICENSE)

[中文](README.zh.md) · **English** · [User guide](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.en.md) · [Changelog](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/CHANGELOG.md) · [QQ group](#community)

</div>

CiteCiter (called Citer in the interface) is a learning plugin for [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness). Select a passage in a conversation, in code or in a paper, and DeepSeek explains it on a blackboard, writing while it talks, and ends with a question for you.

![Selecting the ε-δ definition of a limit in the main conversation and choosing Teach me. The Blackboard opens by itself, writes the definition, draws a graph with an ε band and a δ window, asks a multiple-choice question and explains the right answer](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/demo.en.gif)

<sub>A lesson by DeepSeek Flash, cut and sped up.</sub>

## Features

- **Blackboard lessons:** select a passage and start with one click. Formulas, graphs, geometry and code are drawn while they are explained. Pause, go back, fill the screen or turn on narration.
- **Practice questions:** each lesson ends with a multiple-choice question and an explanation of the answer.
- **Separate follow-ups:** every question gets its own Topic in the right sidebar and leaves the main conversation alone. A Topic can look things up in the main conversation, read files and run commands, and send its conclusion back.
- **Code change walkthroughs:** what the AI just changed, why, and what it may affect, piece by piece. Code and line numbers come straight from the recorded change.
- **Papers and textbooks:** import a PDF, select text or frame a figure and ask. Page numbers in answers lead back to the source. **Key points** marks methods, results and limits; **Compare code** shows a formula next to its implementation.
- **Learning profile:** your background and what is still unclear, shared by all Topics. Edit it, delete entries or switch it off.
- **Obsidian:** searches your vault before answering and saves lessons as notes.
- **Second screen:** opens the blackboard in a browser window for another display.
- **Teacher mode:** marks moments in the main conversation worth reviewing, such as a command that failed and then worked.

**Code change walkthrough**

![The Blackboard strikes out the old autosave check and points at the new line that only the newest save passes](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/change-board.en.webp)

**Reading a paper**

![The page that Citer in the left navigation opens: a paper with cards for its key points on the left, and a conversation about the same page with page links on the right](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/page.en.webp)

<sub>Paper shown: Kross et al. (2013), [*Facebook Use Predicts Declines in Subjective Well-Being in Young Adults*](https://doi.org/10.1371/journal.pone.0069841), PLOS ONE, CC BY.</sub>

## Install

Requirements: DSH 0.3.0-rc.4 or later, below 0.5, with a working model.

### Desktop

Install `@kirkchinese/dsh-citeciter` from the DSH Plugins page.

### Web

```sh
dsh plugin --profile web add @kirkchinese/dsh-citeciter
```

Restart DSH when it asks you to.

## Usage

1. Select a passage in a conversation.
2. Choose **Teach me**. DeepSeek prepares for one to three minutes, then the blackboard opens and the lesson starts.
3. Pause at any time and choose **Ask about this moment** to ask about the current step.
4. Answer the question on the board.

Other ways in:

| Where | What for |
| --- | --- |
| Selection → **Ask Citer** | Ask your own question about the quoted passage |
| Right sidebar → **Citer** → **New Topic** | Ask directly and learn a concept from the start |
| Below a reply → **Explain these changes** | Walk through the code changes of that turn |
| File preview → **Read with Citer** | Open a PDF and ask while you read |
| Left navigation → **Citer** | The large page with the library, the blackboard and all Topics |

## Documentation

- [User guide](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.en.md): all features and settings
- [Cost](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.en.md#cost): about 2 US cents for a lesson with DeepSeek Flash, with measurements for each action
- [Data and permissions](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/guide.en.md#understand-data-and-permissions): what the model receives, local data and permissions
- [Architecture](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/docs/architecture.md): code structure and design
- [Changelog](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/CHANGELOG.md)

## Community

<table>
<tr>
<td width="236"><img src="https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0/assets/docs/qq-group.png" alt="QR code of the QQ group DSH-Citeciter 交流群" width="220" /></td>
<td>QQ group: DSH-Citeciter 交流群<br />Group number: 1108040435</td>
</tr>
</table>

Questions and ideas are also welcome on [GitHub Issues](https://github.com/kirkchinese/CiteCiter/issues), in English or Chinese. Please include your DSH and Citer versions and the steps to reproduce.

## Contributing

See [CONTRIBUTING.md](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/CONTRIBUTING.md) for the development setup, the code layout and the release steps.

## Related projects

- [Self-curation](https://github.com/kirkchinese/dsh-self-curation) lets the model decide what stays when the context fills up.

## License

[MIT](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0/LICENSE)
