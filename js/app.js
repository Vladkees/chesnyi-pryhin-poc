/* Інтерфейс прототипу: лот → повна ціна → посередники → заявка (+ режим тестування). */
(function () {
  'use strict';

  const { LOTS, COMPANIES, TASK } = Data;
  const app = document.getElementById('app');
  const taskbar = document.getElementById('taskbar');
  const foot = document.querySelector('.foot');
  const dialog = document.getElementById('dialog');
  const tip = document.getElementById('tip');
  const testMode = new URLSearchParams(location.search).has('test');
  const ui = { sort: 'trust', lastCode: '', seen: new Set() };

  const GROUPS = [
    { key: 'lot', label: 'Ціна лота' },
    { key: 'customs', label: 'Мито, акциз, ПДВ' },
    { key: 'delivery', label: 'Аукціон і доставка' },
    { key: 'repair', label: 'Ремонт' },
    { key: 'services', label: 'Реєстрація й послуги' },
  ];

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nf = (n) => Math.round(n).toLocaleString('uk-UA');
  const usd = (n) => `$${nf(n)}`;
  const uah = (n) => `${nf(Math.round((n * Calc.RATES.usdUah) / 1000) * 1000)} ₴`;
  const near100 = (n) => Math.round(n / 100) * 100;

  const lotById = (id) => LOTS.find((l) => l.id === id);
  const companyById = (id) => COMPANIES.find((c) => c.id === id);
  const ratings = new Map(COMPANIES.map((c) => [c.id, Rating.trustScore(c)]));
  const isRisky = (id) => ratings.get(id)?.status.key === 'risk';
  const priceFor = (lot, company) => Calc.fullPrice(lot, company ? { commissionUsd: company.commissionUsd } : {});
  // Обіцяна ціна «під ключ»: типовий розрахунок мінус обіцяна знижка, округлено вниз до $100 — так її подають у рекламі.
  const promisedFor = (lot, c) => (c.claimDiscountPct
    ? Math.floor((priceFor(lot).totalUsd * (1 - c.claimDiscountPct / 100)) / 100) * 100 : null);
  const logOnce = (type, detail) => {
    const key = `${type}:${detail}`;
    if (!ui.seen.has(key)) Testing.log(type, detail);
    ui.seen.add(key);
  };

  const pill = (status) => `<span class="pill ${status.key}"><span class="pill-icon" aria-hidden="true">${status.icon}</span>${status.label}</span>`;

  /* ---------- Екрани ---------- */

  function home() {
    return `
      <section class="hero">
        <h1>Скільки авто з-за кордону коштує насправді — і кому віддати передоплату?</h1>
        <p class="lead">Повна ціна «під ключ» і перевірка посередника за фактами, а не за відгуками. До того, як ви заплатите.</p>
        <form class="search" data-form="search">
          <label class="sr" for="q">VIN або посилання на лот</label>
          <input id="q" name="q" placeholder="VIN або посилання на лот" autocomplete="off">
          <button class="btn primary">Порахувати</button>
        </form>
        <p class="error" id="search-error" role="alert"></p>
      </section>
      <section class="card check-company">
        <h2>Перевірити посередника</h2>
        <p class="muted small">Уже маєте компанію на прикметі? Введіть назву або код і подивіться її рейтинг за фактами. Ціну показуємо на прикладі першого тестового лота.</p>
        <form class="search" data-form="company-search">
          <label class="sr" for="company-q">Назва або код компанії</label>
          <input id="company-q" name="company" data-company-search placeholder="Назва або код, наприклад ДЕМО-003" autocomplete="off">
          <button class="btn">Знайти</button>
        </form>
        <div id="company-results" class="found" aria-live="polite"></div>
      </section>
      <h2>Тестові лоти</h2>
      <div class="lots">
        ${LOTS.map((l) => `
          <a class="card lot" href="#/lot/${l.id}">
            <span class="muted small">${esc(l.source)}</span>
            <strong>${esc(l.title)}, ${l.year}</strong>
            <span class="small">${esc(l.fuelText)} · ${esc(l.mileage)}</span>
            <span class="small muted">${esc(l.damage)}</span>
            <span class="lot-price">${l.currency === 'EUR' ? `${nf(l.price)} €` : usd(l.price)} <span class="muted small">ціна лота</span></span>
          </a>`).join('')}
      </div>`;
  }

  function priceCard(lot) {
    const price = priceFor(lot);
    const range = Calc.priceRange(lot, 400);
    const sums = GROUPS.map((g, i) => ({
      ...g, slot: i + 1,
      usd: price.items.filter((x) => x.group === g.key).reduce((s, x) => s + x.usd, 0),
    }));
    return `
      <section class="card price">
        <p class="label">Повна ціна «під ключ»</p>
        <p class="total">${usd(price.totalUsd)} <span class="total-uah">≈ ${uah(price.totalUsd)}</span></p>
        <p class="range">Найімовірніше. Діапазон: <strong>${usd(near100(range.min))} – ${usd(near100(range.max))}</strong> (залежить від ремонту та доставки).</p>
        <p class="gap">Ціна лота ${usd(price.lotUsd)}. Ще <strong>${usd(price.hiddenUsd)}</strong> (+${price.hiddenPct}%) на аукціоні не видно.</p>
        <div class="bar" role="group" aria-label="З чого складається повна ціна">
          ${sums.map((g) => `<span class="seg s${g.slot}" style="flex-grow:${g.usd}" tabindex="0" data-tip="${g.label}: ${usd(g.usd)} (${Math.round((g.usd / price.totalUsd) * 100)}%)" aria-label="${g.label}: ${usd(g.usd)}"></span>`).join('')}
        </div>
        <ul class="legend">
          ${sums.map((g) => `<li><span class="key s${g.slot}" aria-hidden="true"></span><span>${g.label}</span><strong>${usd(g.usd)}</strong></li>`).join('')}
        </ul>
        <details>
          <summary>Як порахували</summary>
          <table class="items">
            <tbody>
              ${price.items.map((i) => `<tr><td>${esc(i.label)}${i.note ? `<span class="muted small">${esc(i.note)}</span>` : ''}</td><td class="num">${usd(i.usd)}</td></tr>`).join('')}
              <tr class="sum"><td>Разом</td><td class="num">${usd(price.totalUsd)}</td></tr>
            </tbody>
          </table>
          <p class="muted small">Ставки ${Calc.RATES.year} року. Митна вартість (оцінка): ${nf(price.customsValueEur)} € — лот, збір аукціону та доставка до кордону. Тестовий курс: $1 = ${Calc.RATES.usdUah} ₴, €1 = ${Calc.RATES.eurUah} ₴. Комісія посередника: $400 (типова), у списку нижче — своя в кожного.</p>
        </details>
      </section>`;
  }

  const SORTS = {
    trust: { label: 'За довірою', fn: (a, b) => ratings.get(b.id).score - ratings.get(a.id).score },
    fee: { label: 'Дешевша комісія', fn: (a, b) => a.commissionUsd - b.commissionUsd },
    reviews: { label: 'За відгуками', fn: (a, b) => b.reviews.stars - a.reviews.stars },
  };

  function companyCard(c, lot) {
    const r = ratings.get(c.id);
    return `
      <article class="card company ${r.status.key}">
        <div class="company-head">
          <div>
            <h3>${esc(c.name)} <span class="muted small">${esc(c.city)}</span></h3>
            ${pill(r.status)} ${c.badge ? '<span class="badge">Пройшов перевірку</span>' : ''}
          </div>
          <div class="score" aria-label="Рейтинг довіри ${r.score} зі 100"><strong>${r.score}</strong><span class="muted small">/100</span></div>
        </div>
        <ul class="facts">
          ${fact(dealsTone(c), `<strong>${c.confirmedDeals}</strong> угод підтверджено за VIN`)}
          ${fact(overrunTone(c), c.medianOverrunPct == null ? 'точність ціни невідома' : `факт дорожчий за обіцяне на <strong>${c.medianOverrunPct}%</strong>`)}
          ${fact(complaintsTone(c), `відкритих скарг: <strong>${c.complaints.open}</strong>`)}
          ${fact(ageTone(c), `працює ${r.ageText}`)}
        </ul>
        ${r.flags.length ? `<p class="flag">⚠ ${esc(r.flags[0])}</p>` : ''}
        <p class="small">Комісія ${usd(c.commissionUsd)} · під ключ з ними ≈ <strong>${usd(priceFor(lot, c).totalUsd)}</strong> · <span class="muted">★ ${c.reviews.stars.toFixed(1)} (${c.reviews.count} відгуків)</span></p>
        ${promisedFor(lot, c) ? `<p class="small promise">Обіцяють: під ключ від <strong>${usd(promisedFor(lot, c))}</strong> (−${c.claimDiscountPct}%). За розрахунком з їхньою комісією — ≈ ${usd(priceFor(lot, c).totalUsd)}.</p>` : ''}
        <div class="actions">
          <a class="btn" href="#/lot/${lot.id}/c/${c.id}">Усі факти</a>
          <button class="btn primary" data-action="request" data-company="${c.id}" data-lot="${lot.id}">Залишити заявку</button>
        </div>
      </article>`;
  }

  function lotView(lot) {
    return `
      <a class="back" href="#/">← Інший лот</a>
      <h1>${esc(lot.title)}, ${lot.year}</h1>
      <p class="muted">${esc(lot.source)} · ${esc(lot.location)} · ${esc(lot.fuelText)} · ${esc(lot.mileage)} · VIN ${lot.vin} · ${esc(lot.damage)}</p>
      ${priceCard(lot)}
      <section>
        <h2>Кому довірити пригін</h2>
        <p class="muted">Рейтинг будується на фактах. Відгуки й оплата на нього не впливають: місце у списку не купити.</p>
        <p><a class="btn primary" href="#/lot/${lot.id}/compare">Порівняти всіх поруч</a></p>
        <div class="sorts" role="group" aria-label="Сортування">
          ${Object.entries(SORTS).map(([k, s]) => `<button class="chip" data-action="sort" data-sort="${k}" aria-pressed="${ui.sort === k}">${s.label}</button>`).join('')}
        </div>
        ${[...COMPANIES].sort(SORTS[ui.sort].fn).map((c) => companyCard(c, lot)).join('')}
      </section>`;
  }

  function companyView(lot, c) {
    const r = ratings.get(c.id);
    const fair = priceFor(lot).totalUsd - priceFor(lot, c).totalUsd;
    const best = [...COMPANIES].sort((a, b) => ratings.get(b.id).score - ratings.get(a.id).score)[0];
    const savings = priceFor(lot, best).totalUsd - priceFor(lot, c).totalUsd;
    const tradeoff = isRisky(c.id) && best.id !== c.id && savings > 0 ? `
      <section class="card tradeoff">
        <h2>Економія проти ризику</h2>
        <div class="tradeoff-grid">
          <div><span class="t-label">Заощадите</span><strong>${usd(savings)}</strong><span class="muted small">проти «${esc(best.name)}», рейтинг ${ratings.get(best.id).score}/100</span></div>
          <div class="t-risk"><span class="t-label">Ризикуєте</span><strong>усією передоплатою</strong><span class="muted small">${esc(c.prepaymentText)}</span></div>
        </div>
      </section>` : '';
    return `
      <a class="back" href="#/lot/${lot.id}">← Усі посередники</a>
      <div class="company-head">
        <div><h1>${esc(c.name)}</h1>${pill(r.status)} ${c.badge ? '<span class="badge">Пройшов перевірку</span>' : ''}</div>
        <div class="score big"><strong>${r.score}</strong><span class="muted">/100</span></div>
      </div>
      ${tradeoff}
      ${r.flags.length ? `<section class="card alert"><h2>Ознаки ризику</h2><ul>${r.flags.map((f) => `<li>${esc(f)}</li>`).join('')}</ul></section>` : ''}
      ${c.claim ? `<section class="card"><h2>Обіцянка проти розрахунку</h2><p>«${esc(c.claim)}»${promisedFor(lot, c) ? ` — тобто під ключ від <strong>${usd(promisedFor(lot, c))}</strong>.` : ''}</p><p>Аукціон, доставка й митні платежі однакові для всіх посередників. З їхньою комісією авто вийде ≈ <strong>${usd(priceFor(lot, c).totalUsd)}</strong> — дешевше за типовий розрахунок на ${usd(fair)}, а не на ${c.claimDiscountPct || 25}%.</p></section>` : ''}
      ${scoreBreakdown(c, r)}
      <section class="card">
        <h2>Реєстри та умови <span class="muted small">(тестові дані)</span></h2>
        <dl>
          <dt>Код компанії</dt><dd>${c.code}</dd>
          <dt>Зареєстрована</dt><dd>${c.registered}</dd>
          <dt>Передоплата</dt><dd>${esc(c.prepaymentText)}</dd>
          <dt>Середній строк доставки</dt><dd>${c.deliveryDays ? `${c.deliveryDays} днів` : 'немає даних'}</dd>
          <dt>Судові справи</dt><dd>${c.courtCases ? esc(c.courtNote) : 'не знайдено'}</dd>
        </dl>
      </section>
      <section class="card">
        <h2>Угоди, підтверджені за VIN: ${c.confirmedDeals}</h2>
        ${c.deals.length ? `<div class="scroll"><table>
          <thead><tr><th>Авто, VIN</th><th class="num">Обіцяли</th><th class="num">Вийшло</th><th class="num">Днів</th></tr></thead>
          <tbody>${c.deals.map((d) => `<tr><td>${esc(d.car)}<br><span class="muted small">${d.vin}</span></td><td class="num">${usd(d.promised)}</td><td class="num">${usd(d.actual)}</td><td class="num">${d.days}</td></tr>`).join('')}</tbody>
        </table></div>` : '<p>Жодної. Немає жодного доказу, що ця компанія привезла хоч одне авто.</p>'}
      </section>
      <section class="card">
        <h2>Скарги: відкритих ${c.complaints.open}, вирішених ${c.complaints.resolved}</h2>
        ${c.complaintsList.length ? `<ul>${c.complaintsList.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>Скарг немає.</p>'}
      </section>
      <div class="actions sticky">
        <a class="btn" href="#/lot/${lot.id}">Назад</a>
        <button class="btn primary" data-action="request" data-company="${c.id}" data-lot="${lot.id}">Залишити заявку · під ключ ≈ ${usd(priceFor(lot, c).totalUsd)}</button>
      </div>`;
  }

  /* ---------- Розклад рейтингу на бали ---------- */

  function capReason(c, r) {
    if (c.prepayment === 'card-100' && r.cap === 20) return 'просить 100% передоплати на картку фізособи';
    return 'зареєстрована менше пів року тому й не має жодної підтвердженої угоди';
  }

  function scoreBreakdown(c, r) {
    const capped = r.cap < 100;
    const binds = r.rawScore > r.cap;
    const segs = r.parts.map((p, i) => ({ ...p, slot: i + 1 })).filter((p) => p.points > 0);
    return `
      <section class="card breakdown">
        <h2>Чому такий рейтинг: ${r.score} зі 100</h2>
        <div class="bd-bar" role="img" aria-label="Рейтинг ${r.score} зі 100: ${r.parts.map((p) => `${p.label} ${p.points}`).join(', ')}">
          ${segs.map((p) => `<span class="bd-seg s${p.slot}" style="width:${p.points}%" tabindex="0" data-tip="${esc(p.label)}: +${p.points} з ${p.max}"></span>`).join('')}
          ${capped ? `<span class="bd-cap" style="left:${r.cap}%" aria-hidden="true"><span class="bd-cap-label">стеля ${r.cap}</span></span>` : ''}
        </div>
        <p class="bd-scale muted small"><span>0</span><span>100 балів</span></p>
        <ul class="bd-list">
          ${r.parts.map((p, i) => `
            <li>
              <span class="key s${i + 1}" aria-hidden="true"></span>
              <span class="bd-text">${p.label}<span class="muted small">${esc(p.fact)}</span></span>
              <span class="num bd-pts"><strong>+${p.points}</strong> з ${p.max}</span>
            </li>`).join('')}
          <li class="bd-rest">
            <span class="key rest" aria-hidden="true"></span>
            <span class="bd-text">Не зароблено<span class="muted small">порожня частина шкали</span></span>
            <span class="num bd-pts">${100 - r.rawScore}</span>
          </li>
        </ul>
        ${capped ? (binds
          ? `<p class="bd-capnote"><strong>Сума фактів — ${r.rawScore}, але стеля ${r.cap}:</strong> ${capReason(c, r)}. Тому рейтинг ${r.score}.</p>`
          : `<p class="bd-capnote"><strong>Діє стеля ${r.cap}:</strong> ${capReason(c, r)}. Сума фактів лише ${r.rawScore}, тож стеля тут не знадобилась, але вище ${r.cap} рейтинг не піднявся б, навіть якби фактів було більше.</p>`) : ''}
        <p class="muted small">Відгуки (★ ${c.reviews.stars.toFixed(1)}, ${c.reviews.count}) дають 0 балів: їх легко накрутити. Платний знак перевірки балів теж не додає.</p>
      </section>`;
  }

  /* ---------- Порівняння поруч ---------- */

  function compareView(lot) {
    const list = [...COMPANIES].sort((a, b) => ratings.get(b.id).score - ratings.get(a.id).score);
    const total = new Map(list.map((c) => [c.id, priceFor(lot, c).totalUsd]));
    const cheapest = Math.min(...total.values());
    // Найкраще значення шукаємо лише серед компаній без ознак ризику: «найдешевший» шахрай не ідеал.
    const pool = list.filter((c) => !isRisky(c.id));
    const bestOf = (value, dir) => {
      const vals = pool.map(value).filter((v) => v != null);
      if (vals.length < 2 || new Set(vals).size === 1) return () => false;
      const target = dir === 'min' ? Math.min(...vals) : Math.max(...vals);
      return (c) => !isRisky(c.id) && value(c) === target;
    };
    const rows = [
      { label: 'Рейтинг і статус', value: (c) => ratings.get(c.id).score, dir: 'max',
        cell: (c) => `<strong class="cmp-score">${ratings.get(c.id).score}</strong><span class="muted small">/100</span><br>${pill(ratings.get(c.id).status)}` },
      { label: 'Угоди за VIN', value: (c) => c.confirmedDeals, dir: 'max', cell: (c) => String(c.confirmedDeals) },
      { label: 'Точність ціни', hint: 'медіана перевищення', value: (c) => c.medianOverrunPct, dir: 'min',
        cell: (c) => (c.medianOverrunPct == null ? 'немає даних' : `+${c.medianOverrunPct}%`) },
      { label: 'Скільки працює', value: (c) => c.ageMonths, dir: 'max', cell: (c) => ratings.get(c.id).ageText },
      { label: 'Скарги', hint: 'відкриті / вирішені', value: (c) => c.complaints.open, dir: 'min',
        cell: (c) => `${c.complaints.open} / ${c.complaints.resolved}` },
      { label: 'Судові справи', value: (c) => c.courtCases, dir: 'min', cell: (c) => (c.courtCases ? String(c.courtCases) : 'немає') },
      { label: 'Передоплата', value: () => null, bad: (c) => c.prepayment === 'card-100', cell: (c) => esc(c.prepaymentText) },
      { label: 'Комісія', value: (c) => c.commissionUsd, dir: 'min', cell: (c) => usd(c.commissionUsd) },
      { label: 'Обіцяють під ключ', hint: 'з реклами', value: () => null,
        cell: (c) => (promisedFor(lot, c) ? `<span class="cmp-bad">від ${usd(promisedFor(lot, c))}</span>` : '<span class="muted">—</span>') },
      { label: 'Під ключ ≈', hint: 'за розрахунком', value: (c) => total.get(c.id), dir: 'min', cell: (c) => `<strong>${usd(total.get(c.id))}</strong>` },
      { label: 'Різниця з найдешевшим', value: () => null,
        cell: (c) => (total.get(c.id) === cheapest ? '<span class="muted">найдешевший</span>' : `+${usd(total.get(c.id) - cheapest)}`) },
      { label: '★ Відгуки', hint: 'не впливають на рейтинг', value: () => null, cell: (c) => `${c.reviews.stars.toFixed(1)} <span class="muted small">(${c.reviews.count})</span>`, soft: true },
    ];
    const cls = (c, extra = '') => ['cmp-cell', isRisky(c.id) ? 'cmp-risk' : '', extra].filter(Boolean).join(' ');
    return `
      <a class="back" href="#/lot/${lot.id}">← Усі посередники</a>
      <h1>Порівняння посередників</h1>
      <p class="muted">${esc(lot.title)}, ${lot.year}. Компанії за рейтингом довіри, від найвищого. Ціна під ключ — для цього лота з комісією кожної компанії.</p>
      <div class="cmp-scroll" role="region" aria-label="Таблиця порівняння посередників" tabindex="0">
        <table class="cmp">
          <thead>
            <tr>
              <th class="cmp-row" scope="col"><span class="sr">Показник</span></th>
              ${list.map((c) => `<th scope="col" class="${cls(c, 'cmp-head')}">${esc(c.name)}<span class="muted small">${esc(c.city)}</span>${isRisky(c.id) ? '<span class="cmp-warn">⚠ Високий ризик</span>' : ''}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${rows.map((row) => {
              const isBest = row.dir ? bestOf(row.value, row.dir) : () => false;
              return `<tr>
              <th scope="row" class="cmp-row">${row.label}${row.hint ? `<span class="muted small">${row.hint}</span>` : ''}</th>
              ${list.map((c) => `<td class="${cls(c, [isBest(c) ? 'cmp-best' : '', row.bad && row.bad(c) ? 'cmp-bad' : '', row.soft ? 'cmp-soft' : ''].filter(Boolean).join(' '))}">${row.cell(c)}</td>`).join('')}
            </tr>`;
            }).join('')}
          </tbody>
          <tfoot>
            <tr>
              <th class="cmp-row" scope="row"><span class="sr">Дії</span></th>
              ${list.map((c) => `<td class="${cls(c, 'cmp-actions')}">
                <a class="btn small" href="#/lot/${lot.id}/c/${c.id}">Усі факти</a>
                <button class="btn small primary" data-action="request" data-company="${c.id}" data-lot="${lot.id}">Залишити заявку</button>
              </td>`).join('')}
            </tr>
          </tfoot>
        </table>
      </div>
      <p class="muted small">Позначка ✓ — найкраще значення серед компаній без ознак високого ризику. Відгуки лише для довідки: рейтинг на них не спирається.</p>`;
  }

  function requestDialog(lot, c) {
    const risky = isRisky(c.id);
    dialog.innerHTML = `
      <form method="dialog" data-form="request" data-company="${c.id}" data-lot="${lot.id}">
        <h2>Заявка: ${esc(c.name)}</h2>
        ${risky ? `<div class="alert card"><strong>⚠ У цієї компанії є ознаки ризику.</strong><label class="check"><input type="checkbox" name="risk" required> Я розумію ризики й хочу залишити заявку</label></div>` : ''}
        <p>Посередник отримає лот <strong>${esc(lot.title)}, ${lot.year}</strong> і розрахунок ≈ <strong>${usd(priceFor(lot, c).totalUsd)}</strong>.</p>
        <label>Ваш бюджет, $<input name="budget" type="number" min="1000" step="500" value="20000" required></label>
        <label>Контакт<input name="contact" value="Тестовий покупець, +380 00 000 00 00" readonly></label>
        <p class="muted small">Це демо: нічого нікуди не надсилається.</p>
        <div class="actions">
          <button class="btn" type="button" data-action="close">Скасувати</button>
          <button class="btn primary">Надіслати заявку</button>
        </div>
      </form>`;
    dialog.showModal();
  }

  function sentView(lot, c) {
    return `
      <section class="card center">
        <p class="ok-mark" aria-hidden="true">✓</p>
        <h1>Заявку надіслано (демо)</h1>
        <p><strong>${esc(c.name)}</strong> отримав би ваш лот (${esc(lot.title)}), бюджет і контакт.</p>
        <p class="muted">Після покупки ви підтверджуєте угоду за VIN: фактична ціна порівнюється з розрахунком і оновлює рейтинг посередника.</p>
        <a class="btn primary" href="#/">Порахувати інший лот</a>
      </section>`;
  }

  /* ---------- Режим тестування ---------- */

  function introView() {
    return `
      <section class="card">
        <h1>Тест прототипу (3–5 хвилин)</h1>
        <p>Ми перевіряємо сервіс, а не вас: неправильних дій не буває. Підказок не буде. Якщо можете, думайте вголос.</p>
        <form data-form="intro">
          <label>Ім’я або псевдонім<input name="label" required maxlength="40" placeholder="Наприклад, Учасник 1"></label>
          <label>Що вам ближче
            <select name="profile">
              <option>Планую купити авто з-за кордону</option>
              <option>Уже купував(-ла) авто з-за кордону</option>
              <option>Колись думав(-ла) про це</option>
              <option>Військовий / волонтер, шукаю авто</option>
            </select>
          </label>
          <h2>Ваше завдання</h2>
          <p class="task">${esc(TASK.text)}</p>
          <button class="btn primary">Почати</button>
        </form>
        <p class="muted small">Відповіді зберігаються лише у вашому браузері. Справжні контактні дані не потрібні.</p>
      </section>`;
  }

  function surveyView() {
    return `
      <section class="card">
        <h1>Кілька запитань</h1>
        <form data-form="survey">
          <label>Скільки приблизно коштуватиме це авто «під ключ», у доларах?<input name="price" type="number" min="0" required inputmode="numeric"></label>
          <label>Чому ви зробили саме такий вибір посередника?<textarea name="why" rows="3" required></textarea></label>
          <fieldset><legend>Чи зробили б так само зі справжніми грошима?</legend>
            ${['Так', 'Можливо', 'Ні'].map((v) => `<label class="check"><input type="radio" name="real" value="${v}" required> ${v}</label>`).join('')}
          </fieldset>
          <label>Що було незрозуміло або заважало?<textarea name="hard" rows="3"></textarea></label>
          <button class="btn primary">Завершити тест</button>
        </form>
      </section>`;
  }

  function thanksView() {
    return `
      <section class="card center">
        <h1>Дякуємо!</h1>
        <p>Якщо тест був на вашому телефоні, скопіюйте код і надішліть тому, хто вас запросив.</p>
        <textarea id="code" rows="5" readonly>${esc(ui.lastCode)}</textarea>
        <div class="actions center">
          <button class="btn primary" data-action="copy" data-target="code">Скопіювати код</button>
          <a class="btn" href="?test">Наступний учасник</a>
        </div>
      </section>`;
  }

  function resultsData() {
    const lot = lotById(TASK.lotId);
    return Testing.sessions().map((s) => {
      const expected = priceFor(lot, companyById(s.choice)).totalUsd;
      return { s, expected, ...Testing.evaluate(s, expected, isRisky) };
    });
  }

  const choiceName = (id) => companyById(id)?.name || 'не залишив заявку';
  const duration = (sec) => (sec == null ? '—' : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
  const mark = (ok) => (ok ? '✓' : '✕');

  const HEAD = ['Учасник', 'Профіль', 'Час', 'Вибір', 'Назвав ціну, $', 'Не ризиковий', 'Ціна вірна', 'Заявка', 'Зі справжніми грошима', 'Чому', 'Труднощі', 'Відкривав профілі'];
  const row = (r) => [
    r.s.label, r.s.profile, duration(r.s.seconds), choiceName(r.s.choice), r.s.answers.price,
    mark(r.notRisky), mark(r.priceOk), mark(r.sentSafe), r.s.answers.real, r.s.answers.why, r.s.answers.hard || '—',
    [...new Set(r.s.events.filter((e) => e.type === 'company_open').map((e) => choiceName(e.detail)))].join(', ') || '—',
  ];

  function resultsView() {
    const results = resultsData();
    const sum = Testing.summarize(results);
    const verdict = !sum.enough ? 'Замало учасників: потрібно щонайменше 3.' : sum.success ? 'Гіпотезу підтверджено.' : 'Гіпотезу не підтверджено.';
    return `
      <a class="back" href="#/">← До сервісу</a>
      <h1>Результати тестування</h1>
      <p><strong>Учасників: ${results.length}.</strong> ${verdict}</p>
      <div class="tiles">
        ${sum.rows.map((c) => `
          <div class="card tile">
            <p class="muted small">${c.label}</p>
            <p class="total">${c.passed} з ${c.total}</p>
            <p class="small">Поріг ${c.needText}: ${sum.enough ? `<strong>${c.ok ? '✓ досягнуто' : '✕ не досягнуто'}</strong>` : 'ще рано судити'}</p>
          </div>`).join('')}
      </div>
      ${results.length ? `<div class="card scroll"><table>
        <thead><tr>${HEAD.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
        <tbody>${results.map((r) => `<tr>${row(r).map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>
      <div class="actions">
        <button class="btn primary" data-action="copy-table">Скопіювати таблицю</button>
        <button class="btn" data-action="csv">Завантажити CSV</button>
        <button class="btn danger" data-action="clear">Видалити всі</button>
      </div>` : '<p class="muted">Поки немає жодного пройденого тесту.</p>'}
      <section class="card">
        <h2>Додати результат з іншого телефону</h2>
        <form data-form="import">
          <label>Вставте коди учасників (кожен з нового рядка)<textarea name="codes" rows="3" required></textarea></label>
          <button class="btn">Додати</button>
        </form>
      </section>`;
  }

  /* ---------- Пошук посередника на головній ---------- */

  // Для ціни потрібен лот, тому профіль відкривається в контексті першого тестового лота.
  function companyResults(query) {
    if (!Search.normalize(query)) return '';
    const found = Search.findCompanies(query, COMPANIES);
    if (!found.length) return '<p class="muted">Нічого не знайдено. Спробуйте частину назви або код на кшталт ДЕМО-001.</p>';
    return `<ul class="found-list">${found.map((c) => {
      const r = ratings.get(c.id);
      return `
        <li class="found-item ${r.status.key}">
          <div class="found-main">
            <strong>${esc(c.name)}</strong> <span class="muted small">${esc(c.city)} · ${esc(c.code)}</span><br>
            ${pill(r.status)}
          </div>
          <div class="found-score"><strong>${r.score}</strong><span class="muted small">/100</span></div>
          <a class="btn small" href="#/lot/${LOTS[0].id}/c/${c.id}">Усі факти</a>
        </li>`;
    }).join('')}</ul>`;
  }

  function renderCompanyResults(query) {
    const box = document.getElementById('company-results');
    if (box) box.innerHTML = companyResults(query);
  }

  /* ---------- Маршрути ---------- */

  function route() {
    const path = location.hash.replace(/^#\/?/, '').split('/');
    const lot = lotById(path[1]);
    const company = companyById(path[3]);
    if (path[0] === 'results') return resultsView();
    if (testMode) {
      const session = Testing.current();
      if (path[0] === 'thanks' && ui.lastCode) return thanksView();
      if (!session) return introView();
      if (session.choice !== undefined) return surveyView();
    }
    if (path[0] === 'lot' && lot && path[2] === 'c' && company) {
      logOnce('company_open', company.id);
      return companyView(lot, company);
    }
    if (path[0] === 'lot' && lot && path[2] === 'compare') {
      logOnce('compare_open', lot.id);
      return compareView(lot);
    }
    if (path[0] === 'lot' && lot) {
      logOnce('lot_open', lot.id);
      return lotView(lot);
    }
    if (path[0] === 'sent' && lot && companyById(path[2])) return sentView(lot, companyById(path[2]));
    return home();
  }

  /* ---------- Допоміжне для вигляду: тон фактів і кроки ---------- */

  const TONES = { good: ['✓', 'добре'], bad: ['✕', 'погано'], mid: ['!', 'із застереженням'] };
  const fact = (tone, html) => `<li class="fact ${tone}"><span class="fact-icon" aria-hidden="true">${TONES[tone][0]}</span><span class="sr">${TONES[tone][1]}: </span><span>${html}</span></li>`;
  const dealsTone = (c) => (c.confirmedDeals === 0 ? 'bad' : c.confirmedDeals < 10 ? 'mid' : 'good');
  const overrunTone = (c) => (c.medianOverrunPct == null ? 'mid' : c.medianOverrunPct <= 8 ? 'good' : c.medianOverrunPct <= 15 ? 'mid' : 'bad');
  const complaintsTone = (c) => (c.complaints.open === 0 ? 'good' : c.complaints.open === 1 ? 'mid' : 'bad');
  const ageTone = (c) => (c.ageMonths < 6 ? 'bad' : c.ageMonths < 24 ? 'mid' : 'good');

  const stepsEl = document.getElementById('steps');
  const STEP_LABELS = ['Лот', 'Повна ціна', 'Посередник', 'Заявка'];

  function renderSteps() {
    if (!stepsEl) return;
    const path = location.hash.replace(/^#\/?/, '').split('/');
    const lot = lotById(path[1]);
    const session = testMode && Testing.current();
    const hidden = path[0] === 'results'
      || (testMode && (!session || session.choice !== undefined || path[0] === 'thanks'));
    let current = 1;
    if (path[0] === 'lot' && lot) current = path[2] === 'c' || path[2] === 'compare' ? 3 : 2;
    else if (path[0] === 'sent' && lot && companyById(path[2])) current = 4;
    const hrefs = {
      1: '#/',
      2: lot ? `#/lot/${lot.id}` : '',
      3: current === 4 ? `#/lot/${lot.id}/c/${path[2]}` : '',
    };
    stepsEl.hidden = hidden;
    stepsEl.innerHTML = hidden ? '' : `<ol class="steps" aria-label="Кроки">${STEP_LABELS.map((label, i) => {
      const n = i + 1;
      const state = n < current ? 'done' : n === current ? 'now' : 'todo';
      const href = state === 'done' ? hrefs[n] : '';
      const inner = `<span class="step-n" aria-hidden="true">${state === 'done' ? '✓' : n}</span><span class="step-t">${label}</span>`;
      return `<li class="step ${state}"${state === 'now' ? ' aria-current="step"' : ''}>${href ? `<a href="${href}">${inner}</a>` : inner}</li>`;
    }).join('')}</ol>`;
  }

  function renderChrome() {
    renderSteps();
    const session = testMode && Testing.current();
    taskbar.innerHTML = session && session.choice === undefined ? `
      <div class="wrap taskbar">
        <details><summary>🎯 Ваше завдання</summary><p>${esc(TASK.text)}</p></details>
        <button class="btn small" data-action="give-up">Не залишатиму заявку</button>
      </div>` : '';
    foot.innerHTML = `
      <p>Навчальний прототип (Proof of Concept). Усі лоти, компанії, угоди, скарги та справи вигадані. Розрахунок орієнтовний.</p>
      ${testMode ? '' : '<p><a href="?test">Режим тестування</a> · <a href="#/results">Результати тестів</a></p>'}`;
  }

  function render(keepScroll) {
    const y = window.scrollY;
    tip.hidden = true;
    app.innerHTML = route();
    renderChrome();
    window.scrollTo(0, keepScroll ? y : 0);
  }

  const go = (hash) => {
    if (location.hash === hash) render();
    else location.hash = hash;
  };

  /* ---------- Події ---------- */

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.append(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    }
  }
  const tableText = (sep, quote) => [HEAD, ...resultsData().map(row)]
    .map((cells) => cells.map((c) => quote(String(c ?? ''))).join(sep)).join('\n');

  document.addEventListener('click', async (event) => {
    const el = event.target.closest('[data-action]');
    if (!el) return;
    const { action } = el.dataset;
    if (action === 'sort') {
      ui.sort = el.dataset.sort;
      Testing.log('sort', ui.sort);
      render(true);
    } else if (action === 'request') {
      Testing.log('request_open', el.dataset.company);
      requestDialog(lotById(el.dataset.lot), companyById(el.dataset.company));
    } else if (action === 'close') {
      dialog.close();
    } else if (action === 'give-up') {
      Testing.choose(null);
      render();
    } else if (action === 'copy') {
      const ok = await copy(document.getElementById(el.dataset.target).value);
      el.textContent = ok ? 'Скопійовано ✓' : 'Виділіть код вручну';
    } else if (action === 'copy-table') {
      const ok = await copy(tableText('\t', (c) => c.replace(/\s+/g, ' ')));
      el.textContent = ok ? 'Скопійовано ✓' : 'Не вдалося скопіювати';
    } else if (action === 'csv') {
      const csv = '\uFEFF' + tableText(';', (c) => `"${c.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      link.download = 'chesnyi-pryhin-test-results.csv';
      link.click();
      URL.revokeObjectURL(link.href);
    } else if (action === 'clear' && window.confirm('Видалити всі результати з цього браузера?')) {
      Testing.clear();
      render();
    }
  });

  document.addEventListener('submit', (event) => {
    const form = event.target;
    const kind = form.dataset.form;
    if (!kind) return;
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (kind === 'company-search') {
      renderCompanyResults(data.company);
    } else if (kind === 'search') {
      const q = data.q.trim().toLowerCase();
      const lot = LOTS.find((l) => q === l.vin.toLowerCase() || q === l.link.toLowerCase());
      if (lot) go(`#/lot/${lot.id}`);
      else document.getElementById('search-error').textContent = 'У демо є лише тестові лоти — оберіть один нижче.';
    } else if (kind === 'request') {
      dialog.close();
      if (testMode) {
        Testing.choose(form.dataset.company);
        go('#/survey');
      } else {
        go(`#/sent/${form.dataset.lot}/${form.dataset.company}`);
      }
    } else if (kind === 'intro') {
      ui.seen.clear();
      ui.sort = 'trust';
      Testing.start(data.label.trim(), data.profile);
      go('#/');
    } else if (kind === 'survey') {
      const session = Testing.finish(data);
      ui.lastCode = Testing.code(session);
      go('#/thanks');
    } else if (kind === 'import') {
      const added = Testing.importCodes(data.codes);
      render();
      window.alert(added ? `Додано результатів: ${added}` : 'Не знайшов жодного коду (починається з CP1:).');
    }
  });

  // Підказка для сегментів діаграми: наведення мишею, дотик або фокус із клавіатури.
  const showTip = (event) => {
    const el = event.target.closest?.('[data-tip]');
    if (!el) {
      tip.hidden = true;
      return;
    }
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    const box = el.getBoundingClientRect();
    const half = tip.offsetWidth / 2;
    const x = Math.min(Math.max(box.left + box.width / 2, half + 8), window.innerWidth - half - 8);
    tip.style.left = `${x}px`;
    tip.style.top = `${box.top + window.scrollY - 8}px`;
  };
  document.addEventListener('input', (event) => {
    if (event.target.matches?.('[data-company-search]')) renderCompanyResults(event.target.value);
  });
  document.addEventListener('pointerover', showTip);
  document.addEventListener('focusin', showTip);
  window.addEventListener('hashchange', () => render());
  render();
})();
