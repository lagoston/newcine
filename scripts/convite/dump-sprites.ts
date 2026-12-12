import { robotGrid, zimaGrid, kernelGrid } from '../../src/components/popcorn/sprites';
const out: Record<string, { w: number; h: number; cells: (string | null)[] }> = {};
for (const [k, g] of Object.entries({ robot0: robotGrid(0), robot1: robotGrid(1), zima0: zimaGrid(0), zima1: zimaGrid(1), kernel: kernelGrid() })) out[k] = { w: g.w, h: g.h, cells: g.cells };
console.log(JSON.stringify(out));
