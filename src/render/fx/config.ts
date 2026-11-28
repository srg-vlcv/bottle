/**
 * ЕДИНЫЙ конфиг визуальных улучшений бутылок. Все цвета, зазоры, плотности и интенсивности — здесь.
 * Игровая логика этих чисел не видит: визуал — чистая функция от состояния доски.
 *
 * Флаги `enabled` включают модули независимо друг от друга. Выключенный модуль не добавляет ни строки в шейдер
 * (шейдеры собираются из фрагментов в shaders.ts), а при всех флагах `false` рисуется исходный вид.
 */

/** Одна камера на все бутылки: угол возвышения (рад). Используют сцена и шейдеры устья/пузырьков. */
export const CAMERA = { elev: 0.26 } as const;

export type FxModule = 'separators' | 'bubbles' | 'neck' | 'marks';
export type BubbleDensity = 'off' | 'low' | 'normal';

export interface FxConfig {
  enabled: Record<FxModule, boolean>;

  /** Задача 1. Разделение соседних единиц. Цвет разделителя — производный от цвета единицы (темнее). */
  separators: {
    /** Зазор между единицами, доля слота (единица короче слота). Рекомендуется 0.02–0.04. */
    gap: number;
    /** Минимальная ширина зазора в физических пикселях: на маленьком экране разделитель не «схлопнется». */
    minGapPx: number;
    /** Тёмная кромка у верхней границы единицы: ширина (доля слота) и сила (0..1). */
    edgeWidth: number;
    edgeStrength: number;
    /** Цвет зазора: множитель яркости цвета единицы (0..1) и усиление насыщенности (>1). */
    darken: number;
    saturate: number;
    /** Подсветка нижней кромки следующей единицы (объём «таблетки»), 0..1 и её ширина (доля слота). */
    lift: number;
    liftWidth: number;
    /** Ширина размытия стыка разных цветов (мир. ед.). Исходное значение было 0.035 — стык был «мыльным». */
    blend: number;
    /** Режим для дальтоников: узоры занимают слой, поэтому разделитель делается заметнее. */
    colorblind: { gapMul: number; minGapPxAdd: number; darkenMul: number; liftMul: number };
  };

  /** Задача 2. Пузырьки: процедурно в шейдере жидкости, без объектов на пузырёк. */
  bubbles: {
    /** Число пузырьков на бутылку для каждой настройки плотности (5–12). */
    count: Record<BubbleDensity, number>;
    /** Сколько пузырьков заложено в шейдер (верхняя граница count). */
    max: number;
    /** Скорость подъёма, мир. ед./с (медленно). */
    speed: [number, number];
    /** Радиус пузырька, мир. ед. */
    radius: [number, number];
    /** Дальность пути пузырька от дна; степень > 1 смещает пути к коротким — плотнее внизу. */
    travel: [number, number];
    travelBias: number;
    /** Общая непрозрачность (низкий контраст) и вклад деталей. */
    alpha: number;
    rim: number;
    body: number;
    glint: number;
    /** Плавность появления/исчезновения: доля жизни. */
    fadeIn: number;
    fadeOut: number;
    /** Горизонтальная амплитуда покачивания, мир. ед. */
    sway: number;
    /** Системная настройка «уменьшить анимацию»: 'off' — пузырьки выключаются, 'ignore' — игнорировать. */
    reducedMotion: 'off' | 'ignore';
    /** Зерно ГПСЧ: раскладка пузырьков детерминирована. */
    seed: number;
  };

  /** Задача 3. Горлышко: внутренняя стенка, ободок с толщиной, тень под передним краем. */
  neck: {
    /** Ободок (закатанный край): радиус по центру трубки, радиус трубки, сплющивание по высоте. */
    rimRadius: number;
    rimTube: number;
    rimSquash: number;
    /** Передний край толще, дальний тоньше (множители радиуса трубки). */
    nearThickness: number;
    farThickness: number;
    /** Видимая внутренняя стенка: толщина стекла горлышка и глубина (мир. ед.). */
    wall: number;
    depth: number;
    /** Дальняя внутренняя стенка: множитель яркости (темнее) и непрозрачность. */
    farDarken: number;
    farAlpha: number;
    /** Тень внутри горлышка под передним краем: сила (0..1) и глубина затухания (мир. ед.). */
    shadow: number;
    shadowDepth: number;
    /** Блик на переднем крае и свет сверху. */
    rimHighlight: number;
    topLight: number;
    /** Плечо: тело переходит в горлышко плавной S-кривой от B.BODY_TOP до этой высоты (мир. ед.). */
    shoulderTo: number;
  };

  /** Задача 4. Метки ёмкости: риски на стекле по числу единиц. */
  marks: {
    /** Прозрачность рисок (вторичные относительно жидкости). */
    alpha: number;
    /** Тёмная «подложка» под риской: читаемость на светлых жидкостях. */
    shadowAlpha: number;
    /** Толщина риски в физических пикселях (не тоньше, иначе на телефоне пропадёт). */
    thicknessPx: number;
    /** Полоса рисок по локальной нормали стекла (n.x справа): [внутренний предел длинной риски, край]. Узкая полоса между бликом и кромкой; обычная риска — 45 % этой ширины. */
    zone: [number, number];
    /** Насколько гасить риски под подсветкой выбранной бутылки/подсказки (0..1). */
    glowDim: number;
  };
}

export const FX: FxConfig = {
  enabled: { separators: true, bubbles: true, neck: true, marks: true },

  separators: {
    gap: 0.03,
    minGapPx: 2.0,
    edgeWidth: 0.14,
    edgeStrength: 0.4,
    darken: 0.42,
    saturate: 1.25,
    lift: 0.16,
    liftWidth: 0.12,
    blend: 0.012,
    colorblind: { gapMul: 1.5, minGapPxAdd: 1.0, darkenMul: 0.8, liftMul: 1.9 },
  },

  bubbles: {
    count: { off: 0, low: 5, normal: 10 },
    max: 12,
    speed: [0.11, 0.2],
    radius: [0.02, 0.05],
    travel: [0.35, 1.7],
    travelBias: 1.7,
    alpha: 0.55,
    rim: 0.55,
    body: 0.16,
    glint: 0.7,
    fadeIn: 0.22,
    fadeOut: 0.35,
    sway: 0.03,
    reducedMotion: 'ignore',
    seed: 7,
  },

  neck: {
    rimRadius: 0.378,
    rimTube: 0.062,
    rimSquash: 0.86,
    nearThickness: 1.22,
    farThickness: 0.84,
    wall: 0.042,
    depth: 0.5,
    farDarken: 0.6,
    farAlpha: 0.72,
    shadow: 0.45,
    shadowDepth: 0.3,
    rimHighlight: 1.0,
    topLight: 0.25,
    shoulderTo: 2.7,
  },

  marks: {
    alpha: 0.6,
    shadowAlpha: 0.32,
    thicknessPx: 2.0,
    zone: [0.56, 0.88],
    glowDim: 0.7,
  },
};
