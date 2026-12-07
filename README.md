# Данила Мазов · CV

Сайт резюме и портфолио на двух языках.

[Резюме на русском](https://escapist001.github.io/cv/) · [English CV](https://escapist001.github.io/cv/en.html) · [Инженерный кейс «Пандарин»](https://escapist001.github.io/cv/pandarin/)

## Локальный запуск

```sh
python -m http.server 8000
```

Открой [localhost:8000](http://localhost:8000/). Сборка и установка пакетов не требуются.

- `index.html` и `en.html` — резюме и ссылки на проекты.
- `styles.css` и `app.js` — оформление, переключение темы и навигация.
- `pandarin/` и `cases/` — четыре двуязычных кейса. Демонстрации работают в браузере с учебными сценариями, а ссылки ведут к исходникам открытых проектов.
- `artwork.js` и `media/cut/` — 3D-разрез на главной. Three.js и GLB загружаются при открытии объекта; при отключённой анимации или недоступном WebGL используется отдельный рендер.
- `pdf/` — версии резюме для скачивания.

## Проверка и сборка виджета

```sh
node --test
npm --prefix tools/viewer ci
npm --prefix tools/viewer run build
```

Сборка обновляет локальный модуль `media/cut/viewer.js`. Исходник модели и студийных кадров находится в `tools/make-cut.py`. Карты нормалей и шероховатости генерирует `tools/make-cut-textures.py`. Сцены кейсов собирают `tools/make-ocpp-radar-art.py` и `tools/make-pandarin-planner-art.py`. Для отражений используется [Studio Small 09 от Sergej Majboroda](https://polyhaven.com/a/studio_small_09), CC0. Для обычного запуска используются готовые файлы.

GitHub Pages публикует статические файлы из корня ветки `main`.
