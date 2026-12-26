# Publishing Repo HTML

[中文](PUBLISHING.zh-CN.md)

Everything the [Chrome Web Store dashboard](https://chrome.google.com/webstore/devconsole) asks for.

## Before the first upload

1. Register a developer account. Google charges a one-time fee, and the account's email address cannot be changed later.
2. Put [PRIVACY.md](../PRIVACY.md) at a public address. A public repository is enough.
3. Set a support address in the dashboard. The privacy policy refers to it.
4. Run `npm run package`. Upload `dist/repo-html-<version>.zip`.

## Store listing

| Field | Value |
|---|---|
| Name and summary | Taken from the package, in 15 languages (`extension/_locales`) |
| Description | `store/listing/<language>.txt`: choose each language in the dashboard and paste its file |
| Category | Developer Tools |
| Store icon | `extension/icons/icon128.png` |
| Screenshots | `store/images/1-preview.png` to `5-control.png` |
| Small promo tile | `store/images/promo-small.png` |
| Marquee promo tile | `store/images/promo-marquee.png` |
| Homepage and support URL | The public repository and its issues page |

Upload the small promo tile. Google shows items without one after items that have one.

## Privacy tab

**Single purpose**

> Preview HTML files stored on GitHub as finished web pages, without letting those pages send data out.

**Permission justifications**

| Permission | Text |
|---|---|
| `storage` | Saves the user's settings on their computer: two switches and a list of sites. |
| `privacy` | Turns off Chrome's page preloading (networkPredictionEnabled) while a preview is open, and restores the user's setting afterwards. Preloading can look up or connect to a site before the content security policy blocks the request, so a previewed page could reveal data through site names. No other privacy setting is read or changed. |
| `github.com` | Adds the Preview button to HTML file pages and downloads the files being previewed with the user's existing session. |
| `raw.githubusercontent.com`, `media.githubusercontent.com` | GitHub redirects file downloads to these hosts (raw files and Git LFS files). |
| Optional `https://*/*` | Never requested as a whole. Some library sites do not allow cross-origin downloads. For those, the user can authorize that single site, and Chrome asks for confirmation. |

**Remote code:** answer **Yes** and paste:

> Previewed pages contain scripts from the user's repository and the libraries those pages name. They run only inside frame.html, a sandboxed page declared in the manifest, with a separate origin, no extension APIs and a content security policy that names no website. This is the sandboxed-page exemption in the Manifest V3 requirements. Extension pages run only code contained in the package.

**Data usage**

- Check **Website content**: the extension downloads the files the user previews and shows them. They are processed on the user's computer and never sent to the developer.
- Leave the other types unchecked.
- Certify all three statements. They are true: data is not sold, not used for unrelated purposes and not used for credit decisions.

**Privacy policy URL:** the public address of `PRIVACY.md`.

## Notes for the reviewer

> To test: open https://github.com/mrdoob/three.js/blob/r160/examples/webgl_geometry_cube.html and click "Preview" next to "Raw". No account is needed.
>
> How it works: (1) The viewer reads the HTML file and parses its scripts without running them. (2) It downloads the libraries they name, without cookies or referrer. (3) It embeds everything and shows the page in a sandboxed frame without network access. The list in the top bar shows what was blocked and downloaded.
>
> The code is not minified. The bundled parser, acorn 8.19.2 (vendor/acorn.mjs), is an unmodified copy of the file in the npm package.

## Being found

Google says search uses the listing's text, and ranking also uses ratings and installs compared with uninstalls.

- The name and summary contain what people type: HTML, preview, GitHub, private, Markdown.
- Ask real users for ratings. Never offer anything in return.
- Link to the store page from the repository's README.
- Do not repeat keywords in the description. Google suspends items for that.

## Every new version

1. Raise `version` in `extension/manifest.json` and `package.json`.
2. Add an entry to both changelogs, and update the documents in both languages.
3. Run `npm run package` and `npm run test:live`.
4. Upload the new zip file.
