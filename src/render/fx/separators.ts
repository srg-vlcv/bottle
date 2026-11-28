/**
 * Задача 1: разделение соседних единиц жидкости.
 *
 * Слоты бутылки — фиксированная сетка вдоль оси: граница n лежит на высоте n·layerLen над дном жидкости. Всё считается в
 * фрагментном шейдере единственного меша жидкости из (высота пикселя, число единиц, цвет) — геометрия не пересоздаётся,
 * лишних draw call нет. Состояние доски → uniform'ы (uTop/uCount), остальное — чистая функция от них.
 *
 * Внешний вид границы (снизу вверх): тёмная кромка у верха единицы → зазор (единица короче слота) → светлая нижняя кромка
 * следующей единицы. Цвета производные от цвета самой единицы: тёмный — менее яркий и более насыщенный, светлый — чуть
 * ярче. Ни чисто чёрного, ни чисто белого.
 */
import { Vector3, Vector4 } from 'three';
import { FX } from './config';

/** Объявления + функция applySeparators. Подставляется в LIQ_FS только при включённом модуле. */
export function separatorsGlsl(): string {
  const c = FX.separators.colorblind;
  const f = (v: number): string => v.toFixed(4);
  return /* glsl */ `
uniform float uLen;      // высота слота вдоль оси бутылки (мир. ед.)
uniform vec4 uSep;       // x: зазор (доля слота), y: ширина кромки, z: сила кромки, w: мин. ширина зазора в пикселях
uniform vec3 uSep2;      // x: затемнение, y: насыщенность, z: подсветка нижней кромки
uniform float uLiftW;    // ширина подсветки (доля слота)
#define SEP_CB_GAP ${f(c.gapMul)}
#define SEP_CB_PX ${f(c.minGapPxAdd)}
#define SEP_CB_DARK ${f(c.darkenMul)}
#define SEP_CB_LIFT ${f(c.liftMul)}

// h — высота пикселя вдоль «вверх» (мир. ед., с учётом наклона k), hPx — размер пикселя по h, total — верх жидкости.
vec3 applySeparators(vec3 col, float h, float hPx, float k, float total) {
  float slot = max(uLen * k, 1e-4);
  float u = h / slot;                                  // позиция в слотах
  float px = max(hPx / slot, 1e-5);                    // пиксель в слотах
  float cb = uCB > 0.5 ? 1.0 : 0.0;
  float n = floor(u + 0.5);                            // ближайшая граница слотов
  float s = u - n;                                     // смещение от границы (слоты)
  // граница существует, если выше неё есть жидкость; плавно появляется, пока уровень поднимается через неё
  float act = step(0.5, n) * smoothstep(n, n + 0.12, total / slot);
  float gap = max(uSep.x * mix(1.0, SEP_CB_GAP, cb), (uSep.w + SEP_CB_PX * cb) * px);
  float dark = uSep2.x * mix(1.0, SEP_CB_DARK, cb);

  float lum = dot(col, vec3(0.3, 0.59, 0.11));
  vec3 deep = mix(vec3(lum), col, uSep2.y) * dark;     // тёмный: производный от цвета единицы
  float groove = smoothstep(-gap - px, -gap + px, s) * (1.0 - smoothstep(-px, px, s));
  float edge = smoothstep(-gap - uSep.y, -gap, s) * (1.0 - smoothstep(-gap, -gap + px, s));
  float lift = (1.0 - smoothstep(0.0, uLiftW, s)) * smoothstep(-px, px, s);

  col = mix(col, deep * 1.25, edge * uSep.z * act);                              // тёмная кромка у верха единицы
  col = mix(col, deep * 0.78, groove * act);                                      // зазор
  col = mix(col, mix(col, vec3(lum) + col * 0.9, 0.5) * (1.0 + uSep2.z * mix(1.0, SEP_CB_LIFT, cb)), lift * act); // светлая кромка
  return col;
}
`;
}

/** Uniform'ы разделителей (значения из конфига; на бутылку отличается только layerLen). */
export function separatorUniforms(layerLen: number): Record<string, { value: unknown }> {
  const s = FX.separators;
  return {
    uLen: { value: layerLen },
    uSep: { value: new Vector4(s.gap, s.edgeWidth, s.edgeStrength, s.minGapPx) },
    uSep2: { value: new Vector3(s.darken, s.saturate, s.lift) },
    uLiftW: { value: s.liftWidth },
  };
}

/** Границы слотов (высоты над дном жидкости) для бутылки на cap единиц — внутренние, без дна и верха. Для тестов и метрик. */
export function unitBoundaries(cap: number, layerLen: number): number[] {
  return Array.from({ length: Math.max(0, cap - 1) }, (_, i) => (i + 1) * layerLen);
}

/** Видимая высота зазора в пикселях экрана при данном масштабе (px на мир. ед.): нужна, чтобы проверять «читается ли на телефоне». */
export function gapPixels(layerLen: number, pxPerUnit: number, cb = false): number {
  const s = FX.separators;
  const gap = s.gap * (cb ? s.colorblind.gapMul : 1) * layerLen * pxPerUnit;
  return Math.max(gap, s.minGapPx + (cb ? s.colorblind.minGapPxAdd : 0));
}
