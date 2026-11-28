/**
 * Задача 2: пузырьки внутри жидкости.
 *
 * Без объектов на пузырёк: все пузырьки считаются в фрагментном шейдере жидкости (цикл по ≤12 константам). Раскладка
 * (полоса, скорость, радиус, дальность пути, фаза) детерминированно генерируется здесь и вшивается в шейдер как const-массивы;
 * во время игры меняются только два uniform'а: uBubN (плотность) и uBubT (собственное время, которое можно заморозить).
 *
 * Поведение пузырька: рождается у дна (плавное появление), медленно поднимается, плавно исчезает — по пути (дальность пути
 * смещена к коротким: плотнее внизу) или у поверхности. Позиция непрерывна во времени (нет ячеек и порогов → нет мерцания),
 * между циклами меняются только невидимые параметры. Пузырёк «живёт» в плоскости оси бутылки (поправка на наклон камеры),
 * поэтому не выходит за стенки; полосы бликов стекла и разделители его приглушают.
 */
import { Vector3, Vector4 } from 'three';
import { B } from '../bottleProfile';
import { CAMERA, FX, type BubbleDensity } from './config';

/** Детерминированный ГПСЧ (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface BubbleSpec { x0: number; speed: number; radius: number; phase: number; travel: number; y0: number; sway: number }

/** Раскладка пузырьков. Любой префикс (для «мало») равномерно покрывает диапазоны — используется low-discrepancy порядок. */
export function bubbleLayout(): BubbleSpec[] {
  const c = FX.bubbles;
  const rnd = rng(c.seed);
  const frac = (v: number): number => v - Math.floor(v);
  const lerp = (a: [number, number], t: number): number => a[0] + (a[1] - a[0]) * t;
  return Array.from({ length: c.max }, (_, i) => {
    const lane = frac(i * 0.381966 + 0.13) * 2 - 1;                       // -1..1, равномерно по префиксу
    return {
      x0: Math.sign(lane || 1) * Math.pow(Math.abs(lane), 1.35) * 0.3,    // ближе к оси: края занимают блики стекла
      speed: lerp(c.speed, frac(i * 0.8191725 + 0.2)),
      radius: lerp(c.radius, Math.pow(frac(i * 0.5698403 + 0.31), 1.5)),
      phase: frac(i * 0.7548776 + 0.05 + rnd() * 0.05),
      travel: lerp(c.travel, Math.pow(frac(i * 0.6180339 + 0.41), c.travelBias)),
      y0: 0.17 + 0.1 * frac(i * 0.43 + 0.2),
      sway: rnd() * 6.28,
    };
  });
}

/** Объявления + функции для LIQ_FS. Вставляется только при включённом модуле. */
export function bubblesGlsl(): string {
  const specs = bubbleLayout();
  const f = (v: number): string => v.toFixed(4);
  const A = specs.map((s) => `vec4(${f(s.x0)}, ${f(s.speed)}, ${f(s.radius)}, ${f(s.phase)})`).join(',\n  ');
  const Bv = specs.map((s) => `vec4(${f(s.travel)}, ${f(s.y0)}, ${f(s.sway)}, 0.0)`).join(',\n  ');
  const n = specs.length;
  return /* glsl */ `
#define BUB_MAX ${n}
uniform float uBubN;     // активных пузырьков (0 — выключено)
uniform float uBubT;     // собственное время пузырьков (останавливается, когда бутылка не видна / приложение в фоне)
uniform float uBubSeed;  // вариация на бутылку
uniform vec4 uBubP;      // x: общая непрозрачность, y: ободок, z: тело, w: блик
uniform vec3 uBubK;      // x: появление, y: исчезновение (доли жизни), z: покачивание
uniform float uTanE;     // tan(угол камеры)
const vec4 BUB_A[BUB_MAX] = vec4[BUB_MAX](
  ${A});
const vec4 BUB_B[BUB_MAX] = vec4[BUB_MAX](
  ${Bv});

float bubHash(float n){ return fract(sin(n * 91.345 + 17.17) * 43758.5453); }
float bubBand(float x, float a, float b, float c, float d){ return smoothstep(a, b, x) * (1.0 - smoothstep(c, d, x)); }

// Вклад пузырьков в точке (xw, yq): x — тело, y — ободок, z — блик. xw — по горизонтали, yq — высота над дном в плоскости оси.
vec3 bubbleField(float xw, float yq, float total, float aa, float t) {
  vec3 acc = vec3(0.0);
  int cnt = int(uBubN + 0.5);
  for (int i = 0; i < BUB_MAX; i++) {
    if (i >= cnt) break;
    vec4 A = BUB_A[i]; vec4 Bq = BUB_B[i];
    float cyc = t / (Bq.x / A.y) + A.w;                // цикл = путь / скорость
    float p = fract(cyc); float id = floor(cyc);
    float j1 = bubHash(float(i) * 3.17 + id * 1.93 + uBubSeed);
    float j2 = bubHash(float(i) * 5.71 + id * 2.41 + uBubSeed * 1.7);
    float r = A.z * (0.8 + 0.45 * j2) * (1.0 + 0.3 * p);            // растёт при подъёме
    float cx = A.x + (j1 - 0.5) * 0.12 + sin(t * 0.8 + Bq.z + id) * uBubK.z;
    float cy = Bq.y + Bq.x * p;
    float dx = xw - cx, dy = yq - cy;
    if (abs(dx) > r * 1.6 || abs(dy) > r * 1.6) continue;
    float life = smoothstep(0.0, uBubK.x, p) * (1.0 - smoothstep(1.0 - uBubK.y, 1.0, p));
    // у поверхности гаснем до того, как пузырёк упрётся в передний край плоскости уровня (он ниже на R·tan(elev))
    float surf = 1.0 - smoothstep(total - 0.36, total - 0.17, cy);
    float w = life * surf * (1.0 - smoothstep(0.30, 0.40, abs(cx)));
    float d = length(vec2(dx, dy));
    float body = 1.0 - smoothstep(r - aa, r + aa, d);
    float rim = smoothstep(r * 0.66, r - aa * 0.5, d) * (1.0 - smoothstep(r - aa * 0.5, r + aa, d));
    float glint = smoothstep(r * 0.26, 0.0, length(vec2(dx, dy) - vec2(-0.38, 0.4) * r));
    acc = max(acc, vec3(body, rim, glint) * w);
  }
  return acc;
}
`;
}

/** Фрагмент main(): нанесение пузырьков на цвет. Нужны: h, hPx, total, hid, vLocal, uUp, col. */
export const BUBBLES_APPLY = /* glsl */ `
  if (uBubN > 0.5 && gl_FrontFacing && hid < 0.5) {
    vec3 rgtB = normalize(vec3(uUp.y, -uUp.x, 0.0001));
    float xw = dot(vLocal, rgtB);
    float yq = h - vLocal.z * uTanE;                               // высота «как у пузырька на оси»: поправка на взгляд сверху
    vec3 bf = bubbleField(xw, yq, total, max(hPx, 0.0006), uBubT);
    // полосы бликов стекла: пузырёк под ними гаснет, чтобы не перекрывать блик
    float glassMask = max(bubBand(xw, 0.20, 0.26, 0.34, 0.41), bubBand(xw, -0.39, -0.34, -0.27, -0.21));
    float a = clamp(bf.x * uBubP.z + bf.y * uBubP.y + bf.z * uBubP.w, 0.0, 1.0) * uBubP.x * (1.0 - 0.9 * glassMask);
    col = mix(col, mix(uBubble, col, 0.2), a);
  }
`;

export function bubbleUniforms(index: number): Record<string, { value: unknown }> {
  const c = FX.bubbles;
  return {
    uBubN: { value: 0 },
    uBubT: { value: 0 },
    uBubSeed: { value: index * 1.37 },
    uBubP: { value: new Vector4(c.alpha, c.rim, c.body, c.glint) },
    uBubK: { value: new Vector3(c.fadeIn, c.fadeOut, c.sway) },
    uTanE: { value: Math.tan(CAMERA.elev) },
  };
}

/** Начальный сдвиг часов пузырьков: соседние бутылки не «дышат» синхронно. */
export const bubbleClockOffset = (index: number): number => index * 5.3 + 2;

/**
 * Настройки и условия работы пузырьков: плотность (выкл/мало/обычно), системное «уменьшить анимацию»,
 * вкладка в фоне. Один экземпляр на сцену; бутылки только читают count/running.
 */
export class BubbleDriver {
  private density: BubbleDensity = 'normal';
  private reduced = false;
  private hidden = false;
  private readonly mq: MediaQueryList | null = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  private readonly onMq = (e: MediaQueryListEvent): void => { this.reduced = e.matches; };
  private readonly onVis = (): void => { this.hidden = document.hidden; };

  constructor() {
    this.reduced = this.mq?.matches ?? false;
    this.hidden = typeof document !== 'undefined' && document.hidden;
    this.mq?.addEventListener('change', this.onMq);
    document.addEventListener('visibilitychange', this.onVis);
  }

  setDensity(d: BubbleDensity): void { this.density = d; }
  get setting(): BubbleDensity { return this.density; }
  /** Сколько пузырьков рисовать сейчас (с учётом системной настройки уменьшения движения). */
  get count(): number {
    if (this.reduced && FX.bubbles.reducedMotion === 'off') return 0;
    return Math.min(FX.bubbles.max, FX.bubbles.count[this.density]);
  }
  /** Часы пузырьков идут, только если они есть и приложение на экране. */
  get running(): boolean { return this.count > 0 && !this.hidden; }

  dispose(): void {
    this.mq?.removeEventListener('change', this.onMq);
    document.removeEventListener('visibilitychange', this.onVis);
  }
}

/** Верхняя граница y центра пузырька (для проверок): выше жидкость скрывает пузырёк за передним краем поверхности. */
export const bubbleSurfaceMargin = (): number => B.R * 0.9 * Math.tan(CAMERA.elev) + FX.bubbles.radius[1];
