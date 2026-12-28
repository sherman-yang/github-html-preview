# Repo HTML – Preview for GitHub

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/hgmmapgghedapbjolooafgdklkmjdabd)](https://chromewebstore.google.com/detail/hgmmapgghedapbjolooafgdklkmjdabd)

[中文](README.zh-CN.md)

A Chrome extension that shows HTML files on GitHub as finished pages. Page scripts run without network access, which is meant to keep your data in the browser. No protection is perfect, so turn scripts off for pages you don't trust.

**Recommended for the web pages in your own repositories.** Markdown is great for text, and on GitHub it can even draw some diagrams. But GitHub removes scripts and custom styles from it. An HTML page can do much more: your own layout and colours, interactive charts, tables you can sort and filter, tabs and calculators. Keep such pages next to your code and open them with one click.

![A project page with a live simulation, previewed on GitHub](store/images/1-preview.png)

The picture shows [demo/](demo/README.md), a made-up project whose page runs the library it describes. It has a playground with sliders, a speed test, a 3D view and a searchable API, and a switch that shows what would be left in Markdown. Open [demo/index.html](demo/index.html) on GitHub and click **Preview** to try it.

## Features

- **One click.** A Preview button next to GitHub's Raw button. Nothing is fetched before you click it.
- **Whole pages.** CSS, images, fonts, scripts and data files load from the same repository and the same commit.
- **Private repositories.** Uses the GitHub session you already have. No token and no extra sign-in.
- **Sealed off.** Scripts run without network access. A list shows what was blocked, what is missing and what was downloaded.
- **Links.** Pages of the same repository open in the preview, with Back and Forward. If such a page needs new outside libraries, click **Load libraries**.
- **Control.** Turn off scripts or outside libraries, or allow only the sites you list.

## How the seal works

1. Repo HTML reads the page and all its scripts, including scripts loaded by other scripts, without running them.
2. It downloads the libraries they name itself, without cookies and without the address of the page you are viewing.
3. It puts everything into the page. Only then do the scripts run, in a frame without network access.

[DESIGN.md](DESIGN.md) has the details, and [PRIVACY.md](PRIVACY.md) says what other sites can still see.

## Install

Requires Chrome 145 or later. Use only one of the two versions at a time.

### From the Chrome Web Store (recommended)

1. Open [Repo HTML](https://chromewebstore.google.com/detail/hgmmapgghedapbjolooafgdklkmjdabd) in the Chrome Web Store.
2. Click **Add to Chrome** and confirm.
3. Open an `.html` file on GitHub and click **Preview**.

Chrome keeps this version up to date.

### From this folder

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension` folder.
3. Open an `.html` file on GitHub and click **Preview**.

## What does not work

- Pages that need a live server or API, or a build step first, such as React or Vue source code.
- Images, audio and video from other sites.
- Pages built with `<frameset>`, reading text aloud and speech recognition.
- Files that an outside library downloads later, while the page is running.
- Web workers that load further files.
- Pages that need more than 300 files or 50 MB, or that grow beyond 150 MB because files include each other.
- Large Chinese, Japanese and Korean web fonts from other sites. Those pages use the fonts of your computer.
- Pull request pages and gists.
- GitHub servers at other addresses, such as one that a company runs itself. Repo HTML works only on `github.com`.

**Known problem:** Chrome itself crashes, with all its tabs, when a previewed page goes to the empty address `about:blank`. Repo HTML stops jumps that are written plainly in a page. It cannot see jumps that a script hides, for example with `eval`. Turn scripts off for pages you don't trust.

## Settings

| Setting | Default | Meaning |
|---|---|---|
| Run scripts | On | Turn off for pages you don't trust. Links still work. |
| Load libraries from other sites | On | JavaScript, CSS and fonts named in the page. |
| Site list | Empty | Empty: every site is allowed. Otherwise only the listed sites. |
| Authorized sites | None | For sites that let extensions download only with your permission. |

## Development

Needs Node.js 22 or later.

```bash
npm ci
npx playwright install chromium
npm test
```

| Command | What it does |
|---|---|
| `npm run lint` | Checks the code style |
| `npm test` | Runs all tests in Chromium against a local stand-in for GitHub, library sites and an attacker |
| `npm run test:live` | Tries public pages on the real github.com |
| `npm run icons` | Draws the icons from `scripts/icon.svg` |
| `npm run store` | Draws the store pictures from the project in `demo/` |
| `npm run form` | Makes `dist/store-form.html`, a page with one card for each field of the store form: what to do, and the text or file to copy |
| `npm run package` | Lints, builds `dist/repo-html-<version>.zip`, tests that package and makes the store form. Also needs `zip` and `unzip` |

The extension has no build step: `extension/` is exactly what ships. [store/PUBLISHING.md](store/PUBLISHING.md) explains how to publish.

## Report a problem

- **Something does not work:** open an [issue](https://github.com/sherman-yang/github-html-preview/issues) with the address of a public page that shows it, or a small example file.
- **A security problem,** for example a page that sends data out: please do not open an issue. [Report it privately](https://github.com/sherman-yang/github-html-preview/security/advisories/new), so it can be fixed before others learn about it.

Leave out anything private, such as code from a private repository.

## License

[MIT](LICENSE). The bundled parser, [acorn](https://github.com/acornjs/acorn), is also under the MIT license.

Repo HTML is an independent project. It is not made, sponsored or endorsed by GitHub. GitHub is a trademark of GitHub, Inc.
