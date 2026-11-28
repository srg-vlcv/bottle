/**
 * Задача 4: метки ёмкости — риски на стекле по числу единиц.
 *
 * Рисуются в шейдере переднего стекла (ноль новых draw call) в узкой полосе у правого края, между бликом и кромкой.
 * Риска n лежит на высоте BOTTOM + n·layerLen — это ровно те же слоты, что у разделителей жидкости, поэтому метки сами
 * масштабируются с ёмкостью бутылки (разная вместимость в главе 3). Верхняя риска (n = cap, «полная») длиннее.
 * Вид «травлёного стекла»: светлая полупрозрачная линия + тонкая тёмная подложка снизу — читается и на светлой, и на тёмной
 * жидкости, но слабее самой жидкости. Полоса задаётся по ЛОКАЛЬНОЙ нормали, поэтому метки остаются на своей стороне бутылки
 * при наклоне. Под подсветкой выбранной бутылки/подсказки риски гасятся (uMarkDim), чтобы не спорить со свечением.
 */
import { B } from '../bottleProfile';
import { FX } from './config';

const f = (v: number): string => v.toFixed(4);

export function marksGlsl(): string {
  const m = FX.marks;
  return /* glsl */ `
uniform float uMarkBottom; uniform float uMarkLen; uniform float uMarkN; uniform float uMarkDim;
varying float vLx;
// Риски: вклад в (цвет, альфа) стекла. Только лицевая сторона.
void applyMarks(inout vec3 col, inout float a){
  float fp = max(fwidth(vY), 1e-4);                         // размер пикселя по высоте
  float u = (vY - uMarkBottom) / max(uMarkLen, 1e-3);
  float n = floor(u + 0.5);
  float s = (u - n) * uMarkLen;                             // расстояние до риски (мир. ед.)
  float valid = step(0.5, n) * step(n, uMarkN + 0.5) * step(0.0, vLx);
  float major = step(uMarkN - 0.5, n);
  float zIn = mix(${f(m.zone[1] + (m.zone[0] - m.zone[1]) * 0.7)}, ${f(m.zone[0])}, major);   // длина: от края внутрь
  float along = smoothstep(zIn - 0.03, zIn, vLx) * (1.0 - smoothstep(${f(m.zone[1])}, ${f(m.zone[1] + 0.03)}, vLx));
  float th = max(${f(m.thicknessPx)} * fp, 0.0035) * 0.5;
  float line = 1.0 - smoothstep(th, th + fp, abs(s));
  float under = 1.0 - smoothstep(th, th + fp, abs(s + th + fp * 0.9));   // подложка сразу под риской
  float k = valid * along * uMarkDim;
  float aD = under * (1.0 - line) * k * ${f(m.shadowAlpha)};
  float aL = line * k * ${f(m.alpha)} * mix(0.75, 1.0, major);
  col = mix(col, vec3(0.04, 0.07, 0.12), aD / max(a + aD, 1e-3)); a = a + aD * (1.0 - a);
  col = mix(col, vec3(0.97, 0.99, 1.0), aL / max(a + aL, 1e-3)); a = a + aL * (1.0 - a);
}
`;
}

export const MARKS_APPLY = '  if (uBack < 0.5) applyMarks(col, a);\n';

/** uniform'ы меток: ёмкость и высота слота своя у каждой бутылки (в смешанных ёмкостях слот другой). */
export function marksUniforms(cap: number, layerLen: number): Record<string, { value: number }> {
  return { uMarkBottom: { value: B.BOTTOM }, uMarkLen: { value: layerLen }, uMarkN: { value: cap }, uMarkDim: { value: 1 } };
}

/** Множитель яркости рисок под подсветкой (glow — сумма подсветки выбранной/подсказанной бутылки). */
export const marksDim = (glow: number): number => 1 - FX.marks.glowDim * Math.min(1, Math.max(0, glow * 2.5));

/** Высоты рисок над дном жидкости (1..cap) — для тестов. */
export const markHeights = (cap: number, layerLen: number): number[] => Array.from({ length: cap }, (_, i) => B.BOTTOM + (i + 1) * layerLen);
