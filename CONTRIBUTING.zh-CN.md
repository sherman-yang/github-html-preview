# 参与贡献

[English](CONTRIBUTING.md)

谢谢你关注这个项目。不写代码也能帮忙:一个想法、一个问题,或者一个显示不对的页面,都同样有用。

## 想法和问题

- [提一个想法](https://github.com/sherman-yang/github-html-preview/issues/new?template=idea.yml)。说说你最近一次什么时候需要它,这比完整的方案更有帮助。
- [报告问题](https://github.com/sherman-yang/github-html-preview/issues/new?template=problem.yml),最好附上能重现问题的公开页面。
- 其他内容可以到[讨论区](https://github.com/sherman-yang/github-html-preview/discussions)提问或聊聊。

任何语言都可以。请不要包含私有仓库中的任何内容,截图里也不要。如果某个页面能把数据发出去,请[私密报告](https://github.com/sherman-yang/github-html-preview/security/advisories/new),以便在别人知道之前修复。

## 第一次修改

1. 选一个 [good first issue](https://github.com/sherman-yang/github-html-preview/labels/good%20first%20issue),或者改一处你觉得不顺手的地方。较大的改动请先开 issue,免得白费功夫。
2. Fork 仓库,在 `chrome://extensions` 里用**加载未打包的扩展程序**加载 `extension` 文件夹。不需要构建。
3. 修改代码,点击插件的刷新按钮,再重新加载 GitHub 页面试用。
4. 运行测试,需要 Node.js 22 或更高版本:

   ```bash
   npm ci
   npx playwright install chromium
   npm test
   ```

5. 提交 pull request,说明对用户有什么变化。没做完也可以,写明就行。

其他命令见 [README](README.zh-CN.md#开发),预览的生成和封闭方式见[设计文档](DESIGN.zh-CN.md)。

## 怎样的改动容易被接受

- 只做一件事。
- 修复要附带测试,而且没有这个修复时测试会失败。
- 不向任何地方发送数据,也不需要新权限。如果确实需要,请说明原因。
- 修改 `bridge.js` 或 `lib/` 时,说明封闭为什么仍然有效。
- README 与新的行为一致。不写中文的话,中文部分留给我。
