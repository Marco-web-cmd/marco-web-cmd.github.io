/* One operational pilot, with independent operational and billing settings. */
(function (root) {
  'use strict';
  const languages = Object.freeze({ro: 'ro-RO', pl: 'pl-PL', pt: 'pt-PT'});
  const countries = Object.freeze({
    FR: Object.freeze({currency: 'EUR', timezone: 'Europe/Paris'}),
    PL: Object.freeze({currency: 'PLN', timezone: 'Europe/Warsaw'}),
    PT: Object.freeze({currency: 'EUR', timezone: 'Europe/Lisbon'}),
    RO: Object.freeze({currency: 'RON', timezone: 'Europe/Bucharest'}),
  });
  const defaults = Object.freeze({ro: 'RO', pl: 'PL', pt: 'PT'});
  const currencies = Object.freeze(['EUR', 'PLN', 'RON']);
  const zones = Object.freeze(Object.values(countries).map(country => country.timezone));
  const projectUnits = Object.freeze({length: 'm', area: 'm²'});
  const billing = Object.freeze({currency: null, enabled: false});
  const translations = {
    ro: {
      language: 'Limba interfeței', pilot: 'Pilot operațional · BatiPilot Global', title: 'Estimarea lucrărilor',
      summary: 'Calculează costul și tariful orar și estimează suprafața unei zone.', projectSettings: 'Setările firmei și ale proiectului',
      company: 'Țara firmei', site: 'Țara șantierului', projectCurrency: 'Moneda proiectului', timezone: 'Fusul orar al șantierului',
      currencyNote: 'Selectarea monedei schimbă afișarea, fără conversie valutară.', billingOff: 'Abonamentele și plățile nu sunt disponibile în acest pilot.',
      costTitle: 'Costul și tariful orar', pay: 'Costul lunar al forței de muncă', fixed: 'Cheltuieli fixe lunare',
      other: 'Alte costuri lunare', hours: 'Ore facturabile pe lună', margin: 'Marja dorită din preț (%)',
      costLabel: 'Cost complet pe oră', rateLabel: 'Tarif orar estimat', calculate: 'Calculează',
      costNote: 'Estimare bazată pe datele introduse. Valorile inițiale sunt demonstrative.',
      areaTitle: 'Suprafață dreptunghiulară', length: 'Lungime (m)', width: 'Lățime (m)', areaLabel: 'Suprafață estimată',
      privacy: 'Calculele se fac în browser. Valorile nu sunt trimise și nu sunt salvate.',
      invalid: 'Verifică valorile introduse. Orele trebuie să fie între 1 și 744, iar marja sub 100 %.', invalidArea: 'Introdu dimensiuni pozitive în metri.',
    },
    pl: {
      language: 'Język interfejsu', pilot: 'Pilotaż operacyjny · BatiPilot Global', title: 'Szacowanie robót',
      summary: 'Oblicz koszt i stawkę godzinową oraz oszacuj powierzchnię.', projectSettings: 'Ustawienia firmy i projektu',
      company: 'Kraj firmy', site: 'Kraj budowy', projectCurrency: 'Waluta projektu', timezone: 'Strefa czasowa budowy',
      currencyNote: 'Zmiana waluty zmienia sposób wyświetlania. Kwoty nie są przeliczane.', billingOff: 'Subskrypcje i płatności są niedostępne w pilotażu.',
      costTitle: 'Koszt i stawka godzinowa', pay: 'Miesięczny koszt pracy', fixed: 'Miesięczne koszty stałe',
      other: 'Inne koszty miesięczne', hours: 'Godziny do rozliczenia w miesiącu', margin: 'Docelowa marża w cenie (%)',
      costLabel: 'Pełny koszt godziny', rateLabel: 'Szacowana stawka godzinowa', calculate: 'Oblicz',
      costNote: 'Szacunek na podstawie podanych danych. Wartości początkowe są przykładowe.',
      areaTitle: 'Powierzchnia prostokąta', length: 'Długość (m)', width: 'Szerokość (m)', areaLabel: 'Szacowana powierzchnia',
      privacy: 'Obliczenia odbywają się w przeglądarce. Dane nie są wysyłane ani zapisywane.',
      invalid: 'Sprawdź dane. Podaj od 1 do 744 godzin oraz marżę poniżej 100%.', invalidArea: 'Podaj dodatnie wymiary w metrach.',
    },
    pt: {
      language: 'Idioma da interface', pilot: 'Piloto operacional · BatiPilot Global', title: 'Estimativa de trabalhos',
      summary: 'Calcule o custo e o preço por hora e estime a área de uma zona.', projectSettings: 'Definições da empresa e do projeto',
      company: 'País da empresa', site: 'País da obra', projectCurrency: 'Moeda do projeto', timezone: 'Fuso horário da obra',
      currencyNote: 'Mudar a moeda altera a apresentação. Os valores não são convertidos.', billingOff: 'As subscrições e os pagamentos não estão disponíveis neste piloto.',
      costTitle: 'Custo e preço por hora', pay: 'Custo mensal da mão de obra', fixed: 'Custos fixos mensais',
      other: 'Outros custos mensais', hours: 'Horas faturáveis por mês', margin: 'Margem pretendida sobre o preço (%)',
      costLabel: 'Custo total por hora', rateLabel: 'Preço estimado por hora', calculate: 'Calcular',
      costNote: 'Estimativa baseada nos dados introduzidos. Os valores iniciais são exemplos.',
      areaTitle: 'Área retangular', length: 'Comprimento (m)', width: 'Largura (m)', areaLabel: 'Área estimada',
      privacy: 'Os cálculos são feitos no navegador. Os valores não são enviados nem guardados.',
      invalid: 'Verifique os valores. Introduza entre 1 e 744 horas e uma margem inferior a 100%.', invalidArea: 'Introduza dimensões positivas em metros.',
    },
  };
  function language(value) { return Object.hasOwn(languages, value) ? value : 'ro'; }
  function configuration(input = {}) {
    const uiLanguage = language(input.language);
    const companyCountry = Object.hasOwn(countries, input.companyCountry) ? input.companyCountry : defaults[uiLanguage];
    const projectCountry = Object.hasOwn(countries, input.projectCountry) ? input.projectCountry : defaults[uiLanguage];
    return {
      language: uiLanguage, locale: languages[uiLanguage], companyCountry, projectCountry,
      projectCurrency: currencies.includes(input.projectCurrency) ? input.projectCurrency : countries[projectCountry].currency,
      timezone: zones.includes(input.timezone) ? input.timezone : countries[projectCountry].timezone,
      projectUnits, billing,
    };
  }
  const api = Object.freeze({configuration, countries, currencies, zones, translations});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BatiPilotFieldLocale = api;
})(globalThis);
