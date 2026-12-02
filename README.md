# ADO Wiki Converter

An [Obsidian](https://obsidian.md) plugin for people who write Azure DevOps (ADO) wikis in Obsidian. It makes your notes work in both.

Obsidian writes images as `![[image.png]]` and links as `[[Note]]`. Azure DevOps wikis cannot show or follow either. This plugin turns them into standard Markdown with a path relative to the note, which works in both.

## What it does
- **Paste or drop an image:** saves it in your attachments folder with a tidy name and adds a link that works in both tools.
- **Convert image links in current note:** fixes the image links in an older note.
- **Prepare page for ADO** and **Prepare vault for ADO:** rename pages, folders and images so Azure DevOps can load them, convert and repair image and page links, and turn callouts into quotes. You see what will change, page by page, first. Links that still would not work are listed for you to fix.
- **Convert callouts back to Obsidian:** gives you your callout boxes back.

It only changes files in your vault. It makes no network calls, and collects nothing. See [What the plugin can see and change](#what-the-plugin-can-see-and-change).

## Who it is for
Your wiki needs to be a **code wiki** (published from a Git repo) that you clone and open as an Obsidian vault.

## Get started
1. [Install the plugin and set up your vault](docs/Install.md)
2. [Use it day to day](docs/Using-the-plugin.md)
3. [Change the settings](docs/Settings.md)
4. [Fix a problem](docs/Troubleshooting.md)

> **Commit to Git before you run Prepare.** It renames files, and renames cannot be undone with Ctrl+Z.

## What the plugin can see and change
- **It lists every file in your vault.** Prepare needs every path to check that links will work in Azure DevOps, to find pages that link to a page it renames, and to avoid two files ending up with the same name. Prepare vault and Convert callouts back in vault also work on every note.
- **It reads** your notes, and two Obsidian files that say whether Paste Image Rename is installed and how it is set up.
- **It changes** only what you ask it to: images you paste or drop, the note you convert, and, after you confirm, the pages, folders and images Prepare lists.
- **Nothing leaves your computer.** No network calls, no tracking, no accounts.

## Help
Found a bug or have an idea? [Open an issue](https://github.com/mdlister/Obsidian-to-Azure-Devops/issues). To help with the code, see [Contributing](CONTRIBUTING.md).

## Licence
[MIT](LICENSE)
