// Flockwork: birds that fly together without a leader.
//
// Every bird follows three rules and looks only at its neighbors:
//   separation  keep a little distance
//   alignment   fly in the same direction
//   cohesion    stay with the others

export const DEFAULTS = {
  count: 900,
  width: 800,
  height: 500,
  depth: 0, // more than 0: the flock flies in three dimensions
  separation: 1.5,
  alignment: 1,
  cohesion: 1,
  speed: 2.4,
  radius: 34, // how far a bird can see
  search: 'grid', // 'grid' looks only at nearby cells, 'all' at every bird
  seed: 7,
};
const AXES = [0, 1, 2];

export class Flock {
  #cells = new Int32Array(0); // first bird of each cell, or -1
  #next = new Int32Array(0); // next bird in the same cell, or -1
  #found = new Int32Array(0);
  #pull = null;
  #threats = [];

  constructor(options = {}) {
    this.options = { ...DEFAULTS, ...options };
    this.position = AXES.map(() => new Float32Array(0));
    this.velocity = AXES.map(() => new Float32Array(0));
    this.#resize();
  }

  get count() {
    return this.position[0].length;
  }

  /** Changes options while the flock is flying. */
  set(options) {
    Object.assign(this.options, options);
    if (this.options.count !== this.count) this.#resize();
  }

  /** Draws the whole flock gently toward a point. */
  lead(point, strength = 1) {
    this.#pull = point && { point, strength };
  }

  /** Places a threat. Birds within `reach` flee from it during the next step. */
  scare(point, reach = 90) {
    this.#threats.push({ point, reach });
  }

  /** The birds that bird `i` can see. */
  neighbors(i) {
    this.#sort();
    return [...this.#found.subarray(0, this.#look(i))];
  }

  /** What each rule asks of bird `i`, as vectors [x, y, z]. */
  rules(i) {
    this.#sort();
    return this.#rules(i, this.#look(i));
  }

  /** Moves every bird once. */
  step() {
    const { separation, alignment, cohesion, speed } = this.options;
    const size = this.#size();
    this.#sort();
    const change = AXES.map(() => new Float32Array(this.count));
    for (let i = 0; i < this.count; i += 1) {
      const rules = this.#rules(i, this.#look(i));
      const outside = this.#outside(i);
      for (const a of AXES) {
        const margin = size[a] * 0.12;
        const at = this.position[a][i];
        const wall = at < margin ? 1 - at / margin : at > size[a] - margin ? (size[a] - margin - at) / margin : 0;
        change[a][i] =
          rules.separation[a] * separation + rules.alignment[a] * alignment + rules.cohesion[a] * cohesion +
          outside[a] + (size[a] ? wall * 0.22 * speed : 0);
      }
    }
    for (let i = 0; i < this.count; i += 1) {
      let total = 0;
      for (const a of AXES) {
        this.velocity[a][i] += change[a][i];
        total += this.velocity[a][i] ** 2;
      }
      const now = Math.sqrt(total) || 1;
      const wanted = Math.min(Math.max(now, speed * 0.75), speed * 1.35);
      for (const a of AXES) {
        this.velocity[a][i] *= wanted / now;
        this.position[a][i] += this.velocity[a][i];
      }
    }
    this.#threats = [];
  }

  #size() {
    return [this.options.width, this.options.height, this.options.depth];
  }

  /** Adds or removes birds, and keeps the ones that stay. */
  #resize() {
    const { count, speed, seed } = this.options;
    const size = this.#size();
    let state = seed + this.count * 7919;
    const random = () => {
      state = (state * 16807 + 11) % 2147483647;
      return state / 2147483647;
    };
    const old = this.count;
    for (const a of AXES) {
      for (const [list, start, spread] of [[this.position, 0.3, 0.4], [this.velocity, -0.5, 1]]) {
        const values = new Float32Array(count);
        values.set(list[a].subarray(0, count));
        for (let i = old; i < count; i += 1) values[i] = (start + random() * spread) * (list === this.position ? size[a] : size[a] ? speed * 2 : 0);
        list[a] = values;
      }
    }
    this.#next = new Int32Array(count);
    this.#found = new Int32Array(count);
  }

  /** Sorts the birds into cells as wide as a bird can see. */
  #sort() {
    if (this.options.search !== 'grid') return;
    this.grid = this.#size().map((length) => Math.max(1, Math.ceil(length / this.options.radius)));
    const total = this.grid[0] * this.grid[1] * this.grid[2];
    if (this.#cells.length !== total) this.#cells = new Int32Array(total);
    this.#cells.fill(-1);
    for (let i = 0; i < this.count; i += 1) {
      const cell = this.#cell(0, i) + this.grid[0] * (this.#cell(1, i) + this.grid[1] * this.#cell(2, i));
      this.#next[i] = this.#cells[cell];
      this.#cells[cell] = i;
    }
  }

  #cell(axis, i) {
    const cell = Math.floor(this.position[axis][i] / this.options.radius);
    return Math.min(Math.max(cell, 0), this.grid[axis] - 1);
  }

  /** Lists the birds that bird `i` can see in #found and returns how many there are. */
  #look(i) {
    const [x, y, z] = this.position;
    const reach = this.options.radius ** 2;
    let seen = 0;
    const check = (j) => {
      if (j !== i && (x[i] - x[j]) ** 2 + (y[i] - y[j]) ** 2 + (z[i] - z[j]) ** 2 < reach) {
        this.#found[seen] = j;
        seen += 1;
      }
    };
    if (this.options.search !== 'grid') {
      for (let j = 0; j < this.count; j += 1) check(j);
      return seen;
    }
    const [columns, rows, layers] = this.grid;
    const [cx, cy, cz] = AXES.map((a) => this.#cell(a, i));
    for (let c = Math.max(cz - 1, 0); c <= Math.min(cz + 1, layers - 1); c += 1) {
      for (let b = Math.max(cy - 1, 0); b <= Math.min(cy + 1, rows - 1); b += 1) {
        for (let a = Math.max(cx - 1, 0); a <= Math.min(cx + 1, columns - 1); a += 1) {
          for (let j = this.#cells[a + columns * (b + rows * c)]; j >= 0; j = this.#next[j]) check(j);
        }
      }
    }
    return seen;
  }

  #rules(i, seen) {
    const separation = [0, 0, 0];
    const alignment = [0, 0, 0];
    const cohesion = [0, 0, 0];
    if (!seen) return { separation, alignment, cohesion };
    const personal = this.options.radius * 0.45;
    for (let k = 0; k < seen; k += 1) {
      const j = this.#found[k];
      const dx = this.position[0][i] - this.position[0][j];
      const dy = this.position[1][i] - this.position[1][j];
      const dz = this.position[2][i] - this.position[2][j];
      const distance = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.01;
      const push = distance < personal ? (1 - distance / personal) / distance : 0;
      separation[0] += dx * push;
      separation[1] += dy * push;
      separation[2] += dz * push;
      for (const a of AXES) {
        alignment[a] += this.velocity[a][j];
        cohesion[a] += this.position[a][j];
      }
    }
    for (const a of AXES) {
      separation[a] *= 0.12;
      alignment[a] = (alignment[a] / seen - this.velocity[a][i]) * 0.09;
      cohesion[a] = (cohesion[a] / seen - this.position[a][i]) * 0.008;
    }
    return { separation, alignment, cohesion };
  }

  /** What acts on bird `i` besides its neighbors: the point to follow, and threats. */
  #outside(i) {
    const result = [0, 0, 0];
    const add = (point, strength) => {
      const way = AXES.map((a) => (point[a] ?? 0) - this.position[a][i]);
      const distance = Math.hypot(...way) || 1;
      for (const a of AXES) result[a] += (way[a] / distance) * strength(distance);
    };
    if (this.#pull) add(this.#pull.point, () => 0.05 * this.#pull.strength);
    for (const { point, reach } of this.#threats) {
      add(point, (distance) => (distance < reach ? -1.1 * (1 - distance / reach) : 0));
    }
    return result;
  }
}
