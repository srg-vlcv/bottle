import { createRoot } from "react-dom/client";
import App from "./App";

// Без StrictMode: игра создаёт WebGL-контекст и таймеры, двойной монтаж эффектов в dev-режиме им не нужен.
// Tailwind намеренно не подключён: его preflight сбрасывает стили кнопок/заголовков, на которых построен HUD игры (src/style.css).
createRoot(document.getElementById("root")!).render(<App />);
