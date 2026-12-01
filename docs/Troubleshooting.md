# Troubleshooting

| Problem | What to check |
|---|---|
| An image shows in Obsidian but not in Azure DevOps | Run **Prepare page for ADO**. Then check the image was pushed, and that `attachments` is not in `.gitignore` |
| An image shows in Azure DevOps but not in Obsidian | It may be in `.attachments`. Obsidian hides folders that start with a dot, so move it to `attachments` |
| Azure DevOps says the page "does not conform to Wiki standards" | The page or a folder above it has a space in its name. Run **Prepare page for ADO** |
| A folder is in the Azure DevOps page tree but is blank | It has no page of the same name. Run **Prepare vault for ADO** |
| Prepare says ready, but a link fails in Azure DevOps | The letter case in Git may differ from your disk, which Windows hides. Compare with `git ls-files`, then rename in two steps: `git mv overview.md tmp.md`, then `git mv tmp.md Overview.md` |
| A command is not in the palette | Click into a note first. Page commands need an open note |
| Paste gives `![[Pasted image...]]` | Check the plugin is enabled and **Handle paste and drop** is on |
| You get two images or links, or a rename prompt, on each paste | Another paste plugin is also running. Disable it, or turn off **Handle paste and drop** |
| A conversion went wrong | Press Ctrl+Z straight away, or use `git restore <file>` |
| Prepare went wrong | Use `git status` to see the changes, and Git to go back to your last commit |

Still stuck? [Open an issue](https://github.com/mdlister/Obsidian-to-Azure-Devops/issues). Please leave out anything private from your wiki.
