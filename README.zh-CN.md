# Repo HTML – GitHub 网页预览

[![Add to Chrome](https://img.shields.io/badge/Chrome-Add_to_Chrome-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/hgmmapgghedapbjolooafgdklkmjdabd)
[![Chrome 应用商店](https://img.shields.io/chrome-web-store/v/hgmmapgghedapbjolooafgdklkmjdabd)](https://chromewebstore.google.com/detail/hgmmapgghedapbjolooafgdklkmjdabd)
[![MIT 许可证](https://img.shields.io/github/license/sherman-yang/github-html-preview)](LICENSE)

[English](README.md)

Repo HTML 是一个 Chrome 插件,能把 GitHub 上的 HTML 文件(例如测试报告和覆盖率报告)显示成渲染后的网页,私有仓库也可以。GitHub 自己只显示满屏源码,Repo HTML 补上了缺少的 **Preview** 按钮。无需令牌,我们也没有能看到你文件的服务器。

从 Chrome 应用商店安装:https://chromewebstore.google.com/detail/hgmmapgghedapbjolooafgdklkmjdabd

**与众不同之处:** JavaScript 可以运行,但没有网络访问权限。图表、筛选和标签页都能用,而脚本尝试建立的连接会被 Chrome 拦截,目的是让你的数据留在浏览器里。没有任何保护是完美的,预览不信任的页面时请关闭脚本。

**推荐用来查看你自己仓库中的网页。** Markdown 很适合写文字,在 GitHub 上还能画一些图表,但 GitHub 会去掉其中的脚本和自定义样式。HTML 网页能做的多得多:自己的版式和配色、交互式图表、可排序和筛选的表格、标签页和计算器。把这样的网页和代码放在一起,一键就能打开。

![GitHub 上一个 HTML 文件的源码,以及点击 Preview 后渲染出的网页](store/images/1-preview.png)

图中是 [demo/](demo/README.md),一个虚构项目的测试报告。你可以搜索、筛选和排序测试,展开失败详情,再转到覆盖率页面。想试用,请在 GitHub 上打开 [demo/index.html](demo/index.html),点击 **Preview**。

## 功能

- **一键预览。** 在 GitHub 的 Raw 按钮旁边增加蓝色的 Preview 按钮。点击之前不获取任何内容。
- **完整网页。** CSS、图片、字体、脚本和数据文件都从同一仓库、同一提交加载。
- **私有仓库。** 使用你现有的 GitHub 登录状态,无需令牌,无需另外登录。
- **封闭运行。** 脚本运行时没有网络权限。列表会显示拦截了什么、缺少什么、下载了什么。
- **页面跳转。** 同一仓库的页面在预览中打开,支持后退和前进。如果该页面需要新的外部库,点击 **Load libraries**。
- **由你控制。** 可以关闭脚本或外部库,也可以只允许名单中的网站。

## 封闭的原理

1. Repo HTML 先读取页面和所有脚本,包括由其他脚本加载的脚本,但不运行它们。
2. 由插件自己下载其中写明的库,不带 Cookie,也不带你正在看的页面地址。
3. 把所有内容嵌入页面,然后才在没有网络访问权限的框架中运行脚本。

细节见 [DESIGN.zh-CN.md](DESIGN.zh-CN.md);其他网站仍能看到什么,见 [PRIVACY.zh-CN.md](PRIVACY.zh-CN.md)。

## 安装

需要 Chrome 145 或更高版本。两个版本同一时间只用一个。

### 从 Chrome 应用商店安装(推荐)

1. 在 Chrome 应用商店打开 [Repo HTML](https://chromewebstore.google.com/detail/hgmmapgghedapbjolooafgdklkmjdabd)。
2. 点击**添加至 Chrome** 并确认。
3. 在 GitHub 上打开一个 `.html` 文件,点击 **Preview**。

成功了吗?[给这个仓库点一颗星](https://github.com/sherman-yang/github-html-preview)吧。GitHub 的许多排名取决于星标,你的一颗星能帮遇到同样问题的人找到它。

Chrome 会自动更新这个版本。

### 从本文件夹安装

1. 打开 `chrome://extensions`,开启**开发者模式**。
2. 点击**加载未打包的扩展程序**,选择 `extension` 文件夹。
3. 在 GitHub 上打开一个 `.html` 文件,点击 **Preview**。

## 常见问题

### 为什么要在 GitHub 仓库里放网页,而不用 Markdown?

HTML 网页可以互动,而 GitHub 会去掉 Markdown 里的脚本。例如数据分析的结果是一张表格:在网页里点一下列标题就能排序,而 Markdown 表格只能保持你写的顺序。GitHub 会把 CSV 文件显示成可以搜索的表格,网页还能做得更多:排序、筛选,以及放在说明旁边的图表。如果只是文字,Markdown 仍然更简单。

### 为什么 GitHub 显示 HTML 文件的源码,而不是网页?

GitHub 的文件页面显示代码,**Raw** 地址把文件作为纯文本发送,所以里面的内容都不会运行。对陌生文件来说这很合理,但你自己写的报告和演示也因此看不到效果。

### 怎样预览 GitHub 私有仓库里的 HTML 文件?

安装 Repo HTML,在 GitHub 上打开 `.html` 文件,点击 **Raw** 旁边的 **Preview**。它使用 Chrome 中现有的 GitHub 登录状态,无需令牌,也无需另外登录。你能打开的文件,就能预览。

### 我的代码会被发到别处吗?

Repo HTML 不会把你的代码发给我们:我们没有服务器,也没有统计分析。文件来自 GitHub,在你的浏览器里显示。页面写明的库(例如图表库)从库自己的网站下载,这些网站能看到你的 IP 地址和所请求的文件。关闭 **Libraries** 后,Repo HTML 只连接 GitHub。

### 图表和 JavaScript 库能用吗?

只要页面里写明了图表和 JavaScript 库,它们就能在 Repo HTML 里使用。它先读取脚本,下载这些库并放进页面,然后才让页面运行。来自 API 的实时数据不能用,因为页面没有网络权限。

### 能用来看测试报告和覆盖率报告吗?

Repo HTML 能打开已提交到仓库的 HTML 测试报告和覆盖率报告,包括其中的链接、样式表、脚本和 JSON 文件。2026-12-31,Playwright 1.60 的报告和 c8 10.1(由 Istanbul 生成)的覆盖率报告在我们的测试浏览器里可以使用:失败测试的详情能打开,覆盖率页面之间的链接能跳转。只作为构建产物、没有提交的报告无法打开。

### 为什么不用 GitHub Pages?

如果是给别人访问的网站,GitHub Pages 是合适的选择。Repo HTML 不需要设置,也不发布任何内容:只要能在 GitHub 上打开这个文件,并装有插件,就能看到网页。

### 预览不信任的页面安全吗?

请先关闭 **Scripts** 和 **Libraries**。脚本开启时,页面不能使用网络,但没有任何保护是完美的,而且隐藏了某种跳转的页面能让 Chrome 崩溃。两者都写在[不支持的情况](#不支持的情况)里。

### 能预览 PR 或 Gist 吗?

Repo HTML 还不能预览 PR 或 Gist。你可以[投票决定下一步做什么](https://github.com/sherman-yang/github-html-preview/discussions)。

## 不支持的情况

- 需要实时服务器或 API,或需要先构建的页面,例如 React 或 Vue 源码。
- 其他网站的图片、音频和视频。
- 用 `<frameset>` 构建的页面、朗读文字和语音识别。
- 外部库在页面运行中才下载的文件。
- 会再加载其他文件的 Web Worker。
- 需要超过 300 个文件或 50 MB 的页面,以及因文件互相包含而超过 150 MB 的页面。
- 其他网站的大型中文、日文和韩文网页字体。这类页面会使用你电脑上的字体。
- PR 页面和 Gist。
- 其他地址上的 GitHub 服务器,例如公司自建的。Repo HTML 只在 `github.com` 上工作。

**已知缺口:** 页面的 import map 可以把仓库脚本所导入的名称(例如 `@/internal/plan.js`)作为库地址的一部分发给其他网站。对方能看到名称,看不到文件内容。关闭 **Libraries** 即可避免。

**已知问题:** 预览的页面跳转到空白地址 `about:blank` 时,Chrome 本身会崩溃,所有标签页都会关闭。Repo HTML 会拦住页面中直接写明的跳转,但看不到脚本隐藏的跳转,例如用 `eval` 运行的代码。预览不信任的页面时请关闭脚本。

## 设置

| 设置 | 默认 | 含义 |
|---|---|---|
| Run scripts(运行脚本) | 开 | 预览不信任的页面时请关闭。链接仍然可用。 |
| Load libraries from other sites(加载外部库) | 开 | 页面中写明的 JavaScript、CSS 和字体。 |
| Site list(网站名单) | 空 | 空:允许所有网站。有内容:只允许名单中的网站。 |
| Authorized sites(已授权的网站) | 无 | 用于只有经你许可才让插件下载的网站。 |

## 开发

需要 Node.js 22 或更高版本。

```bash
npm ci
npx playwright install chromium
npm test
```

| 命令 | 作用 |
|---|---|
| `npm run lint` | 检查代码风格 |
| `npm test` | 在 Chromium 中运行全部测试,由本机服务器模拟 GitHub、库网站和攻击者 |
| `npm run test:live` | 在真实的 github.com 上试用公开页面 |
| `npm run icons` | 用 `scripts/icon.svg` 生成图标 |
| `npm run store` | 用 `demo/` 中的项目生成商店图片 |
| `npm run form` | 生成 `dist/store-form.html`,商店表单的每个字段一张卡片:写明怎么填,并可复制文字或文件路径 |
| `npm run package` | 检查代码,生成 `dist/repo-html-<版本>.zip`,测试这个安装包,并生成商店表单。还需要 `zip` 和 `unzip` |

插件没有构建步骤:`extension/` 就是最终发布的内容。发布方法见 [store/PUBLISHING.zh-CN.md](store/PUBLISHING.zh-CN.md)。

## 改成你自己的

想用在别的网站上,例如公司的 Git 服务器?与 GitHub 有关的部分不多:`extension/content.js` 找到文件页面并放置按钮,`extension/lib/repository.js` 读取仓库和提交,`extension/lib/sources.js` 下载文件,`extension/lib/address.js` 识别指向仓库的链接。`viewer.js` 和 `bridge.js` 各有几个地址,`manifest.json` 写明了网站。解析和封闭框架可以保持不变。欢迎 fork,也请告诉我结果如何。

## 报告问题

- **某个功能不正常:** 在商店的[支持部分](https://chromewebstore.google.com/detail/hgmmapgghedapbjolooafgdklkmjdabd/support)留言,或[提交 issue](https://github.com/sherman-yang/github-html-preview/issues/new?template=problem.yml),附上能重现问题的公开页面地址,或一个小的示例文件。
- **安全问题,** 例如某个页面能把数据发出去:请不要提交 issue,而是[私密报告](https://github.com/sherman-yang/github-html-preview/security/advisories/new),这样可以在其他人知道之前修复。

请不要包含任何私密内容,例如私有仓库中的代码。

## 支持本项目

- **你在仓库里把什么存成 HTML?** 到[讨论区](https://github.com/sherman-yang/github-html-preview/discussions)告诉我,并投票决定下一步做什么。
- 在 Chrome 应用商店[评分](https://chromewebstore.google.com/detail/hgmmapgghedapbjolooafgdklkmjdabd/reviews),写下真实的评价。
- 告诉把 HTML 文件放在 GitHub 上的朋友。
- [给这个仓库点一颗星](https://github.com/sherman-yang/github-html-preview)。
- 选一个 [good first issue](https://github.com/sherman-yang/github-html-preview/labels/good%20first%20issue)。[贡献指南](CONTRIBUTING.zh-CN.md)用五步说明第一次修改怎么做。

## 许可证

[MIT](LICENSE)。内置的解析器 [acorn](https://github.com/acornjs/acorn) 同样使用 MIT 许可证。

Repo HTML 是独立项目,并非由 GitHub 制作、赞助或认可。GitHub 是 GitHub, Inc. 的商标。
