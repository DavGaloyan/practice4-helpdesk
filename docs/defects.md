# Карточки дефектов

Дефекты сгруппированы по характеру: данные/валидация, API-поиск, API-сортировка, API-конечный автомат, интерфейс/безопасность. Для каждого есть красный тест, исправление и повторная зелёная проверка.

## D-01. Тема не сжимает внутренние пробелы, а валидация смотрит на исходную строку

- **Поле:** `src/core.js` → `normalizeTitle`, `validateTicketInput`.
- **Данные:** `title: "  Сбой   VPN  "`; `title: "  a   b  "`.
- **Требование и тест-ID:** нормализация темы (U-02, U-05, I-03); тема 5…80 символов после нормализации.
- **Шаги:** вызвать `normalizeTitle("  Сбой   VPN  ")`; отправить `POST /api/tickets` с темой `"  Сбой   VPN  "`; вызвать `validateTicketInput` с темой `"  a   b  "`.
- **Ожидалось:** `"Сбой VPN"`; ошибка `title` для `"  a   b  "` (после сжатия `"a b"` — 3 символа).
- **Получено (RED):** `"Сбой   VPN"`; объект ошибок `{}` — невалидная тема прошла проверку.
- **Причина:** `normalizeTitle` делал только `trim()`, а `validateTicketInput` измерял длину исходной строки, а не нормализованной.
- **Исправление:**
  ```js
  // до
  return typeof title === 'string' ? title.trim() : '';
  if (typeof input.title !== 'string' || input.title.length < 5 || input.title.length > 80) { ... }

  // после
  return typeof title === 'string' ? title.trim().replace(/\s+/g, ' ') : '';
  const title = normalizeTitle(input.title);
  if (title.length < 5 || title.length > 80) { ... }
  ```
- **RED / GREEN:** `docs/evidence/red-jest.log` (U-02 ×3, U-05, I-03) → `docs/evidence/green-jest.log` (44 passed).

## D-02. Поиск по реестру зависит от регистра

- **Поле:** `src/core.js` → `filterAndSort` (после рефакторинга — `normalizeFilters` / `matchesFilters`).
- **Данные:** заявка `"VPN недоступен"` (описание `"Не удается подключиться к учебной сети"`), запросы `search=vpn`, `search=СЕТ`.
- **Требование и тест-ID:** поиск — подстрока в теме или описании без учёта регистра (U-11, U-13, I-06, E-04).
- **Шаги:** `GET /api/tickets?search=vpn`; в UI ввести `"СЕТ"` в поиск.
- **Ожидалось:** 1 заявка по `vpn`; 2 заявки по `"СЕТ"`.
- **Получено (RED):** `total: 0` в API; счётчик в UI `0` вместо `2`.
- **Причина:** `includes(search)` сравнивал строки с учётом регистра, поисковая строка и поля заявки не приводились к нижнему регистру.
- **Исправление:**
  ```js
  // до
  return ticket.title.includes(search) || ticket.description.includes(search);

  // после
  const search = String(filters.search || '').trim().toLowerCase();
  ...
  return String(ticket.title).toLowerCase().includes(search)
    || String(ticket.description).toLowerCase().includes(search);
  ```
- **RED / GREEN:** `docs/evidence/red-jest.log` (U-11, U-13, I-06) и `docs/evidence/red-e2e.log` (E-04) → `docs/evidence/green-jest.log`, `docs/evidence/green-e2e.log`. В первом RED-прогоне E-04 использовалось слово «сеть», не являющееся подстрокой «сети»; после уточнения данных на «СЕТ» исходный код также давал 0 из-за регистрозависимости.

## D-03. Заявки сортируются от низкого приоритета к высокому

- **Поле:** `src/core.js` → `filterAndSort` (после рефакторинга — `compareTickets`).
- **Данные:** заявки с приоритетами `low`, `high`, `medium`; два `high` с датами 2026-10-01 и 2026-10-04.
- **Требование и тест-ID:** сортировка high → medium → low, внутри приоритета новые выше (U-15, I-07).
- **Шаги:** `GET /api/tickets` на наборе из seed.
- **Ожидалось:** порядок `[4, 2, 3, 1]` (high новые/старые, medium, low).
- **Получено (RED):** `[1, 3, 2, 4]` — сначала low.
- **Причина:** компаратор вычитал ранги в обратном порядке: `PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]`, где `low=1`, `high=3`.
- **Исправление:**
  ```js
  // до
  const byPriority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];

  // после
  const byPriority = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
  ```
- **RED / GREEN:** `docs/evidence/red-jest.log` (U-15, I-07) → `docs/evidence/green-jest.log`.

## D-04. API разрешает пропустить этап: new → resolved

- **Поле:** `src/core.js` → `canChangeStatus`; `src/store.js` → `changeStatus`.
- **Данные:** заявка id=1 в статусе `new`; `PATCH /api/tickets/1/status` с `{"status":"resolved"}`.
- **Требование и тест-ID:** разрешены только `new → in_progress` и `in_progress → resolved`; запрет возврата или пропуска этапа (U-10, I-09).
- **Ожидалось:** HTTP 409 `{"error":"Недопустимый переход"}`, статус остался `new`.
- **Получено (RED):** HTTP 200, заявка переведена в `resolved` одним шагом.
- **Причина:** условие `if (from === 'new') return to === 'in_progress' || to === 'resolved';` разрешало оба перехода.
- **Исправление:**
  ```js
  // до
  if (from === 'new') return to === 'in_progress' || to === 'resolved';

  // после
  if (from === 'new') return to === 'in_progress';
  ```
- **RED / GREEN:** `docs/evidence/red-jest.log` (U-10, I-09: expected 409, received 200) → `docs/evidence/green-jest.log`.

## D-05. XSS: тема и описание вставляются в реестр через innerHTML

- **Поле:** `public/app.js` → `loadTickets`.
- **Данные:** тема `<img src=x onerror="window.__xss=1">`, описание `<b>опасный</b> текст`.
- **Требование и тест-ID:** пользовательский ввод выводится как обычный текст, HTML-разметка не интерпретируется браузером (E-06).
- **Шаги:** открыть `/`, заполнить форму указанными темой и описанием, отправить, проверить DOM и `window.__xss`.
- **Ожидалось:** заголовок и описание отображаются буквально, в реестре нет `img` и `b`, `window.__xss` не задан.
- **Получено (RED):** браузер создал `<img>` и `<b>`, текст темы пропал из `h3`, сработал `onerror`.
- **Причина:** шаблонная строка с `${ticket.title}` и `${ticket.description}` передавалась в `list.innerHTML` без экранирования.
- **Исправление:**
  ```js
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }
  // ...
  <h3 class="ticket-title">${escapeHtml(ticket.title)}</h3>
  <p class="ticket-description">${escapeHtml(ticket.description)}</p>
  ```
- **RED / GREEN:** `docs/evidence/red-e2e.log` (E-06) → `docs/evidence/green-e2e.log` (E-06 passed).
