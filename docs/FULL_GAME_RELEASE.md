# «Тайны Белки» — подготовка к выпуску

## Главы

| № | Глава | Ключ API |
| --- | --- | --- |
| 01 | Прибытие в Бельмор | belmor |
| 02 | Ужин без хозяина | villa |
| 03 | Чужое имя | ch03 |
| 04 | Запись в архиве | ch04 |
| 05 | Посылка из порта | ch05 |
| 06 | Вечерняя бухта | ch06 |
| 07 | Последние минуты | ch07 |
| 08 | Перед встречей | ch08 |
| 09 | Развязка | ch09 |

Все главы зарегистрированы. Главы 03–09 по умолчанию остаются черновиками. Административный каталог показывает результат проверки структуры и готовность предшественника. Публикация выполняется отдельно через редактор каждой главы.

## Проверка и публикация

1. Сделайте резервную копию базы и сохранённых изображений. Проверьте конфигурацию среды и версию приложения.
2. Откройте «Администрирование → Игровые истории». Выберите главу и откройте её в тестовом режиме. Тестовые сохранения отделены от игровых, награды в кошелёк не начисляются.
3. Проверьте сцены, основные и дополнительные цели, подсказки, результаты и ожидания. Управление временем доступно в тестовом режиме. Для старого изменённого текста глав 04, 05, 07–09 каталог может предложить ручную сверку с новой версией. Сохраните авторские изменения и подтвердите версию после сверки в редакторе JSON. Для сохранения редактор использует версию ETag и сообщает о конфликте с другим окном.
4. Публикуйте по порядку, начиная с первой неопубликованной главы. Сохранение отклоняется, если предшественник ещё не опубликован. Сохраните текущий статус уже опубликованных глав до проверки влияния изменений на активные прохождения.
5. Проверьте доступ обычного тестового игрока, блокировку следующей главы до окончания ожидания и однократное начисление звёзд. При необходимости остановите выпуск снятием отметки публикации после оценки влияния на активные прохождения.

## Локальные проверки

Из корня проекта в PowerShell

```powershell
Push-Location backend
..\.venv\Scripts\python.exe -m pytest tests -q
Pop-Location
Push-Location frontend
npm run build
Pop-Location
.\.venv\Scripts\python.exe tools/run_chapter_e2e.py --suite all --browser chromium
.\.venv\Scripts\python.exe tools/run_chapter_e2e.py --suite all --browser webkit
.\.venv\Scripts\python.exe tools/run_chapter_e2e.py --suite integration --browser chromium
.\.venv\Scripts\python.exe tools/run_chapter_e2e.py --suite integration --browser webkit
.\.venv\Scripts\python.exe tools/run_chapter_e2e.py --suite audit --browser chromium
.\.venv\Scripts\python.exe tools/run_chapter_e2e.py --suite audit --browser webkit
git diff --check
```

Тестовый браузерный сервер создаёт отдельную SQLite-базу, свободные порты и каталог `.test-runs`. Управляемые часы доступны только в этом сервере. Тесты не требуют рабочей базы.

## Скриншоты

Снимки сцен в портретной эмуляции iPhone 13

| Глава | Снимок |
| --- | --- |
| 01 | [Прибытие](screenshots/full-game/iPhone-13-ch01-portrait.jpg) |
| 02 | [Ужин](screenshots/full-game/iPhone-13-ch02-portrait.jpg) |
| 03 | [Чужое имя](screenshots/full-game/iPhone-13-ch03-portrait.jpg) |
| 04 | [Архив](screenshots/full-game/iPhone-13-ch04-portrait.jpg) |
| 05 | [Порт](screenshots/full-game/iPhone-13-ch05-portrait.jpg) |
| 06 | [Бухта](screenshots/full-game/iPhone-13-ch06-portrait.jpg) |
| 07 | [Последние минуты](screenshots/full-game/iPhone-13-ch07-portrait.jpg) |
| 08 | [Перед встречей](screenshots/full-game/iPhone-13-ch08-portrait.jpg) |
| 09 | [Развязка](screenshots/full-game/iPhone-13-ch09-portrait.jpg) |

Глава 03 на iPad — [журнал до изменения](screenshots/full-game/ch03-ipad-before.jpg) и [после изменения](screenshots/full-game/ch03-ipad-after.jpg).

Допрос в главе 09 — [предъявление доказательств на iPhone](screenshots/full-game/ch09-iphone-interview.jpg) и [сцена на iPad](screenshots/full-game/ch09-ipad-interview.jpg).
