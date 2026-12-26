const COLORS = ['#0b7285', '#e8590c'];

export function drawLines(svg, series) {
  const all = series.flatMap((line) => line.values);
  const [low, high] = [Math.floor(Math.min(...all)) - 1, Math.ceil(Math.max(...all)) + 1];
  const x = (i, count) => 40 + (i * 760) / (count - 1);
  const y = (value) => 220 - ((value - low) * 200) / (high - low);
  let shapes = '';
  for (let tick = low; tick <= high; tick += 3) {
    shapes += `<line x1="40" x2="800" y1="${y(tick)}" y2="${y(tick)}" stroke="#dfe5ee"/><text x="4" y="${y(tick) + 4}">${tick}°</text>`;
  }
  series.forEach(({ name, values }, i) => {
    const points = values.map((value, n) => `${x(n, values.length)},${y(value)}`).join(' ');
    shapes += `<polyline points="${points}" fill="none" stroke="${COLORS[i]}" stroke-width="3" stroke-linejoin="round"/>`;
    shapes += `<text x="808" y="${y(values.at(-1)) + 4}" style="fill:${COLORS[i]};font-weight:600">${name}</text>`;
  });
  series[0].values.forEach((unused, n) => {
    if (n % 2 === 0) shapes += `<text x="${x(n, series[0].values.length) - 8}" y="248">W${27 + n}</text>`;
  });
  svg.innerHTML = shapes;
}
