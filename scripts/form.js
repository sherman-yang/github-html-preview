// Makes dist/store-form.html: every field of the Chrome Web Store dashboard in order,
// with a button to copy it. The texts come from store/PUBLISHING.md and store/listing/.
// Run: npm run form (npm run package does it too)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url).pathname;
const read = (path) => readFileSync(root + path, 'utf8');
const guide = read('store/PUBLISHING.md');
const { version } = JSON.parse(read('extension/manifest.json'));

// ---- Texts from the guide ----
const missing = (what) => {
  throw new Error(`store/PUBLISHING.md has no ${what}`);
};
const after = (heading) => {
  const start = guide.indexOf(heading);
  return start < 0 ? missing(heading) : guide.slice(start + heading.length);
};
/** The first quoted text after a heading. */
const quote = (heading) => {
  const lines = /(?:^>.*\n)+/m.exec(after(heading))?.[0] ?? missing(`text after ${heading}`);
  return lines.replace(/^> ?/gm, '').trim();
};
/** The rows of the first table after a heading, without its title row. */
const table = (heading) => {
  const rows = /(?:^\|.*\n)+/m.exec(after(heading))?.[0] ?? missing(`table after ${heading}`);
  return rows.trim().split('\n').slice(2).map((row) => row.split('|').slice(1, -1).map((cell) => cell.trim()));
};
const plain = (text) => text.replaceAll('`', '');

const addresses = Object.fromEntries(table('## 3. Public addresses').map(([field, address]) => [field, plain(address)]));
const publish = /```bash\n(.*)\n```/.exec(after('## 3. Public addresses'))?.[1] ?? missing('command to make the repository public');
const languages = table('For each language, choose it').map(([name, file]) => [name, plain(file)]);
const permissions = table('**Permission justifications**');
const isHost = ([name]) => name.includes('.') || name.includes('*');
const hosts = permissions.filter(isHost).map(([name, text]) => `${plain(name)}: ${text}`).join('\n\n');
const CHINESE = {
  de: '德语', en: '英语', es: '西班牙语', fr: '法语', id: '印度尼西亚语', it: '意大利语', ja: '日语', ko: '韩语', pl: '波兰语',
  pt_BR: '葡萄牙语（巴西）', ru: '俄语', tr: '土耳其语', vi: '越南语', zh_CN: '简体中文', zh_TW: '繁体中文',
};
const codeOf = (file) => /([^/]+)\.txt$/.exec(file)[1];

// ---- Page ----
const escape = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
let fields = 0;
const field = (label, text) => {
  fields += 1;
  return `<div class="f"><div class="h"><b>${escape(label)}</b><button data-t="t${fields}">Copy 复制</button></div><pre id="t${fields}">${escape(text)}</pre></div>`;
};
const pick = (label, value) => `<div class="f pick"><b>${escape(label)}</b><span>${escape(value)}</span></div>`;
const note = (text) => `<p>${escape(text)}</p>`;
const images = (names) => `<div class="g">${names.map((name) => `<figure><a href="../store/images/${name}"><img src="../store/images/${name}" alt=""></a><figcaption>${name}</figcaption></figure>`).join('')}</div>`;
const screenshots = ['1-preview.png', '2-interactive.png', '3-one-click.png', '4-sealed.png', '5-control.png'];

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Repo HTML ${version}: store form 商店表单</title><style>
body{font:15px/1.5 system-ui,sans-serif;max-width:760px;margin:32px auto;padding:0 20px;background:#f3f6fb;color:#15233f}
h1{font-size:24px}h2{font-size:18px;margin:32px 0 8px}.f{background:#fff;border:1px solid #d5deec;border-radius:10px;padding:10px 14px;margin:10px 0}
.h{display:flex;justify-content:space-between;align-items:center;gap:12px}.pick{display:flex;gap:16px;justify-content:space-between}.pick span{text-align:right}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font:13px/1.5 system-ui,sans-serif;color:#50607d;margin:6px 0 0;max-height:110px;overflow:auto}
button{border:0;border-radius:8px;padding:7px 14px;background:#174ea6;color:#fff;font-weight:600;cursor:pointer;white-space:nowrap}button.ok{background:#2f7a4a}
.g{display:flex;flex-wrap:wrap;gap:10px}figure{margin:0;width:136px}img{width:100%;border-radius:6px}figcaption{font-size:12px;color:#50607d}
</style></head>
<body><h1>Repo HTML ${version}: Chrome Web Store form 商店表单</h1>
${note('Copy each field into the dashboard, from top to bottom. The full guide is store/PUBLISHING.md. 从上到下，把每一项复制到后台。完整说明见 store/PUBLISHING.zh-CN.md。')}
<h2>1. Before you start 开始之前</h2>
${note('Finish steps 1 and 2 of the guide first: the checks and the developer account. Then make the repository public, because the store must be able to open the privacy policy. This shows all files and the whole history to everyone. 先完成指南的第 1、2 步：发布前检查和开发者账号。然后把仓库设为公开，因为商店要能打开隐私政策。这会向所有人公开全部文件和历史记录。')}
${field('Command: make the repository public 把仓库设为公开的命令', publish)}
${field('Dashboard 开发者后台', 'https://chrome.google.com/webstore/devconsole')}
<h2>2. Upload 上传</h2>
${note('Click "Add new item" and choose the ZIP. In the file window on a Mac, press Cmd+Shift+G and paste the path. 点 "Add new item" 并选择 ZIP。在 Mac 的选择文件窗口按 Cmd+Shift+G，粘贴路径。')}
${field('ZIP file ZIP 文件', `${root}dist/repo-html-${version}.zip`)}
<h2>3. Store listing 商店信息</h2>
${note('The name and the summary come from the package. 名称和简短说明来自安装包。')}
${field('Description (English) 英文介绍', read('store/listing/en.txt').trim())}
${pick('Category 类别', 'Developer Tools')}${pick('Language 语言', 'English')}
${field('Store icon 商店图标', `${root}extension/icons/icon128.png`)}
${field('Folder with the images 图片文件夹', `${root}store/images`)}
${note('Screenshots, in this order. 截图，按这个顺序上传。')}${images(screenshots)}
${note('Small promo tile, then marquee. 小宣传图，然后是大宣传图。')}${images(['promo-small.png', 'promo-marquee.png'])}
${field('Homepage URL 主页', addresses['Homepage URL'])}
${field('Support URL 支持链接', addresses['Support URL'])}
${pick('Mature content 成人内容', 'No 否')}
<h2>4. Privacy 隐私</h2>
${field('Single purpose 单一用途', quote('**Single purpose**'))}
${permissions.filter((row) => !isHost(row)).map(([name, text]) => field(`Justification 理由: ${plain(name)}`, text)).join('\n')}
${field('Justification 理由: host permissions 网站权限', hosts)}
${note('If the dashboard shows one field for each site, paste only the matching paragraph. 如果后台为每个网站单独显示一个字段，只粘贴对应的那一段。')}
${pick('Remote code 远程代码', 'Yes 是')}
${field('Remote code: explanation 远程代码的说明', quote('**Remote code:**'))}
${pick('Data usage: tick only this one 数据使用：只勾选这一项', 'Website content')}
<div class="f"><b>Three certifications 三项声明</b>${note('These are your own legal statements, so read them before ticking. The extension matches them: data is not sold, not used for unrelated purposes and not used for credit decisions. 这是你本人的法律声明，请先阅读再勾选。插件的实际行为与之相符：不出售数据，不用于无关用途，不用于信用评估。')}</div>
${field('Privacy policy URL 隐私政策链接', addresses['Privacy policy URL'])}
<h2>5. Distribution 分发</h2>
${pick('Price 价格', 'Free of charge 免费')}${pick('Regions 地区', 'All regions 所有地区')}
${pick('Visibility 可见范围', 'Private first, Public after your testers agree 先选 Private，测试者确认后再改为 Public')}
<h2>6. Test instructions 测试说明</h2>
${field('Instructions 说明', quote('## 9. Test instructions tab'))}
<h2>7. Other languages 其他语言</h2>
${note('Change the language at the top of the store listing, then paste its description. 在商店信息顶部切换语言，再粘贴对应的介绍。')}
${languages.filter(([, file]) => codeOf(file) !== 'en').map(([name, file]) => field(`${name} ${CHINESE[codeOf(file)]}`, read(file).trim())).join('\n')}
<h2>8. Submit 提交</h2>
${note('Click "Submit for Review" and clear the checkbox for automatic publishing. You then choose the moment yourself, within 30 days after approval. 点 "Submit for Review"，并取消勾选自动发布。审核通过后 30 天内，由你自己决定何时发布。')}
<script>
document.addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const text = document.getElementById(button.dataset.t).textContent;
  let ok = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    document.body.append(area);
    area.select();
    ok = document.execCommand('copy');
    area.remove();
  }
  button.textContent = ok ? 'Copied 已复制' : 'Select it by hand 请手动选中';
  button.classList.toggle('ok', ok);
});
</script></body></html>
`;
mkdirSync(`${root}dist`, { recursive: true });
writeFileSync(`${root}dist/store-form.html`, html);
console.log(`Store form: ${root}dist/store-form.html (${fields} fields)`);
