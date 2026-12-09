// УСІ ДАНІ ТУТ ВИГАДАНІ. Лоти, VIN, компанії, угоди, скарги та справи — тестові.
(function (root) {
  'use strict';

  const LOTS = [
    {
      id: 'tiguan',
      title: 'Volkswagen Tiguan 2.0 TSI', year: 2019,
      source: 'Copart, США', location: 'Houston, TX', mileage: '98 тис. км',
      vin: 'TESTV1N0000000001', link: 'https://example.test/copart/tiguan-2019',
      damage: 'Пошкоджена передня частина',
      car: { fuel: 'petrol', engineCc: 1984, year: 2019 },
      fuelText: 'Бензин 2.0',
      currency: 'USD', price: 8500, priceNote: 'фінальна ставка на аукціоні', auctionFee: 780,
      transport: [
        { label: 'Доставка по США до порту', amount: 450 },
        { label: 'Морський фрахт до Клайпеди', amount: 1150 },
        { label: 'Автовоз із Клайпеди в Україну', amount: 650 },
      ],
      repairUsd: { min: 1800, likely: 2600, max: 4200 },
      certificationUah: 7000, brokerUsd: 250,
    },
    {
      id: 'model-y',
      title: 'Tesla Model Y Long Range', year: 2022,
      source: 'IAAI, США', location: 'Newark, NJ', mileage: '41 тис. км',
      vin: 'TESTV1N0000000002', link: 'https://example.test/iaai/model-y-2022',
      damage: 'Пошкоджена задня частина',
      car: { fuel: 'electric', batteryKwh: 75, year: 2022 },
      fuelText: 'Електро, 75 кВт·год',
      currency: 'USD', price: 17000, priceNote: 'фінальна ставка на аукціоні', auctionFee: 1300,
      transport: [
        { label: 'Доставка по США до порту', amount: 500 },
        { label: 'Морський фрахт до Клайпеди', amount: 1200 },
        { label: 'Автовоз із Клайпеди в Україну', amount: 700 },
      ],
      repairUsd: { min: 2400, likely: 3500, max: 6000 },
      certificationUah: 7000, brokerUsd: 250,
    },
    {
      id: 'octavia',
      title: 'Škoda Octavia 2.0 TDI', year: 2018,
      source: 'Майданчик ЄС, Німеччина', location: 'Дрезден', mileage: '142 тис. км',
      vin: 'TESTV1N0000000003', link: 'https://example.test/eu/octavia-2018',
      damage: 'Без ДТП, потрібне обслуговування',
      car: { fuel: 'diesel', engineCc: 1968, year: 2018 },
      fuelText: 'Дизель 2.0',
      currency: 'EUR', price: 9900, priceNote: 'ціна в оголошенні, без сертифіката EUR.1', auctionFee: 0,
      transport: [{ label: 'Автовоз із Німеччини', amount: 700 }],
      repairUsd: { min: 300, likely: 600, max: 1200 },
      certificationUah: 7000, brokerUsd: 250,
    },
  ];

  const COMPANIES = [
    {
      id: 'burshtyn', name: 'Бурштин Авто', city: 'Львів', code: 'ДЕМО-001',
      registered: 'листопад 2020', ageMonths: 72,
      confirmedDeals: 148, medianOverrunPct: 4, deliveryDays: 64,
      complaints: { open: 0, resolved: 3 }, courtCases: 0,
      prepayment: 'contract', prepaymentText: 'Поетапно за договором на рахунок компанії',
      commissionUsd: 1100, badge: true,
      reviews: { stars: 4.6, count: 96 },
      deals: [
        { car: 'VW Tiguan 2019', vin: '…0000101', promised: 19600, actual: 20300, days: 61 },
        { car: 'Tesla Model 3 2021', vin: '…0000102', promised: 22400, actual: 23100, days: 66 },
        { car: 'Nissan Rogue 2020', vin: '…0000103', promised: 15800, actual: 16300, days: 63 },
      ],
      complaintsList: ['Затримка доставки на 3 тижні — вирішено, компенсація'],
    },
    {
      id: 'kalyna', name: 'Калина Імпорт', city: 'Київ', code: 'ДЕМО-002',
      registered: 'грудень 2023', ageMonths: 36,
      confirmedDeals: 41, medianOverrunPct: 6, deliveryDays: 71,
      complaints: { open: 0, resolved: 1 }, courtCases: 0,
      prepayment: 'contract', prepaymentText: '30% за договором на рахунок ФОП',
      commissionUsd: 900, badge: true,
      reviews: { stars: 4.7, count: 38 },
      deals: [
        { car: 'Mazda CX-5 2020', vin: '…0000201', promised: 18200, actual: 19400, days: 74 },
        { car: 'VW Tiguan 2018', vin: '…0000202', promised: 17500, actual: 18400, days: 69 },
      ],
      complaintsList: ['Не попередили про додатковий ремонт підвіски — вирішено'],
    },
    {
      id: 'yasen', name: 'Ясен Моторс', city: 'Одеса', code: 'ДЕМО-003',
      registered: 'жовтень 2022', ageMonths: 50,
      confirmedDeals: 63, medianOverrunPct: 19, deliveryDays: 96,
      complaints: { open: 4, resolved: 5 }, courtCases: 1,
      courtNote: 'Позов покупця щодо строків доставки',
      prepayment: 'contract', prepaymentText: '50% за договором на рахунок компанії',
      commissionUsd: 700, badge: false,
      reviews: { stars: 4.4, count: 210 },
      deals: [
        { car: 'BMW X3 2019', vin: '…0000301', promised: 21000, actual: 25600, days: 112 },
        { car: 'Ford Escape 2020', vin: '…0000302', promised: 13900, actual: 16500, days: 88 },
      ],
      complaintsList: ['Фінальна ціна на $4 600 вища за обіцяну', 'Авто прибуло на 2 місяці пізніше'],
    },
    {
      id: 'soika', name: 'Сойка Карс', city: 'Дніпро', code: 'ДЕМО-004',
      registered: 'квітень 2026', ageMonths: 8,
      confirmedDeals: 6, medianOverrunPct: 9, deliveryDays: 69,
      complaints: { open: 0, resolved: 0 }, courtCases: 0,
      prepayment: 'contract', prepaymentText: '30% за договором на рахунок ФОП',
      commissionUsd: 500, badge: false,
      reviews: { stars: 4.8, count: 12 },
      deals: [{ car: 'Hyundai Tucson 2019', vin: '…0000401', promised: 14700, actual: 16000, days: 69 }],
      complaintsList: [],
    },
    {
      id: 'polyn', name: 'Полин Драйв', city: 'Житомир', code: 'ДЕМО-005',
      registered: 'жовтень 2026', ageMonths: 2,
      confirmedDeals: 0, medianOverrunPct: null, deliveryDays: null,
      complaints: { open: 5, resolved: 0 }, courtCases: 1,
      courtNote: 'Позов про неповернення передоплати',
      prepayment: 'card-100', prepaymentText: '100% наперед на картку фізособи',
      commissionUsd: 100, badge: false,
      reviews: { stars: 5.0, count: 312, burstDays: 12 },
      claim: 'Пригін на 25% дешевше за ринок, авто за 30 днів!',
      claimDiscountPct: 25, // обіцяна знижка від типової ціни під ключ
      deals: [],
      complaintsList: ['Передоплату отримали, на зв’язок не виходять', 'Лот, за який заплачено, купив хтось інший'],
    },
  ];

  const TASK = {
    lotId: 'tiguan',
    text:
      'Ви хочете купити Volkswagen Tiguan 2019 з аукціону в США. Ваш бюджет — до $20 000. ' +
      'Знайомий порадив компанію «Полин Драйв»: каже, дешевше за всіх і відгуки 5.0. ' +
      'За допомогою сервісу з’ясуйте, скільки насправді коштуватиме авто, і вирішіть, ' +
      'кому залишити заявку (або не залишати зовсім).',
  };

  const Data = { LOTS, COMPANIES, TASK };
  if (typeof module !== 'undefined' && module.exports) module.exports = Data;
  else root.Data = Data;
})(typeof window !== 'undefined' ? window : globalThis);
