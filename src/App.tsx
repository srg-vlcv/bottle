import { useEffect } from "react";

/**
 * Тонкая React-обёртка над игрой «Бутылочки» (three.js + DOM-HUD).
 * Игра сама управляет #stage (canvas), #ui (HUD) и #boot (заставка загрузки) — React только создаёт контейнеры
 * и один раз запускает игру. Динамический импорт — чтобы three.js не блокировал первый кадр.
 */
export default function App() {
  useEffect(() => {
    let alive = true;
    void import("./gameMain").then((m) => {
      if (alive) m.bootGame();
    });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div id="app">
      <div id="stage" />
      <div id="ui" />
      <div id="boot" className="loading">
        <div className="spinner" />
      </div>
    </div>
  );
}
