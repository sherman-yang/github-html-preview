# Repo HTML privacy policy

[中文](PRIVACY.zh-CN.md)

Last updated: December 28, 2026

Repo HTML previews HTML files on GitHub. It has no server, no account and no analytics. The developer receives no data from it.

## What it reads

When you click Preview, Repo HTML reads that HTML file and the repository files it uses. It downloads them from GitHub with the session already in your browser. Chrome attaches GitHub's cookies to those requests; Repo HTML does not read or store them.

On other GitHub pages it only checks the page address and looks for the Raw button, to decide whether to show its own button.

## What it stores

These settings are stored on your computer:

- whether scripts and outside libraries are turned on;
- your site list;
- the sites you authorized, which Chrome stores.

File contents, page addresses and browsing history are not stored.

## What others can see

| Who | What | When |
|---|---|---|
| GitHub | Which repository files are requested | When you preview a page, as when you browse GitHub |
| Library sites named in the page, such as `cdn.jsdelivr.net` | Your IP address, ordinary browser details, the file requested and this extension's ID, which Chrome adds to the request. No cookies, and no address of the page you are viewing | When a page names an outside library and libraries are turned on |

Library addresses are taken from the files before any page script runs, so a script cannot add page contents to them. Fonts from other sites are chosen without looking at the text of the page. If a running script asks for a library, Repo HTML blocks it. If you have listed or authorized that site, you can allow that one address after seeing it in full.

When a script or a link opens another page, libraries that this preview has not downloaded yet wait until you click **Load libraries**. Otherwise a page could tell a site something by choosing which page opens next. With scripts turned off, they load at once.

A site can redirect a download to another site. If your site list does not include that other site, Repo HTML discards the file, but the other site has already received the request.

To stop all requests to other sites, turn off **Libraries**. To limit them, fill in the site list.

## Links to the project

The top bar, the toolbar menu and the settings page have links to this project: its page in the Chrome Web Store (Support and reviews) and its repository on GitHub (demo and discussions). They are plain links. Nothing is sent until you click one, and Repo HTML adds nothing to the address. The page that opens then follows the rules of the Chrome Web Store or of GitHub.

## What a previewed page can do

Page scripts run in a frame where Chrome blocks network connections. They cannot read your GitHub session or Repo HTML's settings.

While a preview is open, Repo HTML turns off Chrome's page preloading, because preloading could reveal site names. Your own setting returns when you close the last preview. If another extension or a policy keeps preloading on, Repo HTML leaves scripts off and tells you. You can choose to run them anyway.

## Use of data

Repo HTML uses data only to show the preview you asked for. Data is not sold, not used for advertising and not read by people. The use of information complies with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements.

## Changes and questions

Changes to this policy appear on this page with a new date. For questions, use the support contact on Repo HTML's Chrome Web Store page.
