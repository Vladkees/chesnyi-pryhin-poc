// Режим тестування з користувачами: журнал дій, відповіді та критерії успіху.
// Усе зберігається лише в браузері; сервера немає.
(function (root) {
  'use strict';

  const KEY = 'cp-poc:sessions';
  const CURRENT = 'cp-poc:current';
  const PREFIX = 'CP1:';
  const memory = {};

  function read(key) {
    try {
      return JSON.parse(root.localStorage.getItem(key));
    } catch {
      return memory[key] ?? null;
    }
  }
  function write(key, value) {
    memory[key] = value;
    try {
      root.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* сховище недоступне — лишаємося в пам'яті */
    }
  }

  const sessions = () => read(KEY) || [];
  const current = () => read(CURRENT);
  const seconds = (s) => Math.round((Date.now() - s.startedAt) / 1000);

  function start(label, profile) {
    write(CURRENT, { id: Date.now().toString(36), label, profile, startedAt: Date.now(), events: [] });
  }
  function log(type, detail = '') {
    const s = current();
    if (!s || s.choice !== undefined) return;
    s.events.push({ t: seconds(s), type, detail });
    write(CURRENT, s);
  }
  /** companyId або null, якщо заявку вирішили не залишати. */
  function choose(companyId) {
    const s = current();
    if (!s || s.choice !== undefined) return;
    log(companyId ? 'request_sent' : 'no_request', companyId || '');
    const fresh = current();
    fresh.choice = companyId;
    fresh.seconds = seconds(fresh);
    write(CURRENT, fresh);
  }
  function save(session) {
    write(KEY, [...sessions().filter((x) => x.id !== session.id), session]);
  }
  function finish(answers) {
    const s = current();
    if (!s) return null;
    s.answers = answers;
    save(s);
    write(CURRENT, null);
    return s;
  }
  function importCodes(text) {
    let added = 0;
    for (const line of text.split('\n').map((l) => l.trim())) {
      if (!line.startsWith(PREFIX)) continue;
      try {
        const s = JSON.parse(line.slice(PREFIX.length));
        if (!s.id || !s.answers) continue;
        save(s);
        added += 1;
      } catch {
        /* пошкоджений код пропускаємо */
      }
    }
    return added;
  }

  /** Чи пройшов один учасник кожен із критеріїв. */
  function evaluate(session, expectedUsd, isRisky) {
    const answer = Number(session.answers?.price);
    const sent = Boolean(session.choice);
    return {
      notRisky: !sent || !isRisky(session.choice),
      priceOk: answer > 0 && Math.abs(answer - expectedUsd) / expectedUsd <= 0.1,
      sentSafe: sent && !isRisky(session.choice),
    };
  }

  const CRITERIA = [
    { key: 'notRisky', label: 'Не обрали ризикового посередника', need: 0.8, needText: '≥ 4 з 5' },
    { key: 'priceOk', label: 'Правильно назвали повну ціну (±10%)', need: 0.8, needText: '≥ 4 з 5' },
    { key: 'sentSafe', label: 'Залишили заявку неризиковому посереднику', need: 0.6, needText: '≥ 3 з 5' },
  ];

  function summarize(results) {
    const total = results.length;
    const rows = CRITERIA.map((c) => {
      const passed = results.filter((r) => r[c.key]).length;
      return { ...c, passed, total, ok: total >= 3 && passed / total >= c.need };
    });
    return { rows, enough: total >= 3, success: total >= 3 && rows.every((r) => r.ok) };
  }

  const Testing = {
    sessions, current, start, log, choose, finish, importCodes, evaluate, summarize,
    code: (s) => PREFIX + JSON.stringify(s),
    clear: () => write(KEY, []),
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Testing;
  else root.Testing = Testing;
})(typeof window !== 'undefined' ? window : globalThis);
