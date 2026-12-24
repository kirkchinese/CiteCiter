# CiteCiter

[中文](README.zh.md) · [User guide](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.3/docs/guide.en.md) · [Changelog](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.3/CHANGELOG.md)

Citer is a [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH) plugin. Say autosave replaced your latest draft with an older one. To find out why:

1. Select the explanation and choose **Ask Citer**.
2. Ask follow-ups in a sidebar Topic without interrupting the main conversation.
3. Ask for a Blackboard timeline of the two save requests.
4. Check a reference by selecting a passage in the Reader.
5. Put the conclusion back in your main draft.

![Ask Citer appears beside the selected explanation of an autosave race](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.3/assets/docs/select.en.webp)

## Install

Use DSH 0.3.0 with a working model. Support starts at 0.3.0-rc.4 and excludes 0.3.1 prereleases.

**Desktop:** Install `@kirkchinese/dsh-citeciter@next` from the DSH Plugins page.

**Web:** This command installs Citer in the Web profile only, not in Desktop.

```sh
dsh plugin --profile web add @kirkchinese/dsh-citeciter@next
```

Restart and refresh the page when DSH prompts you. **First time? Choose a model in the main composer, then open the right sidebar → Citer → New Topic.** You can ask there without sending a message in the main conversation first.

## Open Citer

In an existing conversation, choose **Citer** in the header to see its Topics. For a whole reply, choose **Explain in Citer** below it. File previews offer **Read with Citer**. The [guide](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.3/docs/guide.en.md) also lists keyboard shortcuts.

## Ask in a Topic

Create and switch Topics in one Citer tab. Click the title to search titles and quotes. To compare two Topics side by side, choose **Open in new tab** from the Topic menu.

New Topics start read-only. Starters such as **Explain the latest answer** only fill a draft. Send your question yourself or use an action set to **Send**. **Send to main conversation** inserts a quote with its Topic title and time.

Turn on [suggested follow-ups](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.3/docs/guide.en.md#use-suggested-follow-ups) for ideas about what to ask next. They're off by default.

![A sidebar Topic explains how to reproduce out-of-order requests with two promises](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.3/assets/docs/topic.en.webp)

## Choose a teaching style

Choose **Engineering** for the conclusion first or **Learning** to start from scratch. You can skip this choice or change it under **Settings → Citer → Teaching**. Edit learning notes shared across Topics in **My profile**.

[Connect an Obsidian vault](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.3/docs/guide.en.md#connect-an-obsidian-vault) for read-only lookup. The provider receives the path and excerpts read. Enable **Save to Obsidian** separately to save lectures and board images without tokens.

## Follow a Blackboard lecture

Try “Draw both requests on the Blackboard and show which one wrote first.” Make the window taller and select a step in the outline. Question cards advance when you answer or the countdown ends.

Use the speaker button for narration, billed per character. Reopen a closed board from the Topic header. With DSH on this computer, you can [watch on a second screen](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.3/docs/guide.en.md#watch-the-blackboard-on-a-second-screen).

![Two Blackboard timelines show how the older request overwrites the newer draft](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.3/assets/docs/board.en.webp)

## Explain a code change

Choose **Explain these changes** below the edited files. Small changes start immediately, so choose **Select files** first to check the model and scope. The new Topic's model receives selected changes and conversation excerpts, not protected file contents.

Follow real code on the board or in the Editor. **Why this change?** links to the original message, and **Affected code** shows callers to check.

![The Blackboard strikes out the old autosave check and points at the new line that only the newest save passes](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.3/assets/docs/change-board.en.webp)

## Check a source in the Reader

Import a PDF, Markdown document or text file from Citer's **Library**. Select text or a PDF area. **Quote** shares just the selection; **Ask Citer** also grants access to the selected pages or blocks. Citation buttons below a reply take you back to the source.

![The Reader shows the scope of Ask and Quote for a selected sentence about an oscillator](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.3/assets/docs/reader.en.webp)

In a PDF, choose **Key points** to see methods, results and limits beside the page. **Compare code** connects formulas to implementation lines. Both show the scope, model and estimated tokens before you start.

![Marked sentences on the original page of a paper, with a card explaining one of the results](https://raw.githubusercontent.com/kirkchinese/CiteCiter/v1.0.0-alpha.3/assets/docs/paper-marks.en.webp)

Paper shown: Kross et al. (2013), [*Facebook Use Predicts Declines in Subjective Well-Being in Young Adults*](https://doi.org/10.1371/journal.pone.0069841), PLOS ONE, CC BY.

## Review with Teacher mode

Enable **Settings → Citer → More → Teacher mode** and keep a Citer tab open. Local rules flag events such as a command failing and then succeeding. Choose **Review** to see the evidence before asking a question. Marking events never calls a model.

## Convert earlier data

If you have earlier data, choose **Start conversion** in the Topic list to copy Topics, boards and documents. Originals stay intact. The prompt disappears after conversion. Check **Settings → Citer → More → Earlier Citer data** for unresolved items, reasons and a retry option.

## Data and privacy

Citer stores Topic logs, citations, your profile and the Library under `$DSH_HOME/citeciter/v1/` on the DSH host. Topics stay out of the usual session list. The host can still see loaded Topics, for example in `@` suggestions.

By default, the model provider receives a list of changed files. For sensitive repositories, [turn off codebase change reports](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.3/docs/guide.en.md#control-codebase-change-reports) first.

Review [data and permissions](https://github.com/kirkchinese/CiteCiter/blob/v1.0.0-alpha.3/docs/guide.en.md#understand-data-and-permissions) before sending.

## Limits

For scans, select an area and use a model that accepts images. Check PDF numbers and signs against the page. Changes rebuilt from chat after a restart omit shell edits. Citer checks code lines and quotes, but the model's explanations can be wrong.

## Feedback

Report the DSH and Citer versions, steps to reproduce and expected result on [GitHub Issues](https://github.com/kirkchinese/CiteCiter/issues). Hide credentials and private conversations in screenshots.
