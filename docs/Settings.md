# Settings

Open them at **Settings > ADO Wiki Converter**, near the bottom of the sidebar, or type a setting's name in Obsidian's settings search. The defaults suit most wikis.

| Setting | Default | What it does |
|---|---|---|
| Attachments folder | `attachments` | Where images are saved. Use a path from the top of the vault, such as `docs/attachments`. Do not start it with a dot: Obsidian hides those folders |
| Handle paste and drop | On | Saves pasted or dropped images and adds a link |
| File name pattern | `{note}-{n}` | Name for new images. `{note}` is the note's name, `{n}` a number that goes up if the name is taken |
| Encode spaces as %20 | On | Writes spaces in links as `%20`. Azure DevOps needs this |
| Repair paths on existing Markdown links | On | Also fixes links that are already Markdown. Prepare uses it for page links too |
| Convert callouts when preparing | On | Prepare turns callouts into quotes with an icon. A command turns them back |
| Image size style | Obsidian | How an image size is written. Obsidian's form shows the size in Obsidian only |

If Paste Image Rename would also act on the images this plugin saves, a warning shows here with a button to turn off **Handle paste and drop**.
