# Contributing

[中文](CONTRIBUTING.zh-CN.md)

Thank you for looking at this. You don't have to write code to help: an idea, a question or a page that looks wrong is just as useful.

## Ideas and problems

- [Suggest an idea](https://github.com/sherman-yang/github-html-preview/issues/new?template=idea.yml). Tell when you last needed it. That helps more than a finished solution.
- [Report a problem](https://github.com/sherman-yang/github-html-preview/issues/new?template=problem.yml), if you can with a public page that shows it.
- Ask or talk about anything else in the [discussions](https://github.com/sherman-yang/github-html-preview/discussions).

You can write in any language. Never include anything from a private repository, also not in screenshots. If a page can send data out, please [report it privately](https://github.com/sherman-yang/github-html-preview/security/advisories/new), so it can be fixed before others learn about it.

## Your first change

1. Pick a [good first issue](https://github.com/sherman-yang/github-html-preview/labels/good%20first%20issue), or something that annoys you. For a larger change, open an issue first, so that nobody works for nothing.
2. Fork the repository and load the `extension` folder in `chrome://extensions` with **Load unpacked**. There is no build step.
3. Change the code, click the refresh button of the extension, and reload the GitHub page to try it.
4. Run the tests. They need Node.js 22 or later:

   ```bash
   npm ci
   npx playwright install chromium
   npm test
   ```

5. Open a pull request and say what changes for the user. Unfinished is fine, just say so.

The [README](README.md#development) lists the other commands, and [DESIGN.md](DESIGN.md) explains how a preview is made and sealed off.

## What makes a change easy to accept

- It does one thing.
- A fix has a test that fails without it.
- It sends no data anywhere and needs no new permission. If it does need one, explain why.
- A change to `bridge.js` or `lib/` says how the seal stays closed.
- The README matches the new behavior. Leave the Chinese texts to me if you don't write Chinese.
