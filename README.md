# Данила Мазов · Fullstack-разработчик

**[Открыть резюме](https://escapist001.github.io/cv/)** · [Галерея девяти проектов](https://escapist001.github.io/cv/lab/) · [English CV](https://escapist001.github.io/cv/en.html) · [PDF на русском](pdf/Danila_Mazov_CV_RU.pdf) · [PDF in English](pdf/Danila_Mazov_CV_EN.pdf)

<a href="https://escapist001.github.io/cv/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/preview/cover.jpg">
    <img src="docs/preview/cover.webp" width="100%" alt="В резюме Данилы Мазова фильтр по стеку переключает проекты на Three.js, Python и React">
  </picture>
</a>

В резюме семь проектов с демо. На сайте можно сверить инструкцию по сборке светового стола и посмотреть, как сервер узнаёт о потере связи с зарядной станцией.

## Проекты

Можно открыть сразу работы на [Three.js](https://escapist001.github.io/cv/?tech=three.js#projects), [Python](https://escapist001.github.io/cv/?tech=python#projects) или [React](https://escapist001.github.io/cv/?tech=react#projects). Выбор сохраняется в ссылке и при смене языка. При печати видны все семь проектов.

| Демо | Что можно проверить |
| --- | --- |
| [Cartonist](https://escapist001.github.io/cartonist/) | Как 3D-модель коробки и развёртка для печати меняются при правке размеров |
| [Pulsefold 2.0](https://escapist001.github.io/pulsefold/#AgBwDgACC1oAAgECAQIQQhBGAAACAAIAQgASNAAgICBgISRhIE0AQhAEEAIQEgQ-ABAIEEhAgBBCU29sYXIgRHJpZnSIAAUOBR0NKw05D0cPVh9kHw) | Как в одной ссылке помещается аранжировка, которую можно продолжить в браузере |
| [Ridgecut](https://escapist001.github.io/ridgecut/) | Как сравнить два подъёма и превратить запись с часов в [короткий ролик](media/ridgecut.mp4) |
| [Планер для Telegram](https://escapist001.github.io/tg-planner/) | Как бот находит срок и повторение в задаче «каждый вторник в 10 проверить сборку» |
| [OCPP Monitor](https://escapist001.github.io/cv/cases/ocpp.html) | Что происходит с показаниями станции, когда она перестаёт отвечать |
| [Штрихпара 2.0](https://escapist001.github.io/cv/cases/shtrikhpara.html) | Как замена стоек светового стола влияет на инструкцию и фотографии |
| [Радар госзаказа](https://escapist001.github.io/cv/cases/radar.html) | Как меняется сумма закупок при выборе региона и закона |

## Как устроен сайт

В [русской](index.html) и [английской](en.html) версиях весь текст и ссылки есть в HTML. Для первого экрана я сделал модель в Blender. При нажатии «Разобрать объект» [загрузчик](artwork.js) подключает Three.js и открывает GLB. Если WebGL недоступен или выбрано сокращение движения, вместо анимации появляется готовый кадр.

## Локальный запуск

```sh
python -m http.server 8000
```

Открой [localhost:8000](http://localhost:8000/). Все файлы для просмотра уже есть в репозитории.

## Проверка и сборка виджета

```sh
node --test
npm --prefix tools/viewer ci
npm --prefix tools/viewer run build
```

Сборка обновляет модуль `media/cut/viewer.js`. Исходник модели и студийных кадров находится в `tools/make-cut.py`. Карты нормалей и шероховатости генерирует `tools/make-cut-textures.py`. Сцены радара, зарядной станции и планера собирают `tools/make-ocpp-radar-art.py` и `tools/make-planner-art.py`. Для отражений используется [Studio Small 09 от Sergej Majboroda](https://polyhaven.com/a/studio_small_09), CC0. Для обычного запуска используются готовые файлы.

Модуль просмотра светового стола, GLB и кадры R3/R4 я взял из [версии «Штрихпары» d84aaf7](https://github.com/escapist001/shtrikhpara/tree/d84aaf793308910059e894f0d1f1bab45ac51961). Для пересборки модуля установи зависимости в обоих репозиториях и передай путь к исходнику. Контрольные суммы кадров совпадают с манифестом, полученным командой `go run ./cmd/revision -check -decisions examples/resolved.json` в репозитории «Штрихпары».

```sh
npm --prefix tools/viewer run build:shtrikhpara -- /path/to/shtrikhpara/web/src/viewer/tableViewer.ts
blender -b --python tools/make-shtrikhpara-icon.py -- icon.png
```

Для карточки я сохранил прозрачный PNG из Blender в формате WebP, 384 × 384 пикселя. [Лицензия Three.js](media/cut/LICENSE-three.txt)

GitHub Pages публикует статические файлы из корня ветки `main`.

Рельеф Маттерхорна в ролике Ridgecut основан на данных Copernicus EU-DEM и Mapzen. [Источники и условия](https://github.com/escapist001/ridgecut/blob/main/CREDITS.md).
