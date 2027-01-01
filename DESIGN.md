# Repo HTML design

[中文](DESIGN.zh-CN.md)

- Version: 1.1.5
- Date: 2026-12-26
- Platform: Chrome 145 or later, Manifest V3

## 1. Goals

Click **Preview** on GitHub and see an HTML file as a finished page.

| No. | Requirement |
|---|---|
| R1 | Nothing is fetched or shown before the click |
| R2 | The existing GitHub session is enough: no token, no extra authorization |
| R3 | Works in every repository the user can open, public or private |
| R4 | Every resource of the same repository and version loads: CSS, images, fonts, scripts, data files |
| R5 | Links between pages of the same repository work |
| R6 | The page's JavaScript runs |
| R7 | Information in the page cannot be sent out |
| R8 | Meets the standard for the Chrome Web Store (section 13) |

Out of scope: pull request pages, gists, building front-end projects, analytics.

## 2. Three principles

1. **Parse first.** Before any page script runs, the extension reads the HTML and parses every script, level by level, to find nested scripts and library addresses.
2. **The extension downloads.** It fetches those libraries itself, without cookies and without the address of the page on screen.
3. **Seal, then run.** The libraries are embedded in the page. Scripts run only after that, when Chrome already blocks all network access.

Why "incoming only" is not possible: loading a file means sending a request, and the address itself can carry data, as in `x.js?data=contents`. In step 1 the addresses are fixed before scripts run, so no script can put page data into them.

## 3. Parts

| Part | Files | Job | Access |
|---|---|---|---|
| Content script | `content.js` | Adds the Preview button, opens and closes the viewer | GitHub pages |
| Viewer | `viewer.js`, `lib/` | Finds the version, downloads, checks addresses, parses, assembles the page, shows the bar | GitHub with the session; allowed sites without it |
| Sealed frame | `frame.html` | Shows the page and runs its scripts | No network, no session, no extension APIs |
| Bridge | `bridge.js` | Runs in the page before its own code: closes gaps and passes requests to the viewer | Same as the page |
| Background | `background.js` | Keeps page preloading off while a preview is open; opens settings | One Chrome privacy setting |
| Menu and settings | `popup.html`, `options.html` | Switches, site list, authorized sites | Settings |

Only the viewer has access to the network. It treats every message from the page as untrusted and checks it.

```text
GitHub page
 └─ viewer (has access, does the checking)
     └─ sealed frame (separate origin, no network)
         └─ previewed page
```

## 4. From click to page

1. Find the repository, the full commit and the path from the GitHub page. Signed-out pages carry them as JSON, signed-in pages in a script; the permalink is the fallback.
2. Download the HTML file of that commit.
3. Classify every address (section 5).
4. Download what is allowed. Scripts and CSS are followed level by level (section 6).
5. Embed everything in the page.
6. Seal downloads from other sites, then show the page and let scripts run.

Links and data files use the same commit, so versions never mix.

## 5. Addresses

| Kind | Test | Treatment |
|---|---|---|
| Repository | Relative paths, paths from `/` (the repository root), and full GitHub addresses of the same repository and version | Downloaded from GitHub with the session |
| Library | JavaScript, CSS and the fonts that CSS uses, over `https`, if the site list allows it | Downloaded without cookies or referrer |
| Inline | `data:`, `blob:` | Kept |
| Other | Everything else | No request; listed as blocked |

Site list:

| List | Meaning |
|---|---|
| Empty (default) | All sites are allowed |
| Not empty | Only the listed sites are allowed |

- Names must match in full: `cdn.jsdelivr.net` does not include `jsdelivr.net`.
- The **Libraries** switch blocks all outside sites.
- Authorization is separate from the list. Some sites do not allow downloads from other origins (CORS). Chrome then asks the user to authorize that one site. This does not change the list.
- The three principles hold whatever the list says.
- If a site redirects to one that the list does not allow, the file is discarded. The request has already reached that site.
- `integrity` values are checked.

**What other sites are asked for must not depend on the page's contents or on other files of the repository**, or the request itself would tell them something:

- Outside fonts are chosen without looking at the characters on the page. All parts of a font load if it has up to 12; of larger fonts, only the Latin part does. Fonts of the repository load only for the characters in use.
- A font of another site never stands in for a missing font file of the repository, because that would show whether the file exists.
- A relative name written in a repository script (`./`, `../` or `/`) never becomes an address on another site, not through `<base>` and not through an import map.

**Known gap:** an import map can turn other names into an address on another site, for example `@/internal/plan.js`, `internal/plan.js` or a full GitHub address. That site then sees the name, but not the file's contents. Names like these look the same as library names such as `three/addons/orbit.js`. Turning **Libraries** off closes the gap.

## 6. Scripts inside scripts

Scripts are parsed with [acorn](https://github.com/acornjs/acorn), not run. Each new script is parsed in turn until there are no more. Every file is loaded once, so cycles end.

| Form | Example | Treatment |
|---|---|---|
| Module import | `import x from './b.js'` | Found; import maps are supported |
| Import with a fixed address | `import('./b.js')` | Found |
| Script element made by a script | `s.src = 'https://d3js.org/d3.v7.min.js'` | Found when the address is written out |
| Address joined from constants | `BASE + '/b.js'` | Found in simple cases |
| Address known only at run time | `'/lang/' + language + '.js'` | See below |

Addresses known only at run time:

- **Same repository and version:** loaded at that moment. The request goes only to GitHub.
- **A site the user listed or authorized:** blocked, with the full address shown. **Allow and reload** adds it to the downloads and starts over. The user must click, because a script could hide data in such an address.
- **Any other site:** blocked, with no way to allow it directly.

Limits are 300 files and 50 MB per page. Files that include each other can grow when they are embedded, so the finished page may have 150 MB, and style sheets may import each other 10 levels deep. Beyond a size limit the preview stops and says why. A script that cannot be parsed is still embedded, with a warning that scripts nested in it may be missing.

## 7. The seal

Chrome enforces the first layer: a content security policy on the sealed frame that names no website.

```text
default-src 'none';
script-src  'unsafe-inline' 'unsafe-eval' blob: data:;
style-src   'unsafe-inline' blob: data:;
img-src     blob: data:;   font-src blob: data:;   media-src blob: data:;
connect-src blob: data:;   frame-src 'none';
form-action 'none';        base-uri 'none';
require-trusted-types-for 'script'; trusted-types default
```

| Attempt | What stops it |
|---|---|
| Outside scripts, styles, images, fonts, media | Policy |
| `fetch`, XHR, WebSocket, EventSource, `sendBeacon` | `connect-src` |
| Forms | `form-action 'none'` |
| Frames, or moving the frame to another address | `frame-src 'none'` |
| New windows | The sandbox does not permit them |
| GitHub session, extension APIs | The frame is a separate origin |
| Preconnect, prerender and name lookups | Page preloading is off while a preview is open; no page ever gets a real `<link>` (see below) |
| WebRTC | The bridge removes its constructors in the page and in every frame made by scripts |
| Speech, because some voices send the text to a remote service | The bridge removes it in the same way |

The last three are not covered by the policy alone, so the bridge and the background script add to it:

- **No real `<link>`.** The builder embeds style sheets and renames every `<link>` and `<iframe>` in the finished text of the page. The bridge does the same with all markup that scripts create, and blocks custom elements based on them. `document.write` can deliver one tag in several pieces, so the start of a tag waits until its whole name is known. If the rest never comes, that start is not shown.
- **No frame without the bridge.** The bridge creates every frame itself and always puts its own code in front. It does not trust the frame's content, not even when it comes from the viewer, because a page can forge that answer by changing built-in functions.
- **`createDocument()`** works, except for a document whose first element is a `<link>`.
- **`<noscript>` is removed** when scripts run, because Chrome reads its contents differently the second time.

**Jumps to `about:blank`**, or another `about:` address, leak nothing, but they crash Chrome itself, with every open tab. This happens because the preview lies on top of a GitHub page, and no policy or event stops such a jump. So the viewer changes jumps that are written plainly in scripts, and the bridge handles frames, forms and refresh tags. That includes an empty `src` and every way to remove `srcdoc`. For a name such as `n.location`, the bridge checks at run time whether `n` is a window, so other objects with a `location` keep their values. Jumps that a script hides still crash Chrome: `location` under another name, a computed name, `eval`, a script written into a new frame, or a refresh tag in markup that a script adds. An own tab for the preview would avoid the crash; keeping the preview on the GitHub page was preferred.

If preloading cannot be turned off, because another extension or a policy controls it, scripts stay off and the viewer explains why. The user can run them anyway.

The viewer is the second layer. It is the only part that downloads, and once the page runs it refuses every address outside the repository.

**Opening another page** starts a new set of downloads, and a script may have chosen that page to signal something. So if scripts ran on the page before, libraries that this preview has not downloaded yet are held back. They are listed, and **Load libraries** in the top bar downloads them. Libraries that are already there are reused without a new request.

What stays visible:

- A library site named in the page sees the user's IP address and the file requested. With an empty list this includes tracking sites such as `googletagmanager.com`.
- GitHub sees which files are requested, as in normal browsing.

## 8. While the page runs

| Feature | Behavior |
|---|---|
| `fetch`, XHR for repository files | Passed to the viewer, checked, then answered |
| Images, styles, scripts, frames and simple workers added by scripts | Loaded from the repository through the viewer |
| `localStorage`, `sessionStorage` | A temporary copy, gone when the page changes |
| Cookies | Always empty |

## 9. Links

| Target | Result |
|---|---|
| `.html` or `.htm` in the repository | Opens in the preview, same commit |
| Section such as `#results` | Scrolls there, also on another page |
| Other repository files, such as `.md` or `.pdf` | Open on GitHub in a new tab. If a script asks for it without a click, a notice with a button appears instead |
| Another website | Blocked; the address can be copied |
| Missing page | A notice; the current page stays |
| Page that needs new libraries | Opens; **Load libraries** downloads them (section 7) |

A link aimed at a frame (`target="name"`) opens its page in that frame, also when the link itself is in another frame.

Links work with scripts off. Jumps written in scripts, such as `location.href = 'b.html'`, open in the preview. Jumps the parser cannot see are stopped by Chrome and explained in a notice.

## 10. Interface

The interface is in English. The preview covers the GitHub page:

```text
[←] [→] [⟳]  site/README.html @ f92c701   [Load libraries]   2 blocked · 1 missing · 1 library   [idea] [rate] [star]   [✓ Scripts] [✓ Libraries] [settings] [Close]
```

- The counts open a list of addresses, with the possible action next to each.
- **Scripts** and **Libraries** are saved. The toolbar menu has them too, so they can be turned off before a preview. It also says how to start and links to the demo.
- **The version** is next to the name in the toolbar menu and on the settings page, so that people can name it when they report a problem. It is read from the manifest.
- **Links to the project** are in the top bar, in the toolbar menu and on the settings page: ideas, the reviews in the store, and the repository. For ideas, the top bar opens the discussions. The menu and the settings page open the store's Support section, which needs no GitHub account. The settings page hides the links while it asks whether to authorize a site. They have a colored background, and the first one is a filled button. They open in a new tab, and nothing is loaded from them before a click. The top bar shows only their icons below 1100 pixels and hides them below 800, so that the file name keeps its room.
- The settings page states the current mode, "All sites are allowed" or "Only these sites are allowed", and warns before the last site is removed.
- Everything works with the keyboard; Escape closes the preview. Colors follow GitHub's light or dark theme.
- If GitHub's Raw button cannot be found, a floating Preview button appears.

## 11. Errors

| Case | Behavior |
|---|---|
| Version unknown | Error, nothing shown |
| HTML file not available | Error with the reason, nothing shown |
| Resource missing | Page shows; the file is listed |
| Library fails or does not match its `integrity` value | Page shows; the library and reason are listed |
| Limit reached | Stops with an explanation; no half-loaded page |

No other version or source is ever used instead.

## 12. Permissions

| Permission | Why |
|---|---|
| `github.com` | Button, version, files |
| `raw.githubusercontent.com`, `media.githubusercontent.com` | GitHub serves raw files and Git LFS files from there |
| `storage` | Settings |
| `privacy` | Turns off page preloading while a preview is open (section 7) |
| One outside site (optional) | Only after the user authorizes that site |

## 13. Publishing standard

- **One purpose:** preview HTML files on GitHub.
- **Remote code:** repository scripts and libraries run only in the sealed frame, as the [store rules](https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements) allow. The viewer runs only code in the package.
- **Readable code:** no build step, no minified code of our own. The only dependency is acorn, pinned and shipped with its license.
- **Honest listing:** the same facts in all 15 languages, no comparisons, no GitHub logo, and a note that the project is independent.
- **Tests:** the package script refuses to finish unless all tests pass on the packaged files.

[store/PUBLISHING.md](store/PUBLISHING.md) has the store texts and steps.

## 14. Tests

A server on the same computer plays GitHub, library sites and an attacker, and records every request, connection and UDP packet.

| Area | Covers |
|---|---|
| Loading | Paths, CSS, images, fonts, data, modules, nested scripts, cycles, frames, workers, LFS |
| Session | Private repository, signed in and signed out |
| Version | One commit for all requests; branch names with `/` |
| Links | Every row of section 9, Back and Forward |
| Leaks | Every row of section 7, requests that depend on the page or the repository (section 5), and attacks on the protection itself: changed built-in functions, forged answers, text that turns into tags, tags written in pieces, custom elements, XML names, new documents, chains of pages. Any request or connection reaching the attacker is a failure |
| Crashes | Every known plain jump to `about:blank`, from scripts, frames, forms, links and refresh tags |
| Libraries | No cookies or referrer; all downloads finish before page scripts run |
| Settings and errors | Site list, authorization offer, switches, limits, every row of section 11 |

The leak tests were also run against a copy with the protections removed, to confirm that they detect leaks. `npm run test:live` checks public pages on the real github.com.

Not covered by automatic tests: Chrome's own permission prompt, which only a person can answer.

## 15. Not supported

- Pages that depend on a live API or backend, and unbuilt React or Vue projects.
- Images, audio and video from other sites.
- Pages built with `<frameset>`; their files are listed. Speech output and recognition.
- Files an outside library downloads while running.
- Workers that load further files, and service workers.
- Large web fonts of other sites, beyond their Latin part (section 5).

## 16. Decisions

| Topic | Choice | Reason |
|---|---|---|
| Name | Repo HTML – Preview for GitHub | Says what it handles, contains the words people search for, and keeps GitHub out of the brand part |
| Place of the preview | On top of the GitHub page | Stays next to the file. The cost is the known crash in section 7 |
| License | MIT | Simple, and the same as acorn |
| Chrome version | 145 or later | The oldest version the leak tests were run on |
| Limits | 300 files, 50 MB, 150 MB when embedded | Stops faulty pages; large reports fit |
