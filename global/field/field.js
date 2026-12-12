(function (root) {
  'use strict';
  function area(length, width) {
    if (![length, width].every(n => Number.isFinite(n) && n >= 0.01 && n <= 100000)) throw Error('area');
    return length * width;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {area};
    return;
  }
  const d = root.document;
  const by = id => d.getElementById(id);
  const {configuration, countries, currencies, zones, translations} = root.BatiPilotFieldLocale;
  const {calculate} = root.BatiPilotHourlyCost;
  const hourForm = by('hourly');
  const areaForm = by('measure');
  let settings = configuration({language: new URL(root.location.href).searchParams.get('lang')});

  function select(id, values, active, label = value => value) {
    const input = by(id);
    const items = values.map(value => new Option(label(value), value));
    input.replaceChildren(...items);
    input.value = active;
  }
  function localize() {
    const {language, locale, companyCountry, projectCountry, projectCurrency, timezone} = settings;
    const labels = translations[language];
    d.documentElement.lang = language;
    d.title = 'BatiPilot Field · ' + labels.title;
    d.querySelectorAll('[data-i18n]').forEach(node => { node.textContent = labels[node.dataset.i18n]; });
    by('language').value = language;
    const regions = new Intl.DisplayNames(locale, {type: 'region'});
    const available = Object.keys(countries);
    select('company', available, companyCountry, value => regions.of(value));
    select('site', available, projectCountry, value => regions.of(value));
    select('currency', currencies, projectCurrency);
    select('timezone', zones, timezone);
    const time = new Date();
    by('site-time').dateTime = time.toISOString();
    by('site-time').textContent = new Intl.DateTimeFormat(locale, {dateStyle: 'medium', timeStyle: 'short', timeZone: timezone}).format(time);
  }
  function numbers(form, keys) {
    return keys.map(key => {
      const field = form.elements.namedItem(key);
      if (!field.checkValidity()) throw Error(key);
      return field.valueAsNumber;
    });
  }
  function calculateHour() {
    const ids = ['cost', 'rate'];
    try {
      const keys = ['pay', 'fixed', 'other', 'hours', 'margin'];
      const values = numbers(hourForm, keys);
      const result = calculate(Object.fromEntries(keys.map((key, index) => [key, values[index]])));
      const formatter = new Intl.NumberFormat(settings.locale, {style: 'currency', currency: settings.projectCurrency, currencyDisplay: 'code'});
      ids.forEach(id => { by(id).textContent = formatter.format(result[id]); });
      by('cost-error').textContent = '';
    } catch (error) {
      ids.forEach(id => { by(id).textContent = '—'; });
      by('cost-error').textContent = translations[settings.language].invalid;
    }
  }
  function calculateArea() {
    try {
      const value = area(...numbers(areaForm, ['length', 'width']));
      by('area').textContent = new Intl.NumberFormat(settings.locale, {maximumFractionDigits: 2}).format(value) + '\u00a0' + settings.projectUnits.area;
      by('area-error').textContent = '';
    } catch (error) {
      by('area').textContent = '—';
      by('area-error').textContent = translations[settings.language].invalidArea;
    }
  }
  function refresh() {
    localize();
    calculateHour();
    calculateArea();
  }
  by('language').addEventListener('change', event => {
    settings = configuration({...settings, language: event.target.value});
    const url = new URL(root.location.href);
    url.searchParams.set('lang', settings.language);
    root.history.replaceState(null, '', url.href);
    refresh();
  });
  for (const [id, key] of Object.entries({company: 'companyCountry', site: 'projectCountry', currency: 'projectCurrency', timezone: 'timezone'})) {
    by(id).addEventListener('change', event => {
      settings = configuration({...settings, [key]: event.target.value});
      refresh();
    });
  }
  for (const [form, show] of [[hourForm, calculateHour], [areaForm, calculateArea]]) {
    form.addEventListener('input', show);
    form.addEventListener('submit', event => { event.preventDefault(); show(); });
  }
  refresh();
})(globalThis);
