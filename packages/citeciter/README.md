# CiteCiter

[中文](README.zh.md) · [User guide](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.1/docs/guide.en.md) · [Changelog](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.1/CHANGELOG.md)

Citer is a [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH) plugin. Say autosave replaced your latest draft with an older one. To find out why:

1. Select the explanation and choose **Ask Citer**.
2. Ask follow-ups in a sidebar Topic without interrupting the main conversation.
3. Ask for a Blackboard timeline of the two save requests.
4. Check a reference by selecting a passage in the Reader.
5. Put the conclusion back in your main draft.

![Ask Citer appears beside the selected explanation of an autosave race](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.1/assets/docs/select.en.webp)

## Install

Use DSH 0.3.0 with a working model. Support starts at 0.3.0-rc.4 and excludes 0.3.1 prereleases.

Install `@kirkchinese/dsh-citeciter@next` from the DSH Plugins page, or run this for the Web profile:

```sh
dsh plugin --profile web add @kirkchinese/dsh-citeciter@next
```

Restart and refresh the page when DSH prompts you.

## Open Citer

Choose **Citer** in the conversation header to see its Topics. For a whole reply, choose **Explain in Citer** below it. File previews offer **Read with Citer**. The [guide](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.1/docs/guide.en.md) also lists keyboard shortcuts.

## Ask in a Topic

Create and switch Topics in one Citer tab. Click the title to search titles and quotes. To compare two Topics side by side, choose **Open in new tab** from the Topic menu.

New Topics start read-only. Starters such as **Explain the latest answer** only fill the draft. The model runs when you submit a message or use an action set to **Send**. **Send to main conversation** inserts a quote with its Topic title and time.

![A sidebar Topic explains how to reproduce out-of-order requests with two promises](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.1/assets/docs/topic.en.webp)

## Choose a teaching style

On first use, choose **Engineering** for the conclusion first or **Learning** for a walkthrough from scratch. You can also skip. Open **My profile** in the Topic menu to edit your background and the subject notes shared across Topics.

You can [connect an Obsidian vault](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.1/docs/guide.en.md#connect-an-obsidian-vault). Access is read-only. Your model provider receives the vault path and any excerpts the model reads.

## Follow a Blackboard lecture

Try “Draw both requests on the Blackboard and show which one wrote first.” Make the window taller and select a step in the outline. Question cards advance when you answer or the countdown ends.

Use the speaker button for narration, billed per character. Reopen a closed board from the Topic header. See [playback and question settings](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.1/docs/guide.en.md#follow-a-blackboard-lecture-and-ask-about-a-step).

![Two Blackboard timelines show how the older request overwrites the newer draft](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.1/assets/docs/board.en.webp)

## Check a source in the Reader

Import a PDF, Markdown document or text file from Citer's **Library**. Select text or a PDF area. **Quote** shares just the selection; **Ask Citer** also grants access to the selected pages or blocks. Citation buttons below a reply take you back to the source.

![The Reader shows the scope of Ask and Quote for a selected sentence about an oscillator](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.1/assets/docs/reader.en.webp)

## Review with Teacher mode

Enable **Settings → Citer → Teacher mode** and keep a Citer tab open. Local rules flag events such as a command failing and then succeeding. Choose **Review** to see the evidence before asking a question. Marking events never calls a model.

## Convert earlier data

Choose **Start conversion** in the Topic list to copy earlier Topics, boards and documents. Originals stay intact. The prompt disappears after conversion. Check **Settings → Citer → Earlier Citer data** for unresolved items, reasons and a retry option.

## Data and privacy

Citer stores Topic logs, citations, your profile and the Library under `$DSH_HOME/citeciter/v1/` on the DSH host. Topics stay out of the usual session list. The host can still see loaded Topics, for example in `@` suggestions.

Check [data and permissions](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.1/docs/guide.en.md#understand-data-and-permissions) before sending.

## Limits

Use area selection on scans without a text layer. Images require a model that accepts them. Blackboard self-checks cover layout and timing, not the accuracy of a derivation.

## Feedback

Report the DSH and Citer versions, steps to reproduce and expected result on [GitHub Issues](https://github.com/kirkchinese/CiteCiter/issues). Hide credentials and private conversations in screenshots.
