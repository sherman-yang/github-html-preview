# Publishing Repo HTML

[中文](PUBLISHING.zh-CN.md)

Every step from the finished package to the published extension, with the texts to paste. The rules come from Google's documentation, read on 2026-12-26. Each step links to its page.

| Step | What happens | Who |
|---|---|---|
| 1 | Checks before publishing | You, and a second person for security |
| 2 | Developer account | You |
| 3 | Public addresses | You |
| 4 | Package | One command |
| 5–9 | Dashboard: upload and fill in the tabs | You, with the texts below |
| 10 | Submit and wait for the review | Google: usually a few days, up to a few weeks |
| 11 | After publishing | You |

## 1. Checks before publishing

- [ ] **Try it in your own Chrome.** Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the `extension` folder. Then check:
  - a public page, for example [webgl_geometry_cube.html](https://github.com/mrdoob/three.js/blob/r160/examples/webgl_geometry_cube.html);
  - a page in one of your private repositories;
  - both switches and the site list in the settings;
  - authorizing one site, where Chrome shows its own prompt.
- [ ] **Security review by a second person.** Each check so far found something new.
- [ ] **Accept the known crash, or fix it.** A page that hides a jump to `about:blank` can crash Chrome. See [DESIGN.md](../DESIGN.md), section 7.
- [ ] **Translations.** Ask native speakers to read `store/listing/` if you can.
- [ ] Remove the unpacked copy before you install the store version.

## 2. Developer account

1. Choose the Google account. [Google suggests](https://developer.chrome.com/docs/webstore/register) a new address used only for publishing, and one you check often. **The address cannot be changed later.**
2. Turn on 2-Step Verification for that account. Google [requires it](https://developer.chrome.com/docs/webstore/program-policies/two-step-verification) before you publish or update.
3. Open the [developer dashboard](https://chrome.google.com/webstore/devconsole), accept the agreement and pay the one-time registration fee. The page shows the amount.
4. On the **Account** page, [fill in](https://developer.chrome.com/docs/webstore/set-up-account):
   - **Publisher name:** shown on the store page under "Offered by".
   - **Contact email:** add it, then click the link Google sends you. It is shown on the store page.
   - **Trader status:** [declare](https://developer.chrome.com/docs/webstore/program-policies/trader-disclosure) whether you publish as part of a trade or business. You are responsible for the right answer. Google verifies traders and shows their details to users.
   - **Notifications:** turn on the emails for published and staged items.

A physical address is needed only for items that sell something. Repo HTML does not.

## 3. Public addresses

The store needs a privacy policy that anyone can open. The repository is public, so it can be. For a private repository, this command makes it public:

```bash
gh repo edit sherman-yang/github-html-preview --visibility public --accept-visibility-change-consequences
```

This shows all files and the whole history to everyone. Then check these addresses in a private window:

| Field in the dashboard | Address |
|---|---|
| Homepage URL | `https://github.com/sherman-yang/github-html-preview` |
| Privacy policy URL | `https://github.com/sherman-yang/github-html-preview/blob/main/PRIVACY.md` |

Then turn on private security reports, because the README points to them. GitHub offers them [only for public repositories](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository): open **Settings** > **Advanced Security** and click **Enable** next to **Private vulnerability reporting**.

To keep the code private, put only the text of [PRIVACY.md](../PRIVACY.md) on another public page and use that address.

## 4. Package

```bash
npm run package
```

This checks the code, runs all tests on the packed files and creates `dist/repo-html-<version>.zip`. If a test fails, there is no package. It also makes `dist/store-form.html`, the easiest way through steps 3 to 10: open it in a browser and go from top to bottom. It has one card for each field of the dashboard, which says what to do and copies the text or the file's path with one click. The script stops if a text is too long for its field or a picture has the wrong size. Then check real pages on GitHub:

```bash
npm run test:live
```

## 5. Upload

1. In the [dashboard](https://chrome.google.com/webstore/devconsole), click **Add new item**, choose the zip file and click **Upload**.
2. The **Package** tab shows the version and the permissions. Compare them with `extension/manifest.json`.

A new publisher can have [at most two published extensions](https://developer.chrome.com/docs/webstore/publish).

## 6. Store listing tab

Click **Save draft** before you open another tab. The order on the dashboard may differ, so go by the names.

| Field | What to do |
|---|---|
| Current editing language | Start with English |
| Title and summary | Nothing: they come from the package, in 15 languages (`extension/_locales`) |
| Description | Paste `store/listing/en.txt` |
| Category | Developer Tools |
| Store icon | `extension/icons/icon128.png` |
| Global promo video | Leave empty |
| Global screenshots | The five files below |
| Localized promo video | Leave empty |
| Localized screenshots | Leave empty |
| Small promo tile | `store/images/promo-small.png` |
| Marquee promo tile | `store/images/promo-marquee.png` |
| Official URL | Leave as it is |
| Homepage URL | See step 3 |
| Support URL | Empty, so that messages stay in the store |
| Mature content | Leave off |

**Global screenshots,** in this order:

| Order | File | Headline |
|---|---|---|
| 1 | `store/images/1-preview.png` | Turn HTML source on GitHub into the real page |
| 2 | `store/images/2-sealed.png` | Scripts run without network access |
| 3 | `store/images/3-interactive.png` | Do what Markdown can’t |
| 4 | `store/images/4-coverage.png` | Linked pages work too |
| 5 | `store/images/5-one-click.png` | One click, right next to the file |

They serve all languages. Localized screenshots belong to one language, and the store [shows them before the global ones](https://developer.chrome.com/docs/webstore/cws-dashboard-listing), so the same pictures would appear twice. Google asks for at least one screenshot in all.

Upload the small promo tile, although it is optional. Google [shows items without one](https://developer.chrome.com/docs/webstore/images) after items that have one.

For each of the other languages, choose it under **Current editing language** and paste the whole file into **Description**. Change nothing else:

| Language | File |
|---|---|
| German | `store/listing/de.txt` |
| Spanish | `store/listing/es.txt` |
| French | `store/listing/fr.txt` |
| Indonesian | `store/listing/id.txt` |
| Italian | `store/listing/it.txt` |
| Japanese | `store/listing/ja.txt` |
| Korean | `store/listing/ko.txt` |
| Polish | `store/listing/pl.txt` |
| Portuguese (Brazil) | `store/listing/pt_BR.txt` |
| Russian | `store/listing/ru.txt` |
| Turkish | `store/listing/tr.txt` |
| Vietnamese | `store/listing/vi.txt` |
| Chinese (Simplified) | `store/listing/zh_CN.txt` |
| Chinese (Traditional) | `store/listing/zh_TW.txt` |

If the dashboard warns that the languages do not match, the warning [does not block](https://developer.chrome.com/docs/webstore/cws-dashboard-listing) the submission.

## 7. Privacy tab

**Single purpose**

> Preview HTML files stored on GitHub as finished web pages, with page scripts running without network access.

**Permission justifications**

| Permission | Text |
|---|---|
| `storage` | Saves the user's settings on their computer: two switches and a list of sites. |
| `privacy` | Turns off Chrome's page preloading (networkPredictionEnabled) while a preview is open, and restores the user's setting afterwards. Preloading can look up or connect to a site before the content security policy blocks the request, so a previewed page could reveal data through site names. No other privacy setting is read or changed. |
| `github.com` | Adds the Preview button to HTML file pages and downloads the files being previewed with the user's existing session. |
| `raw.githubusercontent.com`, `media.githubusercontent.com` | GitHub redirects file downloads to these hosts (raw files and Git LFS files). |
| Optional `https://*/*` | Never requested as a whole. Some library sites do not allow cross-origin downloads. For those, the user can authorize that single site, and Chrome asks for confirmation. |

The dashboard may have one field for all sites or one for each. The form page joins the last three rows into one text that fits either case.

**Remote code:** answer **Yes** and paste:

> Previewed pages contain scripts from the user's repository and the libraries those pages name. They run only inside frame.html, a sandboxed page declared in the manifest, with a separate origin, no extension APIs and a content security policy that names no website. This is the sandboxed-page exemption in the Manifest V3 requirements. Extension pages run only code contained in the package.

Google's rules [exempt sandboxed pages](https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements), but the extension's full behaviour must still be clear to the reviewer. That is what this text and the test instructions are for.

**Data usage**

- Check **Website content**: the extension downloads the files the user previews and shows them. They are processed on the user's computer and never sent to the developer.
- Leave the other eight types unchecked.
- Certify all three statements. They are true: data is not sold, not used for unrelated purposes and not used for credit decisions.

**Privacy policy URL:** see step 3. The answers on this tab are shown to users and must match the policy.

## 8. Distribution tab

- **Payments:** free, no purchases.
- **Regions:** all regions.
- **Visibility:** see the table. All three go through [the same review](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution).

| Visibility | Who can install it | Pros | Cons |
|---|---|---|---|
| Private (recommended first) | Only the testers you name | Tests the real store version with little risk | Nobody else can find it |
| Unlisted | Anyone with the link | Easy to share with a few people | Not in the search |
| Public | Everyone | Can be found and rated | Every problem reaches all users |

For Private, also choose **Only trusted testers from the current publisher settings**. Enter their single email addresses on the **Account** page under **Trusted tester accounts**, separated by commas.

## 9. Test instructions tab

This tab is optional. Leave the user name and password empty, and paste this text into **Additional instructions** to help the reviewer. The field takes 500 characters. Then click **Save changes**.

> Open https://github.com/mrdoob/three.js/blob/r160/examples/webgl_geometry_cube.html and click Preview next to Raw. No account is needed.
>
> The viewer parses the page's scripts without running them, downloads the libraries they name, embeds everything and shows the page in a sandboxed frame without network access. The list in the top bar shows what was blocked and downloaded.
>
> The code is not minified. vendor/acorn.mjs is an unmodified copy of acorn 8.19.2 from npm.

## 10. Submit and review

1. Click **Submit for Review**.
2. In the dialog, clear the checkbox for automatic publishing. You then choose the moment yourself, [within 30 days](https://developer.chrome.com/docs/webstore/publish) after approval. After that, the item becomes a draft again.
3. Wait. [Most reviews](https://developer.chrome.com/docs/webstore/review-process) take a few days, some take a few weeks. After three weeks, contact developer support.
4. When it is approved, click **Publish**.

Expect a closer look: Google names new developers, new extensions and powerful permissions as reasons for a longer review. Repo HTML has all three.

**If it is rejected,** the email names a violation ID such as "Blue Argon". Look it up on [Google's troubleshooting page](https://developer.chrome.com/docs/webstore/troubleshooting), correct the point, raise the version and submit again. Likely questions:

| Question | Answer |
|---|---|
| Remote code (Blue Argon) | The remote code text in step 7. The scripts run only in the sandboxed page |
| Why `https://*/*`? | It is optional and is requested for one site at a time, after the user clicks |
| Why `privacy`? | Only page preloading is turned off, and only while a preview is open |
| Is it from GitHub? | No. The description says so, and the name uses "for GitHub" only to say what it works with |

## 11. After publishing

1. Install it from the store and repeat the checks of step 1.
2. Add the store link to both READMEs.
3. Answer questions in the store's Support section, in the discussions and on the issues page. Search engines can read the discussions, but not the Support section.

**Being found.** Google says search uses the listing's text, and ranking also uses ratings and installs compared with uninstalls.

- The name and summary contain what people type: HTML viewer, preview, render, GitHub, HTML files, interactive test and coverage reports, private repos.
- `store/release.json` holds the store id, the published version and the search phrases to look up.
- Ask real users for ratings. Never offer anything in return.
- Do not repeat keywords in the description. Google suspends items for that.

## Every new version

1. Raise `version` in `extension/manifest.json` and `package.json`. It must be [higher than the last one](https://developer.chrome.com/docs/webstore/update).
2. Add an entry to both changelogs, and update the documents in both languages.
3. Run `npm run package` and `npm run test:live`.
4. On the **Package** tab, click **Upload New Package** and submit it. Each update is reviewed again, and users keep the old version until then.

**If a version is broken,** use **Roll back to previous version** on the **Package** page. The previous version is live [within a minute and without a review](https://developer.chrome.com/docs/webstore/rollback). It gets a new, higher version number. This needs at least two published versions.
