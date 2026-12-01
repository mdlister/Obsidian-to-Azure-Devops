# Using the plugin

Open the command palette with **Ctrl+P** (**Cmd+P** on a Mac) and type "ADO" to see the commands.

## Add an image
Paste or drop it into a note. The plugin saves it in your attachments folder, named after the note (`My-page-1.png`), and adds a link such as `![](./attachments/My-page-1.png)`.

## Fix the images in one note
Run **Convert image links in current note**. Nothing is renamed, and one Ctrl+Z undoes it.

| Before | After |
|---|---|
| `![[shot.png]]` | `![](./attachments/shot.png)` |
| `![[shot.png\|300]]` | `![\|300](./attachments/shot.png)` |
| `![[guide.pdf]]` | `[guide.pdf](./attachments/guide.pdf)` |
| `![](/.attachments/shot.png)` (from the Azure DevOps editor), with `shot.png` in `attachments` | `![](./attachments/shot.png)` |

## Get a page ready for Azure DevOps
1. **Commit to Git.** Renames cannot be undone with Ctrl+Z.
2. Run **Prepare page for ADO** for the open note, or **Prepare vault for ADO** for every note.
3. Check the changes. They are listed by page, most changes first; select a page to see them. Then select **Prepare**, or **Cancel** to change nothing.
4. If it says "Not ready for ADO yet", fix the links it lists, following the advice under each, and run it again.
5. Commit and push, including the `attachments` folder.

Prepare does this:

| What | Example |
|---|---|
| Renames pages, folders and linked images that have spaces | `My page.md` becomes `My-page.md`. Azure DevOps shows it as "My page" |
| Creates a page for a folder that has none | `Guides.md` next to `Guides/`, with links to its pages |
| Converts image links | As in the table above |
| Converts page links | `[[My page]]` becomes `[My page](./My-page.md)` |
| Writes heading links the way Azure DevOps does | `[[My page#Set up]]` links to `./My-page.md#set-up` |
| Repairs links that only work in Obsidian | Wrong folder, wrong letter case, missing `.md` |
| Turns callouts into quotes | `> [!note] Title` becomes `> **📝 Note: Title**` |
| Lists links it cannot fix | Nothing found, a link to a folder, a path above the vault |

Code blocks, properties, web links, `[[_TOC_]]` and `[[_TOSP_]]` are left alone.

## Callouts
Azure DevOps cannot show Obsidian's callouts, so Prepare turns them into quotes with an icon and a title. To get the callout boxes back, run **Convert callouts back to Obsidian in current note** or **in vault**. Run Prepare again before you next update your wiki.

| Obsidian | Azure DevOps |
|---|---|
| `> [!important] Check backups` | `> **❗ Important: Check backups**` |
| `> [!tip]` | `> **💡 Tip**` |

To do one note without the rest of Prepare, run **Convert callouts to ADO in current note**. A callout that was folded comes back open. To keep Prepare from touching callouts, turn off **Convert callouts when preparing** in the settings.

## Good to know
- **Heading links:** in Obsidian, a link to a heading with more than one word, or with punctuation, may open the note at the top. It goes to the heading in Azure DevOps.
- **Headings with a work item number** (`#123`) cannot be linked to in Azure DevOps.
- **Embedded notes** (`![[Some note]]`) are not converted. Azure DevOps shows them as plain text.
- **Image sizes** (`|300`) work in Obsidian. Azure DevOps shows the image at full size.

Stuck? See [Troubleshooting](Troubleshooting.md).
