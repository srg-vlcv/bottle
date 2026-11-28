/**
 * Dev-стенд: поднимает GameScene на готовой доске. Параметры URL:
 *   preset = same | mixed | hidden | caps | locked | full     (готовые доски)
 *   rows   = "0.0.1.1;2.3;;4" — своя доска (слои снизу вверх, бутылки через «;»), cap = вместимость (по умолчанию 4)
 *   theme  = lab | winter | ocean | autumn | fireplace
 *   cb=1   — режим для дальтоников
 *   sel=2  — выбрать бутылку (подъём + подсветка)
 *   pour=2>5 — выполнить переливание
 *   fx=-bubbles,-neck | fx=none | fx=only:separators — включение модулей
 * В window.H лежат scene и вспомогательные функции для скриптов проверки.
 */
import '../src/style.css';
import { getTheme } from '../src/content/themes';
import { applyMove, boardFromRows } from '../src/core/rules';
import type { Board } from '../src/core/types';
import { GameScene } from '../src/render/scene';
import { FX, type FxModule } from '../src/render/fx/config';

const q = new URLSearchParams(location.search);
// fx=-separators,-bubbles — выключить модули; fx=none — все выключены (исходный вид); fx=only:neck — только один
const fxParam = q.get('fx');
if (fxParam) {
  const all = Object.keys(FX.enabled) as FxModule[];
  if (fxParam === 'none') all.forEach((m) => (FX.enabled[m] = false));
  else if (fxParam.startsWith('only:')) all.forEach((m) => (FX.enabled[m] = m === fxParam.slice(5)));
  else for (const t of fxParam.split(',')) if (t.startsWith('-')) FX.enabled[t.slice(1) as FxModule] = false;
}
const theme = getTheme(q.get('theme') ?? 'lab');
for (const [k, v] of Object.entries(theme.css)) document.documentElement.style.setProperty(`--${k}`, v);

const PRESETS: Record<string, () => Board> = {
  // соседние единицы одного цвета — главный случай задачи 1
  same: () => boardFromRows([[0, 0, 0, 1], [2, 2, 3, 3], [4, 4, 4, 4], [1, 1, 0, 0], [5, 5, 5, 2], [3, 3, 2, 2], [6, 6, 6, 6], []], 4),
  mixed: () => boardFromRows([[0, 3, 5, 1], [5, 1, 0, 3], [1, 5, 3, 0], [], []], 4),
  full: () => boardFromRows([[0, 0, 0, 0], [1, 1, 1, 1], [2, 2, 2, 2], [3, 3, 3, 3], [4, 4, 4, 4]], 4),
  hidden: () => ({
    bottles: [
      { cap: 4, layers: [0, 1, 2, 2], hidden: 2 }, { cap: 4, layers: [1, 0, 0, 3], hidden: 3 }, { cap: 4, layers: [3, 3, 1, 2], hidden: 1 },
      { cap: 4, layers: [] }, { cap: 4, layers: [] },
    ],
  }),
  caps: () => ({
    bottles: [
      { cap: 3, layers: [0, 0, 1] }, { cap: 5, layers: [2, 2, 2, 3, 3] }, { cap: 6, layers: [1, 1, 1, 0, 0, 4] }, { cap: 4, layers: [4, 4] }, { cap: 8, layers: [5, 5, 5, 5, 6, 6, 6, 6] }, { cap: 4, layers: [] },
    ],
  }),
  locked: () => ({
    bottles: [
      { cap: 4, layers: [0, 0, 0, 1] }, { cap: 4, layers: [1, 1, 1, 0] }, { cap: 4, layers: [2, 2, 3, 3], locked: true, lockedBy: 0 }, { cap: 4, layers: [] },
    ],
  }),
};

function parseRows(s: string): Board {
  const cap = Number(q.get('cap') ?? 4);
  return boardFromRows(s.split(';').map((r) => (r === '' ? [] : r.split('.').map(Number))), cap);
}

let board: Board = q.get('rows') ? parseRows(q.get('rows')!) : (PRESETS[q.get('preset') ?? 'same'] ?? PRESETS.same!)();

const scene = new GameScene(document.getElementById('stage')!, theme, () => undefined);
scene.setColorblind(q.get('cb') === '1');
scene.setBoard(board);
if (q.get('sel')) scene.select(Number(q.get('sel')));

const H = {
  scene,
  get board() { return board; },
  setBoard(b: Board) { board = b; scene.setBoard(b); },
  async pour(from: number, to: number) {
    const r = applyMove(board, from, to);
    if (!r) return false;
    const before = board; board = r.board;
    await scene.pour(before, r.move, r.board);
    return true;
  },
  stats: () => scene.stats(),
};
(window as unknown as { H: typeof H }).H = H;

if (q.get('pour')) { const [a, b] = q.get('pour')!.split('>').map(Number); setTimeout(() => void H.pour(a!, b!), 300); }
