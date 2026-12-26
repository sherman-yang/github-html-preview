# Flockwork

> A made-up project for trying Repo HTML. Open [index.html](index.html) on GitHub and click **Preview**.

Flockwork moves whole flocks of birds with three small rules: keep a distance, fly the same way, stay together.

```js
import { Flock } from './src/flockwork.js';

const flock = new Flock({ count: 900, width: 800, height: 500 });
flock.step(); // once per frame
```

## Options

| Option | Default | What it does |
|---|---|---|
| `separation` | 1.5 | Keep a distance |
| `alignment` | 1 | Fly the same way |
| `cohesion` | 1 | Stay together |
| `radius` | 34 | How far a bird can see |

## Speed

Flockwork sorts birds into a grid, so it doesn't have to check every pair.

## Three dimensions

Set `depth` and the birds use the whole space.
