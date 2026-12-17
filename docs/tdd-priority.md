# TDD-задание: фильтр заявок по приоритету

## Задание

Добавить фильтр по приоритету:

- в API — параметр `GET /api/tickets?priority=high|medium|low`, который сочетается с `search`, `status`, `category` по AND;
- в интерфейсе — дополнительный select приоритета, который сочетается с поиском, статусом и категорией.

## 1. RED — падающие тесты до реализации

Тесты написаны до изменения продуктового кода:

- `tests/unit/core.test.js` → `U-17 фильтр по приоритету (TDD-функция)`
- `tests/integration/api.test.js` → `I-08 фильтр по приоритету (TDD-функция) возвращает только high`
- `cypress/e2e/tickets.cy.js` → `E-07 фильтрует заявки по приоритету (TDD-функция)`

Фактические выводы RED (`docs/evidence/red-jest.log`, `docs/evidence/red-e2e.log`):

```text
● U-17 фильтр по приоритету (TDD-функция)
  Expected: [1, 3]
  Received: [1, 2, 3]        // low-заявка id=2 не отфильтрована

● I-08 фильтр по приоритету (TDD-функция) возвращает только high
  Expected: 2
  Received: 4                // API проигнорировал ?priority=high

● E-07 фильтрует заявки по приоритету (TDD-функция)
  Expected to find element: `[data-testid="priority-filter"]`, but never found it.
```

**Почему это ошибка продуктовой реализации, а не теста.** Требование прямо задаёт API-параметр `priority` и элемент интерфейса для него, а также их совместную работу с остальными фильтрами. В исходном коде параметр не читался в `src/app.js`, не участвовал в `filterAndSort`, а в `public/index.html` отсутствовал select. Тесты фиксируют контракт из задания, поэтому их падение — корректный сигнал о пробеле в продукте.

## 2. GREEN — минимальная реализация

Изменённые файлы:

- `src/core.js` — `filterAndSort` читает `filters.priority`, отбрасывает несовпадающие заявки, не меняя сортировку:
  ```js
  const priority = String(filters.priority || '').trim();
  ...
  if (priority && ticket.priority !== priority) return false;
  ```
- `src/app.js` — `GET /api/tickets` передаёт `priority` в `store.list`:
  ```js
  priority: url.searchParams.get('priority')
  ```
- `public/index.html` — добавлен select:
  ```html
  <select id="filter-priority" data-testid="priority-filter">
    <option value="">Все приоритеты</option>
    <option value="low">Низкий</option>
    <option value="medium">Средний</option>
    <option value="high">Высокий</option>
  </select>
  ```
- `public/app.js` — select включается в query-параметры и в список обработчиков `input`.

Результат GREEN:

```text
Jest:   Test Suites: 2 passed, 2 total
        Tests:       44 passed, 44 total
Cypress: 7 passing (1 spec)
```

Логи: `docs/evidence/red-jest.log` → `docs/evidence/green-jest.log`; `docs/evidence/red-e2e.log` → `docs/evidence/green-e2e.log`.

## 3. REFACTOR — улучшение без изменения поведения

`filterAndSort` разбит на три небольших функции:

- `normalizeFilters(filters)` — единая нормализация строковых параметров;
- `matchesFilters(ticket, filters)` — проверка всех условий AND (status, category, priority, search);
- `compareTickets(a, b)` — приоритет и дата.

`filterAndSort` стал композицией:

```js
function filterAndSort(tickets, filters = {}) {
  const normalized = normalizeFilters(filters);
  return tickets
    .filter((ticket) => matchesFilters(ticket, normalized))
    .sort(compareTickets);
}
```

Поведение не изменилось: полный регрессионный набор снова зелёный — `44 passed` (`docs/evidence/refactor-jest.log`), E2E — `7 passing`.
