# Веб-программирование · Лабораторная работа №7

Проект выполнили **Голубев Артём** и **Быстров Николай**, студенты группы **P3223**.

Приложение объединяет управление студентами, журнал изменений, импорт и экспорт CSV и поиск по объявлениям Telegram-чата «ВЯЗЬМА БАРАХОЛКА». На странице поиска можно задать вопрос и сверить ответ с цитатами, авторами, датами и ID исходных сообщений.

[Отчёт по лабораторной работе](report.pdf) · [Проверка качества поиска](evaluation/README.md)

## Стек и архитектура

```mermaid
flowchart LR
    B[Браузер] --> N[Nginx · 2000]
    N -->|/| F[Nuxt 4 · Vue 3 · Pinia]
    N -->|/api| J[Java 21 · Jakarta EE · WildFly 41]
    N <-->|/realtime/api и /ws| S[Node.js 24 · Express · TypeScript]
    F -->|SSR| J
    S -->|Авторизация, журнал и CSV| J
    J -->|События| S
    J -->|jOOQ| DB[(PostgreSQL 18)]
    S --> Q[Очередь RxJS]
    subgraph DMR[Docker Model Runner · llama.cpp]
        E[BGE-M3]
        R[Qwen3-Reranker-0.6B]
    end
    Q --> E
    Q --> V[(Qdrant)]
    S --> E
    S --> V
    S --> R
    S --> G[Groq · GPT-OSS 120B]
```

**Индексация.** Node.js группирует сообщения по веткам ответов. Фоновая задача сохраняет в Qdrant векторы BGE-M3 и BM25 вместе с исходными сообщениями. Прогресс приходит по WebSocket. Одно задание выполняется, ещё одно может ждать. Если очередь заполнена, сервер возвращает HTTP 429. После проверки новой коллекции сервер переключает общий индекс и удаляет старую коллекцию. При ошибке сборки прежний индекс остаётся доступен.

**Поиск.** Qdrant объединяет семантический и текстовый поиск через RRF. Qwen3 оценивает до 100 кандидатов и выбирает до 10 веток. В Groq отправляются вопрос и найденные сообщения, включая ID сообщений, имена авторов, даты и контакты из текста. Сервер проверяет ID из ответа модели и показывает исходные цитаты.

## Запуск на macOS

На Mac с Apple Silicon нужны Docker Desktop с поддержкой Model Runner и Compose providers, Node.js 24 и ключ Groq API. Проверено с Compose 5.5.0 и Model Runner 1.2.8. Все команды выполняются из корня проекта.

### 1. Настройки первого запуска

```bash
cp -n backend/.env.example backend/.env
cp -n frontend/.env.example frontend/.env
cp -n node-backend/.env.example node-backend/.env
mkdir -p backend/secrets data
node -p "require('node:crypto').randomBytes(32).toString('base64url')"
```

В `backend/.env` смените `POSTGRESQL_PASSWORD`, укажите `POSTGRESQL_URL=jdbc:postgresql://db:5432/lab3` и вставьте сгенерированный ключ в `JWT_SECRET_BASE64URL`. В `node-backend/.env` заполните `GROQ_API_KEY`.

Создайте `backend/secrets/jwt-secret.jwk`, подставив в `k` тот же ключ JWT.

```json
{"kty":"oct","alg":"HS256","use":"sig","k":"ЗНАЧЕНИЕ_JWT_SECRET_BASE64URL"}
```

### 2. Архив Telegram

Архив не входит в репозиторий. В Telegram Desktop экспортируйте историю одного чата в JSON без медиа. Для стандартного архива положите файл в `data/result.json` и выполните команду ниже. При загрузке JSON через интерфейс пропустите этот шаг.

```bash
npm --prefix node-backend run prepare:telegram
```

### 3. Сервисы и первая индексация

```bash
docker compose up -d --build
```

При первом запуске `node-backend/scripts/models.sh` скачивает BGE-M3 и Qwen3 (около 1,8 ГБ) и проверяет SHA-256. Одноразовый контейнер Python через `gguf-new-metadata` создаёт копию Qwen3 с инструкцией из [reranker-config.json](node-backend/scripts/reranker-config.json). Исходный файл сохраняется. Устанавливать Python на Mac не нужно.

Скрипт проверяет контрольную сумму копии и регистрирует обе модели в Docker Model Runner. Повторный запуск использует готовые модели. Кэш находится в `~/.cache/lab7`.

При старте Node.js прогревает обе модели. Они работают вне контейнеров через llama.cpp с Metal. После простоя Model Runner освобождает память и снова загружает модели при следующем запросе. Проверить активные модели можно командой `docker model ps`, журнал подготовки находится в `~/.cache/lab7/compose.log`.

Дождитесь запуска WildFly (`docker compose logs -f backend`) и зарегистрируйтесь на [localhost:2000](http://localhost:2000).

Пользователь `USER` может просматривать студентов и задавать вопросы. Для управления студентами и индексом назначьте роль `ADMIN`, заменив `username` на логин зарегистрированного пользователя.

```bash
docker compose exec db psql -U lab3 -d lab3 -c "UPDATE users SET role='ADMIN' WHERE username='username' RETURNING username, role"
```

Войдите заново, откройте [Поиск по чату](http://localhost:2000/rag) → **Индексация чата**, выберите архив и нажмите **Запустить индексацию**. После завершения задайте вопрос, например «За сколько продавали BenQ BL2706HT?».

При повторном запуске достаточно выполнить `docker compose up -d`. Команда `docker compose down` сохраняет базу и индекс. Время этапов поиска и количество кандидатов видны в разделе «Метрики поиска» под ответом и в `docker compose logs -f node-backend`.

Кнопка удаления индекса в разделе «Индексация чата» отключает поиск для всех пользователей до следующей индексации. Исходный JSON остаётся на диске.

## Как проверить качество поиска

Для [30 вопросов](evaluation/questions.json) вручную размечены подходящие ветки стандартного архива. Проверяется первая десятка до отправки в Groq. Команды для повторного прогона и правила оценки есть в [evaluation](evaluation/README.md).

[Сохранённая выдача](evaluation/results.md) относится к ранней версии шаблона Qwen3. После перехода на `gguf-new-metadata` на тех же вопросах Precision@10 составила 34,67 %, Recall@10 — 80,23 %, Hit Rate@10 — 100 %. Это доля вопросов хотя бы с одной подходящей веткой в десятке. Верность сгенерированных ответов проверяется отдельно по цитатам.

## Основные маршруты API

Все пути доступны через Nginx на `http://localhost:2000`. Для защищённых HTTP-запросов передайте `Authorization: Bearer <accessToken>`.

| Метод | Путь | Назначение |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout` | Регистрация, вход, обновление токенов, выход |
| GET | `/api/auth/me` | Текущий пользователь |
| GET, QUERY, POST | `/api/students` | Список, фильтрация, создание |
| GET, PATCH, DELETE | `/api/students/{id}` | Просмотр, изменение, удаление |
| GET | `/realtime/api/student-journal`, `/realtime/api/student-exports` | Журнал и выгрузка CSV |
| POST | `/realtime/api/student-imports` | Импорт CSV |
| POST | `/realtime/api/rag/ask` | Вопрос в формате `{"question":"Кто продавал холодильники?"}`, до 1000 символов |
| POST | `/realtime/api/rag/index` | Без тела — стандартный архив. С телом JSON — экспорт до 100 МиБ. Возвращает `202` и `jobId` |
| GET, DELETE | `/realtime/api/rag/index` | Проверка готовности или удаление индекса |
| GET | `/realtime/api/rag/index/{jobId}` | Этап, прогресс и результат задания |
| WebSocket | `/ws` | Изменения студентов, прогресс импорта и индексации |
