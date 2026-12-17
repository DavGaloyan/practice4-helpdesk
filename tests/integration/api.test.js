'use strict';

const { createApp } = require('../../src/app');

let server;
let base;

const ticket = (overrides = {}) => ({
  id: 1,
  title: 'VPN недоступен',
  description: 'Не удается подключиться к учебной сети',
  category: 'network',
  priority: 'high',
  status: 'new',
  createdAt: '2026-10-01T09:00:00.000Z',
  ...overrides
});

async function startServer(seed = []) {
  server = createApp({ seed });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
}

async function request(path, options) {
  const response = await fetch(`${base}${path}`, options);
  const body = await response.json();
  return { response, body };
}

function postTicket(payload) {
  return request('/api/tickets', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload)
  });
}

beforeEach(async () => {
  await startServer([]);
});

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
});

describe('API: здоровье и создание заявок', () => {
  test('I-01 GET /api/health отвечает HTTP 200 и {"status":"ok"}', async () => {
    const { response, body } = await request('/api/health');
    expect(response.status).toBe(200);
    expect(body).toEqual({ status: 'ok' });
  });

  test('I-02 созданная заявка читается тем же GET-запросом', async () => {
    const { response, body } = await postTicket({
      title: 'Сбой принтера',
      description: 'Принтер в аудитории не отвечает',
      category: 'hardware',
      priority: 'medium'
    });
    expect(response.status).toBe(201);
    expect(body.ticket).toMatchObject({
      id: 1,
      title: 'Сбой принтера',
      description: 'Принтер в аудитории не отвечает',
      category: 'hardware',
      priority: 'medium',
      status: 'new'
    });

    const list = await request('/api/tickets?search=Сбой');
    expect(list.response.status).toBe(200);
    expect(list.body.total).toBe(1);
    expect(list.body.items[0]).toEqual(body.ticket);
  });

  test('I-03 тема сохраняется в нормализованном виде', async () => {
    const { response, body } = await postTicket({
      title: '  Сбой   VPN  ',
      description: 'Не удается подключиться к учебной сети',
      category: 'network',
      priority: 'high'
    });
    expect(response.status).toBe(201);
    expect(body.ticket.title).toBe('Сбой VPN');
  });

  test('I-04 ошибка валидации возвращает 400 и не меняет количество заявок', async () => {
    const { response, body } = await postTicket({
      title: 'abc',
      description: 'Короткое',
      category: 'unknown',
      priority: 'urgent'
    });
    expect(response.status).toBe(400);
    expect(body.errors).toHaveProperty('title');
    expect(body.errors).toHaveProperty('description');
    expect(body.errors).toHaveProperty('category');
    expect(body.errors).toHaveProperty('priority');

    const list = await request('/api/tickets');
    expect(list.body.total).toBe(0);
  });
});

describe('API: поиск, фильтрация и сортировка', () => {
  beforeEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    await startServer([
      ticket({ id: 1, title: 'VPN недоступен', category: 'network', status: 'new', priority: 'high', createdAt: '2026-10-01T09:00:00.000Z' }),
      ticket({ id: 2, title: 'Ошибка в офисном пакете', description: 'При сохранении файла появляется ошибка', category: 'software', status: 'in_progress', priority: 'medium', createdAt: '2026-10-02T12:00:00.000Z' }),
      ticket({ id: 3, title: 'Мышь не работает', description: 'Не реагирует кнопка мыши в кабинете', category: 'hardware', status: 'new', priority: 'low', createdAt: '2026-10-03T11:00:00.000Z' }),
      ticket({ id: 4, title: 'Wi-Fi на этаже', description: 'Нет доступа к сети на третьем этаже', category: 'network', status: 'resolved', priority: 'high', createdAt: '2026-10-04T15:00:00.000Z' })
    ]);
  });

  test('I-05 комбинация search + status + category даёт ожидаемое количество', async () => {
    const { response, body } = await request('/api/tickets?search=%D1%81%D0%B5%D1%82%D0%B8&status=new&category=network');
    expect(response.status).toBe(200);
    expect(body.total).toBe(1);
    expect(body.items.map((item) => item.id)).toEqual([1]);
  });

  test('I-06 поиск не зависит от регистра', async () => {
    const { response, body } = await request('/api/tickets?search=vpn');
    expect(response.status).toBe(200);
    expect(body.total).toBe(1);
    expect(body.items[0].id).toBe(1);
  });

  test('I-07 порядок: high → medium → low, внутри приоритета новые выше', async () => {
    await new Promise((resolve) => server.close(resolve));
    await startServer([
      ticket({ id: 1, title: 'Низкий', priority: 'low', createdAt: '2026-10-05T00:00:00.000Z' }),
      ticket({ id: 2, title: 'Высокий старый', priority: 'high', createdAt: '2026-10-01T00:00:00.000Z' }),
      ticket({ id: 3, title: 'Средний', priority: 'medium', createdAt: '2026-10-03T00:00:00.000Z' }),
      ticket({ id: 4, title: 'Высокий новый', priority: 'high', createdAt: '2026-10-04T00:00:00.000Z' })
    ]);

    const { body } = await request('/api/tickets');
    expect(body.items.map((item) => item.id)).toEqual([4, 2, 3, 1]);
  });

  test('I-08 фильтр по приоритету (TDD-функция) возвращает только high', async () => {
    const { response, body } = await request('/api/tickets?priority=high');
    expect(response.status).toBe(200);
    expect(body.total).toBe(2);
    expect(body.items.map((item) => item.id)).toEqual([4, 1]);
  });
});

describe('API: смена статуса', () => {
  test('I-09 запрещённый переход new → resolved возвращает 409 и не меняет статус', async () => {
    await new Promise((resolve) => server.close(resolve));
    await startServer([ticket({ id: 1, status: 'new' })]);

    const { response, body } = await request('/api/tickets/1/status', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'resolved' })
    });
    expect(response.status).toBe(409);
    expect(body).toEqual({ error: 'Недопустимый переход' });

    const list = await request('/api/tickets');
    expect(list.body.items[0].status).toBe('new');
  });

  test('I-10 разрешённый переход new → in_progress → resolved', async () => {
    await new Promise((resolve) => server.close(resolve));
    await startServer([ticket({ id: 1, status: 'new' })]);

    const first = await request('/api/tickets/1/status', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'in_progress' })
    });
    expect(first.response.status).toBe(200);
    expect(first.body.ticket.status).toBe('in_progress');

    const second = await request('/api/tickets/1/status', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'resolved' })
    });
    expect(second.response.status).toBe(200);
    expect(second.body.ticket.status).toBe('resolved');
  });

  test('I-11 неизвестный статус — 400, отсутствующий ID — 404', async () => {
    const badStatus = await request('/api/tickets/1/status', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'done' })
    });
    expect(badStatus.response.status).toBe(400);

    const missing = await request('/api/tickets/999/status', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'in_progress' })
    });
    expect(missing.response.status).toBe(404);
  });
});
