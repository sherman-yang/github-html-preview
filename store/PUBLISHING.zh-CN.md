# 发布 Repo HTML

[English](PUBLISHING.md)

[Chrome 应用商店后台](https://chrome.google.com/webstore/devconsole)需要的全部内容。要粘贴到后台的文字保留英文。

## 首次上传之前

1. 注册开发者账号。Google 收取一次性费用,账号的邮箱以后不能更改。
2. 把 [PRIVACY.md](../PRIVACY.md) 放到公开地址,公开的仓库即可。
3. 在后台设置支持联系方式,隐私政策中会引用它。
4. 运行 `npm run package`,上传 `dist/repo-html-<版本>.zip`。

## 商店信息

| 字段 | 内容 |
|---|---|
| 名称和摘要 | 从安装包读取,共 15 种语言(`extension/_locales`) |
| 说明 | `store/listing/<语言>.txt`:在后台逐一选择语言,粘贴对应文件 |
| 类别 | Developer Tools(开发者工具) |
| 商店图标 | `extension/icons/icon128.png` |
| 截图 | `store/images/1-preview.png` 到 `5-control.png` |
| 小宣传图 | `store/images/promo-small.png` |
| 大宣传图 | `store/images/promo-marquee.png` |
| 主页和支持网址 | 公开仓库及其 Issues 页面 |

请务必上传小宣传图。Google 会把没有小宣传图的插件排在有的后面。

## 隐私标签页

**单一用途**

> Preview HTML files stored on GitHub as finished web pages, without letting those pages send data out.

**权限理由**

| 权限 | 文字 |
|---|---|
| `storage` | Saves the user's settings on their computer: two switches and a list of sites. |
| `privacy` | Turns off Chrome's page preloading (networkPredictionEnabled) while a preview is open, and restores the user's setting afterwards. Preloading can look up or connect to a site before the content security policy blocks the request, so a previewed page could reveal data through site names. No other privacy setting is read or changed. |
| `github.com` | Adds the Preview button to HTML file pages and downloads the files being previewed with the user's existing session. |
| `raw.githubusercontent.com`、`media.githubusercontent.com` | GitHub redirects file downloads to these hosts (raw files and Git LFS files). |
| 可选的 `https://*/*` | Never requested as a whole. Some library sites do not allow cross-origin downloads. For those, the user can authorize that single site, and Chrome asks for confirmation. |

**外部代码(Remote code):** 选 **Yes**,并粘贴:

> Previewed pages contain scripts from the user's repository and the libraries those pages name. They run only inside frame.html, a sandboxed page declared in the manifest, with a separate origin, no extension APIs and a content security policy that names no website. This is the sandboxed-page exemption in the Manifest V3 requirements. Extension pages run only code contained in the package.

**数据使用**

- 勾选 **Website content**(网站内容):插件下载并显示用户预览的文件。这些文件在用户的电脑上处理,不会发给开发者。
- 其他类型不勾选。
- 勾选全部三项声明。它们都属实:数据不出售、不用于无关用途、不用于信用评估。

**隐私政策网址:** `PRIVACY.md` 的公开地址。

## 给审核人员的说明

> To test: open https://github.com/mrdoob/three.js/blob/r160/examples/webgl_geometry_cube.html and click "Preview" next to "Raw". No account is needed.
>
> How it works: (1) The viewer reads the HTML file and parses its scripts without running them. (2) It downloads the libraries they name, without cookies or referrer. (3) It embeds everything and shows the page in a sandboxed frame without network access. The list in the top bar shows what was blocked and downloaded.
>
> The code is not minified. The bundled parser, acorn 8.19.2 (vendor/acorn.mjs), is an unmodified copy of the file in the npm package.

## 让用户更容易找到

Google 说明搜索会使用商店信息中的文字,排名还会参考评分,以及安装与卸载的数量对比。

- 名称和摘要包含用户会输入的词:HTML、preview、GitHub、private、Markdown。
- 请真实用户评分,绝不提供任何回报。
- 在仓库的 README 中加上商店页面的链接。
- 不要在说明中重复关键词,Google 会因此下架插件。

## 每个新版本

1. 更新 `extension/manifest.json` 和 `package.json` 中的 `version`。
2. 在两份更新记录中各加一条,并同步更新两种语言的文档。
3. 运行 `npm run package` 和 `npm run test:live`。
4. 上传新的 zip 文件。
