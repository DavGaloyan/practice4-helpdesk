import { TicketsPage } from '../pages/TicketsPage';
import { TicketForm } from '../pages/TicketForm';

const page = new TicketsPage();
const form = new TicketForm();

describe('HelpDesk — E2E-сценарии', () => {
  beforeEach(() => {
    // Сброс доступен только при запуске npm run start:test.
    cy.request('POST', '/api/__reset');
  });

  it('E-01 показывает четыре исходные заявки', () => {
    page.open();
    cy.get('[data-testid="page-title"]').should('contain', 'HelpDesk');
    page.items().should('have.length', 4);
    page.count().should('have.text', '4');
    cy.screenshot('helpdesk-main', { capture: 'viewport' });
  });

  it('E-02 создаёт заявку через форму и показывает её в реестре', () => {
    page.open();
    form.fill({
      title: 'Сбой VPN в корпусе',
      description: 'Не удается подключиться к учебной сети',
      category: 'network',
      priority: 'high'
    });
    form.submit();

    form.message().should('have.text', 'Заявка №5 создана');
    page.count().should('have.text', '5');
    page.items().should('have.length', 5);
    page.itemByTitle('Сбой VPN в корпусе').should('exist');
    page.statusOf('Сбой VPN в корпусе').should('have.text', 'Новая');
  });

  it('E-03 не создаёт заявку с короткой темой и показывает ошибку', () => {
    page.open();
    form.fill({
      title: 'VPN',
      description: 'Не удается подключиться к учебной сети',
      category: 'network',
      priority: 'high'
    });
    form.submit();

    form.message().should('contain', 'Тема должна содержать от 5 до 80 символов');
    page.count().should('have.text', '4');
    page.items().should('have.length', 4);
  });

  it('E-04 ищет и комбинирует фильтры status + category', () => {
    page.open();
    page.searchFor('СЕТ');
    page.count().should('have.text', '2');

    page.setCategory('network');
    page.count().should('have.text', '2');

    page.setStatus('new');
    page.count().should('have.text', '1');
    page.items().should('have.length', 1);
    page.itemByTitle('VPN недоступен').should('exist');
  });

  it('E-05 переводит заявку в работу и завершает её через интерфейс', () => {
    page.open();
    page.statusOf('VPN недоступен').should('have.text', 'Новая');

    page.clickStatusAction('VPN недоступен', 'В работу');
    page.statusOf('VPN недоступен').should('have.text', 'В работе');

    page.clickStatusAction('VPN недоступен', 'Завершить');
    page.statusOf('VPN недоступен').should('have.text', 'Завершена');
    page.itemByTitle('VPN недоступен').find('button').should('not.exist');
  });

  it('E-06 отображает пользовательскую разметку как обычный текст', () => {
    const maliciousTitle = '<img src=x onerror="window.__xss=1">';
    const maliciousDescription = '<b>опасный</b> текст';

    page.open();
    form.fill({
      title: maliciousTitle,
      description: maliciousDescription,
      category: 'software',
      priority: 'low'
    });
    form.submit();

    form.message().should('contain', 'создана');
    page.itemByTitle(maliciousTitle).should('exist');
    page.itemByTitle(maliciousTitle).find('.ticket-title').should('have.text', maliciousTitle);
    page.itemByTitle(maliciousTitle).find('.ticket-description').should('have.text', maliciousDescription);
    page.items().find('img').should('not.exist');
    page.items().find('b').should('not.exist');
    cy.window().then((win) => {
      expect(win.__xss).to.be.undefined;
    });
  });

  it('E-07 фильтрует заявки по приоритету (TDD-функция)', () => {
    page.open();
    page.setPriority('high');
    page.count().should('have.text', '2');

    page.setStatus('new');
    page.count().should('have.text', '1');
    page.items().should('have.length', 1);
    page.itemByTitle('VPN недоступен').should('exist');
  });
});
