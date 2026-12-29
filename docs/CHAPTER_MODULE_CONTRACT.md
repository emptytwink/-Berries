# Контракт главы «Тайны Белки»

## Структура

Для главы 03 замени XX на 03 в шаблонах из `docs/chapters/_template/`. Создай файлы в следующих каталогах.

| Каталог | Содержимое |
| --- | --- |
| `backend/app/chapters/chXX/` | `__init__.py`, `module.py`, контент и серверные проверки |
| `frontend/src/chapters/chXX/` | `module.tsx`, компоненты, локальные стили |
| `frontend/public/chapters/chXX/` | Обложки, сцены, крупные планы, иллюстрации |
| `backend/tests/chapters/chXX/` | Тесты контента, действий и доступа |
| `frontend/tests/chapters/chXX/` | Playwright-тесты главы |
| `docs/chapters/chXX/` | Заметки по главе и материалы для разработки |

У главы есть собственные постоянные ID сцены, объекта, предмета, заметки и головоломки. ID сохраняются после публикации. Все имена файлов и slug выбираются до первого сохранения игрока.

## Сервер

`module.py` экспортирует `CHAPTER: ChapterModule` из `app.chapter_contract`. Обязательные поля — `slug`, `number`, `previous`, `chapter`, `locations`. Slug содержит строчные латинские буквы, цифры и дефисы, начинается с буквы. Номер совпадает с двумя цифрами каталога. `chapter.id` — постоянный ключ сохранения и наград. `previous` содержит slug непосредственно предыдущей главы. У первой главы он равен None.

Python обнаруживает только `app/chapters/chXX/module.py` при запуске. Имя модуля никогда не поступает из запроса. Повторы ID, slug, номера, типа головоломки и неверный номер предшественника останавливают запуск. Если предшественник отсутствует, глава остаётся закрытой. После добавления файлов перезапусти сервер.

`chapter` использует модели `Chapter`, `Scene`, `Hotspot`, `Puzzle`, `Task`, `StoryWait`, `GuideStep` из `game_content.py`. Поле `published` по умолчанию true, во время разработки укажи false. `items` содержит name и description, `notes` сопоставляет ID тексту. `finish` задаёт обязательные токены окончания. `star_requirements` содержит три независимых списка токенов, `rewards` — три суммы. Условия дополнительных звёзд не добавляются в `finish`.

Токены `f:object-id`, `p:puzzle-id`, `i:item-id`, `n:note-id`, `w:wait-id` обозначают осмотр, решение, предмет, заметку и завершённое ожидание. Условия сцен и объектов задаются через `requires`, выдача через `grants`. Переход объекта вида `travel` использует `destination`. Диалог задаёт `choices` с собственными ID, условиями и выдачей. Скрытый объект с `locked_hint` остаётся видимым с объяснением условия.

`waits` запускаются при выполнении всех `starts` и выдают токен `w:` после `seconds`. `wait_seconds` отсчитывается от момента выполнения `finish`. В `transition_requires` модуля перечисли дополнительные обязательные токены ожидания. Сервер проверяет завершение предшественника, его ожидание, публикацию и доступ пользователя на каждом запросе. `admin_only` ограничивает доступ администраторами. Администратор может открыть неопубликованную главу в sandbox после выполнения предыдущих условий. Тестовые сохранения отделены от игровых.

API сохраняет состояние по ID главы и версии, начисляет звёздные награды один раз через существующий кошелёк. Доступны `GET /api/v1/game/{slug}` и `POST /api/v1/game/{slug}/action`. Конфликт версии возвращает 409. Редактор администратора использует `GET/PUT /api/v1/admin/game/{slug}`. При наличии прогресса удаление существующих ID запрещено. Для миграции старого сохранённого контента можно задать `upgrade_saved(saved, base)`. Указывай только необходимые изменения и сохраняй пользовательские правки.

## Головоломки

Встроенные виды — order, code, choice, match, cipher, photo, timetable, plan, seating, evidence, deduction. Для них сервер проверяет `answer`, а публичная проекция передаёт только разрешённые поля. Подсказки обязательны. `deduction` принимает список вопросов с типом choice, number или time.

Для нового вида добавь в `puzzle_handlers` модуля уникальный ключ и `PuzzleHandler(public_model, project, validate, check)`. `validate(puzzle)` выбрасывает ValueError при неверном контенте. `check(puzzle, answer)` возвращает bool. `project(puzzle)` возвращает экземпляр указанной Pydantic-модели. Только её поля попадают в `puzzle.data`. Храни закрытые данные в `answer` или `config` и выбирай публичные поля явно. Проверка выполняется сервером после открытия соответствующего объекта.

## Интерфейс и изображения

`module.tsx` экспортирует по умолчанию объект `ChapterUI` из `chapter-ui.ts` с тем же slug, что на сервере. Обязательны `slug`, `number`, `cover`, `header`, `mapTitle`. Номер должен совпадать с каталогом. Vite обнаруживает `chapters/chXX/module.tsx` через `import.meta.glob` при сборке. Пересобери frontend после добавления главы. Для новых глав доступна общая карта списком. При необходимости передай компонент в `atlas`.

Словарь `puzzles` сопоставляет тип головоломки React-компоненту. Компонент получает `puzzle`, `busy`, `onSolve`, `onEdit`. Передавай ответ только через `onSolve`. Закрытого ответа в props нет. Дополнительные свойства можно читать из `puzzle.data`. Для встроенных типов достаточно стандартной формы или зарегистрированного компонента.

`visuals` модуля сопоставляет ID сцены настройкам `image`, `portrait`, `landscape_rects`, `portrait_rects`, `focus_images`, `portrait_focus_images`, `view_rects`, `portrait_view_rects`, `landscape_hud`, `portrait_hud`. Координаты имеют вид `(x, y, width, height)` в долях изображения от 0 до 1. Основное изображение задаётся в `Scene.image`. Для новых глав все пути изображений начинаются с `/chapters/chXX/`. Портретная композиция может иметь собственные координаты и крупные планы. Стили импортируются из модуля и ограничиваются классом `.chapter-chXX`, который добавляет игровой экран. Сохраняй управление касанием, клавиатурой и альтернативу перетаскиванию.

## Проверки

Из корня проекта в PowerShell

```powershell
Push-Location backend
..\.venv\Scripts\python.exe -m pytest tests -q
Pop-Location
Push-Location frontend
npm run build
Pop-Location
.\.venv\Scripts\python.exe tools/run_chapter_e2e.py --suite game --browser chromium
.\.venv\Scripts\python.exe tools/run_chapter_e2e.py --suite villa --browser webkit
.\.venv\Scripts\python.exe tools/run_chapter_e2e.py --suite mobile --browser chromium
.\.venv\Scripts\python.exe tools/run_chapter_e2e.py --suite chapter --chapter 03 --browser chromium
```

Для новой главы запускай её pytest-каталог и команду `--suite chapter --chapter 03` для Playwright. Пример теста находится в `docs/chapters/_template/frontend/chapter.spec.ts.example`. В runner можно передать `--backend-port` и `--frontend-port`; без них выбираются свободные порты. Каждая сессия получает отдельную SQLite-базу, сборку, результаты и снимки в `.test-runs/<id>/`. Для WebKit нужны соответствующие браузеры Playwright. Для установленного Chromium можно указать `E2E_CHROMIUM_PATH`. Pytest по умолчанию использует временную SQLite-базу. При `TEST_DATABASE_URL` создаётся отдельная случайная PostgreSQL-схема, которую удаляет завершение pytest. Указывай только тестовую БД.

## Границы изменений

При обычном добавлении главы меняй только её каталоги и материалы в `docs/chapters/chXX/`. Не редактируй общие `game_engine.py`, `game_routes.py`, `game_content.py`, `chapter_registry.py`, `chapter_contract.py`, `game.tsx`, `game-types.ts`, `chapter-ui.ts`, общие стили, конфигурацию сборки и чужие главы. Если необходима новая общая возможность, выдели её в отдельное изменение архитектуры.

Главы 1 и 2 подключены адаптерами. Их прежние URL, ID, изображения и сохранения продолжают работать. `VILLA_WAIT_SECONDS` применяется только при явном наличии переменной среды и относится к адаптеру виллы. Без неё используется значение контента, по умолчанию 72000 секунд.
