# Contributing

Thank you for helping. Bug reports and ideas are the most useful things you can send.

## Report a bug
[Open an issue](https://github.com/mdlister/Obsidian-to-Azure-Devops/issues) and include:
- your Obsidian version and the plugin's version (**Settings > Community plugins**)
- what you did, what you expected and what happened
- a small example note, with the links as they were before and after, if links are involved
- any error from the developer console (**Ctrl+Shift+I** > Console)

Leave out anything private from your wiki: a made-up example that shows the same problem is ideal.

## Suggest a feature
Open an issue that says what you are trying to do in your wiki, and what gets in the way. That helps more than a finished design.

## Change the code
This repository is a copy. The plugin is developed in a private Azure DevOps repository and copied here for each release, so a pull request here would be overwritten. Instead:
1. Open an issue first, so we can agree the change.
2. Attach your change to the issue, as a pull request or a patch. It is then made in the main repository, and credited to you.

To build and test it yourself:
```
npm ci
npm test
npm run lint
npm run build
```
Copy `main.js`, `manifest.json` and `styles.css` into a test vault's `.obsidian/plugins/ado-wiki-converter` folder to try it. Use a test vault, or commit your wiki to Git first: Prepare renames files.

Code in `src/core/` must not import from `obsidian`, and needs tests. The plugin makes no network calls and must stay that way.

## Security
To report a security problem, open an issue that says you have one, without the details, and you will be contacted.

## Licence
By contributing, you agree your contribution is released under the [MIT licence](LICENSE).
