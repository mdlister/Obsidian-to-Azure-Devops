# Install

You need Obsidian 1.4.0 or later.

## 1. Install the plugin
1. Open the [latest release](https://github.com/mdlister/Obsidian-to-Azure-Devops/releases/latest) and download `main.js`, `manifest.json` and `styles.css`.
2. In your vault, create the folder `.obsidian/plugins/ado-wiki-converter`.
3. Put the three files in it.
4. Restart Obsidian.
5. Go to **Settings > Community plugins**, turn on community plugins if asked, and enable **ADO Wiki Converter**.

`.obsidian` is a hidden folder. If you cannot see it, turn on hidden files in your file manager.

**To update:** download the three files from the new release, replace the old ones and restart Obsidian.

## 2. Set up your wiki vault (once)
1. Clone the Git repo that holds your Azure DevOps code wiki.
2. In Obsidian, choose **Open folder as vault** and pick the cloned folder. If the wiki is in a sub-folder, you can open either the repo or the sub-folder.
3. In **Settings > Files and links**, set:

| Setting | Value |
|---|---|
| Use `[[Wikilinks]]` | Off |
| New link format | Relative path to file |
| Default location for new attachments | In the folder specified below: `attachments` |
| Automatically update internal links | On |

4. Check that `attachments` is **not** in `.gitignore`, or your images will never reach Azure DevOps.
5. Add `.obsidian/workspace*` to `.gitignore`, so changes to your window layout are not committed.

## 3. Using Paste Image Rename?
Disable it in this vault, or turn off its **Handle all attachments** option. Otherwise it asks to rename every image this plugin saves.

Next: [use the plugin](Using-the-plugin.md).
