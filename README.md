# Repo HTML – Preview for GitHub

[![Add to Chrome](https://img.shields.io/badge/Chrome-Add_to_Chrome-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/hgmmapgghedapbjolooafgdklkmjdabd)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/hgmmapgghedapbjolooafgdklkmjdabd)](https://chromewebstore.google.com/detail/hgmmapgghedapbjolooafgdklkmjdabd)
[![MIT license](https://img.shields.io/github/license/sherman-yang/github-html-preview)](LICENSE)

[中文](README.zh-CN.md)

Repo HTML is a Chrome extension that shows HTML files on GitHub as finished pages, such as test and coverage reports, in private repositories too. GitHub itself shows a wall of source code; Repo HTML adds the missing **Preview** button. It needs no token, and there is no server of ours that could see your files.

Install it from the Chrome Web Store: https://chromewebstore.google.com/detail/hgmmapgghedapbjolooafgdklkmjdabd

**What makes it different:** JavaScript runs, but without network access. Charts, filters and tabs work, while Chrome blocks the connections a script tries to make. This is meant to keep your data in the browser. No protection is perfect, so turn scripts off for pages you don't trust.

**Recommended for the web pages in your own repositories.** Markdown is great for text, and on GitHub it can even draw some diagrams. But GitHub removes scripts and custom styles from it. An HTML page can do much more: your own layout and colours, interactive charts, tables you can sort and filter, tabs and calculators. Keep such pages next to your code and open them with one click.

![The source of an HTML file on GitHub, and the finished page after a click on Preview](store/images/1-preview.png)

The picture shows [demo/](demo/README.md), the test report of a made-up project. You can search, filter and sort the tests, open the details of a failure, and go on to the coverage page. Open [demo/index.html](demo/index.html) on GitHub and click **Preview** to try it.

## Features

- **One click.** A blue Preview button next to GitHub's Raw button. Nothing is fetched before you click it.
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

Did it work? [Give this repository a star](https://github.com/sherman-yang/github-html-preview). Many rankings on GitHub depend on stars, so yours helps others with the same problem find it.

Chrome keeps this version up to date.

### From this folder

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension` folder.
3. Open an `.html` file on GitHub and click **Preview**.

## Questions

### Why keep a web page in a GitHub repository instead of Markdown?

An HTML page can be interactive, while GitHub removes scripts from Markdown. Say the result of your data analysis is a table: on a web page you can click a column header to sort it, but a Markdown table stays in the order you wrote it. GitHub shows CSV files as a table you can search, and a web page can go further, with sorting, filters and charts next to your explanation. For plain text, Markdown is still the simpler choice.

### Why does GitHub show the source of an HTML file instead of the page?

GitHub's file page shows the code, and the **Raw** address sends the file as plain text, so nothing in it runs. That is sensible for unknown files. It also hides the reports and demos that you wrote yourself.

### How do I preview an HTML file in a private GitHub repository?

Install Repo HTML, open the `.html` file on GitHub and click **Preview** next to **Raw**. It uses the GitHub session you already have in Chrome, so it needs no token and no extra sign-in. If you can open the file, you can preview it.

### Is my code sent anywhere?

Repo HTML sends your code to no server of ours: there is none, and there are no analytics. Files come from GitHub and are shown in your browser. Libraries a page names, such as a chart library, are downloaded from their own sites, which then see your IP address and the requested file. Turn off **Libraries**, and Repo HTML contacts only GitHub.

### Do charts and JavaScript libraries work?

Charts and JavaScript libraries work in Repo HTML if the page names them. It reads the scripts first, downloads the libraries, puts them into the page and only then lets it run. Live data from an API doesn't work, because the page has no network access.

### Can I use it for test and coverage reports?

Repo HTML opens HTML test and coverage reports that are committed to the repository, with their links, style sheets, scripts and JSON files. On 2026-12-31 a report of Playwright 1.60 and a coverage report of c8 10.1 (made by Istanbul) worked in our test browser: the details of a failed test opened, and the links between the coverage pages led on. Reports that are only build artifacts, and not committed, can't be opened.

### Why not GitHub Pages?

GitHub Pages is the right choice for a website that others should visit. Repo HTML needs no setup and publishes nothing: it shows the file to people who can already open it on GitHub and have the extension.

### Is it safe to preview a page I don't trust?

Turn off **Scripts** and **Libraries** first. With scripts on, a page can't use the network, but no protection is perfect, and a page that hides a certain jump can make Chrome crash. Both are described under [What does not work](#what-does-not-work).

### Can it preview pull requests or gists?

Repo HTML can't preview pull requests or gists yet. You can [vote on what comes next](https://github.com/sherman-yang/github-html-preview/discussions).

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

**Known gap:** a page's import map can send names that scripts of the repository import, such as `@/internal/plan.js`, to another site as part of a library address. The site sees the name, not the file's contents. Turn off **Libraries** to rule it out.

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

## Make it your own

Do you want this for another site, such as a Git server of your company? The parts that know GitHub are few: `extension/content.js` finds the file page and places the button, `extension/lib/repository.js` reads the repository and the commit, `extension/lib/sources.js` downloads the files, and `extension/lib/address.js` recognizes links to the repository. `viewer.js` and `bridge.js` each contain a few addresses, and `manifest.json` names the sites. The parsing and the sealed frame can stay as they are. Fork it, and tell me how it went.

## Report a problem

- **Something does not work:** write in the [Support section](https://chromewebstore.google.com/detail/hgmmapgghedapbjolooafgdklkmjdabd/support) of the store, or [open an issue](https://github.com/sherman-yang/github-html-preview/issues/new?template=problem.yml), with the address of a public page that shows it, or a small example file.
- **A security problem,** for example a page that sends data out: please do not open an issue. [Report it privately](https://github.com/sherman-yang/github-html-preview/security/advisories/new), so it can be fixed before others learn about it. [SECURITY.md](SECURITY.md) says what to write.

Leave out anything private, such as code from a private repository.

## Support this project

- **What do you keep as HTML in your repositories?** Tell me in the [discussions](https://github.com/sherman-yang/github-html-preview/discussions), and vote on what comes next.
- [Rate it](https://chromewebstore.google.com/detail/hgmmapgghedapbjolooafgdklkmjdabd/reviews) in the Chrome Web Store and leave an honest review.
- Tell a friend who keeps HTML files on GitHub.
- [Give this repository a star](https://github.com/sherman-yang/github-html-preview).
- Take a [good first issue](https://github.com/sherman-yang/github-html-preview/labels/good%20first%20issue). [CONTRIBUTING.md](CONTRIBUTING.md) shows the first change in five steps.

## License

[MIT](LICENSE). The bundled parser, [acorn](https://github.com/acornjs/acorn), is also under the MIT license.

Repo HTML is an independent project. It is not made, sponsored or endorsed by GitHub. GitHub is a trademark of GitHub, Inc.
