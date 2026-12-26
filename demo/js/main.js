import { markdown } from './markdown.js';
import { playground } from './playground.js';
import { race } from './race.js';
import { rules } from './rules.js';
import { sky } from './sky.js';
import { space } from './space.js';

for (const part of [markdown, sky, playground, rules, race, space]) part();
