// Makes dist/store-form.html: one card for every field of the Chrome Web Store dashboard,
// in order, with what to do and a button to copy the text or the file's path.
// The texts come from store/PUBLISHING.md, store/listing/ and the package. The script
// stops if a text is too long for its field or a picture has the wrong size.
// Run: npm run form (npm run package does it too)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url).pathname;
const read = (path) => readFileSync(root + path, 'utf8');
const guide = read('store/PUBLISHING.md');
const { version } = JSON.parse(read('extension/manifest.json'));
const messages = JSON.parse(read('extension/_locales/en/messages.json'));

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
const screenshots = table('**Global screenshots,**').map(([, file, headline]) => [plain(file), headline]);
const languages = table('For each of the other languages,').map(([name, file]) => [name, plain(file)]);
const permissions = table('**Permission justifications**');
const isHost = ([name]) => name.includes('.') || name.includes('*');
const hosts = permissions.filter(isHost).map(([name, text]) => `${plain(name)}: ${text}`).join('\n\n');
const CHINESE = {
  de: '德语', es: '西班牙语', fr: '法语', id: '印度尼西亚语', it: '意大利语', ja: '日语', ko: '韩语', pl: '波兰语',
  pt_BR: '葡萄牙语（巴西）', ru: '俄语', tr: '土耳其语', vi: '越南语', zh_CN: '简体中文', zh_TW: '繁体中文',
};
const codeOf = (file) => /([^/]+)\.txt$/.exec(file)[1];

// ---- Cards ----
// The limits are the counters that the dashboard shows under its fields.
const LIMIT = { description: 16000, privacy: 1000, address: 2048, test: 500 };
const ACTIONS = {
  do: 'Do 操作', paste: 'Paste 粘贴', upload: 'Upload 上传', choose: 'Choose 选择', tick: 'Tick 勾选', empty: 'Leave empty 留空', check: 'Check 核对',
};
const escape = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
let cards = 0;
/** `en` and `zh` say what to do. `value` gets a copy button. */
function card(action, name, zhName, en, zh, { value, limit, image, list = '' } = {}) {
  cards += 1;
  if (limit && value.length > limit) throw new Error(`${name}: ${value.length} characters, but the field takes ${limit}`);
  const isPath = value?.startsWith(root);
  if (isPath && !existsSync(value)) throw new Error(`${name}: ${value} does not exist. Run npm run package first.`);
  const copy = value ? `<div class="v"><pre id="v${cards}">${escape(value)}</pre><button data-v="v${cards}">${isPath ? 'Copy path 复制路径' : 'Copy 复制'}</button></div>` : '';
  const picture = image ? `<a href="../${image}"><img src="../${image}" alt="${escape(name)}"></a>` : '';
  return `<article class="${action}"><header><span class="act">${ACTIONS[action]}</span><h3>${escape(name)} <small>${escape(zhName)}</small></h3>
<label><input type="checkbox" id="c${cards}"> Done 完成</label></header>
<p>${escape(en)}</p><p lang="zh">${escape(zh)}</p>${list}${picture}${copy}</article>`;
}
/** An upload card. Checks the size of the PNG file. */
function upload(name, zhName, path, width, height, en, zh, image) {
  const header = readFileSync(root + path);
  const size = [header.readUInt32BE(16), header.readUInt32BE(20)];
  if (size[0] !== width || size[1] !== height) throw new Error(`${path} has ${size.join('×')} pixels instead of ${width}×${height}`);
  const file = path.split('/').pop();
  return card('upload', name, zhName, `Upload ${file} (${width}×${height}). ${en}`, `上传 ${file}（${width}×${height}）。${zh}`, { value: root + path, image: image ? path : null });
}
const items = (names, mark) => `<ul>${names.map((name) => `<li>${mark} ${escape(name)}</li>`).join('')}</ul>`;
const save = (button = 'Save draft', zh = '右上角的') => card('do', button, '保存', `Click ${button} before you open another tab.`, `切换标签页之前，点击${zh} ${button}。`);

const sections = [
  ['Before you start', '开始之前', 'Outside the item: your Chrome, GitHub and the Account page.', '这些不在插件的填写页面里，而是在你的 Chrome、GitHub 和 Account 页面完成。', [
    card('do', 'Try the extension in your own Chrome', '在自己的 Chrome 里试用', 'In chrome://extensions, turn on Developer mode, click Load unpacked and choose this folder. Preview one public page and one page from a private repository. Remove it again afterwards.', '在 chrome://extensions 开启开发者模式，点“加载未打包的扩展程序”，选择这个文件夹。预览一个公开页面和一个私有仓库中的页面，之后再移除它。', { value: `${root}extension` }),
    card('do', 'Security review', '安全审查', 'Ask a second person to look for ways a page could send data out.', '请另一个人检查，页面是否还有办法把数据发出去。'),
    card('do', 'Make the repository public', '把仓库设为公开', 'Run this command in a terminal. Everyone can then see all files and the whole history. The store needs it, because it must be able to open the privacy policy.', '在终端运行这条命令。之后所有人都能看到全部文件和历史记录。商店必须能打开隐私政策，所以需要这一步。', { value: publish }),
    card('do', 'Private vulnerability reporting', '私密安全报告', 'In the repository on GitHub, open Settings > Advanced Security and click Enable next to this name. It is there only after the repository is public.', '在 GitHub 的仓库中打开 Settings > Advanced Security，在这个名称旁边点 Enable。仓库公开之后才有这一项。', { value: `${addresses['Homepage URL']}/settings` }),
    card('check', 'Privacy policy address', '隐私政策网址', 'Open it in a private window. If you see the policy, the store can see it too.', '在无痕窗口中打开。你能看到隐私政策，商店就也能看到。', { value: addresses['Privacy policy URL'] }),
    card('do', 'Account page', '账号页面', 'In the dashboard, open Account. Fill in the publisher name, verify the contact email and answer the trader question. Under Trusted tester accounts, enter your testers\' email addresses, separated by commas. Turn on the emails for published and staged items.', '在后台打开 Account。填写发布者名称，验证联系邮箱，并回答是否为经营者（trader）。在 Trusted tester accounts 中填写测试者的邮箱，用逗号分隔。并开启“已发布”和“待发布”的邮件通知。', { value: 'https://chrome.google.com/webstore/devconsole' }),
  ]],
  ['Package tab', '安装包', 'In the dashboard, click Add new item, then Choose file.', '在后台点 Add new item，然后点 Choose file。', [
    card('upload', 'Choose file', '选择文件', 'In the file window, press Cmd+Shift+G, paste this path, press Return and click Upload.', '在选择文件的窗口按 Cmd+Shift+G，粘贴这个路径，按回车，然后点 Upload。', { value: `${root}dist/repo-html-${version}.zip` }),
    card('check', 'Version', '版本', `The Package tab must show version ${version}.`, `Package 页面应显示版本 ${version}。`),
  ]],
  ['Store listing tab', '商店信息', 'Go by the name of each field: the order on the dashboard may differ. For every upload: click the area, press Cmd+Shift+G, paste the path and press Return.', '请按字段名称对照，后台的顺序可能不同。每次上传：点击上传区域，按 Cmd+Shift+G，粘贴路径，按回车。', [
    card('choose', 'Current editing language', '当前编辑语言', 'Choose English – en (default).', '选择 English – en (default)。'),
    card('check', 'Title from package', '名称（来自安装包）', 'Nothing to fill in. It must show this name.', '不用填写，应显示这个名称。', { value: messages.extName.message }),
    card('check', 'Summary from package', '简短说明（来自安装包）', 'Nothing to fill in. It must show this text.', '不用填写，应显示这段文字。', { value: messages.extDescription.message }),
    card('paste', 'Description', '介绍', 'Paste the English text.', '粘贴英文介绍。', { value: read('store/listing/en.txt').trim(), limit: LIMIT.description }),
    card('choose', 'Category', '类别', 'Choose Developer Tools.', '选择 Developer Tools。'),
    card('choose', 'Language', '语言', 'Choose English. Skip this if the field is not there.', '选择 English。没有这个字段就跳过。'),
    upload('Store icon', '商店图标', 'extension/icons/icon128.png', 128, 128, 'The folder also holds smaller icons that look the same.', '同一文件夹里还有看起来一样的小图标，不要选错。', true),
    card('empty', 'Global promo video', '全局宣传视频', 'Leave empty.', '留空。'),
    ...screenshots.map(([file, headline], index) => upload(`Global screenshots: picture ${index + 1} of ${screenshots.length}`, `全局截图：第 ${index + 1} 张，共 ${screenshots.length} 张`, file, 1280, 800, `Headline: “${headline}”.`, `图中标题：“${headline}”。`, true)),
    card('empty', 'Localized promo video', '分语言宣传视频', 'Leave empty.', '留空。'),
    card('empty', 'Localized screenshots', '分语言截图', 'Leave empty, although it has a star. The global pictures serve all languages. If you add them here too, the store shows them twice.', '留空，虽然带有星号。全局截图供所有语言使用；这里再加一遍，商店就会显示两次。'),
    upload('Small promo tile', '小宣传图', 'store/images/promo-small.png', 440, 280, 'Optional, but the store ranks items without it lower.', '选填，但没有它的插件在商店里会排在后面。', true),
    upload('Marquee promo tile', '大宣传图', 'store/images/promo-marquee.png', 1400, 560, 'Optional.', '选填。', true),
    card('empty', 'Official URL', '官方网址', 'Leave it as it is.', '保持原样，不用选择。'),
    card('paste', 'Homepage URL', '主页网址', 'Paste this address.', '粘贴这个网址。', { value: addresses['Homepage URL'], limit: LIMIT.address }),
    card('empty', 'Support URL', '支持网址', 'Leave empty, so that messages stay in the Support section of the store.', '留空，让留言留在商店的支持部分。'),
    card('empty', 'Mature content', '成人内容', 'Leave it off.', '保持关闭。'),
    save(),
  ]],
  [`Store listing tab: the other ${languages.length} languages`, `商店信息：其他 ${languages.length} 种语言`, 'For each card: choose the language under Current editing language, then paste the text into Description. Change nothing else.', '每张卡片：在 Current editing language 中选择该语言，把文字粘贴到 Description。其他都不用动。', [
    ...languages.map(([name, file]) => card('paste', `Description: ${name}`, CHINESE[codeOf(file)], `Choose ${name} (${codeOf(file)}), then paste.`, `选择 ${name}（${codeOf(file)}），然后粘贴。`, { value: read(file).trim(), limit: LIMIT.description })),
    save(),
  ]],
  ['Privacy tab', '隐私', 'Users see the data answers on the store page.', '数据相关的回答会显示在商店页面上。', [
    card('paste', 'Single purpose description', '单一用途说明', 'Paste this text.', '粘贴这段文字。', { value: quote('**Single purpose**'), limit: LIMIT.privacy }),
    ...permissions.filter((row) => !isHost(row)).map(([name, text]) => card('paste', `Permission justification: ${plain(name)}`, `权限理由：${plain(name)}`, `Paste this into the field for ${plain(name)}.`, `粘贴到 ${plain(name)} 的字段。`, { value: text, limit: LIMIT.privacy })),
    card('paste', 'Permission justification: host permissions', '权限理由：网站权限', 'Paste the whole text. If there is a field for each site, paste the same whole text into each.', '粘贴整段文字。如果每个网站各有一个字段，每个都粘贴同样的整段文字。', { value: hosts, limit: LIMIT.privacy }),
    card('choose', 'Remote code', '远程代码', 'Choose Yes.', '选择 Yes。'),
    card('paste', 'Remote code: justification', '远程代码：理由', 'Paste this text.', '粘贴这段文字。', { value: quote('**Remote code:**'), limit: LIMIT.privacy }),
    card('tick', 'Data usage: what you collect', '数据使用：收集哪些数据', 'Tick only Website content. Leave the other eight empty.', '只勾选 Website content，其他八项不勾选。', { list: items(['Website content'], '☑') + items(['Personally identifiable information', 'Health information', 'Financial and payment information', 'Authentication information', 'Personal communications', 'Location', 'Web history', 'User activity'], '☐') }),
    card('tick', 'Data usage: three statements', '数据使用：三项声明', 'Read them, then tick all three. They are your own legal statements. The extension does what they say.', '阅读后三项都勾选。这是你本人的法律声明，插件的实际行为与之相符。', { list: items(['I do not sell user data to third parties', 'I do not use or transfer user data for purposes that are unrelated to my item\'s single purpose', 'I do not use or transfer user data to determine creditworthiness or for lending purposes'], '☑') }),
    card('paste', 'Privacy policy URL', '隐私政策网址', 'Paste this address. The repository must be public by now.', '粘贴这个网址。此时仓库必须已经公开。', { value: addresses['Privacy policy URL'], limit: LIMIT.address }),
    save(),
  ]],
  ['Distribution tab', '分发', 'Who can get the extension, and where.', '谁能安装，以及在哪些地区。', [
    card('choose', 'Payments', '付费', 'Choose Free.', '选择 Free。'),
    card('choose', 'Visibility', '可见范围', 'Choose Private, then Only trusted testers. Your testers can try the real store version first. To publish to everyone at once, choose Public instead.', '选择 Private，再选 Only trusted testers，让测试者先试用真正的商店版。如果想直接向所有人发布，就选 Public。'),
    card('choose', 'Regions', '地区', 'Choose All regions.', '选择 All regions。'),
    save(),
  ]],
  ['Test instructions tab', '测试说明', 'Only Google\'s reviewers see this.', '只有 Google 的审核人员能看到。', [
    card('empty', 'Username and Password', '用户名和密码', 'Leave both empty.', '两项都留空。'),
    card('paste', 'Additional instructions', '补充说明', 'Paste this text.', '粘贴这段文字。', { value: quote('## 9. Test instructions tab'), limit: LIMIT.test }),
    save('Save changes', '页面底部的'),
  ]],
  ['Submit', '提交', 'If Submit for review stays grey, check that every tab is filled in and saved.', '如果 Submit for review 一直是灰色，请检查每个标签页是否都已填写并保存。', [
    card('do', 'Submit for review', '提交审核', 'Click it. In the window that opens, clear the checkbox “Publish … automatically after it has passed review”, then confirm.', '点击它。在弹出的窗口中，取消勾选“Publish … automatically after it has passed review”，然后确认。'),
    card('do', 'Publish', '发布', 'When Google\'s approval arrives by email, open the item and publish it within 30 days.', '收到 Google 的批准邮件后，打开这个插件，在 30 天内点击发布。'),
    card('do', 'Switch to Public', '改为公开', 'When your testers are happy, choose Public in the Distribution tab and submit again.', '测试者确认没有问题后，在 Distribution 中选择 Public，再次提交。'),
  ]],
];

// ---- Page ----
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Repo HTML ${version}: store form 商店表单</title><style>
*{box-sizing:border-box}html{scroll-padding-top:64px}body{font:15px/1.5 system-ui,sans-serif;margin:0;background:#f3f6fb;color:#15233f}
main{max-width:820px;margin:0 auto;padding:12px 20px 80px}h1{font-size:25px;margin:20px 0 8px}h2{font-size:20px;margin:44px 0 6px}h3{font-size:16px;margin:0;flex:1}small{font-size:13px;font-weight:500;color:#5b6b88}
p{margin:4px 0}p[lang=zh]{color:#46556f}nav{position:sticky;top:0;z-index:1;background:#15233f;color:#fff;padding:10px 20px;display:flex;gap:14px;align-items:center}
nav progress{flex:1;height:10px;accent-color:#5fd08a}nav b{white-space:nowrap}ol.toc{columns:2;padding-left:22px;margin:12px 0}ol.toc a{color:#174ea6}
article{background:#fff;border:1px solid #d5deec;border-left:5px solid var(--c);border-radius:10px;padding:12px 16px;margin:12px 0}article.done{opacity:.5}
article header{display:flex;gap:12px;align-items:center;margin-bottom:4px}.act{background:var(--c);color:#fff;font-size:12.5px;font-weight:650;border-radius:6px;padding:2px 9px;white-space:nowrap}
.paste{--c:#174ea6}.upload{--c:#7a3fb0}.choose,.tick{--c:#0b7268}.empty{--c:#5d6675}.do{--c:#a84f00}.check{--c:#2f6f3e}
label{white-space:nowrap;font-size:13px;cursor:pointer}.v{display:flex;gap:12px;align-items:flex-start;margin-top:8px}
pre{flex:1;min-width:0;white-space:pre-wrap;overflow-wrap:anywhere;font:13px/1.5 ui-monospace,Menlo,monospace;background:#f3f6fb;border-radius:8px;padding:8px 10px;margin:0;max-height:150px;overflow:auto}
button{border:0;border-radius:8px;padding:9px 14px;background:#174ea6;color:#fff;font:600 14px system-ui,sans-serif;cursor:pointer;white-space:nowrap}button.ok{background:#2f7a4a}
img{display:block;max-width:100%;max-height:300px;border-radius:8px;border:1px solid #d5deec;margin:10px 0}ul{list-style:none;padding:0;margin:8px 0}
</style></head>
<body><nav><b id="count"></b><progress id="bar" max="${cards}" value="0"></progress></nav><main>
<h1>Repo HTML ${version}: Chrome Web Store form</h1>
<p>One card for each field. Do what the coloured label says, then tick <b>Done</b>. Your ticks stay in this browser.</p>
<p lang="zh">每个字段一张卡片。按彩色标签的提示操作，完成后勾选 <b>Done</b>。勾选记录保存在这个浏览器里。</p>
<p>The reasons are in <a href="../store/PUBLISHING.md">store/PUBLISHING.md</a>.</p>
<p lang="zh">详细说明见 <a href="../store/PUBLISHING.zh-CN.md">store/PUBLISHING.zh-CN.md</a>。</p>
<ol class="toc">${sections.map(([name, zh], index) => `<li><a href="#s${index + 1}">${escape(name)} ${escape(zh)}</a></li>`).join('')}</ol>
${sections.map(([name, zh, en, cn, list], index) => `<h2 id="s${index + 1}">${index + 1}. ${escape(name)} <small>${escape(zh)}</small></h2>
<p>${escape(en)}</p><p lang="zh">${escape(cn)}</p>
${list.join('\n')}`).join('\n')}
</main><script>
const KEY = 'repo-html-form-${version}';
const boxes = [...document.querySelectorAll('input[type=checkbox]')];
let done = [];
try { done = JSON.parse(localStorage.getItem(KEY)) ?? []; } catch { /* ticks are not kept */ }
function show() {
  for (const box of boxes) box.closest('article').classList.toggle('done', box.checked);
  const count = boxes.filter((box) => box.checked).length;
  document.getElementById('bar').value = count;
  document.getElementById('count').textContent = count + ' / ' + boxes.length + ' done 已完成';
}
for (const box of boxes) box.checked = done.includes(box.id);
show();
document.addEventListener('change', () => {
  show();
  try { localStorage.setItem(KEY, JSON.stringify(boxes.filter((box) => box.checked).map((box) => box.id))); } catch { /* ticks are not kept */ }
});
document.addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const text = document.getElementById(button.dataset.v).textContent;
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
console.log(`Store form: ${root}dist/store-form.html (${cards} cards)`);
