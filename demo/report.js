import { drawLines } from './chart.js';

const data = await (await fetch('data/readings.json')).json();

document.getElementById('cards').innerHTML = data.cards.map(([value, label]) => `<div><b>${value}</b><span>${label}</span></div>`).join('');
document.querySelector('#stations tbody').innerHTML = data.stations
  .map(([name, count, uptime, status]) => `<tr><td>${name}</td><td>${count.toLocaleString('en')}</td><td>${uptime}%</td><td class="${status}">${status === 'ok' ? 'Healthy' : 'Watch'}</td></tr>`)
  .join('');
drawLines(document.getElementById('chart'), data.series);
