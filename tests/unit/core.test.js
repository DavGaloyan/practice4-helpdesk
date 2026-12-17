'use strict';

const {
  normalizeTitle,
  validateTicketInput,
  canChangeStatus,
  filterAndSort
} = require('../../src/core');

const validInput = (overrides = {}) => ({
  title: 'Сбой принтера',
  description: 'Принтер в аудитории не отвечает',
  category: 'hardware',
  priority: 'medium',
  ...overrides
});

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

describe('normalizeTitle — нормализация темы', () => {
  test('U-01 удаляет пробелы в начале и конце темы', () => {
    expect(normalizeTitle('  Ошибка принтера  ')).toBe('Ошибка принтера');
  });

  test.each([
    ['  Сбой   VPN  ', 'Сбой VPN'],
    ['Мышь\tне\tработает', 'Мышь не работает'],
    ['  Wi-Fi \n на \n этаже  ', 'Wi-Fi на этаже']
  ])('U-02 заменяет любую последовательность пробельных символов одним пробелом: %j', (input, expected) => {
    expect(normalizeTitle(input)).toBe(expected);
  });

  test('U-03 нестроковое значение нормализуется в пустую строку', () => {
    expect(normalizeTitle(null)).toBe('');
    expect(normalizeTitle(42)).toBe('');
    expect(normalizeTitle(undefined)).toBe('');
  });
});

describe('validateTicketInput — валидация данных заявки', () => {
  test('U-04 корректный набор данных не возвращает ошибок', () => {
    expect(validateTicketInput(validInput())).toEqual({});
  });

  test('U-05 тема проверяется после нормализации, а не до неё', () => {
    // После сжатия пробелов остаётся "a b" — это меньше 5 символов.
    const errors = validateTicketInput(validInput({ title: '  a   b  ' }));
    expect(errors).toHaveProperty('title');
  });

  test.each([
    ['  abcde  ', true],
    ['x'.repeat(80), true],
    ['abcd', false],
    ['x'.repeat(81), false]
  ])('U-06 границы длины темы: %j', (title, isValid) => {
    const errors = validateTicketInput(validInput({ title }));
    expect(Boolean(errors.title)).toBe(!isValid);
  });

  test.each([
    ['1234567890', true],
    ['123456789', false],
    ['x'.repeat(500), true],
    ['x'.repeat(501), false]
  ])('U-07 границы длины описания: %j', (description, isValid) => {
    const errors = validateTicketInput(validInput({ description }));
    expect(Boolean(errors.description)).toBe(!isValid);
  });

  test('U-08 отклоняет неизвестную категорию и приоритет', () => {
    const errors = validateTicketInput(validInput({ category: 'unknown', priority: 'urgent' }));
    expect(errors).toHaveProperty('category');
    expect(errors).toHaveProperty('priority');
  });

  test('U-09 отклоняет не-объект и массив', () => {
    expect(validateTicketInput(null)).toHaveProperty('input');
    expect(validateTicketInput([])).toHaveProperty('input');
  });
});

describe('canChangeStatus — правила переходов статусов', () => {
  test.each([
    ['new', 'in_progress', true],
    ['in_progress', 'resolved', true],
    ['new', 'resolved', false],
    ['in_progress', 'new', false],
    ['resolved', 'new', false],
    ['resolved', 'in_progress', false],
    ['new', 'new', false],
    ['unknown', 'resolved', false]
  ])('U-10 переход %s → %s разрешён: %s', (from, to, expected) => {
    expect(canChangeStatus(from, to)).toBe(expected);
  });
});

describe('filterAndSort — поиск, фильтрация и сортировка', () => {
  test('U-11 поиск не зависит от регистра', () => {
    const items = [ticket({ id: 1, title: 'VPN недоступен' })];
    expect(filterAndSort(items, { search: 'vpn' })).toHaveLength(1);
    expect(filterAndSort(items, { search: 'VPN' })).toHaveLength(1);
  });

  test('U-12 поисковая строка обрезается по краям', () => {
    const items = [ticket({ id: 1, title: 'VPN недоступен' })];
    expect(filterAndSort(items, { search: '  VPN  ' })).toHaveLength(1);
  });

  test('U-13 поиск ищет и по описанию', () => {
    const items = [ticket({ id: 1, description: 'Нет доступа к учебной сети' })];
    expect(filterAndSort(items, { search: 'СЕТИ' })).toHaveLength(1);
  });

  test('U-14 фильтры search + status + category объединяются через AND', () => {
    const items = [
      ticket({ id: 1, status: 'new', category: 'network', title: 'VPN', description: 'Нет сети' }),
      ticket({ id: 2, status: 'resolved', category: 'network', title: 'Wi-Fi', description: 'Нет сети' }),
      ticket({ id: 3, status: 'new', category: 'hardware', title: 'Мышь', description: 'Нет сети' })
    ];
    const result = filterAndSort(items, { search: 'сети', status: 'new', category: 'network' });
    expect(result.map((item) => item.id)).toEqual([1]);
  });

  test('U-15 сортировка: сначала high, затем medium, затем low', () => {
    const items = [
      ticket({ id: 1, priority: 'low', createdAt: '2026-10-03T00:00:00.000Z' }),
      ticket({ id: 2, priority: 'high', createdAt: '2026-10-01T00:00:00.000Z' }),
      ticket({ id: 3, priority: 'medium', createdAt: '2026-10-02T00:00:00.000Z' })
    ];
    expect(filterAndSort(items).map((item) => item.priority)).toEqual(['high', 'medium', 'low']);
  });

  test('U-16 при одинаковом приоритете выше более новая заявка', () => {
    const items = [
      ticket({ id: 1, priority: 'high', createdAt: '2026-10-01T00:00:00.000Z' }),
      ticket({ id: 2, priority: 'high', createdAt: '2026-10-05T00:00:00.000Z' }),
      ticket({ id: 3, priority: 'high', createdAt: '2026-10-03T00:00:00.000Z' })
    ];
    expect(filterAndSort(items).map((item) => item.id)).toEqual([2, 3, 1]);
  });

  test('U-17 фильтр по приоритету (TDD-функция)', () => {
    const items = [
      ticket({ id: 1, priority: 'high' }),
      ticket({ id: 2, priority: 'low' }),
      ticket({ id: 3, priority: 'high' })
    ];
    expect(filterAndSort(items, { priority: 'high' }).map((item) => item.id)).toEqual([1, 3]);
  });

  test('U-18 сортировка не изменяет исходный массив', () => {
    const items = [
      ticket({ id: 1, priority: 'low', createdAt: '2026-10-01T00:00:00.000Z' }),
      ticket({ id: 2, priority: 'high', createdAt: '2026-10-02T00:00:00.000Z' })
    ];
    const originalOrder = items.map((item) => item.id);
    filterAndSort(items);
    expect(items.map((item) => item.id)).toEqual(originalOrder);
  });
});
