export const load = async (name) => (await fetch(`data/${name}.json`)).json();

export function make(tag, text = '', name = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  if (name) element.className = name;
  return element;
}

const code = (line) => /\w/.test(line);
export function covered(files) {
  const lines = files.flatMap((file) => file.lines.filter(code)).length;
  const missed = files.flatMap((file) => file.missed).length;
  return Math.round((1 - missed / lines) * 100);
}
export const isCode = code;
