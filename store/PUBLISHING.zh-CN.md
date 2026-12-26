# 发布 Repo HTML

[English](PUBLISHING.md)

从安装包到正式发布的每一步,以及需要粘贴的文字。规则来自 Google 官方文档,于 2026-12-26 查阅,每一步都附有对应页面的链接。要粘贴到后台的文字保留英文。

| 步骤 | 内容 | 由谁完成 |
|---|---|---|
| 1 | 发布前检查 | 你,安全审查另请一人 |
| 2 | 开发者账号 | 你 |
| 3 | 公开网址 | 你 |
| 4 | 打包 | 一条命令 |
| 5–9 | 后台:上传并填写各标签页 | 你,使用下面的文字 |
| 10 | 提交并等待审核 | Google:通常几天,最长几周 |
| 11 | 发布之后 | 你 |

## 1. 发布前检查

- [ ] **在你自己的 Chrome 里试用。** 打开 `chrome://extensions`,开启**开发者模式**,点**加载未打包的扩展程序**,选择 `extension` 文件夹。然后检查:
  - 一个公开页面,例如 [webgl_geometry_cube.html](https://github.com/mrdoob/three.js/blob/r160/examples/webgl_geometry_cube.html);
  - 你某个私有仓库中的页面;
  - 设置中的两个开关和网站名单;
  - 授权一个网站,此时 Chrome 会显示自己的提示。
- [ ] **请另一个人做安全审查。** 到目前为止,每次检查都发现了新问题。
- [ ] **接受已知的崩溃问题,或者先修复。** 隐藏了 `about:blank` 跳转的页面能让 Chrome 崩溃,见 [DESIGN.zh-CN.md](../DESIGN.zh-CN.md) 第 7 节。
- [ ] **译文。** 如果可以,请母语者看一遍 `store/listing/`。
- [ ] 安装商店版之前,先移除未打包的版本。

## 2. 开发者账号

1. 选择 Google 账号。[Google 建议](https://developer.chrome.com/docs/webstore/register)使用专门用于发布的新邮箱,并且经常查看。**邮箱以后不能更改。**
2. 为该账号开启两步验证。发布或更新之前,Google [要求必须开启](https://developer.chrome.com/docs/webstore/program-policies/two-step-verification)。
3. 打开[开发者后台](https://chrome.google.com/webstore/devconsole),接受协议并支付一次性注册费,金额以页面显示为准。
4. 在 **Account** 页面[填写](https://developer.chrome.com/docs/webstore/set-up-account):
   - **Publisher name(发布者名称):** 显示在商店页面的"Offered by"处。
   - **联系邮箱:** 添加后,点击 Google 发来的验证链接。它会显示在商店页面上。
   - **Trader(经营者)身份:** [声明](https://developer.chrome.com/docs/webstore/program-policies/trader-disclosure)你是否以经营活动的身份发布。如实填写由你负责。Google 会核实经营者的身份,并向用户显示其信息。
   - **通知:** 开启"已发布"和"待发布"的邮件通知。

只有销售内容的插件才需要填写实际地址,Repo HTML 不需要。

## 3. 公开网址

商店要求隐私政策能被任何人打开。仓库目前是私有的,所以请在提交前不久改为公开:

```bash
gh repo edit sherman-yang/github-html-preview --visibility public --accept-visibility-change-consequences
```

这会向所有人公开全部文件和完整历史。然后在无痕窗口中检查这些网址:

| 后台字段 | 网址 |
|---|---|
| Homepage URL | `https://github.com/sherman-yang/github-html-preview` |
| Support URL | `https://github.com/sherman-yang/github-html-preview/issues` |
| Privacy policy URL | `https://github.com/sherman-yang/github-html-preview/blob/main/PRIVACY.md` |

接着开启私密安全报告,因为 README 会引导用户使用它。GitHub [只对公开仓库](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository)提供这个功能:打开 **Settings** > **Advanced Security**,在 **Private vulnerability reporting** 旁边点 **Enable**。

如果想让代码保持私有,只需把 [PRIVACY.md](../PRIVACY.md) 的文字放到另一个公开页面,并使用那个网址。

## 4. 打包

```bash
npm run package
```

这条命令会检查代码、用打包后的文件运行全部测试,并生成 `dist/repo-html-<版本>.zip`。只要有测试失败,就不会生成安装包。它还会生成 `dist/store-form.html`:在浏览器中打开,第 5 到 9 步的文字都可以在那里逐项一键复制。然后检查 GitHub 上的真实页面:

```bash
npm run test:live
```

## 5. 上传

1. 在[后台](https://chrome.google.com/webstore/devconsole)点 **Add new item**,选择 zip 文件,点 **Upload**。
2. **Package** 标签页会显示版本和权限,请与 `extension/manifest.json` 核对。

新发布者[最多只能有两个已发布的插件](https://developer.chrome.com/docs/webstore/publish)。

## 6. Store listing(商店信息)标签页

| 字段 | 内容 |
|---|---|
| 名称和摘要 | 从安装包读取,共 15 种语言(`extension/_locales`) |
| 说明 | 每种语言一个文件,见下表 |
| 类别 | Developer Tools(开发者工具) |
| 商店图标 | `extension/icons/icon128.png` |
| 截图 | `store/images/1-preview.png` 到 `5-control.png` |
| 小宣传图 | `store/images/promo-small.png` |
| 大宣传图 | `store/images/promo-marquee.png` |
| 宣传视频 | 留空 |
| 主页和支持网址 | 见第 3 步 |
| 成人内容 | 关闭 |

小宣传图虽是选填,也请上传。Google 会把[没有小宣传图的插件](https://developer.chrome.com/docs/webstore/images)排在有的后面。

每种语言都要在标签页顶部的列表中选择,然后粘贴整个文件:

| 语言 | 文件 |
|---|---|
| 德语 | `store/listing/de.txt` |
| 英语 | `store/listing/en.txt` |
| 西班牙语 | `store/listing/es.txt` |
| 法语 | `store/listing/fr.txt` |
| 印度尼西亚语 | `store/listing/id.txt` |
| 意大利语 | `store/listing/it.txt` |
| 日语 | `store/listing/ja.txt` |
| 韩语 | `store/listing/ko.txt` |
| 波兰语 | `store/listing/pl.txt` |
| 葡萄牙语(巴西) | `store/listing/pt_BR.txt` |
| 俄语 | `store/listing/ru.txt` |
| 土耳其语 | `store/listing/tr.txt` |
| 越南语 | `store/listing/vi.txt` |
| 简体中文 | `store/listing/zh_CN.txt` |
| 繁体中文 | `store/listing/zh_TW.txt` |

所有语言使用相同的截图。如果后台警告各语言内容不一致,这个警告[不会阻止](https://developer.chrome.com/docs/webstore/cws-dashboard-listing)提交。

## 7. Privacy(隐私)标签页

**单一用途**

> Preview HTML files stored on GitHub as finished web pages, with page scripts running without network access.

**权限理由**

| 权限 | 文字 |
|---|---|
| `storage` | Saves the user's settings on their computer: two switches and a list of sites. |
| `privacy` | Turns off Chrome's page preloading (networkPredictionEnabled) while a preview is open, and restores the user's setting afterwards. Preloading can look up or connect to a site before the content security policy blocks the request, so a previewed page could reveal data through site names. No other privacy setting is read or changed. |
| `github.com` | Adds the Preview button to HTML file pages and downloads the files being previewed with the user's existing session. |
| `raw.githubusercontent.com`、`media.githubusercontent.com` | GitHub redirects file downloads to these hosts (raw files and Git LFS files). |
| 可选的 `https://*/*` | Never requested as a whole. Some library sites do not allow cross-origin downloads. For those, the user can authorize that single site, and Chrome asks for confirmation. |

**外部代码(Remote code):** 如果后台询问,选 **Yes**,并粘贴:

> Previewed pages contain scripts from the user's repository and the libraries those pages name. They run only inside frame.html, a sandboxed page declared in the manifest, with a separate origin, no extension APIs and a content security policy that names no website. This is the sandboxed-page exemption in the Manifest V3 requirements. Extension pages run only code contained in the package.

Google 的规则[豁免沙箱页面](https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements),但审核人员仍必须能看清插件的全部行为。这段文字和测试说明就是为此准备的。

**数据使用**

- 勾选 **Website content**(网站内容):插件下载并显示用户预览的文件。这些文件在用户的电脑上处理,不会发给开发者。
- 其他类型不勾选。
- 勾选全部三项声明。它们都属实:数据不出售、不用于无关用途、不用于信用评估。

**隐私政策网址:** 见第 3 步。这个标签页的回答会显示给用户,必须与隐私政策一致。

## 8. Distribution(分发)标签页

- **付费:** 免费,没有内购。
- **地区:** 所有地区。
- **可见范围:** 见下表。三种都要经过[同样的审核](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution)。

| 可见范围 | 谁能安装 | 优点 | 缺点 |
|---|---|---|---|
| Private(建议先用) | 只有你指定的测试者 | 以很小的风险测试真正的商店版 | 其他人找不到 |
| Unlisted | 任何有链接的人 | 方便分享给少数人 | 搜索不到 |
| Public | 所有人 | 能被搜索和评分 | 任何问题都会影响所有用户 |

测试者在 **Account** 页面填写,只能用个人邮箱地址。

## 9. Test instructions(测试说明)标签页

这个标签页是选填的。粘贴以下文字可以帮助审核人员:

> To test: open https://github.com/mrdoob/three.js/blob/r160/examples/webgl_geometry_cube.html and click "Preview" next to "Raw". No account is needed.
>
> How it works: (1) The viewer reads the HTML file and parses its scripts without running them. (2) It downloads the libraries they name, without cookies or referrer. (3) It embeds everything and shows the page in a sandboxed frame without network access. The list in the top bar shows what was blocked and downloaded.
>
> The code is not minified. The bundled parser, acorn 8.19.2 (vendor/acorn.mjs), is an unmodified copy of the file in the npm package.

## 10. 提交与审核

1. 点 **Submit for Review**。
2. 在对话框中取消勾选自动发布。这样审核通过后,你可以在 [30 天内](https://developer.chrome.com/docs/webstore/publish)自己选择发布时间。超过期限会变回草稿。
3. 等待。[大多数审核](https://developer.chrome.com/docs/webstore/review-process)需要几天,有些需要几周。超过三周请联系开发者支持。
4. 审核通过后,点 **Publish**。

审核可能会更仔细:Google 说明,新开发者、新插件和高权限都会延长审核时间,而 Repo HTML 三项都符合。

**如果被拒绝,** 邮件会给出违规编号,例如"Blue Argon"。请在 [Google 的排查页面](https://developer.chrome.com/docs/webstore/troubleshooting)查找,改正问题,提高版本号后重新提交。可能被问到的问题:

| 问题 | 回答 |
|---|---|
| 外部代码(Blue Argon) | 使用第 7 步的外部代码说明。脚本只在沙箱页面中运行 |
| 为什么需要 `https://*/*`? | 它是可选权限,用户点击后才申请,每次只针对一个网站 |
| 为什么需要 `privacy`? | 只关闭页面预加载,而且只在预览打开期间 |
| 是 GitHub 官方的吗? | 不是。说明中已写明,名称中的"for GitHub"只表示适用对象 |

## 11. 发布之后

1. 从商店安装,并重复第 1 步的检查。
2. 在两份 README 中加上商店链接。
3. 在 Issues 页面和商店中回答问题。

**让用户更容易找到。** Google 说明搜索会使用商店信息中的文字,排名还会参考评分,以及安装与卸载的数量对比。

- 名称和摘要包含用户会输入的词:HTML、preview、GitHub、private、Markdown。
- 请真实用户评分,绝不提供任何回报。
- 不要在说明中重复关键词,Google 会因此下架插件。

## 每个新版本

1. 更新 `extension/manifest.json` 和 `package.json` 中的 `version`,必须[高于上一个版本](https://developer.chrome.com/docs/webstore/update)。
2. 在两份更新记录中各加一条,并同步更新两种语言的文档。
3. 运行 `npm run package` 和 `npm run test:live`。
4. 在 **Package** 标签页点 **Upload New Package** 并提交。每次更新都要重新审核,在此之前用户继续使用旧版本。

**如果某个版本有问题,** 在 **Package** 页面使用 **Roll back to previous version**。上一个版本会[在一分钟内恢复,无需审核](https://developer.chrome.com/docs/webstore/rollback),并使用新的、更高的版本号。这需要至少有两个已发布的版本。
