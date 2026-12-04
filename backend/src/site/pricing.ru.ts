import { fullDate, type Dict } from './i18n.js';
import { EXTRA_TRUCK, PAID_FROM_DAY, type PricingCopy } from './pricing.kit.js';

// The pricing page in Russian: plans, feature table and FAQ, the same shape and order as
// PLANS / TABLE / FAQ in pricing.ts (prices and plan ids unchanged). null = not translated yet (English is shown).

/** "1 февраля 2027 г." */
const PAID_FROM_RU = fullDate('ru', PAID_FROM_DAY);

export const PRICING_RU: PricingCopy | null = {
  plans: [
    {
      id: 'free', name: 'Free', monthly: 0, yearly: 0, who: 'Для начинающего диспетчера или овнер-оператора.', cta: 'Начать бесплатно',
      features: ['До 2 траков, 1 пользователь', '20 грузов в месяц', 'ИИ-ассистент — 50 сообщений в месяц', 'Рейт-кон → груз с помощью ИИ', 'Инвойсы с рейт-коном, BOL и POD', 'Проверка MC / USDOT и брокеров', 'Местоположение водителя через Telegram-бот'],
    },
    {
      id: 'pro', name: 'Pro', monthly: 49, yearly: 39, who: 'Для диспетчера с несколькими траками.', cta: 'Попробовать бесплатно',
      features: ['До 5 траков, 3 пользователя', 'Безлимитные грузы', 'ИИ-ассистент без месячного лимита*', 'Стейтменты перевозчикам и зарплата диспетчеров', 'Напоминания по инвойсам и пакеты для факторинга', 'Входящие load alerts и ссылки на трекинг для брокеров', 'ELD: Samsara (Motive — скоро)', 'QuickBooks Online'],
    },
    {
      id: 'team', name: 'Team', monthly: 129, yearly: 103, who: 'Для диспетчерской компании с командой и множеством перевозчиков.', cta: 'Попробовать бесплатно', popular: true,
      features: ['До 20 траков, пользователей без ограничений', `$${EXTRA_TRUCK} в месяц за каждый трак сверх 20`, 'Всё, что есть в Pro', 'Роли и права доступа', 'Помощь с переносом данных из другой TMS', 'Приоритетная поддержка'],
    },
    {
      id: 'broker', name: 'Broker', monthly: 199, yearly: 159, who: 'Для небольшой брокерской компании.', cta: 'Попробовать бесплатно',
      features: ['Пользователи и перевозчики без ограничений', 'Всё, что есть в Team', 'Клиенты, оплата перевозчикам и маржа по каждому грузу', 'Рейт-конфирмейшены перевозчикам', 'Инвойсы клиентам от вашего имени', 'Оплата агентов от маржи', 'Проверка перевозчиков до букинга'],
    },
  ],
  table: [
    ['Траки', '2', '5', `20, далее $${EXTRA_TRUCK} за каждый`, 'Без ограничений'],
    ['Пользователи', '1', '3', 'Без ограничений', 'Без ограничений'],
    ['Грузов в месяц', '20', 'Без ограничений', 'Без ограничений', 'Без ограничений'],
    ['Сообщения ИИ-ассистенту', '50 в месяц', 'Без месячного лимита*', 'Без месячного лимита*', 'Без месячного лимита*'],
    ['Распознавание рейт-конов, BOL и POD с помощью ИИ', true, true, true, true],
    ['Импорт из Excel, Google Sheets или другой TMS', true, true, true, true],
    ['Инвойсы с приложенными документами', true, true, true, true],
    ['Проверка MC / USDOT, брокеров и перевозчиков', true, true, true, true],
    ['Новые MC-лиды', true, true, true, true],
    ['Напоминания по инвойсам', false, true, true, true],
    ['Пакеты для факторинга', false, true, true, true],
    ['Стейтменты перевозчикам и зарплата диспетчеров', false, true, true, true],
    ['Входящие load alerts', false, true, true, true],
    ['ELD: Samsara (Motive — скоро)', false, true, true, true],
    ['QuickBooks Online', false, true, true, true],
    ['Роли и права доступа', false, false, true, true],
    ['Помощь с переездом из другой TMS', false, false, true, true],
    ['Режим фрейт-брокера: клиенты, оплата перевозчикам, маржа', false, false, false, true],
    ['Рейт-конфирмейшены перевозчикам', false, false, false, true],
    ['Поддержка', 'Email', 'Email', 'Приоритетная', 'Приоритетная'],
  ],
  faq: [
    ['HaulPanel сейчас бесплатный?', `Да. На время беты в каждом аккаунте доступны все функции — без ограничений и без карты. Платные тарифы вводятся с ${PAID_FROM_RU}; мы заранее напишем вам об этом на email.`],
    ['Что будет с моим аккаунтом, когда появятся платные тарифы?', 'Автоматически ничего не списывается. Если вы не выберете платный тариф, аккаунт перейдёт на тариф Free, а все ваши грузы, перевозчики и документы останутся. Экспортировать данные можно в любой момент.'],
    ['Что такое цена первых клиентов?', `Все, кто создаст аккаунт до ${PAID_FROM_RU}, получат любой платный тариф за полцены — пока подписка остаётся активной.`],
    ['Я плачу за пользователя или за трак?', `Не за пользователя: в Team и Broker пользователей без ограничений, так что новый диспетчер ничего не стоит. В каждый тариф входит определённое число траков; в Team каждый трак сверх 20 стоит $${EXTRA_TRUCK} в месяц.`],
    ['Есть ли пробный период на платных тарифах?', 'Да. После беты каждый новый аккаунт получает 14 дней тарифа Team бесплатно, без карты. А во время беты и так всё бесплатно.'],
    ['Что значит «без месячного лимита» для ИИ?', '*Обычное использование ассистента включено: чтение рейт-конов, создание грузов, инвойсы и проверки. Мы вмешиваемся только при автоматизированных или необычно больших объёмах — и сначала обсудим это с вами.'],
    ['Можно сменить тариф или отменить подписку?', 'Да, в любой момент в настройках аккаунта. Переход на более высокий тариф действует сразу; при отмене тариф сохраняется до конца оплаченного периода.'],
    ['Как оплатить?', 'Visa, Mastercard, American Express и другие популярные карты. Цены указаны в долларах США; там, где это применимо, добавляется налог с продаж (sales tax).'],
  ],
};

/** The pricing page's own words (English → translation). */
export const UI_RU: Dict['ru'] = {
  '{total} billed yearly': '{total} при оплате за год',
  'Most popular': 'Самый популярный',
  '/ month': '/ мес.',
  '/month': '/мес.',
  'Billed monthly': 'Оплата помесячно',
  'Free forever': 'Бесплатно навсегда',
  'Founding price: {price} for accounts created before {date}': 'Цена первых клиентов: {price} — для аккаунтов, созданных до {date}',
  Included: 'Входит',
  'Not included': 'Не входит',
  'Simple pricing for dispatchers and brokers': 'Простые цены для диспетчеров и брокеров',
  'A flat price for your company, with the AI included. Start free, and upgrade when your board gets busy.':
    'Фиксированная цена для всей компании, ИИ уже включён. Начните бесплатно и переходите на платный тариф, когда работы на доске станет больше.',
  '{b}Free during beta.{/b} Every feature is free with no limits until {date}. Sign up before then to keep half price on any paid plan.':
    '{b}Бесплатно на время беты.{/b} Все функции бесплатны и без ограничений до {date}. Зарегистрируйтесь до этой даты — и сохраните полцены на любой платный тариф.',
  'Billing period': 'Период оплаты',
  Monthly: 'Помесячно',
  Yearly: 'За год',
  'save 20%': 'экономия 20%',
  'Prices in US dollars. Sales tax added where it applies. Cancel any time.': 'Цены в долларах США. Налог с продаж (sales tax) добавляется там, где это применимо. Отменить можно в любой момент.',
  'Compare plans': 'Сравнение тарифов',
  Feature: 'Функция',
  '* Normal use of the assistant is included. We only step in for automated or unusual volume, and we talk to you first.':
    '* Обычное использование ассистента включено. Мы вмешиваемся только при автоматизированных или необычно больших объёмах — и сначала обсуждаем это с вами.',
  Questions: 'Вопросы и ответы',
  'Try every feature free during beta': 'Все функции бесплатно на время беты',
  'No credit card. Bring your loads in from a spreadsheet or rate cons in minutes.': 'Без карты. Перенесите грузы из таблицы или рейт-конов за несколько минут.',
  'Create your free account': 'Создать бесплатный аккаунт',
  'HaulPanel Pricing — Plans for Dispatch Companies and Freight Brokers': 'Цены HaulPanel — тарифы для диспетчерских компаний и фрейт-брокеров',
  'HaulPanel pricing for dispatch companies and freight brokers: Free, Pro {pro}, Team {team} and Broker {broker} a month, with the AI included. Free during beta until {date}.':
    'Цены HaulPanel для диспетчерских компаний и фрейт-брокеров: Free, Pro за {pro}, Team за {team} и Broker за {broker} в месяц, ИИ включён. Бесплатно на время беты до {date}.',
};
