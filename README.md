# Данила Мазов · CV

Сайт резюме и портфолио на двух языках.

На обеих языковых версиях проекты можно отобрать по задаче: веб-приложения, интеграции или аналитика. Выбор показывает счётчик, сохраняет клавиатурный фокус и не меняет ссылки. Без JavaScript и при печати доступен полный выбранный набор: Пандарин, OCPP Monitor, Штрихпара 2.0, Радар госзаказа. PDF-файлы являются отдельными артефактами и этим изменением не пересобирались.

`project-filter.js` содержит чистое правило отбора и подключение к DOM; проверки входят в общий `node --test` (14 тестов). Интерфейс использует существующие темы и токены. Ориентир поведения — [Open UI · Plasma 2170](https://github.com/21ar/open-ui/blob/main/guides/shots/2170/DESIGN.md): постоянное положение переключателя и явное выделение текущего выбора. Просмотрены локальные кадры 0/4/8 с, графика и анимации примера не переносились.

[Резюме на русском](https://escapist001.github.io/cv/) · [English CV](https://escapist001.github.io/cv/en.html) · [Кейс «Штрихпара»](https://escapist001.github.io/cv/cases/shtrikhpara.html)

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

Модуль просмотра светового стола, GLB и кадры R3/R4 взяты из [версии «Штрихпары» d84aaf7](https://github.com/escapist001/shtrikhpara/tree/d84aaf793308910059e894f0d1f1bab45ac51961). Для пересборки модуля установите зависимости в обоих репозиториях и передайте путь к исходнику. Контрольные суммы кадров совпадают с манифестом, полученным командой `go run ./cmd/revision -check -decisions examples/resolved.json` в репозитории «Штрихпары».

```sh
npm --prefix tools/viewer run build:shtrikhpara -- /path/to/shtrikhpara/web/src/viewer/tableViewer.ts
blender -b --python tools/make-shtrikhpara-icon.py -- icon.png
```

Исходник рендера иконки создаёт прозрачный PNG. Для карточки используется WebP 384 × 384. [Лицензия Three.js](media/cut/LICENSE-three.txt)

GitHub Pages публикует статические файлы из корня ветки `main`.
