export const dayNames = ['Mo','Di','Mi','Do','Fr','Sa','So'];
export const key = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
export const date = k => new Date(k+'T12:00:00');
export function shift(k,n) { const d=date(k); d.setDate(d.getDate()+n); return key(d); }
export const weekday = k => (date(k).getDay()+6)%7;
const ordinal = k => Date.parse(k+'T00:00:00Z')/86400000;
export function occurs(t,k) {
  if(k<t.start) return false;
  const r=t.rule, elapsed=ordinal(k)-ordinal(t.start);
  if(!r) return k===t.start;
  if(r.unit==='day') return elapsed%r.every===0;
  if(r.unit==='week') return Math.floor((elapsed+weekday(t.start))/7)%r.every===0 && r.days.includes(weekday(k));
  const a=date(t.start), b=date(k);
  return a.getDate()===b.getDate() && ((b.getFullYear()-a.getFullYear())*12+b.getMonth()-a.getMonth())%r.every===0;
}
// A series occurrence keeps its original date as its identity, including its checkmark.
export function occurrencesOn(task, day) {
  if (task.templateOnly) return [];
  const starts = [];
  if (occurs(task, day) && !task.moves?.[day]) starts.push(day);
  if (task.rule) {
    for (const [origin, target] of Object.entries(task.moves || {})) {
      if (target === day && occurs(task, origin)) starts.push(origin);
    }
  }
  return starts.filter(origin => !task.excluded?.includes(origin)).sort();
}

export function moveOccurrence(task, origin, from, to) {
  if (!task || !occurrencesOn(task, from).includes(origin)) return undefined;
  if (!task.rule) {
    return redateOneOff(task, to);
  }
  const moves = {...task.moves};
  if (to === origin) delete moves[origin];
  else moves[origin] = to;
  return {...task, moves};
}

// A dragged occurrence takes a new time. Series keep it per occurrence, keyed by its original date.
export const timeOf = (task, origin) => task.times?.[origin] ?? task.time;
export function retimeOccurrence(task, origin, day, time) {
  if (!task || task.templateOnly || !/^\d{2}:\d{2}$/.test(time) || !occurrencesOn(task, day).includes(origin)) return undefined;
  if (!task.rule) return {...task, time};
  const times = {...task.times};
  if (time === task.time) delete times[origin];
  else times[origin] = time;
  return {...task, times};
}
const toMinutes = time => Number(time.slice(0,2))*60 + Number(time.slice(3));
const toClock = minutes => [Math.floor(minutes/60), minutes%60].map(n => String(n).padStart(2,'0')).join(':');
// The time for a task dropped between two neighbors: halfway, on a 5-minute step where one fits.
// At the top it goes 30 minutes before the first task, at the bottom 30 minutes after the last.
export function dropTime(before, after) {
  if (before && after) {
    const a = toMinutes(before), b = toMinutes(after);
    if (b <= a) return before;
    const middle = (a + b) / 2, rounded = Math.round(middle / 5) * 5;
    return toClock(rounded > a && rounded < b ? rounded : Math.floor(middle));
  }
  if (after) return toClock(Math.max(0, toMinutes(after) - 30));
  if (before) return toClock(Math.min(23*60 + 59, toMinutes(before) + 30));
  return null;
}

function redateOneOff(task, to) {
  const result = {...task, start:to, done:task.done.includes(task.start) ? [to] : []};
  if (task.priorities) result.priorities = task.priorities.includes(task.start) ? [to] : [];
  if (task.meals) result.meals = task.meals[task.start]?.length ? {[to]: task.meals[task.start]} : {};
  return result;
}

const hasMeals = task => Object.values(task.meals || {}).some(items => items.length);

// A deleted task stays as a hidden template while it is a favorite or holds eaten food,
// so suggestions and "Zuletzt gegessen" keep working.
export function deleteTask(task) {
  if (!task || task.templateOnly) return undefined;
  if (!task.favorite && !hasMeals(task)) return null;
  const {id, title, time, duration, meal} = task;
  const template = {id, title, time, duration, favorite:Boolean(task.favorite), templateOnly:true, done:[], reminder:-1};
  if (meal !== undefined) template.meal = meal;
  if (hasMeals(task)) template.meals = task.meals;
  return template;
}

// Removing a favorite keeps a template that still holds eaten food.
export function unfavorite(task) {
  if (!task?.favorite) return undefined;
  if (!task.templateOnly) return {...task, favorite:false};
  return hasMeals(task) ? {...task, favorite:false} : null;
}

export function deleteOccurrence(task, origin, day) {
  if (!task || !occurrencesOn(task, day).includes(origin)) return undefined;
  if (!task.rule) return deleteTask(task);
  const moves = {...task.moves}, meals = {...task.meals}, times = {...task.times};
  delete moves[origin];
  delete meals[origin];
  delete times[origin];
  return {...task, moves, meals, times, excluded:[...(task.excluded || []), origin],
    done:task.done.filter(k => k !== origin), priorities:(task.priorities || []).filter(k => k !== origin)};
}

function nextWeekly(day, rule) {
  const current = weekday(day);
  const later = rule.days.filter(d => d > current);
  const next = later.length ? Math.min(...later) : 7 * rule.every + Math.min(...rule.days);
  return shift(day, next - current);
}

export function firstOccurrence(task) {
  const {start, rule} = task;
  return rule?.unit === 'week' && !occurs(task, start) ? nextWeekly(start, rule) : start;
}

function nextScheduled(day, rule) {
  if (rule.unit === 'day') return shift(day, rule.every);
  if (rule.unit === 'week') return nextWeekly(day, rule);
  const month = date(day), dayOfMonth = month.getDate();
  do {
    month.setDate(1);
    month.setMonth(month.getMonth() + rule.every);
    const candidate = new Date(month);
    candidate.setDate(dayOfMonth);
    if (candidate.getMonth() === month.getMonth()) return key(candidate);
  } while (Number.isFinite(month.getTime()));
  throw new RangeError('Termin außerhalb des unterstützten Datumsbereichs');
}

// Keep the original occurrence ID for priority and use its displayed day for navigation.
export function editorOccurrence(task, origin) {
  const excluded = new Set(task.excluded);
  if (origin && occurs(task, origin) && !excluded.has(origin)) return origin;
  let first = firstOccurrence(task);
  if (!task.rule) return first;
  while (excluded.has(first) || task.moves?.[first]) first = nextScheduled(first, task.rule);
  let earliestDay = first;
  for (const [source, day] of Object.entries(task.moves || {})) {
    if (excluded.has(source) || !occurs(task, source)) continue;
    if (day < earliestDay || (day === earliestDay && source < first)) {
      first = source;
      earliestDay = day;
    }
  }
  return first;
}

// Read and merge against the stored row inside the same IndexedDB transaction.
export function mergeTask(original, draft, current) {
  if (!original) return {...draft, done: []};
  if (!current || current.templateOnly) return undefined;
  const result = {...current};
  // Start date and recurrence describe a single schedule.
  for (const fields of [['start', 'rule'], ['title'], ['time'], ['duration'], ['reminder'], ['favorite'], ['meal']]) {
    const values = task => JSON.stringify(fields.map(field => task[field]));
    const before = values(original), requested = values(draft), stored = values(current);
    if (requested === before) continue;
    if (stored !== before && stored !== requested) return undefined;
    for (const field of fields) result[field] = draft[field];
  }
  if (!result.rule) {
    delete result.moves;
    delete result.excluded;
    delete result.times;
  }
  if (!current.rule && !result.rule && current.start !== result.start) {
    return redateOneOff({...result, start:current.start}, result.start);
  }
  return result;
}
export function saveEditorTask(original, draft, current, origin, day, priority) {
  if (original && (!current || !occurrencesOn(current, day).includes(origin))) return undefined;
  const saved = mergeTask(original, draft, current);
  if (!saved) return undefined;
  const previous = Boolean(original?.priorities?.includes(origin));
  const target = editorOccurrence(saved, origin);
  if (previous !== priority || (priority && target !== origin)) {
    const dates = new Set(saved.priorities);
    if (origin && target !== origin) dates.delete(origin);
    if (priority) dates.add(target);
    else dates.delete(target);
    saved.priorities = [...dates];
  }
  return saved;
}
// Meals: a task tracks food when its switch is on, or by default when its title names a meal.
// "Mittag" alone counts only as the whole title, and preparing food is not eating it.
const mealWords = /(^|[^\p{L}])(frühstück|brunch|mittagessen|abendessen|abendbrot|snack|zwischenmahlzeit|breakfast|lunch|dinner)([^\p{L}]|$)/iu;
const cookingWords = /(^|[^\p{L}])(kochen|zubereiten|vorbereiten|einkaufen|backen)([^\p{L}]|$)/iu;
export const isMealTitle = (title = '') => {
  const text = title.trim();
  return (mealWords.test(text) || /^mittag$/iu.test(text)) && !cookingWords.test(text);
};
export const tracksMeals = task => task.meal ?? isMealTitle(task.title);
export const sameFood = (a, b) => a.trim().toLocaleLowerCase('de') === b.trim().toLocaleLowerCase('de');

// Food is stored per occurrence, keyed by its original date like completions.
export function setMeal(task, origin, day, items) {
  if (!task || task.templateOnly || !occurrencesOn(task, day).includes(origin)) return undefined;
  const meals = {...task.meals};
  const clean = [];
  for (const item of items) {
    const name = item.name.trim();
    if (!name || clean.some(other => sameFood(other.name, name))) continue;
    const entry = {name};
    if (item.amount?.trim()) entry.amount = item.amount.trim();
    const kcal = Number.parseInt(item.kcal, 10);
    if (Number.isFinite(kcal) && kcal >= 0) entry.kcal = kcal;
    clean.push(entry);
  }
  if (clean.length) meals[origin] = clean;
  else delete meals[origin];
  return {...task, meals};
}

// The most recent earlier entry of the same task, used for "Wie gestern".
export function previousMeal(task, origin) {
  const days = Object.keys(task.meals || {}).filter(k => k < origin && task.meals[k].length).sort();
  const last = days.at(-1);
  return last ? {day:last, items:task.meals[last]} : null;
}

// Every food ever entered, most recently eaten first, with its last amount and calories.
export function foodHistory(tasks) {
  const foods = new Map();
  for (const task of tasks) {
    for (const [day, items] of Object.entries(task.meals || {})) {
      for (const item of items) {
        const id = item.name.trim().toLocaleLowerCase('de');
        const known = foods.get(id);
        // The latest entry decides name, amount and calories, even when it left them out.
        if (!known || day >= known.last) foods.set(id, {...item, last:day, count:(known?.count || 0) + 1});
        else known.count++;
      }
    }
  }
  return [...foods.values()].sort((a, b) => b.last.localeCompare(a.last) || b.count - a.count || a.name.localeCompare(b.name, 'de'))
    .map(({last, count, ...item}) => item);
}

export function durationLabel(n) {
  return [Math.floor(n/60) ? Math.floor(n/60)+' h' : '', n%60 ? n%60+' min' : ''].filter(Boolean).join(' ');
}
const escapeText = s => s.replaceAll('\\','\\\\').replaceAll('\n','\\n').replaceAll(',','\\,').replaceAll(';','\\;');
function fold(line) {
  const chunks=[]; let part='', bytes=0;
  const encoder=new TextEncoder();
  for(const char of line) {
    const size=encoder.encode(char).length;
    if(bytes+size>75) { chunks.push(part); part=' '; bytes=1; }
    part+=char; bytes+=size;
  }
  chunks.push(part); return chunks.join('\r\n');
}
export function calendarFile(t) {
  const first=firstOccurrence(t);
  const stamp = new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  const at = (day, time = t.time) => day.replaceAll('-','')+'T'+time.replace(':','')+'00';
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Tagesliste//DE','CALSCALE:GREGORIAN'];
  function event(day, origin) {
    lines.push('BEGIN:VEVENT','UID:'+t.id+'@daily-tasks','DTSTAMP:'+stamp,'DTSTART:'+at(day, origin ? timeOf(t, origin) : t.time),'SUMMARY:'+escapeText(t.title));
    if (origin) lines.push('RECURRENCE-ID:'+at(origin));
    if (t.duration) lines.push('DURATION:PT'+t.duration+'M');
    if (t.rule && !origin) {
      for (const k of t.excluded || []) if (occurs(t,k)) lines.push('EXDATE:'+at(k));
      const r=t.rule, freq={day:'DAILY',week:'WEEKLY',month:'MONTHLY'}[r.unit];
      lines.push('RRULE:FREQ='+freq+';INTERVAL='+r.every+(r.unit==='week'?';WKST=MO;BYDAY='+r.days.map(d=>['MO','TU','WE','TH','FR','SA','SU'][d]).join(','):''));
    }
    if(t.reminder>=0) lines.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+escapeText(t.title),'TRIGGER:'+(t.reminder?'-PT'+t.reminder+'M':'PT0M'),'END:VALARM');
    lines.push('END:VEVENT');
  }
  event(first);
  const changed = new Set([...Object.keys(t.moves || {}), ...Object.keys(t.times || {})]);
  for (const origin of [...changed].sort()) {
    if (t.rule && occurs(t, origin) && !t.excluded?.includes(origin)) event(t.moves?.[origin] || origin, origin);
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n')+'\r\n';
}

// Backups are plain JSON with every stored row, including hidden templates.
export function backupFile(tasks, now = new Date()) {
  return JSON.stringify({app:'tagesliste', version:1, exported:now.toISOString(), tasks}, null, 1);
}
const validRow = t => t && typeof t === 'object' && typeof t.id === 'string' && t.id &&
  typeof t.title === 'string' && /^\d{2}:\d{2}$/.test(t.time) && Array.isArray(t.done) &&
  (t.templateOnly || /^\d{4}-\d{2}-\d{2}$/.test(t.start));
export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Die Datei ist keine Sicherung der Tagesliste.'); }
  if (data?.app !== 'tagesliste' || !Array.isArray(data.tasks)) throw new Error('Die Datei ist keine Sicherung der Tagesliste.');
  if (data.version > 1) throw new Error('Diese Sicherung stammt aus einer neueren Version der Tagesliste.');
  if (!data.tasks.every(validRow)) throw new Error('Die Sicherung ist beschädigt und wurde nicht übernommen.');
  return data.tasks;
}
