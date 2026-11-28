/**
 * Задача 3: горлышко и читаемость глубины.
 *
 * Один меш (один draw call) вместо торуса-ободка: объединены
 *   part 0 — внутренняя стенка горлышка. Видна только ДАЛЬНЯЯ половина (local z < 0) — «стекло изнутри», тёмное, с затуханием
 *            вглубь; под линией переднего края лежит мягкая тень (внутри горлышка);
 *   part 1 — ободок (закатанный край) заметной толщины. Передний край (local z > 0) толще, светлее, с бликом сверху; дальний —
 *            тоньше, темнее и холоднее. Переход плавный по окружности, поэтому правый/левый края не «ломаются».
 *
 * «Ближе / дальше» определяется знаком локальной z. Бутылка наклоняется только вокруг оси z (поворот в плоскости экрана),
 * поэтому знак z совпадает с мировым и при наклоне, и при выходе вперёд. Камера одна на все бутылки (CAMERA.elev): эллипсы
 * дна, поверхности жидкости и устья — сечения одних и тех же окружностей этой камерой, поэтому согласованы автоматически.
 */
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, LatheGeometry, Mesh, ShaderMaterial, TorusGeometry, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { B } from '../bottleProfile';
import { CAMERA, FX } from './config';

const f = (v: number): string => v.toFixed(4);
export const RIM_Y = B.H - 0.01;
const innerWallR = (): number => B.NECK_R - FX.neck.wall;

export function neckGeometry(): BufferGeometry {
  const n = FX.neck;
  const wall = new LatheGeometry([new Vector2(innerWallR(), B.H - n.depth), new Vector2(innerWallR(), RIM_Y + 0.01)], 48);
  const rim = new TorusGeometry(n.rimRadius, n.rimTube, 16, 56);
  rim.rotateX(Math.PI / 2);
  rim.scale(1, n.rimSquash, 1);
  rim.translate(0, RIM_Y, 0);
  const tag = (g: BufferGeometry, v: number): void => { g.setAttribute('aPart', new Float32BufferAttribute(new Float32Array(g.getAttribute('position')!.count).fill(v), 1)); };
  tag(wall, 0); tag(rim, 1);
  const merged = mergeGeometries([wall, rim], false)!;
  wall.dispose(); rim.dispose();
  return merged;
}

export const NECK_VS = (): string => /* glsl */ `
attribute float aPart;
varying vec3 vN; varying vec3 vL; varying float vPart;
void main(){
  vec3 pos = position;
  if (aPart > 0.5) {                                   // ободок: передний край толще, дальний тоньше
    vec2 d = normalize(position.xz + vec2(1e-5));
    vec3 c = vec3(d.x * ${f(FX.neck.rimRadius)}, ${f(RIM_Y)}, d.y * ${f(FX.neck.rimRadius)});
    float nearK = smoothstep(-0.6, 0.6, position.z / ${f(FX.neck.rimRadius)});
    pos = c + (position - c) * mix(${f(FX.neck.farThickness)}, ${f(FX.neck.nearThickness)}, nearK);
  }
  vN = normalize(normalMatrix * normal); vL = pos; vPart = aPart;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}`;

export const NECK_FS = (): string => {
  const n = FX.neck;
  return /* glsl */ `
uniform vec3 uTint; uniform float uTanE; uniform float uUpY;
varying vec3 vN; varying vec3 vL; varying float vPart;
void main(){
  if (vPart < 0.5) {
    // ---- внутренняя стенка: видна дальняя половина, изнутри
    if (vL.z > 0.0) discard;
    float dy = max(${f(RIM_Y)} - vL.y, 0.0);                       // глубина под краем
    float zr = -vL.z;
    vec3 base = mix(vec3(0.42, 0.52, 0.6), uTint * 0.65, 0.55);
    vec3 col = mix(base * 1.1, base * 0.6, smoothstep(0.0, ${f(n.depth)}, dy)) * ${f(n.farDarken)};
    col += vec3(0.18, 0.22, 0.26) * (1.0 - smoothstep(0.0, 0.08, dy)); // верх дальней стенки пойман светом сверху
    // тень внутри горлышка под передним краем: на этой высоте дальняя стенка уходит за линию переднего края (2·z·tan(elev))
    float arc = 2.0 * zr * uTanE;
    float shd = smoothstep(arc - 0.04, arc + 0.02, dy) * (1.0 - smoothstep(arc + 0.02, arc + ${f(n.shadowDepth)}, dy));
    shd *= smoothstep(0.7, 0.95, uUpY);                              // при наклоне бутылки тень не нужна
    col *= 1.0 - ${f(n.shadow)} * shd;
    float graze = smoothstep(0.5, 1.0, abs(vL.x) / ${f(innerWallR())});
    float a = ${f(n.farAlpha)} * (1.0 - smoothstep(${f(n.depth * 0.3)}, ${f(n.depth)}, dy)) * (0.75 + 0.25 * graze);
    a = max(a, shd * ${f(n.shadow * 0.35)} * (1.0 - smoothstep(${f(n.depth * 0.8)}, ${f(n.depth)}, dy)));
    gl_FragColor = vec4(col, clamp(a, 0.0, 0.95));
  } else {
    // ---- ободок
    vec3 nrm = normalize(vN);
    float nearK = smoothstep(-0.35, 0.55, vL.z / ${f(n.rimRadius)});    // 0 — дальний край, 1 — передний
    float ang = 1.0 - abs(nrm.z);
    float top = smoothstep(-0.1, 0.9, nrm.y);
    vec3 thick = mix(uTint * 0.8, vec3(0.6, 0.85, 0.83), 0.55);
    vec3 farC = mix(thick * 0.52, thick, 0.3) + vec3(0.08, 0.1, 0.12) * top;       // дальний: темнее и холоднее
    vec3 nearC = mix(thick * 0.9, vec3(0.92, 0.97, 1.0), 0.35 * top + 0.25 * ang); // передний: светлее
    vec3 col = mix(farC, nearC, nearK);
    vec3 rv = reflect(vec3(0.0, 0.0, -1.0), nrm);
    float sp1 = pow(max(dot(rv, normalize(vec3(-0.4, 0.8, 0.5))), 0.0), 16.0);
    float sp2 = pow(max(dot(rv, normalize(vec3(0.55, 0.55, 0.6))), 0.0), 30.0);
    float streak = smoothstep(0.8, 0.98, nrm.y) * smoothstep(0.1, 0.7, vL.z / ${f(n.rimRadius)});
    col += (sp1 + sp2 * 0.6) * ${f(n.rimHighlight)} * mix(0.12, 1.0, nearK) + streak * 0.35 * ${f(n.rimHighlight)};
    col *= 1.0 - 0.3 * smoothstep(0.1, -0.7, nrm.y) * nearK;       // нижняя сторона переднего края — в тени
    col *= 1.0 + ${f(n.topLight)} * top * nearK;                   // мягкий верхний свет
    float a = mix(0.32, 0.72, nearK) + (sp1 * 0.4 + sp2 * 0.3) * nearK;
    gl_FragColor = vec4(col, clamp(a, 0.0, 0.96));
  }
  #include <colorspace_fragment>
}`;
};

export function createNeckMesh(tint: string, geometry: BufferGeometry = neckGeometry()): Mesh<BufferGeometry, ShaderMaterial> {
  const mesh = new Mesh(geometry, new ShaderMaterial({
    vertexShader: NECK_VS(), fragmentShader: NECK_FS(), transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { uTint: { value: new Color(tint) }, uTanE: { value: Math.tan(CAMERA.elev) }, uUpY: { value: 1 } },
  }));
  mesh.renderOrder = 2.2; // после переднего стекла: ободок не тускнеет от его дымки
  return mesh;
}

/** Высота линии переднего края и центра ободка — для проверок. */
export const neckMetrics = (): { rimY: number; rimOuter: number; wallInner: number } => ({
  rimY: RIM_Y,
  rimOuter: FX.neck.rimRadius + FX.neck.rimTube * FX.neck.nearThickness,
  wallInner: innerWallR(),
});
