# CiteCiter

[中文](README.zh.md) · [User guide](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.0/docs/guide.en.md) · [Changelog](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.0/CHANGELOG.md)

Citer is a [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH) plugin. Say the assistant fixed a test and you want to know why it failed:

1. Select the explanation and choose **Ask Citer**.
2. Ask follow-ups in a sidebar Topic without interrupting the main conversation.
3. Ask for a Blackboard walkthrough of the steps that went wrong.
4. Check a reference by selecting a passage in the Reader.
5. Put the conclusion back in your main draft.

![Ask Citer appears beside the selected explanation of an autosave race](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.0/assets/docs/select.en.webp)

## Install

Use DSH 0.3.0 with a working model. Support starts at 0.3.0-rc.4 and excludes 0.3.1 prereleases.

Install `@kirkchinese/dsh-citeciter@next` from the DSH Plugins page, or run this for the Web profile:

```sh
dsh plugin --profile web add @kirkchinese/dsh-citeciter@next
```

Restart and refresh the page when DSH prompts you.

## Open Citer

Choose **Citer** in the conversation header to see its Topics. For a whole reply, choose **Explain in Citer** below it. File previews offer **Read with Citer**. The [guide](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.0/docs/guide.en.md) also lists keyboard shortcuts.

## Ask in a Topic

Questions go to the most recently used unarchived Topic by default. For a separate question, open the menu beside **Ask Citer** and choose **Ask in new Topic**. New Topics start read-only.

**Actions prepare drafts by default.** The model runs when you submit a message or choose an action set to **Send**. **Send to main conversation** only inserts a quote.

![A sidebar Topic explains how to reproduce out-of-order requests with two promises](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.0/assets/docs/topic.en.webp)

## Follow a Blackboard lecture

Try “Draw both requests on the Blackboard and show which one wrote first.” Narration and drawing play together, one beat at a time. Pause, rewind or choose **Ask about this moment**. Voice narration is off by default and billed per character when enabled.

![Two Blackboard timelines show how the older request overwrites the newer draft](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.0/assets/docs/board.en.webp)

## Check a source in the Reader

Import a PDF, Markdown document or text file from Citer's **Library**. Select text or a PDF area. **Quote** shares just the selection; **Ask Citer** also grants access to the selected pages or blocks. Citation buttons below a reply take you back to the source.

![The Reader shows the scope of Ask and Quote for a selected sentence about an oscillator](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.0/assets/docs/reader.en.webp)

## Review with Teacher mode

Enable **Settings → Citer → Teacher mode** and keep a Citer tab open. Local rules flag events such as a command failing and then succeeding. Choose **Review** to see the evidence before asking a question. Marking events never calls a model.

## Convert earlier data

Choose **Start conversion** on the Citer home tab to copy earlier Topics, boards and documents into the new folder. Originals stay intact. You can stop and resume.

## Data and privacy

Citer stores Topic logs, citations and the Library under `$DSH_HOME/citeciter/v1/` on the DSH host. Topics stay out of the usual session list. The host can still see loaded Topics, for example in `@` suggestions.

Check [data and permissions](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.0/docs/guide.en.md#understand-data-and-permissions) before sending.

## Limits

Use area selection on scans without a text layer. Images require a model that accepts them. Blackboard self-checks cover layout and timing, not the accuracy of a derivation.

## Feedback

Report the DSH and Citer versions, steps to reproduce and expected result on [GitHub Issues](https://github.com/kirkchinese/CiteCiter/issues). Hide credentials and private conversations in screenshots.
