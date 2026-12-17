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

Workflow готов к запуску в GitHub. После публикации репозитория и push в ветку `main` зелёная сборка будет доступна на вкладке **Actions → HelpDesk autotests**. Ссылка на конкретный запуск добавляется после выполнения push.
