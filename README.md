# FRAGLINE — система управления киберспортивными турнирами

Сайт и REST API: турниры, Swiss-стадия и плей-офф, матчи, команды и игроки, новости, Pick'em, админ-панель.

**Стек:** Node.js, Express, TypeScript, Prisma, PostgreSQL · React, Vite.

## Первый запуск

Нужны Node.js 22+ и запущенный PostgreSQL. Все команды выполняются из корня проекта.

```powershell
npm install
```

```powershell
npm run db:init
```

Команда создаёт отдельный локальный PostgreSQL для проекта (порт 5433, данные в `%USERPROFILE%\.fragline`,
вне OneDrive), записывает подключение в `server/.env` и запускает базу. Нужен PostgreSQL 17 или новее.

Если хотите использовать свой сервер PostgreSQL, вместо этого выполните `npm run setup` и впишите пароль
в `DATABASE_URL` (символы `@ : / ? #` кодируются, например `@` → `%40`).

```powershell
npm run db:migrate
```

```powershell
npm run db:seed
```

```powershell
npm run dev
```

| Что | Адрес |
|---|---|
| Сайт | http://localhost:5173 |
| REST API | http://localhost:4000/api/v1 |
| Документация API (Swagger) | http://localhost:4000/api/docs |

Администратор — `ADMIN_EMAIL` и `ADMIN_PASSWORD` из `server/.env` (только для локальной разработки).

## Локальная база

`npm run dev` сам запускает базу, если она остановлена (например, после перезагрузки).

| Команда | Действие |
|---|---|
| `npm run db:start` | запустить |
| `npm run db:stop` | остановить |
| `npm run db:status` | проверить состояние |

## Как провести турнир

1. Админ-панель → **Турниры** → «Добавить турнир».
2. «Управлять» → добавьте команды (порядок добавления = посев).
3. Создайте стадии: **Swiss** (8, 16 или 32 команды), затем **Плей-офф**.
4. «Сгенерировать раунд» → внесите результаты → генерируйте следующий раунд.
5. Когда Swiss завершён — «Сгенерировать сетку». Победители проходят по ней автоматически.

Статус турнира (идёт / завершён) меняется вручную; места и призовые команд рассчитываются автоматически.

Прогнозы Pick'em закрываются в момент начала матча; за верный — 10 очков.

## Статистика игроков и сравнение

- **Сыгранный матч** — таблицы по командам за все карты или по каждой: K–D, ассисты, +/−, K/D, ADR, KAST,
  HS%, первые убийства и смерти, рейтинг.
- **Предстоящий матч** — выберите по игроку из каждой команды и сравните их форму за 90 дней.
- **Ввод** — Админ-панель → Матчи → «Сыгранные» → «Редактировать» (после результата по картам).

Рейтинг считается по открытой аппроксимации HLTV 2.0, это не официальное значение.
Демо-статистику для сыгранных карт без неё добавляет `npm run db:demo-stats`.

После обновления проекта остановите сайт и выполните `npm run db:migrate`.

## Карты и история команд

На странице матча показываются результаты обеих команд за 90 дней до него (победа — зелёным, поражение — красным), а пока матч не сыгран — ещё и статистика по картам: процент побед (от 3 сыгранных карт), выбора и бана. Кто выбрал и кто убрал карту, указывает админ при вводе результата. `npm run db:demo-stats` добавляет демо-баны сыгранным матчам без них.

## Профиль игрока

`/players/:id` показывает возраст, команду, призовые (пятая часть командных), место по рейтингу, достижения, оценки 0–100 за 90 дней и матчи. Оценка — доля игроков, которых он обходит по показателю. Размены, клатчи, AWP и урон гранатами в статистике карты необязательны: без них соответствующая оценка не считается.

## Призовые и эмблемы

Фонд задаётся в форме турнира и распределяется автоматически (соотношение — `server/src/services/prizes.ts`). Команды занимают слоты по мере вылета: из Swiss — по числу побед, из плей-офф — по стадии; 3-е и 4-е места различаются по разнице карт и раундов. Эмблемы демо-команд лежат в `client/public/logos`; свой логотип, загруженный в админке, имеет приоритет.

## Структура

```
server/
  prisma/        схема БД, миграции, демо-данные
  src/modules/   маршруты REST API по ресурсам
  src/services/  Swiss, сетка, результаты
  src/docs/      OpenAPI-описание
  tests/
client/
  src/pages/     публичные страницы
  src/admin/     админ-панель
  src/components/, src/api/, src/styles/
```

## База данных

ER-диаграмма (PK — первичный ключ, FK — внешний, UK — уникальный; «вилка» на конце линии — сторона «много»):

![ER-диаграмма](docs/er.png)

Полное описание моделей — в `server/prisma/schema.prisma`.

## REST API

Базовый адрес: `http://localhost:4000/api/v1`. Интерактивная версия — Swagger UI: http://localhost:4000/api/docs.

- Тело запроса и ответа — JSON (`Content-Type: application/json`).
- Защищённые адреса требуют заголовок `Authorization: Bearer <accessToken>`; токен выдают `/auth/login` и `/auth/register`.
- Успех: `{ "data": … }`, для списков ещё `meta: { page, limit, total, pages }`. Ошибка: `{ "error": { "code", "message", "details" } }`.
- Любой адрес с телом отвечает 400 на некорректный JSON; непредвиденная ошибка — 500 `INTERNAL`.

Примеры получены от работающего сервера на тестовой базе; длинные строки сокращены, из списков показан первый элемент.

### Auth

#### POST /api/v1/auth/register

Регистрация. Роль всегда `USER`: поле `role` от клиента игнорируется. Устанавливает cookie `refresh_token`. Не более 30 попыток регистрации и входа за 15 минут (429).

- **Доступ:** все (гость, user, admin)
- **Параметры:** нет
- **Заголовки:** `Content-Type: application/json`
- **Успех:** 201
- **Ошибки:** 400 — пароль короче 8 символов; 409 — email или имя заняты

<details><summary>Пример запроса и ответа</summary>

`POST /api/v1/auth/register`

Request Body:

```json
{
  "email": "fan_one@example.test",
  "username": "fan_one",
  "password": "demo-password-1"
}
```

Response Body (201):

```json
{
  "data": {
    "user": {
      "id": 2,
      "email": "fan_one@example.test",
      "username": "fan_one",
      "role": "USER",
      "avatarUrl": null,
      "createdAt": "2026-12-10T08:04:04.627Z"
    },
    "accessToken": "<accessToken>"
  }
}
```

</details>

#### POST /api/v1/auth/login

Вход: выдаёт access-токен на 15 минут и cookie `refresh_token` на 30 дней.

- **Доступ:** все (гость, user, admin)
- **Параметры:** нет
- **Заголовки:** `Content-Type: application/json`
- **Успех:** 200
- **Ошибки:** 401 — неверный email или пароль; 429 — слишком много попыток

<details><summary>Пример запроса и ответа</summary>

`POST /api/v1/auth/login`

Request Body:

```json
{
  "email": "organizer@example.test",
  "password": "demo-password-1"
}
```

Response Body (200):

```json
{
  "data": {
    "user": {
      "id": 1,
      "email": "organizer@example.test",
      "username": "organizer",
      "role": "ADMIN",
      "avatarUrl": null,
      "createdAt": "2026-12-10T08:04:04.451Z"
    },
    "accessToken": "<accessToken>"
  }
}
```

</details>

#### GET /api/v1/auth/me

Текущий пользователь.

- **Доступ:** авторизованный пользователь (user, admin)
- **Параметры:** нет
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Успех:** 200
- **Ошибки:** 401 — нет токена; 401 — неверный или просроченный токен

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/auth/me`

Request Body: нет

Response Body (200):

```json
{
  "data": {
    "id": 2,
    "email": "fan_one@example.test",
    "username": "fan_one",
    "role": "USER",
    "avatarUrl": null,
    "createdAt": "2026-12-10T08:04:04.627Z"
  }
}
```

</details>

#### POST /api/v1/auth/refresh

Новый access-токен по cookie. Старый refresh-токен становится недействительным.

- **Доступ:** по refresh-cookie
- **Параметры:** нет; нужна cookie `refresh_token`
- **Заголовки:** `Cookie: refresh_token=<token>`
- **Успех:** 200
- **Ошибки:** 401 — cookie отсутствует или уже использована

<details><summary>Пример запроса и ответа</summary>

`POST /api/v1/auth/refresh`

Request Body: нет

Response Body (200):

```json
{
  "data": {
    "user": {
      "id": 2,
      "email": "fan_one@example.test",
      "username": "fan_one",
      "role": "USER",
      "avatarUrl": null,
      "createdAt": "2026-12-10T08:04:04.627Z"
    },
    "accessToken": "<accessToken>"
  }
}
```

</details>

#### POST /api/v1/auth/logout

Выход: удаляет refresh-токен и cookie.

- **Доступ:** по refresh-cookie
- **Параметры:** нет
- **Заголовки:** `Cookie: refresh_token=<token>`
- **Успех:** 204
- **Ошибки:** особых нет

<details><summary>Пример запроса и ответа</summary>

`POST /api/v1/auth/logout`

Request Body: нет

Ответ 204 без тела.

</details>

### Users

#### GET /api/v1/users/me

Свой профиль с избранными командами.

- **Доступ:** авторизованный пользователь (user, admin)
- **Параметры:** нет
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Успех:** 200
- **Ошибки:** 401 — нет токена

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/users/me`

Request Body: нет

Response Body (200):

```json
{
  "data": {
    "id": 2,
    "email": "fan_one@example.test",
    "username": "fan_one",
    "role": "USER",
    "avatarUrl": null,
    "createdAt": "2026-12-10T08:04:04.627Z",
    "favorites": []
  }
}
```

</details>

#### PATCH /api/v1/users/me

Изменить имя пользователя или аватар.

- **Доступ:** авторизованный пользователь (user, admin)
- **Параметры:** нет
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Успех:** 200
- **Ошибки:** 400 — недопустимое имя; 409 — имя занято; 401 — нет токена

<details><summary>Пример запроса и ответа</summary>

`PATCH /api/v1/users/me`

Request Body:

```json
{
  "username": "fan_main"
}
```

Response Body (200):

```json
{
  "data": {
    "id": 2,
    "email": "fan_one@example.test",
    "username": "fan_main",
    "role": "USER",
    "avatarUrl": null,
    "createdAt": "2026-12-10T08:04:04.627Z"
  }
}
```

</details>

#### POST /api/v1/users/me/favorites/:teamId

Добавить команду в избранное.

- **Доступ:** авторизованный пользователь (user, admin)
- **Параметры:** path: `teamId`
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Успех:** 204
- **Ошибки:** 401 — нет токена; 409 — команды не существует

<details><summary>Пример запроса и ответа</summary>

`POST /api/v1/users/me/favorites/1`

Request Body: нет

Ответ 204 без тела.

</details>

#### DELETE /api/v1/users/me/favorites/:teamId

Убрать команду из избранного.

- **Доступ:** авторизованный пользователь (user, admin)
- **Параметры:** path: `teamId`
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Успех:** 204
- **Ошибки:** 401 — нет токена

<details><summary>Пример запроса и ответа</summary>

`DELETE /api/v1/users/me/favorites/1`

Request Body: нет

Ответ 204 без тела.

</details>

#### GET /api/v1/users/me/predictions

Свои прогнозы с итогом проверки.

- **Доступ:** авторизованный пользователь (user, admin)
- **Параметры:** query: `page`, `limit`
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Успех:** 200
- **Ошибки:** 401 — нет токена

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/users/me/predictions`

Request Body: нет

Response Body (200):

```json
{
  "data": [
    {
      "id": 1,
      "userId": 2,
      "matchId": 1,
      "predictedWinnerId": 1,
      "isCorrect": true,
      "createdAt": "2026-12-10T08:04:06.010Z",
      "match": {
        "id": 1,
        "stageId": 1,
        "round": 1,
        "bracketPosition": 0,
        "team1Id": 1,
        "team2Id": 9,
        "score1": 1,
        "score2": 0,
        "bestOf": 1,
        "scheduledAt": "2027-03-01T12:00:00.000Z",
        "status": "FINISHED",
        "winnerId": 1,
        "nextMatchId": null,
        "nextMatchSlot": null,
        "team1": {
          "id": 1,
          "name": "Iron Wolves",
          "slug": "iron-wolves",
          "tag": "IRW",
          "logoUrl": null,
          "country": "Дания"
        },
        "team2": {
          "id": 9,
          "name": "Solar Foxes",
          "slug": "solar-foxes",
          "tag": "SOL",
          "logoUrl": null,
          "country": null
        },
        "stage": {
          "id": 1,
          "name": "Swiss-стадия",
          "format": "SWISS",
          "tournament": {
            "id": 1,
            "name": "Кубок Алматы 2027",
            "slug": "kubok-almaty-2027",
            "logoUrl": null
          }
        }
      },
      "predictedWinner": {
        "id": 1,
        "name": "Iron Wolves",
        "slug": "iron-wolves",
        "tag": "IRW",
        "logoUrl": null,
        "country": "Дания"
      }
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "pages": 1,
    "correct": 1,
    "resolved": 1
  }
}
```

</details>

### Tournaments

#### POST /api/v1/tournaments

Создать турнир.

- **Доступ:** только admin
- **Параметры:** нет
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Успех:** 201
- **Ошибки:** 400 — окончание раньше начала; 401 — нет токена; 403 — роль user

<details><summary>Пример запроса и ответа</summary>

`POST /api/v1/tournaments`

Request Body:

```json
{
  "name": "Кубок Алматы 2027",
  "startDate": "2027-03-01",
  "endDate": "2027-03-07",
  "location": "Алматы",
  "prizePool": 10000,
  "tier": "ONLINE"
}
```

Response Body (201):

```json
{
  "data": {
    "id": 1,
    "name": "Кубок Алматы 2027",
    "slug": "kubok-almaty-2027",
    "description": "",
    "organizer": null,
    "location": "Алматы",
    "prizePool": 10000,
    "startDate": "2027-03-01T00:00:00.000Z",
    "endDate": "2027-03-07T00:00:00.000Z",
    "status": "UPCOMING",
    "tier": "ONLINE",
    "logoUrl": null,
    "bannerUrl": null,
    "streamUrl": null
  }
}
```

</details>

#### GET /api/v1/tournaments

Список турниров с числом команд.

- **Доступ:** все (гость, user, admin)
- **Параметры:** query: `status` (UPCOMING, LIVE, FINISHED), `tier` (MAJOR, PREMIER, ONLINE), `order` (asc, desc), `q`, `page`, `limit`
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 400 — неизвестный статус

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/tournaments?status=UPCOMING&limit=2`

Request Body: нет

Response Body (200):

```json
{
  "data": [
    {
      "id": 1,
      "name": "Кубок Алматы 2027",
      "slug": "kubok-almaty-2027",
      "description": "",
      "organizer": null,
      "location": "Алматы",
      "prizePool": 10000,
      "startDate": "2027-03-01T00:00:00.000Z",
      "endDate": "2027-03-07T00:00:00.000Z",
      "status": "UPCOMING",
      "tier": "ONLINE",
      "logoUrl": null,
      "bannerUrl": null,
      "streamUrl": null,
      "_count": {
        "teams": 0
      }
    }
  ],
  "meta": {
    "page": 1,
    "limit": 2,
    "total": 1,
    "pages": 1
  }
}
```

</details>

#### PATCH /api/v1/tournaments/:id

Изменить турнир. При изменении фонда призы пересчитываются.

- **Доступ:** только admin
- **Параметры:** path: `id`
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Успех:** 200
- **Ошибки:** 401 — нет токена; 403 — роль user; 404 — турнир не найден

<details><summary>Пример запроса и ответа</summary>

`PATCH /api/v1/tournaments/1`

Request Body:

```json
{
  "prizePool": 20000
}
```

Response Body (200):

```json
{
  "data": {
    "id": 1,
    "name": "Кубок Алматы 2027",
    "slug": "kubok-almaty-2027",
    "description": "",
    "organizer": null,
    "location": "Алматы",
    "prizePool": 20000,
    "startDate": "2027-03-01T00:00:00.000Z",
    "endDate": "2027-03-07T00:00:00.000Z",
    "status": "UPCOMING",
    "tier": "ONLINE",
    "logoUrl": null,
    "bannerUrl": null,
    "streamUrl": null
  }
}
```

</details>

#### POST /api/v1/tournaments/:id/teams

Добавить участника или изменить его посев.

- **Доступ:** только admin
- **Параметры:** path: `id`
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Успех:** 201
- **Ошибки:** 400 — нет teamId; 401 — нет токена; 403 — роль user; 409 — команды не существует

<details><summary>Пример запроса и ответа</summary>

`POST /api/v1/tournaments/1/teams`

Request Body:

```json
{
  "teamId": 1,
  "seed": 1
}
```

Response Body (201):

```json
{
  "data": {
    "tournamentId": 1,
    "teamId": 1,
    "seed": 1,
    "placement": null,
    "placementTo": null,
    "prize": null
  }
}
```

</details>

#### DELETE /api/v1/tournaments/:id/teams/:teamId

Убрать участника.

- **Доступ:** только admin
- **Параметры:** path: `id`, `teamId`
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Успех:** 204
- **Ошибки:** 401 — нет токена; 403 — роль user; 404 — участник не найден

<details><summary>Пример запроса и ответа</summary>

`DELETE /api/v1/tournaments/1/teams/10`

Request Body: нет

Ответ 204 без тела.

</details>

#### GET /api/v1/tournaments/:slug

Турнир со связанными данными: участники, стадии, матчи, таблицы, призовые места, новости.

- **Доступ:** все (гость, user, admin)
- **Параметры:** path: `slug`
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 404 — турнир не найден

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/tournaments/kubok-almaty-2027`

Request Body: нет

Response Body (200):

```json
{
  "data": {
    "id": 1,
    "name": "Кубок Алматы 2027",
    "slug": "kubok-almaty-2027",
    "description": "",
    "organizer": null,
    "location": "Алматы",
    "prizePool": 20000,
    "startDate": "2027-03-01T00:00:00.000Z",
    "endDate": "2027-03-07T00:00:00.000Z",
    "status": "UPCOMING",
    "tier": "ONLINE",
    "logoUrl": null,
    "bannerUrl": null,
    "streamUrl": null,
    "teams": [
      {
        "tournamentId": 1,
        "teamId": 1,
        "seed": 1,
        "placement": null,
        "placementTo": null,
        "prize": null,
        "team": {
          "id": 1,
          "name": "Iron Wolves",
          "slug": "iron-wolves",
          "tag": "IRW",
          "logoUrl": null,
          "country": "Дания"
        }
      },
      "… ещё 7"
    ],
    "stages": [
      {
        "id": 1,
        "tournamentId": 1,
        "name": "Swiss-стадия",
        "order": 1,
        "format": "SWISS",
        "bestOf": 1,
        "matches": [
          {
            "id": 1,
            "stageId": 1,
            "round": 1,
            "bracketPosition": 0,
            "team1Id": 1,
            "team2Id": 9,
            "score1": 0,
            "score2": 0,
            "bestOf": 1,
            "scheduledAt": "2027-03-01T12:00:00.000Z",
            "status": "SCHEDULED",
            "winnerId": null,
            "nextMatchId": null,
            "nextMatchSlot": null,
            "team1": {
              "id": 1,
              "name": "Iron Wolves",
              "slug": "iron-wolves",
              "tag": "IRW",
              "logoUrl": null,
              "country": "Дания"
            },
            "team2": {
              "id": 9,
              "name": "Solar Foxes",
              "slug": "solar-foxes",
              "tag": "SOL",
              "logoUrl": null,
              "country": null
            },
            "stage": {
              "id": 1,
              "name": "Swiss-стадия",
              "format": "SWISS",
              "tournament": {
                "id": 1,
                "name": "Кубок Алматы 2027",
                "slug": "kubok-almaty-2027",
                "logoUrl": null
              }
            },
            "votes": {
              "team1": 0,
              "team2": 0,
              "total": 0,
              "percent1": null,
              "percent2": null
            },
            "myPrediction": null
          },
          "… ещё 3"
        ],
        "standings": [
          {
            "teamId": 1,
            "seed": 1,
            "wins": 0,
            "losses": 0,
            "buchholz": 0,
            "status": "ACTIVE",
            "team": {
              "id": 1,
              "name": "Iron Wolves",
              "slug": "iron-wolves",
              "tag": "IRW",
              "logoUrl": null
            }
          },
          "… ещё 7"
        ]
      }
    ],
    "news": [],
    "prizes": [
      {
        "position": 1,
        "from": 1,
        "to": 1,
        "prize": 9902,
        "team": null
      },
      "… ещё 7"
    ]
  }
}
```

</details>

#### DELETE /api/v1/tournaments/:id

Удалить турнир со стадиями и матчами.

- **Доступ:** только admin
- **Параметры:** path: `id`
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Успех:** 204
- **Ошибки:** 401 — нет токена; 403 — роль user; 404 — турнир не найден

<details><summary>Пример запроса и ответа</summary>

`DELETE /api/v1/tournaments/2`

Request Body: нет

Ответ 204 без тела.

</details>

### Stages

#### POST /api/v1/tournaments/:id/stages

Создать стадию: `SWISS` или `SINGLE_ELIM`, `bestOf` 1, 3 или 5.

- **Доступ:** только admin
- **Параметры:** path: `id`
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Успех:** 201
- **Ошибки:** 400 — неизвестный формат; 401 — нет токена; 403 — роль user; 409 — турнира не существует

<details><summary>Пример запроса и ответа</summary>

`POST /api/v1/tournaments/1/stages`

Request Body:

```json
{
  "name": "Swiss-стадия",
  "format": "SWISS",
  "bestOf": 1
}
```

Response Body (201):

```json
{
  "data": {
    "id": 1,
    "tournamentId": 1,
    "name": "Swiss-стадия",
    "order": 1,
    "format": "SWISS",
    "bestOf": 1
  }
}
```

</details>

#### GET /api/v1/tournaments/:id/stages

Стадии турнира по порядку. Для несуществующего турнира возвращается пустой список.

- **Доступ:** все (гость, user, admin)
- **Параметры:** path: `id`
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 400 — id не число

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/tournaments/1/stages`

Request Body: нет

Response Body (200):

```json
{
  "data": [
    {
      "id": 1,
      "tournamentId": 1,
      "name": "Swiss-стадия",
      "order": 1,
      "format": "SWISS",
      "bestOf": 1
    }
  ]
}
```

</details>

#### POST /api/v1/stages/:id/generate

Сформировать следующий раунд Swiss или сетку плей-офф.

- **Доступ:** только admin
- **Параметры:** path: `id`; в теле необязательные `startAt` и `teamIds` (только для сетки, в порядке посева)
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Успех:** 201
- **Ошибки:** 401 — нет токена; 403 — роль user; 404 — стадия не найдена; 409 — предыдущий раунд не доигран

<details><summary>Пример запроса и ответа</summary>

`POST /api/v1/stages/1/generate`

Request Body:

```json
{
  "startAt": "2027-03-01T12:00:00Z"
}
```

Response Body (201):

```json
{
  "data": [
    {
      "id": 1,
      "stageId": 1,
      "round": 1,
      "bracketPosition": 0,
      "team1Id": 1,
      "team2Id": 9,
      "score1": 0,
      "score2": 0,
      "bestOf": 1,
      "scheduledAt": "2027-03-01T12:00:00.000Z",
      "status": "SCHEDULED",
      "winnerId": null,
      "nextMatchId": null,
      "nextMatchSlot": null
    },
    "… ещё 3"
  ]
}
```

</details>

#### GET /api/v1/stages/:id/standings

Таблица Swiss: победы, поражения, коэффициент Бухгольца, статус. Для плей-офф список пуст.

- **Доступ:** все (гость, user, admin)
- **Параметры:** path: `id`
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 404 — стадия не найдена

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/stages/1/standings`

Request Body: нет

Response Body (200):

```json
{
  "data": [
    {
      "teamId": 1,
      "seed": 1,
      "wins": 0,
      "losses": 0,
      "buchholz": 0,
      "status": "ACTIVE",
      "team": {
        "id": 1,
        "name": "Iron Wolves",
        "slug": "iron-wolves",
        "tag": "IRW",
        "logoUrl": null
      }
    },
    "… ещё 7"
  ]
}
```

</details>

#### DELETE /api/v1/stages/:id

Удалить стадию вместе с матчами.

- **Доступ:** только admin
- **Параметры:** path: `id`
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Успех:** 204
- **Ошибки:** 401 — нет токена; 403 — роль user; 404 — стадия не найдена

<details><summary>Пример запроса и ответа</summary>

`DELETE /api/v1/stages/3`

Request Body: нет

Ответ 204 без тела.

</details>

### Matches

#### POST /api/v1/matches

Создать матч вручную.

- **Доступ:** только admin
- **Параметры:** нет
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Успех:** 201
- **Ошибки:** 400 — команда играет сама с собой; 401 — нет токена; 403 — роль user; 409 — стадии не существует

<details><summary>Пример запроса и ответа</summary>

`POST /api/v1/matches`

Request Body:

```json
{
  "stageId": 1,
  "round": 2,
  "team1Id": 1,
  "team2Id": 3,
  "bestOf": 3,
  "scheduledAt": "2027-03-03T12:00:00Z"
}
```

Response Body (201):

```json
{
  "data": {
    "id": 5,
    "stageId": 1,
    "round": 2,
    "bracketPosition": 0,
    "team1Id": 1,
    "team2Id": 3,
    "score1": 0,
    "score2": 0,
    "bestOf": 3,
    "scheduledAt": "2027-03-03T12:00:00.000Z",
    "status": "SCHEDULED",
    "winnerId": null,
    "nextMatchId": null,
    "nextMatchSlot": null,
    "team1": {
      "id": 1,
      "name": "Iron Wolves",
      "slug": "iron-wolves",
      "tag": "IRW",
      "logoUrl": null,
      "country": "Дания",
      "players": [
        {
          "id": 1,
          "nickname": "Frost",
          "realName": "Frederik Holm",
          "country": "Дания",
          "photoUrl": null,
          "birthDate": "2007-03-14T00:00:00.000Z",
          "twitterUrl": null,
          "twitchUrl": null,
          "role": "IGL",
          "teamId": 1
        }
      ]
    },
    "team2": {
      "id": 3,
      "name": "Nova Corps",
      "slug": "nova-corps",
      "tag": "NOV",
      "logoUrl": null,
      "country": null,
      "players": []
    },
    "stage": {
      "id": 1,
      "name": "Swiss-стадия",
      "format": "SWISS",
      "tournament": {
        "id": 1,
        "name": "Кубок Алматы 2027",
        "slug": "kubok-almaty-2027",
        "logoUrl": null
      }
    },
    "maps": [],
    "bans": [],
    "votes": {
      "team1": 0,
      "team2": 0,
      "total": 0,
      "percent1": null,
      "percent2": null
    },
    "myPrediction": null
  }
}
```

</details>

#### GET /api/v1/matches

Список матчей с процентами голосов.

- **Доступ:** все (гость, user, admin)
- **Параметры:** query: `status` (SCHEDULED, LIVE, FINISHED через запятую), `tournament` (slug), `teamId`, `date` (ГГГГ-ММ-ДД), `order`, `page`, `limit`
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 400 — неверная дата

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/matches?status=SCHEDULED&limit=2`

Request Body: нет

Response Body (200):

```json
{
  "data": [
    {
      "id": 1,
      "stageId": 1,
      "round": 1,
      "bracketPosition": 0,
      "team1Id": 1,
      "team2Id": 9,
      "score1": 0,
      "score2": 0,
      "bestOf": 1,
      "scheduledAt": "2027-03-01T12:00:00.000Z",
      "status": "SCHEDULED",
      "winnerId": null,
      "nextMatchId": null,
      "nextMatchSlot": null,
      "team1": {
        "id": 1,
        "name": "Iron Wolves",
        "slug": "iron-wolves",
        "tag": "IRW",
        "logoUrl": null,
        "country": "Дания"
      },
      "team2": {
        "id": 9,
        "name": "Solar Foxes",
        "slug": "solar-foxes",
        "tag": "SOL",
        "logoUrl": null,
        "country": null
      },
      "stage": {
        "id": 1,
        "name": "Swiss-стадия",
        "format": "SWISS",
        "tournament": {
          "id": 1,
          "name": "Кубок Алматы 2027",
          "slug": "kubok-almaty-2027",
          "logoUrl": null
        }
      },
      "votes": {
        "team1": 0,
        "team2": 0,
        "total": 0,
        "percent1": null,
        "percent2": null
      },
      "myPrediction": null
    },
    "… ещё 1"
  ],
  "meta": {
    "page": 1,
    "limit": 2,
    "total": 5,
    "pages": 3
  }
}
```

</details>

#### GET /api/v1/matches/:id

Матч со связанными данными: команды с составами, карты, баны, стадия, прогнозы.

- **Доступ:** все (гость, user, admin)
- **Параметры:** path: `id`
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 404 — матч не найден

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/matches/1`

Request Body: нет

Response Body (200):

```json
{
  "data": {
    "id": 1,
    "stageId": 1,
    "round": 1,
    "bracketPosition": 0,
    "team1Id": 1,
    "team2Id": 9,
    "score1": 0,
    "score2": 0,
    "bestOf": 1,
    "scheduledAt": "2027-03-01T12:00:00.000Z",
    "status": "SCHEDULED",
    "winnerId": null,
    "nextMatchId": null,
    "nextMatchSlot": null,
    "team1": {
      "id": 1,
      "name": "Iron Wolves",
      "slug": "iron-wolves",
      "tag": "IRW",
      "logoUrl": null,
      "country": "Дания",
      "players": [
        {
          "id": 1,
          "nickname": "Frost",
          "realName": "Frederik Holm",
          "country": "Дания",
          "photoUrl": null,
          "birthDate": "2007-03-14T00:00:00.000Z",
          "twitterUrl": null,
          "twitchUrl": null,
          "role": "IGL",
          "teamId": 1
        }
      ]
    },
    "team2": {
      "id": 9,
      "name": "Solar Foxes",
      "slug": "solar-foxes",
      "tag": "SOL",
      "logoUrl": null,
      "country": null,
      "players": []
    },
    "stage": {
      "id": 1,
      "name": "Swiss-стадия",
      "format": "SWISS",
      "tournament": {
        "id": 1,
        "name": "Кубок Алматы 2027",
        "slug": "kubok-almaty-2027",
        "logoUrl": null
      }
    },
    "maps": [],
    "bans": [],
    "votes": {
      "team1": 0,
      "team2": 0,
      "total": 0,
      "percent1": null,
      "percent2": null
    },
    "myPrediction": null
  }
}
```

</details>

#### PATCH /api/v1/matches/:id

Изменить участников, время, статус `LIVE` и текущий счёт.

- **Доступ:** только admin
- **Параметры:** path: `id`
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Успех:** 200
- **Ошибки:** 401 — нет токена; 403 — роль user; 400 — серия решена: нужен /result; 404 — матч не найден

<details><summary>Пример запроса и ответа</summary>

`PATCH /api/v1/matches/5`

Request Body:

```json
{
  "status": "LIVE"
}
```

Response Body (200):

```json
{
  "data": {
    "id": 5,
    "stageId": 1,
    "round": 2,
    "bracketPosition": 0,
    "team1Id": 1,
    "team2Id": 3,
    "score1": 0,
    "score2": 0,
    "bestOf": 3,
    "scheduledAt": "2027-03-03T12:00:00.000Z",
    "status": "LIVE",
    "winnerId": null,
    "nextMatchId": null,
    "nextMatchSlot": null,
    "team1": {
      "id": 1,
      "name": "Iron Wolves",
      "slug": "iron-wolves",
      "tag": "IRW",
      "logoUrl": null,
      "country": "Дания",
      "players": [
        {
          "id": 1,
          "nickname": "Frost",
          "realName": "Frederik Holm",
          "country": "Дания",
          "photoUrl": null,
          "birthDate": "2007-03-14T00:00:00.000Z",
          "twitterUrl": null,
          "twitchUrl": null,
          "role": "IGL",
          "teamId": 1
        }
      ]
    },
    "team2": {
      "id": 3,
      "name": "Nova Corps",
      "slug": "nova-corps",
      "tag": "NOV",
      "logoUrl": null,
      "country": null,
      "players": []
    },
    "stage": {
      "id": 1,
      "name": "Swiss-стадия",
      "format": "SWISS",
      "tournament": {
        "id": 1,
        "name": "Кубок Алматы 2027",
        "slug": "kubok-almaty-2027",
        "logoUrl": null
      }
    },
    "maps": [],
    "bans": [],
    "votes": {
      "team1": 0,
      "team2": 0,
      "total": 0,
      "percent1": null,
      "percent2": null
    },
    "myPrediction": null
  }
}
```

</details>

#### DELETE /api/v1/matches/:id

Удалить матч.

- **Доступ:** только admin
- **Параметры:** path: `id`
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Успех:** 204
- **Ошибки:** 401 — нет токена; 403 — роль user; 404 — матч не найден

<details><summary>Пример запроса и ответа</summary>

`DELETE /api/v1/matches/5`

Request Body: нет

Ответ 204 без тела.

</details>

#### PATCH /api/v1/matches/:id/result

Внести результат: `score1`/`score2` или список карт. Победитель проходит дальше по сетке, прогнозы проверяются, призовые пересчитываются.

- **Доступ:** только admin
- **Параметры:** path: `id`
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Успех:** 200
- **Ошибки:** 400 — незавершённая серия; 401 — нет токена; 403 — роль user; 404 — матч не найден

<details><summary>Пример запроса и ответа</summary>

`PATCH /api/v1/matches/1/result`

Request Body:

```json
{
  "maps": [
    {
      "mapName": "Mirage",
      "score1": 13,
      "score2": 8,
      "pickedById": 1
    }
  ],
  "bans": [
    {
      "teamId": 9,
      "mapName": "Nuke"
    }
  ]
}
```

Response Body (200):

```json
{
  "data": {
    "id": 1,
    "stageId": 1,
    "round": 1,
    "bracketPosition": 0,
    "team1Id": 1,
    "team2Id": 9,
    "score1": 1,
    "score2": 0,
    "bestOf": 1,
    "scheduledAt": "2027-03-01T12:00:00.000Z",
    "status": "FINISHED",
    "winnerId": 1,
    "nextMatchId": null,
    "nextMatchSlot": null,
    "team1": {
      "id": 1,
      "name": "Iron Wolves",
      "slug": "iron-wolves",
      "tag": "IRW",
      "logoUrl": null,
      "country": "Дания",
      "players": [
        {
          "id": 1,
          "nickname": "Frost",
          "realName": "Frederik Holm",
          "country": "Дания",
          "photoUrl": null,
          "birthDate": "2007-03-14T00:00:00.000Z",
          "twitterUrl": null,
          "twitchUrl": null,
          "role": "IGL",
          "teamId": 1
        }
      ]
    },
    "team2": {
      "id": 9,
      "name": "Solar Foxes",
      "slug": "solar-foxes",
      "tag": "SOL",
      "logoUrl": null,
      "country": null,
      "players": []
    },
    "stage": {
      "id": 1,
      "name": "Swiss-стадия",
      "format": "SWISS",
      "tournament": {
        "id": 1,
        "name": "Кубок Алматы 2027",
        "slug": "kubok-almaty-2027",
        "logoUrl": null
      }
    },
    "maps": [
      {
        "id": 1,
        "matchId": 1,
        "order": 1,
        "mapName": "Mirage",
        "score1": 13,
        "score2": 8,
        "pickedById": 1
      }
    ],
    "bans": [
      {
        "id": 1,
        "matchId": 1,
        "teamId": 9,
        "mapName": "Nuke"
      }
    ],
    "votes": {
      "team1": 1,
      "team2": 0,
      "total": 1,
      "percent1": 100,
      "percent2": 0
    },
    "myPrediction": null
  }
}
```

</details>

### Pick'em

#### POST /api/v1/matches/:id/predict

Прогноз на победителя; до начала матча его можно изменить.

- **Доступ:** авторизованный пользователь (user, admin)
- **Параметры:** path: `id`
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Успех:** 200
- **Ошибки:** 400 — команда не участвует в матче; 401 — нет токена; 404 — матч не найден; 409 — прогнозы на матч закрыты

<details><summary>Пример запроса и ответа</summary>

`POST /api/v1/matches/1/predict`

Request Body:

```json
{
  "teamId": 1
}
```

Response Body (200):

```json
{
  "data": {
    "id": 1,
    "stageId": 1,
    "round": 1,
    "bracketPosition": 0,
    "team1Id": 1,
    "team2Id": 9,
    "score1": 0,
    "score2": 0,
    "bestOf": 1,
    "scheduledAt": "2027-03-01T12:00:00.000Z",
    "status": "SCHEDULED",
    "winnerId": null,
    "nextMatchId": null,
    "nextMatchSlot": null,
    "team1": {
      "id": 1,
      "name": "Iron Wolves",
      "slug": "iron-wolves",
      "tag": "IRW",
      "logoUrl": null,
      "country": "Дания",
      "players": [
        {
          "id": 1,
          "nickname": "Frost",
          "realName": "Frederik Holm",
          "country": "Дания",
          "photoUrl": null,
          "birthDate": "2007-03-14T00:00:00.000Z",
          "twitterUrl": null,
          "twitchUrl": null,
          "role": "IGL",
          "teamId": 1
        }
      ]
    },
    "team2": {
      "id": 9,
      "name": "Solar Foxes",
      "slug": "solar-foxes",
      "tag": "SOL",
      "logoUrl": null,
      "country": null,
      "players": []
    },
    "stage": {
      "id": 1,
      "name": "Swiss-стадия",
      "format": "SWISS",
      "tournament": {
        "id": 1,
        "name": "Кубок Алматы 2027",
        "slug": "kubok-almaty-2027",
        "logoUrl": null
      }
    },
    "maps": [],
    "bans": [],
    "votes": {
      "team1": 1,
      "team2": 0,
      "total": 1,
      "percent1": 100,
      "percent2": 0
    },
    "myPrediction": 1
  }
}
```

</details>

#### GET /api/v1/matches/:id/predictions

Голоса и проценты по матчу.

- **Доступ:** все (гость, user, admin)
- **Параметры:** path: `id`
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 404 — матч не найден

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/matches/1/predictions`

Request Body: нет

Response Body (200):

```json
{
  "data": {
    "team1": 1,
    "team2": 0,
    "total": 1,
    "percent1": 100,
    "percent2": 0,
    "myPrediction": null
  }
}
```

</details>

#### GET /api/v1/pickem/leaderboard

Таблица лидеров: 10 очков за верный прогноз.

- **Доступ:** все (гость, user, admin)
- **Параметры:** нет
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** особых нет

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/pickem/leaderboard`

Request Body: нет

Response Body (200):

```json
{
  "data": [
    {
      "rank": 1,
      "user": {
        "id": 2,
        "username": "fan_main",
        "avatarUrl": null
      },
      "correct": 1,
      "resolved": 1,
      "points": 10
    }
  ]
}
```

</details>

### Stats

#### PUT /api/v1/matches/:id/maps/:mapId/stats

Заменить статистику игроков на карте целиком (пустой список — удалить).

- **Доступ:** только admin
- **Параметры:** path: `id`, `mapId`
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Успех:** 204
- **Ошибки:** 400 — смертей больше, чем раундов; 401 — нет токена; 403 — роль user; 404 — карта не найдена

<details><summary>Пример запроса и ответа</summary>

`PUT /api/v1/matches/1/maps/1/stats`

Request Body:

```json
{
  "players": [
    {
      "playerId": 1,
      "teamId": 1,
      "kills": 20,
      "deaths": 10,
      "assists": 4,
      "headshots": 9,
      "adr": 95.4,
      "kast": 80
    }
  ]
}
```

Ответ 204 без тела.

</details>

#### GET /api/v1/matches/:id/stats

Статистика игроков за матч и по картам.

- **Доступ:** все (гость, user, admin)
- **Параметры:** path: `id`
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 404 — матч не найден

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/matches/1/stats`

Request Body: нет

Response Body (200):

```json
{
  "data": {
    "total": [
      {
        "teamId": 1,
        "player": {
          "id": 1,
          "nickname": "Frost",
          "country": "Дания",
          "photoUrl": null,
          "role": "IGL"
        },
        "multiKillRounds": 0,
        "extra": {
          "tradeKills": null,
          "clutchesWon": null,
          "awpKills": null,
          "utilityDamage": null
        },
        "stats": {
          "maps": 1,
          "rounds": 21,
          "kills": 20,
          "deaths": 10,
          "assists": 4,
          "headshots": 9,
          "firstKills": 0,
          "firstDeaths": 0,
          "kd": 2,
          "hsPercent": 45,
          "kpr": 0.95,
          "dpr": 0.48,
          "adr": 95.4,
          "kast": 80,
          "multiKillPercent": 0,
          "openingDiff": 0,
          "rating": 1.54
        }
      }
    ],
    "maps": [
      {
        "id": 1,
        "matchId": 1,
        "order": 1,
        "mapName": "Mirage",
        "score1": 13,
        "score2": 8,
        "pickedById": 1,
        "players": [
          {
            "teamId": 1,
            "player": {
              "id": 1,
              "nickname": "Frost",
              "country": "Дания",
              "photoUrl": null,
              "role": "IGL"
            },
            "multiKillRounds": 0,
            "extra": {
              "tradeKills": null,
              "clutchesWon": null,
              "awpKills": null,
              "utilityDamage": null
            },
            "stats": {
              "maps": 1,
              "rounds": 21,
              "kills": 20,
              "deaths": 10,
              "assists": 4,
              "headshots": 9,
              "firstKills": 0,
              "firstDeaths": 0,
              "kd": 2,
              "hsPercent": 45,
              "kpr": 0.95,
              "dpr": 0.48,
              "adr": 95.4,
              "kast": 80,
              "multiKillPercent": 0,
              "openingDiff": 0,
              "rating": 1.54
            }
          }
        ]
      }
    ]
  }
}
```

</details>

#### GET /api/v1/matches/:id/history

Матчи обеих команд за 90 дней и статистика по картам.

- **Доступ:** все (гость, user, admin)
- **Параметры:** path: `id`
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 404 — матч не найден

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/matches/1/history`

Request Body: нет

Response Body (200):

```json
{
  "data": {
    "days": 90,
    "minMaps": 3,
    "teams": [
      {
        "id": 1,
        "name": "Iron Wolves",
        "slug": "iron-wolves",
        "tag": "IRW",
        "logoUrl": null,
        "country": "Дания",
        "streak": 0,
        "maps": [
          {
            "mapName": "Mirage",
            "played": 0,
            "wins": 0,
            "winRate": null,
            "picks": 0,
            "pickRate": null,
            "bans": 0,
            "banRate": null
          },
          "… ещё 6"
        ],
        "matches": []
      },
      "… ещё 1"
    ]
  }
}
```

</details>

#### GET /api/v1/matches/:id/form

Форма игроков обеих команд за 90 дней для сравнения.

- **Доступ:** все (гость, user, admin)
- **Параметры:** path: `id`
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 404 — матч не найден

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/matches/1/form`

Request Body: нет

Response Body (200):

```json
{
  "data": {
    "days": 90,
    "teams": [
      {
        "id": 1,
        "name": "Iron Wolves",
        "slug": "iron-wolves",
        "tag": "IRW",
        "logoUrl": null,
        "ranking": 3,
        "players": [
          {
            "id": 1,
            "nickname": "Frost",
            "country": "Дания",
            "photoUrl": null,
            "role": "IGL",
            "stats": {
              "maps": 0,
              "rounds": 0,
              "kills": 0,
              "deaths": 0,
              "assists": 0,
              "headshots": 0,
              "firstKills": 0,
              "firstDeaths": 0,
              "kd": 0,
              "hsPercent": 0,
              "kpr": 0,
              "dpr": 0,
              "adr": 0,
              "kast": 0,
              "multiKillPercent": 0,
              "openingDiff": 0,
              "rating": 0
            }
          }
        ]
      },
      "… ещё 1"
    ]
  }
}
```

</details>

#### GET /api/v1/players/:id/profile

Профиль: оценки за 90 дней, достижения, призовые, матчи.

- **Доступ:** все (гость, user, admin)
- **Параметры:** path: `id`
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 404 — игрок не найден

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/players/1/profile`

Request Body: нет

Response Body (200):

```json
{
  "data": {
    "player": {
      "id": 1,
      "nickname": "Frost",
      "realName": "Frederik Holm",
      "country": "Дания",
      "photoUrl": null,
      "birthDate": "2007-03-14T00:00:00.000Z",
      "twitterUrl": null,
      "twitchUrl": null,
      "role": "IGL",
      "teamId": 1,
      "team": {
        "id": 1,
        "name": "Iron Wolves",
        "slug": "iron-wolves",
        "tag": "IRW",
        "logoUrl": null,
        "country": "Дания",
        "ranking": 3
      }
    },
    "days": 90,
    "minMaps": 3,
    "stats": {
      "maps": 0,
      "rounds": 0,
      "kills": 0,
      "deaths": 0,
      "assists": 0,
      "headshots": 0,
      "firstKills": 0,
      "firstDeaths": 0,
      "kd": 0,
      "hsPercent": 0,
      "kpr": 0,
      "dpr": 0,
      "adr": 0,
      "kast": 0,
      "multiKillPercent": 0,
      "openingDiff": 0,
      "rating": 0
    },
    "skills": [
      {
        "key": "firepower",
        "label": "Огневая мощь",
        "hint": "Убийства и урон за раунд",
        "score": null
      },
      "… ещё 6"
    ],
    "rank": null,
    "prizeMoney": 0,
    "trophies": [],
    "mvps": [],
    "matches": [
      {
        "id": 1,
        "status": "FINISHED",
        "scheduledAt": "2027-03-01T12:00:00.000Z",
        "tournament": "Кубок Алматы 2027",
        "opponent": {
          "id": 9,
          "name": "Solar Foxes",
          "slug": "solar-foxes",
          "tag": "SOL",
          "logoUrl": null,
          "country": null
        },
        "score": 1,
        "opponentScore": 0,
        "won": true
      }
    ]
  }
}
```

</details>

### Teams

#### POST /api/v1/teams

Создать команду. `slug` формируется из названия.

- **Доступ:** только admin
- **Параметры:** нет
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Успех:** 201
- **Ошибки:** 400 — название короче 2 символов; 401 — нет токена; 403 — роль user; 409 — название занято

<details><summary>Пример запроса и ответа</summary>

`POST /api/v1/teams`

Request Body:

```json
{
  "name": "Iron Wolves",
  "tag": "IRW",
  "country": "Дания",
  "ranking": 1
}
```

Response Body (201):

```json
{
  "data": {
    "id": 1,
    "name": "Iron Wolves",
    "slug": "iron-wolves",
    "tag": "IRW",
    "country": "Дания",
    "logoUrl": null,
    "ranking": 1
  }
}
```

</details>

#### GET /api/v1/teams

Список команд с составами.

- **Доступ:** все (гость, user, admin)
- **Параметры:** query: `q` (поиск по названию), `page`, `limit` (до 100)
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 400 — limit больше 100

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/teams?limit=2`

Request Body: нет

Response Body (200):

```json
{
  "data": [
    {
      "id": 1,
      "name": "Iron Wolves",
      "slug": "iron-wolves",
      "tag": "IRW",
      "country": "Дания",
      "logoUrl": null,
      "ranking": 1,
      "players": []
    },
    "… ещё 1"
  ],
  "meta": {
    "page": 1,
    "limit": 2,
    "total": 9,
    "pages": 5
  }
}
```

</details>

#### GET /api/v1/teams/:slug

Команда: состав, турниры и последние матчи.

- **Доступ:** все (гость, user, admin)
- **Параметры:** path: `slug`
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 404 — команда не найдена

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/teams/iron-wolves`

Request Body: нет

Response Body (200):

```json
{
  "data": {
    "id": 1,
    "name": "Iron Wolves",
    "slug": "iron-wolves",
    "tag": "IRW",
    "country": "Дания",
    "logoUrl": null,
    "ranking": 1,
    "players": [],
    "tournaments": [],
    "matches": []
  }
}
```

</details>

#### PATCH /api/v1/teams/:id

Изменить часть полей команды.

- **Доступ:** только admin
- **Параметры:** path: `id`
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Успех:** 200
- **Ошибки:** 401 — нет токена; 403 — роль user; 404 — команда не найдена

<details><summary>Пример запроса и ответа</summary>

`PATCH /api/v1/teams/1`

Request Body:

```json
{
  "ranking": 3
}
```

Response Body (200):

```json
{
  "data": {
    "id": 1,
    "name": "Iron Wolves",
    "slug": "iron-wolves",
    "tag": "IRW",
    "country": "Дания",
    "logoUrl": null,
    "ranking": 3
  }
}
```

</details>

#### DELETE /api/v1/teams/:id

Удалить команду; её игроки остаются без команды.

- **Доступ:** только admin
- **Параметры:** path: `id`
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Успех:** 204
- **Ошибки:** 401 — нет токена; 403 — роль user; 404 — команда не найдена

<details><summary>Пример запроса и ответа</summary>

`DELETE /api/v1/teams/11`

Request Body: нет

Ответ 204 без тела.

</details>

### Players

#### POST /api/v1/players

Создать игрока.

- **Доступ:** только admin
- **Параметры:** нет
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Успех:** 201
- **Ошибки:** 400 — пустой ник; 401 — нет токена; 403 — роль user; 409 — команды не существует

<details><summary>Пример запроса и ответа</summary>

`POST /api/v1/players`

Request Body:

```json
{
  "nickname": "Frost",
  "teamId": 1,
  "role": "IGL",
  "country": "Дания",
  "birthDate": "2007-03-14"
}
```

Response Body (201):

```json
{
  "data": {
    "id": 1,
    "nickname": "Frost",
    "realName": null,
    "country": "Дания",
    "photoUrl": null,
    "birthDate": "2007-03-14T00:00:00.000Z",
    "twitterUrl": null,
    "twitchUrl": null,
    "role": "IGL",
    "teamId": 1,
    "team": {
      "id": 1,
      "name": "Iron Wolves",
      "slug": "iron-wolves",
      "tag": "IRW",
      "logoUrl": null,
      "country": "Дания"
    }
  }
}
```

</details>

#### GET /api/v1/players

Список игроков.

- **Доступ:** все (гость, user, admin)
- **Параметры:** query: `q` (ник), `teamId`, `page`, `limit`
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 400 — teamId не число

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/players?limit=2`

Request Body: нет

Response Body (200):

```json
{
  "data": [
    {
      "id": 1,
      "nickname": "Frost",
      "realName": null,
      "country": "Дания",
      "photoUrl": null,
      "birthDate": "2007-03-14T00:00:00.000Z",
      "twitterUrl": null,
      "twitchUrl": null,
      "role": "IGL",
      "teamId": 1,
      "team": {
        "id": 1,
        "name": "Iron Wolves",
        "slug": "iron-wolves",
        "tag": "IRW",
        "logoUrl": null,
        "country": "Дания"
      }
    }
  ],
  "meta": {
    "page": 1,
    "limit": 2,
    "total": 1,
    "pages": 1
  }
}
```

</details>

#### GET /api/v1/players/:id

Игрок и его команда.

- **Доступ:** все (гость, user, admin)
- **Параметры:** path: `id`
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 400 — id не число; 404 — игрок не найден

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/players/1`

Request Body: нет

Response Body (200):

```json
{
  "data": {
    "id": 1,
    "nickname": "Frost",
    "realName": null,
    "country": "Дания",
    "photoUrl": null,
    "birthDate": "2007-03-14T00:00:00.000Z",
    "twitterUrl": null,
    "twitchUrl": null,
    "role": "IGL",
    "teamId": 1,
    "team": {
      "id": 1,
      "name": "Iron Wolves",
      "slug": "iron-wolves",
      "tag": "IRW",
      "logoUrl": null,
      "country": "Дания"
    }
  }
}
```

</details>

#### PATCH /api/v1/players/:id

Изменить игрока.

- **Доступ:** только admin
- **Параметры:** path: `id`
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Успех:** 200
- **Ошибки:** 401 — нет токена; 403 — роль user; 404 — игрок не найден

<details><summary>Пример запроса и ответа</summary>

`PATCH /api/v1/players/1`

Request Body:

```json
{
  "realName": "Frederik Holm"
}
```

Response Body (200):

```json
{
  "data": {
    "id": 1,
    "nickname": "Frost",
    "realName": "Frederik Holm",
    "country": "Дания",
    "photoUrl": null,
    "birthDate": "2007-03-14T00:00:00.000Z",
    "twitterUrl": null,
    "twitchUrl": null,
    "role": "IGL",
    "teamId": 1,
    "team": {
      "id": 1,
      "name": "Iron Wolves",
      "slug": "iron-wolves",
      "tag": "IRW",
      "logoUrl": null,
      "country": "Дания"
    }
  }
}
```

</details>

#### DELETE /api/v1/players/:id

Удалить игрока вместе с его статистикой.

- **Доступ:** только admin
- **Параметры:** path: `id`
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Успех:** 204
- **Ошибки:** 401 — нет токена; 403 — роль user; 404 — игрок не найден

<details><summary>Пример запроса и ответа</summary>

`DELETE /api/v1/players/3`

Request Body: нет

Ответ 204 без тела.

</details>

### News

#### POST /api/v1/news

Опубликовать новость; автор берётся из токена.

- **Доступ:** только admin
- **Параметры:** нет
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Успех:** 201
- **Ошибки:** 400 — нет текста; 401 — нет токена; 403 — роль user

<details><summary>Пример запроса и ответа</summary>

`POST /api/v1/news`

Request Body:

```json
{
  "title": "Открыта регистрация на кубок",
  "excerpt": "Коротко о турнире",
  "content": "Полный текст новости в Markdown.",
  "tournamentId": 1
}
```

Response Body (201):

```json
{
  "data": {
    "id": 1,
    "title": "Открыта регистрация на кубок",
    "slug": "otkryta-registratsiya-na-kubok",
    "excerpt": "Коротко о турнире",
    "content": "Полный текст новости в Markdown.",
    "coverUrl": null,
    "category": "Новости",
    "tournamentId": 1,
    "authorId": 1,
    "publishedAt": "2026-12-10T08:04:06.480Z",
    "tournament": {
      "id": 1,
      "name": "Кубок Алматы 2027",
      "slug": "kubok-almaty-2027"
    },
    "author": {
      "username": "organizer"
    }
  }
}
```

</details>

#### GET /api/v1/news

Список новостей.

- **Доступ:** все (гость, user, admin)
- **Параметры:** query: `tournament` (slug), `q`, `page`, `limit`
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 400 — page меньше 1

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/news?limit=2`

Request Body: нет

Response Body (200):

```json
{
  "data": [
    {
      "id": 1,
      "title": "Открыта регистрация на кубок",
      "slug": "otkryta-registratsiya-na-kubok",
      "excerpt": "Коротко о турнире",
      "content": "Полный текст новости в Markdown.",
      "coverUrl": null,
      "category": "Новости",
      "tournamentId": 1,
      "authorId": 1,
      "publishedAt": "2026-12-10T08:04:06.480Z",
      "tournament": {
        "id": 1,
        "name": "Кубок Алматы 2027",
        "slug": "kubok-almaty-2027"
      },
      "author": {
        "username": "organizer"
      }
    }
  ],
  "meta": {
    "page": 1,
    "limit": 2,
    "total": 1,
    "pages": 1
  }
}
```

</details>

#### GET /api/v1/news/:slug

Статья.

- **Доступ:** все (гость, user, admin)
- **Параметры:** path: `slug`
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 404 — новость не найдена

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/news/otkryta-registratsiya-na-kubok`

Request Body: нет

Response Body (200):

```json
{
  "data": {
    "id": 1,
    "title": "Открыта регистрация на кубок",
    "slug": "otkryta-registratsiya-na-kubok",
    "excerpt": "Коротко о турнире",
    "content": "Полный текст новости в Markdown.",
    "coverUrl": null,
    "category": "Новости",
    "tournamentId": 1,
    "authorId": 1,
    "publishedAt": "2026-12-10T08:04:06.480Z",
    "tournament": {
      "id": 1,
      "name": "Кубок Алматы 2027",
      "slug": "kubok-almaty-2027"
    },
    "author": {
      "username": "organizer"
    }
  }
}
```

</details>

#### PATCH /api/v1/news/:id

Изменить новость.

- **Доступ:** только admin
- **Параметры:** path: `id`
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: application/json`
- **Успех:** 200
- **Ошибки:** 401 — нет токена; 403 — роль user; 404 — новость не найдена

<details><summary>Пример запроса и ответа</summary>

`PATCH /api/v1/news/1`

Request Body:

```json
{
  "category": "Анонсы"
}
```

Response Body (200):

```json
{
  "data": {
    "id": 1,
    "title": "Открыта регистрация на кубок",
    "slug": "otkryta-registratsiya-na-kubok",
    "excerpt": "Коротко о турнире",
    "content": "Полный текст новости в Markdown.",
    "coverUrl": null,
    "category": "Анонсы",
    "tournamentId": 1,
    "authorId": 1,
    "publishedAt": "2026-12-10T08:04:06.480Z",
    "tournament": {
      "id": 1,
      "name": "Кубок Алматы 2027",
      "slug": "kubok-almaty-2027"
    },
    "author": {
      "username": "organizer"
    }
  }
}
```

</details>

#### DELETE /api/v1/news/:id

Удалить новость.

- **Доступ:** только admin
- **Параметры:** path: `id`
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Успех:** 204
- **Ошибки:** 401 — нет токена; 403 — роль user; 404 — новость не найдена

<details><summary>Пример запроса и ответа</summary>

`DELETE /api/v1/news/1`

Request Body: нет

Ответ 204 без тела.

</details>

### Search

#### GET /api/v1/search

Поиск турниров, команд и игроков (до 5 каждого вида).

- **Доступ:** все (гость, user, admin)
- **Параметры:** query: `q` (2–50 символов, обязателен)
- **Заголовки:** не требуются
- **Успех:** 200
- **Ошибки:** 400 — запрос короче 2 символов

<details><summary>Пример запроса и ответа</summary>

`GET /api/v1/search?q=fro`

Request Body: нет

Response Body (200):

```json
{
  "data": {
    "tournaments": [],
    "teams": [],
    "players": [
      {
        "id": 1,
        "nickname": "Frost",
        "realName": "Frederik Holm"
      }
    ]
  }
}
```

</details>

### Uploads

#### POST /api/v1/uploads

Загрузить картинку: `multipart/form-data`, поле `image`; PNG, JPEG, WEBP или GIF до 2 МБ.

- **Доступ:** только admin
- **Параметры:** нет
- **Заголовки:** `Authorization: Bearer <accessToken>`, `Content-Type: multipart/form-data`
- **Успех:** 201
- **Ошибки:** 400 — файл не передан; 401 — нет токена; 403 — роль user

<details><summary>Пример запроса и ответа</summary>

`POST /api/v1/uploads`

Request Body: `image=@logo.png`

Response Body (201):

```json
{
  "data": {
    "url": "/uploads/8c5ce968-afc9-43e1-b565-280d87e5021e.png"
  }
}
```

</details>

## Тесты

```powershell
npm test
```

Без дополнительной настройки идут тесты турнирной логики. Для тестов API задайте отдельную базу,
в имени которой есть `test` (**она очищается при каждом запуске**):

```powershell
$env:TEST_DATABASE_URL = "postgresql://postgres:PASSWORD@localhost:5432/fragline_test"
```
