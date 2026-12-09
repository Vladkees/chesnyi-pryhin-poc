// Рейтинг довіри за фактами. Відгуки та платний знак на бали НЕ впливають.
(function (root) {
  'use strict';

  function ageText(months) {
    if (months < 12) return `${months} міс.`;
    const years = Math.floor(months / 12);
    return `${years} ${years === 1 ? 'рік' : years < 5 ? 'роки' : 'років'}`;
  }

  function trustScore(c) {
    const hasAccuracy = c.confirmedDeals >= 3 && c.medianOverrunPct != null;
    const parts = [
      {
        label: 'Угоди, підтверджені за VIN', max: 40,
        points: 40 * Math.min(1, Math.log(1 + c.confirmedDeals) / Math.log(101)),
        fact: String(c.confirmedDeals),
      },
      {
        label: 'Фактична ціна проти обіцяної', max: 20,
        points: hasAccuracy ? 20 * Math.max(0, 1 - c.medianOverrunPct / 25) : 0,
        fact: hasAccuracy ? `+${c.medianOverrunPct}% (медіана)` : 'немає даних',
      },
      { label: 'Скільки працює', max: 15, points: 15 * Math.min(1, c.ageMonths / 36), fact: ageText(c.ageMonths) },
      {
        label: 'Скарги покупців', max: 15,
        points: Math.max(0, 15 - 3 * c.complaints.open - 0.5 * c.complaints.resolved),
        fact: `відкритих ${c.complaints.open}, вирішених ${c.complaints.resolved}`,
      },
      {
        label: 'Судові справи', max: 10,
        points: Math.max(0, 10 - 5 * c.courtCases),
        fact: c.courtCases ? String(c.courtCases) : 'не знайдено',
      },
    ].map((p) => ({ ...p, points: Math.round(p.points) }));

    const flags = [];
    let cap = 100;
    if (c.prepayment === 'card-100') {
      flags.push('Просить 100% передоплати на картку фізособи, а не на рахунок компанії');
      cap = Math.min(cap, 20);
    }
    if (c.ageMonths < 6 && c.confirmedDeals === 0) {
      flags.push('Зареєстрована менше пів року тому й не має жодної підтвердженої угоди');
      cap = Math.min(cap, 25);
    }
    if (c.reviews.burstDays) {
      flags.push(`${c.reviews.count} відгуків за ${c.reviews.burstDays} днів: схоже на накрутку`);
    }

    const rawScore = parts.reduce((sum, p) => sum + p.points, 0);
    const score = Math.min(cap, rawScore);
    let status;
    if (score < 40) status = { key: 'risk', label: 'Високий ризик', icon: '✕' };
    else if (c.confirmedDeals < 10) status = { key: 'limited', label: 'Мало даних', icon: '?' };
    else if (score < 70) status = { key: 'caution', label: 'Є зауваження', icon: '!' };
    else status = { key: 'good', label: 'Надійний', icon: '✓' };

    return { score, rawScore, cap, parts, flags, status, ageText: ageText(c.ageMonths) };
  }

  const Rating = { trustScore };
  if (typeof module !== 'undefined' && module.exports) module.exports = Rating;
  else root.Rating = Rating;
})(typeof window !== 'undefined' ? window : globalThis);
