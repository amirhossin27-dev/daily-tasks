// Turns a spoken or typed sentence such as "Morgen um 8 Zahnarzt eine Stunde" into task fields.
// Everything runs on the device; only German phrasing is recognized.
const numbers = {ein:1, eine:1, einer:1, eins:1, zwei:2, drei:3, vier:4, 'fünf':5, sechs:6, sieben:7, acht:8, neun:9,
  zehn:10, elf:11, 'zwölf':12, 'fünfzehn':15, zwanzig:20, 'dreißig':30, 'fünfundvierzig':45, neunzig:90};
const number = '(\\d{1,3}|' + Object.keys(numbers).sort((a, b) => b.length - a.length).join('|') + ')';
const dayNames = ['sonntag','montag','dienstag','mittwoch','donnerstag','freitag','samstag'];
const dayPattern = '(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)';
const unit = '(minuten|minute|min|stunden|stunde|std|h)';
const valueOf = word => /^\d+$/.test(word) ? Number(word) : numbers[word.toLowerCase()];
const perUnit = word => /^(stunden?|std|h)$/i.test(word) ? 60 : 1;
const pad = n => String(n).padStart(2, '0');
const dayKey = d => d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const capitalized = word => word[0].toUpperCase() + word.slice(1);

const weekdayNames = ['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'];
export const ruleLabel = rule => !rule ? '' : rule.unit === 'day' ? 'Täglich' : rule.unit === 'month' ? 'Monatlich'
  : rule.days.length === 1 ? 'Jeden ' + weekdayNames[rule.days[0]] : 'Wöchentlich';

export function parseSpoken(input, now = new Date()) {
  // Dictation adds commas and a closing period. Keep abbreviations such as "Dr." and dates such as "24.12.".
  let rest = ' ' + input.replace(/[,;!?]/g, ' ').replace(/(\p{L}{4,}|\d|\b(?:uhr|min|std))\.(?=\s|$)/giu, '$1') + ' ';
  const take = (pattern, use) => {
    const match = rest.match(pattern);
    if (!match) return false;
    use(match);
    rest = rest.replace(match[0], ' ');
    return true;
  };
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let offset = null, hour, minute, time = null, duration = 0, rule = null, ruleDay;

  const weekly = match => {
    ruleDay = dayNames.indexOf(match[1].toLowerCase());
    rule = {unit:'week', every:1, days:[(ruleDay + 6) % 7]};
  };
  take(/\s(jeden tag|täglich)\s/i, () => { rule = {unit:'day', every:1, days:[]}; }) ||
  take(new RegExp('\\s(?:jeden|immer)\\s+' + dayPattern + '\\s', 'i'), weekly) ||
  take(new RegExp('\\s' + dayPattern + 's\\s', 'i'), weekly) ||
  take(/\s(jede woche|wöchentlich)\s/i, () => { rule = {unit:'week', every:1, days:[]}; }) ||
  take(/\s(jeden monat|monatlich)\s/i, () => { rule = {unit:'month', every:1, days:[]}; });

  // "in 30 Minuten" names a point in time, "30 Minuten" a duration.
  take(new RegExp('\\sin\\s+(einer halben stunde|' + number + '\\s+' + unit + ')\\s', 'i'), match => {
    const minutes = /halben/i.test(match[1]) ? 30 : valueOf(match[2]) * perUnit(match[3]);
    const at = new Date(now.getTime() + minutes * 60000);
    offset = Math.round((new Date(at.getFullYear(), at.getMonth(), at.getDate()) - today) / 864e5);
    time = pad(at.getHours()) + ':' + pad(at.getMinutes());
  });
  take(/\s(?:für\s+)?(eine halbe stunde|halbe stunde|anderthalb stunden|eineinhalb stunden)\s/i, match => {
    duration = /anderthalb|eineinhalb/i.test(match[1]) ? 90 : 30;
  }) ||
  take(new RegExp('\\s(?:für\\s+)?' + number + '\\s+' + unit + '\\s', 'i'), match => {
    duration = valueOf(match[1]) * perUnit(match[2]);
  });

  take(/\s(heute|übermorgen|morgen)\s/i, match => {
    offset = {heute:0, morgen:1, 'übermorgen':2}[match[1].toLowerCase()];
  }) ||
  take(new RegExp('\\s(?:am\\s+)?(?:nächsten\\s+|kommenden\\s+)?' + dayPattern + '\\s', 'i'), match => {
    offset = (dayNames.indexOf(match[1].toLowerCase()) - now.getDay() + 7) % 7 || 7;
  }) ||
  take(/\s(?:am\s+)?(\d{1,2})\.(\d{1,2})\.?(\d{2,4})?\s/, match => {
    const year = match[3] ? Number(match[3].length === 2 ? '20' + match[3] : match[3]) : now.getFullYear();
    const target = new Date(year, Number(match[2]) - 1, Number(match[1]));
    if (target.getDate() !== Number(match[1])) return;
    if (!match[3] && target < today) target.setFullYear(year + 1);
    offset = Math.round((target - today) / 864e5);
  });

  const evening = take(/\s(am abend|am nachmittag|abends|nachmittags|abend|nachmittag)\s/i, () => {});
  take(/\s(morgens|früh|vormittags|am morgen|in der früh)\s/i, () => {});
  if (!time) {
    take(/\s(?:um\s+|ab\s+)?(\d{1,2})[:.](\d{2})(?:\s*uhr)?\s/i, match => { hour = Number(match[1]); minute = Number(match[2]); }) ||
    take(new RegExp('\\s(?:um\\s+)?halb\\s+' + number + '\\s', 'i'), match => { hour = valueOf(match[1]) - 1; minute = 30; }) ||
    take(new RegExp('\\s(?:um\\s+)?viertel nach\\s+' + number + '\\s', 'i'), match => { hour = valueOf(match[1]); minute = 15; }) ||
    take(new RegExp('\\s(?:um\\s+)?viertel vor\\s+' + number + '\\s', 'i'), match => { hour = valueOf(match[1]) - 1; minute = 45; }) ||
    take(new RegExp('\\s(?:um\\s+|ab\\s+)?' + number + '\\s+uhr(?:\\s+(\\d{1,2}))?\\s', 'i'), match => {
      hour = valueOf(match[1]); minute = match[2] ? Number(match[2]) : 0;
    }) ||
    take(new RegExp('\\s(?:um|ab)\\s+' + number + '\\s', 'i'), match => { hour = valueOf(match[1]); minute = 0; });
    if (hour !== undefined && hour >= 0 && hour < 24 && minute < 60) {
      if (evening && hour < 12) hour += 12;
      time = pad(hour) + ':' + pad(minute);
    }
  }

  const title = rest.replace(/\s(um|am|für|ab|uhr|bitte|noch|erinnere mich( daran)?|daran)(?=\s)/gi, ' ')
    .replace(/\s+/g, ' ').trim().replace(/^(an|zu|dass ich|ich muss|ich will)\s+/i, '').replace(/[.\s]+$/, '');

  if (offset === null && ruleDay !== undefined) offset = (ruleDay - now.getDay() + 7) % 7;
  let guessed = false;
  if (!time) {
    // Without a time, suggest the next full hour.
    guessed = true;
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1);
    time = pad(next.getHours()) + ':00';
    if (offset === null && next.getDate() !== now.getDate()) offset = 1;
  }
  const start = new Date(today);
  start.setDate(start.getDate() + (offset ?? 0));
  if (rule?.unit === 'week' && !rule.days.length) rule.days = [(start.getDay() + 6) % 7];
  return {title: title ? capitalized(title) : '', start: dayKey(start), time, guessed, duration, rule};
}
