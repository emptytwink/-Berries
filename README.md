# ЛавBerries

Персональный маркетплейс подарков. Покупки используют только ЛавКоины. Колесо выдаёт результат из назначенной администратором очереди.

## Структура

- `backend/app` — FastAPI, модели SQLAlchemy, авторизация, кошелёк, заказы, купоны, колесо и административные операции.
- `backend/migrations` — миграции Alembic.
- `backend/tests` — тесты API и конкурентных операций.
- `frontend/src` — React, TypeScript, страницы, компоненты и дизайн-система.
- `frontend/public/art` — оригинальные локальные SVG-иллюстрации. Генератор находится в `tools/illustrate.py`.
- `frontend/tests` — сценарии Playwright.
- `deploy`, `compose.yaml` — сборка и конфигурация Caddy, backend и PostgreSQL.
- `.agents/skills/lavzon-mobile-design` — проектный навык адаптивного дизайна.
- [Игровой модуль](docs/game-engine.md) — устройство «Тайн Белки», редактор и тесты.
- [Решение первой главы](docs/belmor-walkthrough.md) — спойлеры для проверки владельцем.

## Локальный запуск

Нужны Python 3.12+ и Node.js 22+. Команды ниже выполняются из корня проекта в PowerShell.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
Set-Location backend
..\.venv\Scripts\python.exe -m alembic upgrade head
..\.venv\Scripts\python.exe -m app.cli seed
..\.venv\Scripts\python.exe -m app.cli create-admin --email owner@example.com
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Пароль администратора вводится интерактивно. Команда `seed` добавляет демонстрационный каталог и призы в пустую базу. Создай пользователя в админке и назначь ему призы в разделе «Очередь». Номер вращения начинается с 1.

В другом терминале

```powershell
Set-Location frontend
npm ci
npm run dev
```

Открой http://127.0.0.1:5173. Для локального демонстрационного входа можно выполнить `python -m app.cli demo` из `backend`. Команда однократно создаёт администратора со случайным паролем и назначенной очередью. В production она отключена.

Если Vite не может читать родительские каталоги в ограниченной среде Windows, используй `npm run build` и `npx vite preview --configLoader native --host 127.0.0.1 --port 5173`. После изменений пересобери frontend.

## Локальный Docker на порту 8010

В PowerShell из корня проекта запусти `./tools/build-local-docker.ps1`. Скрипт собирает образы через временный ASCII-путь и запускает приложение по адресу http://127.0.0.1:8010.

При первом запуске создаётся отдельная копия SQLite в `.docker-local/data` вместе с загруженными файлами. Повторная сборка сохраняет данные Docker. Изменения в этой копии не синхронизируются с `backend/lavzon.db`.

Для остановки используй `docker compose -f compose.local.yaml stop`.

## Адреса

- Главная — `/`
- Колесо, каталог и избранное находятся на главной странице.
- Профиль и заказы открываются через меню пользователя.
- Старые ссылки `/#catalog`, `/#wheel`, `/#favorites`, `/#orders` и `/#profile` ведут к соответствующим разделам или диалогам.
- Административная панель — `/#admin`, доступна только роли администратора.
- «Тайны Белки» — `/#game`, доступно после входа.
- Проверки состояния — `/health` и `/ready`.

## Размещение на сервере

1. Установи Docker Engine и Docker Compose. Направь DNS-запись домена на внешний адрес сервера. Для автоматического HTTPS Caddy нужны доступные порты 80 и 443.
2. Скопируй `.env.example` в `.env`. Укажи `DOMAIN` без схемы, `PUBLIC_ORIGIN` с `https://` и `ALLOWED_HOSTS` с именем домена. В `POSTGRES_PASSWORD` укажи случайный длинный шестнадцатеричный пароль. Не добавляй `.env` в Git.
3. Запусти сборку и миграции

```sh
docker compose up -d --build
docker compose exec backend python -m app.cli seed
docker compose exec backend python -m app.cli create-admin --email owner@example.com
docker compose ps
docker compose logs -f backend proxy
```

Пользовательский интерфейс доступен по `https://DOMAIN`, админка по `https://DOMAIN/#admin`. PostgreSQL не публикует порт. Caddy хранит сертификаты в постоянном томе. Для локального домена браузер может потребовать доверия к локальному центру сертификации Caddy.

Только адрес прокси 172.30.24.2 считается доверенным для заголовков перенаправления. При конфликте подсети измени адреса в Compose и параметр `--forwarded-allow-ips` в Dockerfile согласованно. Настройку сети, SSH и firewall приложение не выполняет.

## Резервное копирование и обновление

Перед обновлением сохрани базу и загруженные изображения. Пример для Linux

```sh
docker compose exec -T db pg_dump -U lavzon -d lavzon -Fc > lavzon.dump
docker compose run --rm --no-deps -T --entrypoint tar backend -C /data -czf - uploads > uploads.tar.gz
```

Для восстановления останови backend. Восстанавливай дамп в новую пустую базу PostgreSQL с помощью `pg_restore`. Архив изображений распакуй в том uploads с сохранением владельца UID 10001. Перед восстановлением существующей базы сделай отдельную резервную копию.

```sh
docker compose stop backend proxy
docker compose exec -T db pg_restore -U lavzon -d lavzon --no-owner < lavzon.dump
docker compose run --rm --no-deps -T --user root --entrypoint sh backend -c 'tar -xzf - -C /data && chown -R 10001:10001 /data/uploads' < uploads.tar.gz
docker compose up -d
```

Для обновления получи новую версию кода и выполни `docker compose up -d --build`. Миграции запускаются при старте backend. Тома сохраняются. Не используй `down -v` для обычного обновления.

## Проверки

```powershell
Set-Location backend
python -m pytest -q
```

По умолчанию тесты используют временную SQLite. Для проверки PostgreSQL задай `TEST_DATABASE_URL` с URL отдельной тестовой базы и правами создания схем. Тесты создают и удаляют собственную случайную схему.

```powershell
Set-Location frontend
npx playwright install chromium
$env:E2E_EMAIL = "test-user@example.com"
$env:E2E_PASSWORD = "<пароль тестового пользователя>"
npm run test:e2e
```

Для Playwright нужен работающий локальный сервер и отдельный тестовый пользователь с балансом. Тест создаёт и отменяет заказ. Можно указать `E2E_URL` и `E2E_CHROMIUM_PATH` для существующего Chromium.

Снимки интерфейса находятся в `screenshots`. Дизайн описан в `DESIGN.md`. PWA и будущие мини-игры не реализованы.
#   - B e r r i e s  
 
