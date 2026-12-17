# CI/CD: GitHub Actions

Файл: `.github/workflows/qa.yml`. Триггеры: `push`, `pull_request`, `workflow_dispatch`.

## Что настроено

| Job | Шаги | Что проверяет |
|---|---|---|
| `unit-integration` | checkout → Node 22 → `npm ci` → `npm run test:coverage` | Все unit- и интеграционные тесты Jest (44 теста) и покрытие |
| `e2e` | checkout → Node 22 → `npm ci` → запуск `npm run start:test` в фоне → ожидание `GET /api/health` → `npm run e2e` | 7 Cypress-сценариев против тестового сервера |

Ключевые особенности E2E-job:

- тестовый сервер запускается автоматически в том же shell-шаге, что и Cypress, чтобы фоновый процесс не был потерян между шагами;
- перед запуском тестов выполняется цикл до 30 секунд с проверкой `curl -fsS http://127.0.0.1:3000/api/health`;
- если сервер не поднялся, шаг падает и выводит `server.log`;
- `trap` завершает тестовый сервер при выходе из шага;
- при падении E2E загружаются артефакты `cypress/screenshots`, `cypress/videos`, `server.log`.

## Локальный эквивалент проверки

```bash
npm ci
npm run test:coverage
# терминал 1
npm run start:test
# терминал 2
npm run e2e
```

Результаты локального прогона:

- `npm test`: 2 suites, 44 tests passed;
- `npm run test:coverage`: statements 88.05%, branches 83.63%, functions 95.23%, lines 86.32%;
- `npm run e2e`: 1 spec, 7 passing.

Логи: `docs/evidence/green-jest.log`, `docs/evidence/coverage.log`, `docs/evidence/green-e2e.log`.

## Статус удалённого pipeline

Запуск для commit `3889b6ac879b425351d03fc15ba3fce9a7dff453`: **success**.

- Run URL: https://github.com/DavGaloyan/practice4-helpdesk/actions/runs/49946262237
- Job `Unit + Integration (Jest)` — success.
- Job `E2E (Cypress)` — success; шаг `Start test server, wait for /api/health, run E2E` прошёл, значит тестовый сервер автоматически поднялся и `/api/health` ответил до запуска тестов.

Выжимка по шагам сохранена в `docs/evidence/ci-run.txt`.
