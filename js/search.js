// Пошук посередника за назвою або кодом компанії. Чиста функція, без DOM.
(function (root) {
  'use strict';

  // Прибирає лапки (« » " ' „ “ ” ’), зайві пробіли й регістр.
  function normalize(text) {
    return String(text ?? '')
      .toLowerCase()
      .replace(/[«»"'„“”‟’‘`]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function findCompanies(query, companies) {
    const q = normalize(query);
    if (!q) return [];
    return companies.filter((c) => normalize(c.name).includes(q) || normalize(c.code).includes(q));
  }

  const Search = { normalize, findCompanies };
  if (typeof module !== 'undefined' && module.exports) module.exports = Search;
  else root.Search = Search;
})(typeof window !== 'undefined' ? window : globalThis);
