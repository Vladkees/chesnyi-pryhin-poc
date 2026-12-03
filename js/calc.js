// Повна ціна авто «під ключ». Ставки 2026 року, курс валют — тестовий.
// Чистий код без DOM: той самий файл працює в браузері й у `node --test`.
(function (root) {
  'use strict';

  const RATES = Object.freeze({
    year: 2026,
    usdUah: 44, // тестовий курс
    eurUah: 51, // тестовий курс
    dutyRate: 0.1, // ввізне мито, бензин/дизель
    evDutyRate: 0, // ввізне мито, електромобіль
    vatRate: 0.2,
    excise: {
      petrol: { limitCc: 3000, low: 50, high: 100 }, // базова ставка, €
      diesel: { limitCc: 3500, low: 75, high: 150 },
      evPerKwh: 1,
    },
    subsistenceUah: 3328, // прожитковий мінімум на 01.01.2026
    pensionTiers: [
      { upTo: 165, rate: 0.03 }, // межі — у прожиткових мінімумах
      { upTo: 290, rate: 0.04 },
      { upTo: Infinity, rate: 0.05 },
    ],
  });

  const num = (n, digits = 0) => n.toLocaleString('uk-UA', { maximumFractionDigits: digits });

  /** Повні календарні роки з року, наступного за роком випуску; не менше 1 і не більше 15. */
  function ageCoefficient(modelYear, calcYear = RATES.year) {
    return Math.min(15, Math.max(1, calcYear - modelYear - 1));
  }

  function excise(car) {
    if (car.fuel === 'electric') {
      return { eur: RATES.excise.evPerKwh * car.batteryKwh, formula: `1 € × ${car.batteryKwh} кВт·год батареї` };
    }
    const table = RATES.excise[car.fuel];
    const base = car.engineCc <= table.limitCc ? table.low : table.high;
    const liters = car.engineCc / 1000;
    const age = ageCoefficient(car.year);
    return { eur: base * liters * age, formula: `${base} € × ${num(liters, 3)} л × ${age} (коефіцієнт віку)` };
  }

  /** Мито, акциз і ПДВ у євро від митної вартості. */
  function customsPayments(car, customsValueEur) {
    const dutyRate = car.fuel === 'electric' ? RATES.evDutyRate : RATES.dutyRate;
    const duty = customsValueEur * dutyRate;
    const ex = excise(car);
    const vat = (customsValueEur + duty + ex.eur) * RATES.vatRate;
    return { dutyRate, duty, excise: ex.eur, exciseFormula: ex.formula, vat, total: duty + ex.eur + vat };
  }

  /** Пенсійний збір при першій реєстрації; електромобілі звільнені. */
  function pensionFee(car, valueUah) {
    if (car.fuel === 'electric') return { rate: 0, uah: 0 };
    const tier = RATES.pensionTiers.find((t) => valueUah <= t.upTo * RATES.subsistenceUah);
    return { rate: tier.rate, uah: valueUah * tier.rate };
  }

  const eurToUsd = (eur) => (eur * RATES.eurUah) / RATES.usdUah;
  const usdToEur = (usd) => (usd * RATES.usdUah) / RATES.eurUah;
  const toUsd = (amount, currency) => (currency === 'EUR' ? eurToUsd(amount) : amount);

  function fullPrice(lot, { commissionUsd = 400, repair = 'likely', logisticsFactor = 1 } = {}) {
    const items = [];
    const add = (group, label, usd, note = '') => items.push({ group, label, usd: Math.round(usd), note });

    const lotUsd = toUsd(lot.price, lot.currency);
    const auctionUsd = toUsd(lot.auctionFee, lot.currency);
    const transport = lot.transport.map((t) => ({ label: t.label, usd: toUsd(t.amount, lot.currency) * logisticsFactor }));
    const transportUsd = transport.reduce((sum, t) => sum + t.usd, 0);

    // Митна вартість: ціна лота, збір аукціону та доставка до кордону.
    const customsValueEur = usdToEur(lotUsd + auctionUsd + transportUsd);
    const customs = customsPayments(lot.car, customsValueEur);
    const pension = pensionFee(lot.car, customsValueEur * RATES.eurUah);
    const eur = (n) => `${num(n)} €`;

    add('lot', 'Ціна лота', lotUsd, lot.priceNote);
    if (auctionUsd) add('delivery', 'Збір аукціону', auctionUsd);
    transport.forEach((t) => add('delivery', t.label, t.usd));
    add('customs', 'Ввізне мито', eurToUsd(customs.duty),
      customs.dutyRate ? `${customs.dutyRate * 100}% × ${eur(customsValueEur)}` : '0% для електромобіля');
    add('customs', 'Акциз', eurToUsd(customs.excise), customs.exciseFormula);
    add('customs', 'ПДВ 20%', eurToUsd(customs.vat),
      `20% × (${eur(customsValueEur)} + ${eur(customs.duty)} + ${eur(customs.excise)})`);
    add('repair', 'Орієнтовний ремонт', lot.repairUsd[repair], lot.damage);
    add('services', 'Пенсійний збір', pension.uah / RATES.usdUah,
      pension.rate ? `${pension.rate * 100}% від вартості без ПДВ` : 'електромобіль звільнений');
    add('services', 'Сертифікація та реєстрація', lot.certificationUah / RATES.usdUah, 'оцінка');
    add('services', 'Митний брокер', lot.brokerUsd, 'оцінка');
    add('services', 'Комісія посередника', commissionUsd);

    const totalUsd = items.reduce((sum, i) => sum + i.usd, 0);
    const lotRounded = items[0].usd;
    return {
      items,
      totalUsd,
      lotUsd: lotRounded,
      hiddenUsd: totalUsd - lotRounded,
      hiddenPct: Math.round(((totalUsd - lotRounded) / lotRounded) * 100),
      customsValueEur,
    };
  }

  /** Діапазон: головна невизначеність — ремонт, друга — доставка. */
  function priceRange(lot, commissionUsd) {
    return {
      min: fullPrice(lot, { commissionUsd, repair: 'min', logisticsFactor: 0.9 }).totalUsd,
      max: fullPrice(lot, { commissionUsd, repair: 'max', logisticsFactor: 1.15 }).totalUsd,
    };
  }

  const Calc = { RATES, ageCoefficient, excise, customsPayments, pensionFee, fullPrice, priceRange };
  if (typeof module !== 'undefined' && module.exports) module.exports = Calc;
  else root.Calc = Calc;
})(typeof window !== 'undefined' ? window : globalThis);
