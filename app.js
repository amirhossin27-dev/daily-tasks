import {setupSwipe} from './swipe.js?v=11';
import {setupReorder} from './reorder.js?v=1';
import {parseSpoken, ruleLabel} from './speech.js?v=1';
import {key,date,shift,weekday,dayNames,occurrencesOn,moveOccurrence,editorOccurrence,saveEditorTask,deleteTask,deleteOccurrence,unfavorite,durationLabel,calendarFile,isMealTitle,tracksMeals,setMeal,previousMeal,foodHistory,sameFood,backupFile,parseBackup,timeOf,retimeOccurrence,firstOccurrence} from './model.js?v=13';
import {all,update,putAll} from './store.js?v=6';

const $=id=>document.getElementById(id);
const el=(tag,cls,content)=>{const n=document.createElement(tag); if(cls)n.className=cls; if(content!==undefined)n.textContent=content; return n;};
const format=(k,options)=>date(k).toLocaleDateString('de-DE',options);
const nowKey=()=>key(new Date());
let selected=nowKey(), observedToday=selected, monthStart, tasks=[], editing=null, chosenDays=new Set(), explicitDays=false, rev=0, toastTimer, flash=null;
const channel='BroadcastChannel' in window ? new BroadcastChannel('daily-tasks:updates') : null;
const closeSwipe = setupSwipe($('list'));
const cancelReorder = setupReorder($('list'), (row, time) => retime(row.dataset.taskId, row.dataset.origin, selected, time).catch(error));
let editorOrigin, editorDay, originalFields;
function toast(message, undo, extra) {
  clearTimeout(toastTimer);
  const status = $('status');
  status.replaceChildren(el('span','',message));
  if (extra) {
    const button = el('button','',extra.label);
    button.onclick = () => { clearTimeout(toastTimer); status.hidden = true; extra.action(); };
    status.append(button);
  }
  if (undo) {
    const button = el('button','','Rückgängig');
    button.onclick = async () => {
      clearTimeout(toastTimer);
      button.disabled = true;
      try { await undo(); } catch { button.disabled = false; error(); }
    };
    status.append(button);
  }
  status.hidden = false;
  toastTimer = setTimeout(() => { status.hidden = true; }, undo ? 12000 : 4200);
}
function targetLabel(day) {
  return format(day,{weekday:'short', day:'numeric', month:'numeric'});
}
async function postpone(task, origin, from, inEditor = false) {
  const to = shift(from, 1);
  const saved = await write(task.id, current => {
    if (Boolean(current?.rule) !== Boolean(task.rule)) return undefined;
    return moveOccurrence(current, origin, from, to);
  });
  if (!saved) { alert('Dieser Termin wurde inzwischen geändert. Öffne ihn erneut.'); return; }
  if (inEditor) $('editor').close();
  toast('Auf '+targetLabel(to)+' verschoben', async () => {
    const undone = await write(task.id, current => {
      if (Boolean(current?.rule) !== Boolean(saved.rule)) return undefined;
      return moveOccurrence(current, saved.rule ? origin : to, to, from);
    });
    toast(undone ? 'Verschieben rückgängig gemacht' : 'Der Termin wurde inzwischen geändert.');
  });
}
// A dropped row keeps its place by taking the time between its new neighbors.
async function retime(id, origin, day, time) {
  let before;
  flash = {id, origin};
  const saved = await write(id, current => { before = current; return retimeOccurrence(current, origin, day, time); });
  flash = null;
  if (!saved) { alert('Dieser Termin wurde inzwischen geändert. Öffne ihn erneut.'); return; }
  toast(saved.title+' auf '+time+' verschoben', () => undoChange(id, before, saved, 'Uhrzeit zurückgesetzt'));
}
function error(){alert('Die Aufgaben konnten nicht lokal geladen oder gespeichert werden. Prüfe den verfügbaren Gerätespeicher.');}
async function refresh(){const version=++rev; const rows=await all(); if(rev===version){tasks=rows; render(); if ($('editor').open && !editing) renderFavorites();}}
let persistenceRequested = false;
// Ask the browser not to evict the local data once the person has saved something.
function requestPersistence() {
  if (persistenceRequested || !navigator.storage?.persist) return;
  persistenceRequested = true;
  navigator.storage.persisted().then(done => done || navigator.storage.persist()).catch(() => {});
}
async function write(id,fn){
  const result = await update(id,fn);
  if (result !== undefined) { channel?.postMessage('changed'); requestPersistence(); }
  await refresh();
  return result;
}
// Restore the row as it was, unless it changed again in the meantime.
async function undoChange(id, before, after, message) {
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const undone = await write(id, current => same(current, after) ? (before ?? null) : undefined);
  toast(undone !== undefined ? message : 'Der Termin wurde inzwischen geändert.');
}
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = el('a'); link.href = url; link.download = name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
channel?.addEventListener('message',()=>refresh().catch(error));
window.addEventListener('focus',()=>refresh().catch(error));
function selectDay(k){selected=k; render();}
function render(){
  const today=nowKey();
  const relative = selected === today ? 'Heute' : selected === shift(today,1) ? 'Morgen' : selected === shift(today,-1) ? 'Gestern' : '';
  const weekdayName = format(selected,{weekday:'long'});
  const calendarDate = format(selected,{day:'numeric', month:'long', ...(selected.slice(0,4) !== today.slice(0,4) ? {year:'numeric'} : {})});
  $('heading').textContent = weekdayName;
  $('dateButton').textContent = [relative,calendarDate].filter(Boolean).join(' · ');
  $('dateButton').setAttribute('aria-label',weekdayName+', '+calendarDate+' – Kalender öffnen');
  const day = selected;
  const visible = tasks.flatMap(task => occurrencesOn(task, day).map(origin => ({task, origin})))
    .sort((a,b) => timeOf(a.task,a.origin).localeCompare(timeOf(b.task,b.origin)) || a.task.title.localeCompare(b.task.title,'de'));
  const finished = visible.filter(({task, origin}) => task.done.includes(origin)).length;
  closeSwipe();
  cancelReorder();
  $('progressLabel').textContent=finished+' von '+visible.length+' erledigt';
  $('progress').max=visible.length||1; $('progress').value=finished;
  $('empty').hidden=visible.length>0;
  const list = $('list');
  const focused = document.activeElement;
  const previousRow = list.contains(focused) ? focused.closest('li') : null;
  let nextFocus;
  list.replaceChildren(...visible.map(({task:t, origin})=>{
    const checked=t.done.includes(origin), li=el('li',checked?'done':'');
    const toggle=el('button','check'); toggle.setAttribute('aria-pressed',String(checked)); toggle.setAttribute('aria-label',t.title+' als '+(checked?'offen':'erledigt')+' markieren');
    toggle.append(el('span','circle',checked?'✓':''));
    toggle.onclick=()=>{
      write(t.id,row=>{
        if (!row || !occurrencesOn(row,day).includes(origin) || row.done.includes(origin) !== checked) return undefined;
        return {...row,done:checked ? row.done.filter(d=>d!==origin) : [...row.done,origin]};
      }).catch(error);
    };
    const btn=el('button','task'), text=el('span','tasktext');
    text.append(el('span','task-title',t.title));
    if(t.duration) text.append(el('span','duration',durationLabel(t.duration)));
    if (origin !== day) text.append(el('span','origin','vom '+format(origin,{day:'numeric',month:'numeric'})));
    if(t.reminder>=0){
      const bell=el('span','bell'); bell.setAttribute('aria-label','Erinnerung aktiv');
      bell.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 17h14c-2-2-2-4-2-7a5 5 0 0 0-10 0c0 3 0 5-2 7ZM10 20c1 1 3 1 4 0"/></svg>';text.append(bell);
    }
    const prioritized = t.priorities?.includes(origin);
    const time = timeOf(t, origin);
    const clock=el('time',prioritized ? 'prioritized' : '',time); clock.dateTime=time;
    if (prioritized) clock.setAttribute('aria-label', time+' Uhr, priorisiert');
    if (flash?.id === t.id && flash.origin === origin) li.classList.add('flash');
    li.dataset.taskId = t.id;
    li.dataset.origin = origin;
    if (previousRow?.dataset.taskId === t.id && previousRow.dataset.origin === origin) {
      nextFocus = focused.classList.contains('check') ? toggle : btn;
    }
    btn.append(text,clock);
    btn.onclick = () => openEditor(t, origin, day);
    const move = el('button','move swipe-action');
    move.append(el('span','short-label',day === today ? 'Morgen' : 'Folgetag'),el('span','release-label','Loslassen zum Verschieben'));
    const calendarIcon = el('span','move-icon');
    calendarIcon.setAttribute('aria-hidden','true');
    calendarIcon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-12 5h6m-2.5-2.5L15 15l-2.5 2.5"/></svg>';
    move.prepend(calendarIcon);
    move.inert = true;
    move.setAttribute('aria-label', t.title+' auf '+targetLabel(shift(day,1))+' verschieben');
    move.onclick = () => postpone(t, origin, day).catch(error);
    const content = el('div','row-content');
    if (tracksMeals(t)) {
      li.classList.add('has-meal');
      const body = el('div','taskbody'), food = t.meals?.[origin] || [];
      const line = el('button','mealline'+(food.length ? '' : ' empty'));
      const icon = el('span','mealicon');
      icon.innerHTML = forkIcon;
      text.insertBefore(icon, text.children[1] || null);
      if (food.length) {
        line.append(el('span','',food.map(item => item.name).join(' · ')));
        line.setAttribute('aria-label','Gegessen: '+food.map(item => item.name).join(', ')+' – bearbeiten');
      } else {
        line.append(el('span','','＋ Essen eintragen'));
        line.setAttribute('aria-label','Essen zu '+t.title+' eintragen');
      }
      line.onclick = () => openMeal(t, origin, day);
      if (previousRow?.dataset.taskId === t.id && previousRow.dataset.origin === origin && focused.classList.contains('mealline')) nextFocus = line;
      body.append(btn, line);
      content.append(toggle, body);
    } else {
      content.append(toggle, btn);
    }
    const erase = el('button','erase swipe-action');
    erase.append(el('span','short-label','Löschen'),el('span','release-label','Löschen bestätigen'));
    const trash = el('span','move-icon');
    trash.setAttribute('aria-hidden','true');
    trash.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 10v7m4-7v7"/></svg>';
    erase.prepend(trash);
    erase.inert = true;
    erase.setAttribute('aria-label',t.title+' am '+targetLabel(day)+' löschen');
    erase.onclick = () => askDelete(t, origin, day);
    li.append(move, erase, content);
    return li;
  }));
  if (previousRow) (nextFocus || list.querySelector('.check') || $('add')).focus({preventScroll:true});
}
const forkIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M7 3v8m-3-8v5a3 3 0 0 0 6 0V3M7 11v10M17 21V3c-2.5 1-4 4-4 8h4"/></svg>';
let mealTask, mealOrigin, mealDay, mealItems = [], mealSnapshot = '[]';
const knownFoods = () => foodHistory(tasks);
function foodFor(name) {
  const known = knownFoods().find(item => sameFood(item.name, name));
  return {name: known?.name ?? name.trim(), amount: known?.amount ?? '', kcal: known?.kcal ?? ''};
}
function addFood(name) {
  if (!name.trim() || mealItems.some(item => sameFood(item.name, name))) return;
  mealItems.push(foodFor(name));
  renderMeal();
}
function openMeal(task, origin, day) {
  closeSwipe();
  mealTask = task; mealOrigin = origin; mealDay = day;
  mealItems = (task.meals?.[origin] || []).map(item => ({...item, amount: item.amount ?? '', kcal: item.kcal ?? ''}));
  $('mealTitle').textContent = task.title;
  $('mealWhen').textContent = format(day,{weekday:'long'})+' · '+timeOf(task, origin);
  $('food').value = '';
  $('details').hidden = true;
  $('toggleDetails').setAttribute('aria-expanded','false');
  const before = previousMeal(task, origin);
  $('sameAsBefore').hidden = !before;
  if (before) {
    $('sameLabel').textContent = before.day === shift(origin,-1) ? 'Wie gestern' : 'Wie am '+targetLabel(before.day);
    $('sameItems').textContent = before.items.map(item => item.name).join(' · ');
    $('sameAsBefore').onclick = () => {
      mealItems = before.items.map(item => ({...item, amount: item.amount ?? '', kcal: item.kcal ?? ''}));
      renderMeal();
    };
  }
  mealSnapshot = JSON.stringify(mealItems);
  renderMeal();
  $('mealSheet').showModal();
  $('mealSheet').scrollTop = 0;
}
function renderMeal() {
  $('eaten').replaceChildren(...mealItems.map((item, index) => {
    const chip = el('li','',item.name), remove = el('button','','×');
    remove.type = 'button';
    remove.setAttribute('aria-label',item.name+' entfernen');
    remove.onclick = () => {
      mealItems.splice(index,1);
      renderMeal();
      ($('eaten').querySelectorAll('button')[Math.min(index, mealItems.length-1)] || $('food')).focus();
    };
    chip.append(remove);
    return chip;
  }));
  $('nothingEaten').hidden = mealItems.length > 0;
  const recent = knownFoods().filter(item => !mealItems.some(other => sameFood(other.name, item.name))).slice(0,8);
  $('recentBox').hidden = !recent.length;
  $('recent').replaceChildren(...recent.map(item => {
    const button = el('button');
    button.type = 'button';
    button.append(el('span','','＋'),' '+item.name);
    button.setAttribute('aria-label',item.name+' hinzufügen');
    button.onclick = () => { mealItems.push({...item, amount: item.amount ?? '', kcal: item.kcal ?? ''}); renderMeal(); };
    return button;
  }));
  $('detailRows').replaceChildren(...mealItems.map(item => {
    const row = el('div','detailrow');
    const amount = el('input','amount'), kcal = el('input','kcal'), kcalLabel = el('label');
    amount.value = item.amount; amount.maxLength = 30; amount.placeholder = 'Menge';
    amount.setAttribute('aria-label','Menge '+item.name);
    amount.oninput = () => { item.amount = amount.value; };
    kcal.value = item.kcal; kcal.inputMode = 'numeric'; kcal.maxLength = 5; kcal.placeholder = '–';
    kcal.setAttribute('aria-label','Kalorien '+item.name);
    kcal.oninput = () => { item.kcal = kcal.value.replace(/\D/g,''); kcal.value = item.kcal; updateTotal(); };
    kcalLabel.append(kcal,'kcal');
    row.append(el('span','',item.name), amount, kcalLabel);
    return row;
  }));
  updateTotal();
}
function updateTotal() {
  const total = mealItems.reduce((sum, item) => sum + (Number.parseInt(item.kcal,10) || 0), 0);
  $('kcalTotal').textContent = total ? total+' kcal' : '';
}
$('toggleDetails').onclick = () => {
  const open = $('details').hidden;
  $('details').hidden = !open;
  $('toggleDetails').setAttribute('aria-expanded',String(open));
  $('chevron').textContent = open ? '⌃' : '⌄';
};
function takeFood() {
  const name = $('food').value;
  $('food').value = '';
  addFood(name);
}
$('addFood').onclick = () => { takeFood(); $('food').focus(); };
$('food').addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); takeFood(); }
});
const mealChanged = () => JSON.stringify(mealItems) !== mealSnapshot || Boolean($('food').value.trim());
const discardMeal = () => !mealChanged() || confirm('Ungespeicherte Eingaben verwerfen?');
$('mealSheet').addEventListener('cancel', event => { if (!discardMeal()) event.preventDefault(); });
$('mealForm').onsubmit = async event => {
  event.preventDefault();
  takeFood();
  const button = event.submitter; if (button) button.disabled = true;
  try {
    const task = mealTask, origin = mealOrigin, day = mealDay, items = mealItems.map(item => ({...item}));
    let before;
    const saved = await write(task.id, current => { before = current; return setMeal(current, origin, day, items); });
    if (!saved) { alert('Dieser Termin wurde inzwischen geändert. Öffne ihn erneut.'); return; }
    $('mealSheet').close();
    const hadFood = Boolean(before?.meals?.[origin]?.length);
    if (items.length) toast('Essen gespeichert');
    else if (hadFood) toast('Essen entfernt', () => undoChange(task.id, before, saved, 'Essen wiederhergestellt'));
  } catch { error(); } finally { if (button) button.disabled = false; }
};
$('editTask').onclick = () => {
  if (!discardMeal()) return;
  const task = tasks.find(item => item.id === mealTask.id);
  $('mealSheet').close();
  if (task && occurrencesOn(task, mealDay).includes(mealOrigin)) openEditor(task, mealOrigin, mealDay);
};
$('prev').onclick=()=>selectDay(shift(selected,-1)); $('next').onclick=()=>selectDay(shift(selected,1));
function calendar(){
  $('month').textContent=format(monthStart,{month:'long',year:'numeric'});
  const cells=Array.from({length:weekday(monthStart)},()=>el('span'));
  for(let k=monthStart;k.slice(0,7)===monthStart.slice(0,7);k=shift(k,1)){
    const b=el('button','day'+(k===selected?' selected':'')+(k===nowKey()?' current':''),date(k).getDate());
    b.setAttribute('aria-label',format(k,{dateStyle:'full'}));b.setAttribute('aria-pressed',String(k===selected));
    b.onclick=()=>{selectDay(k);$('calendar').close();};cells.push(b);
  }$('days').replaceChildren(...cells);
}
$('dateButton').onclick=()=>{monthStart=selected.slice(0,7)+'-01';calendar();$('calendar').showModal();};
function moveMonth(n){const d=date(monthStart);d.setMonth(d.getMonth()+n);monthStart=key(d);calendar();}
$('monthPrev').onclick=()=>moveMonth(-1);$('monthNext').onclick=()=>moveMonth(1);
$('today').onclick=()=>{selectDay(nowKey());$('calendar').close();};
for(const b of document.querySelectorAll('.close')) b.onclick=()=>b.closest('dialog').close();
$('mealSheet').querySelector('.close').onclick = () => { if (discardMeal()) $('mealSheet').close(); };
function mode(){return $('repeat').value==='custom'?$('unit').value:$('repeat').value;}
function options(){
  const custom=$('repeat').value==='custom', unit=mode();
  $('pattern').hidden=!custom;$('interval').disabled=!custom;
  $('weekbox').hidden=unit!=='week';$('seriesNote').hidden=unit!=='month';
  $('seriesNote').textContent='Am gleichen Kalendertag. Monate ohne diesen Tag werden übersprungen.';
  $('customDuration').hidden=$('duration').value!=='custom';
  for(const id of ['hours','minutes']) $(id).disabled=$('customDuration').hidden;
  $('reminderHelp').hidden=$('reminder').value==='-1';
  Array.from($('weekdays').children).forEach((button, day) => {
    button.setAttribute('aria-pressed',String(chosenDays.has(day)));
  });
}
dayNames.forEach((name, day) => {
  const button = el('button','',name);
  button.type = 'button';
  button.onclick = () => {
    if (chosenDays.has(day)) {
      if (chosenDays.size === 1) return;
      chosenDays.delete(day);
    } else {
      chosenDays.add(day);
    }
    explicitDays = true;
    button.setAttribute('aria-pressed',String(chosenDays.has(day)));
  };
  $('weekdays').append(button);
});
for(const id of ['duration','repeat','unit','reminder']) $(id).onchange=options;
$('start').onchange=()=>{if($('start').value&&!explicitDays){chosenDays=new Set([weekday($('start').value)]);options();}};
function formFields() {
  const fields = [...$('form').querySelectorAll('input,select')].map(field => field.type === 'checkbox' ? field.checked : field.value);
  return JSON.stringify([fields, [...chosenDays].sort()]);
}
let managingFavorites = false, mealChosen = false;
// Follow the title until the switch is set by hand or was saved explicitly.
function followTitle() { if (!mealChosen) $('meal').checked = isMealTitle($('title').value); }
$('title').addEventListener('input', followTitle);
$('meal').addEventListener('change', () => { mealChosen = true; });
function setDuration(minutes) {
  $('duration').value = [0,5,10,15,30,60].includes(minutes) ? String(minutes) : 'custom';
  $('hours').value = Math.floor(minutes/60);
  $('minutes').value = minutes%60;
}
function renderFavorites() {
  const favorites = tasks.filter(task => task.favorite).sort((a,b) => a.title.localeCompare(b.title,'de'));
  $('favorites').hidden = Boolean(editing) || !favorites.length;
  $('manageFavorites').textContent = managingFavorites ? 'Fertig' : 'Bearbeiten';
  const picker = $('favoriteChoices');
  const label = managingFavorites ? 'Favorit entfernen' : 'Favorit auswählen';
  picker.setAttribute('aria-label',label);
  const placeholder = new Option(label,'');
  placeholder.disabled = true;
  const labels = favorites.map(task => task.title+' · '+task.time);
  const counts = new Map();
  for (const label of labels) counts.set(label, (counts.get(label) || 0) + 1);
  const choices = favorites.map((task, index) => {
    const label = labels[index];
    const duration = durationLabel(task.duration || 0) || 'ohne Dauer';
    return new Option(counts.get(label) > 1 ? label+' · '+duration : label, task.id);
  });
  picker.replaceChildren(placeholder,...choices);
  picker.value = '';
}
$('favoriteChoices').onchange = async event => {
  const picker = event.currentTarget;
  const label = picker.selectedOptions[0]?.text;
  const task = tasks.find(item => item.id === picker.value && item.favorite);
  picker.value = '';
  if (!task) return;
  if (managingFavorites) {
    if (!confirm('„'+label+'“ aus den Favoriten entfernen?')) return;
    try {
      await write(task.id, unfavorite);
    } catch { error(); }
    return;
  }
  $('title').value = task.title;
  mealChosen = task.meal !== undefined;
  $('meal').checked = tracksMeals(task);
  $('title').setCustomValidity('');
  $('minutes').setCustomValidity('');
  $('time').value = task.time;
  setDuration(task.duration);
  options();
};
$('manageFavorites').onclick = () => { managingFavorites = !managingFavorites; renderFavorites(); };
function openEditor(t, origin, day = selected){
  closeSwipe();
  editorOrigin = origin;
  editorDay = day;
  editing=t||null;$('form').reset();
  $('editorTitle').textContent=t?'Aufgabe bearbeiten':'Neue Aufgabe';
  $('title').value=t?.title||'';$('start').value=t?.start||selected;
  const n=new Date();$('time').value=t?.time||[n.getHours(),n.getMinutes()].map(x=>String(x).padStart(2,'0')).join(':');
  setDuration(t?.duration || 0);
  $('priority').checked = Boolean(t?.priorities?.includes(origin));
  $('favorite').checked = Boolean(t?.favorite);
  $('meal').checked = t ? tracksMeals(t) : false;
  mealChosen = t?.meal !== undefined;
  managingFavorites = false;
  renderFavorites();
  const r=t?.rule;$('repeat').value=r?(r.every===1?r.unit:'custom'):'once';
  $('unit').value=r?.unit||'day';$('interval').value=r?.every||1;
  explicitDays=r?.unit==='week';
  chosenDays=new Set(r?.days?.length?r.days:[weekday($('start').value)]);
  $('reminder').value=String(t?.reminder??-1);
  $('remove').hidden=!r; $('remove').textContent='Gesamte Serie löschen';
  $('removeOccurrence').hidden=$('export').hidden=!editing;$('scope').hidden=!r;
  $('postpone').hidden = !t;
  $('postpone').textContent = 'Diesen Termin auf '+targetLabel(shift(day,1))+' verschieben';
  options(); originalFields = formFields(); $('editor').showModal();$('editor').scrollTop=0;
}
$('add').onclick=()=>openEditor(null);
// Speaking a task: iOS dictation fills the field, the sentence is read on the device.
const spokenExamples = ['Morgen um 8 Zahnarzt eine Stunde', 'Jeden Montag 18 Uhr Sport', 'In 30 Minuten Wäsche aufhängen', 'Heute Abend um 7 Mama anrufen'];
function spokenDay(k) {
  const today = nowKey();
  const relative = k === today ? 'Heute' : k === shift(today,1) ? 'Morgen' : k === shift(today,2) ? 'Übermorgen' : '';
  return [relative, format(k,{weekday:'short', day:'numeric', month:'short'})].filter(Boolean).join(' · ');
}
function renderSpoken() {
  const text = $('spoken').value.trim(), parsed = parseSpoken(text);
  $('parsed').hidden = !text;
  $('parsedTitle').textContent = parsed.title || 'Noch kein Titel erkannt';
  $('parsedTitle').classList.toggle('missing', !parsed.title);
  const chips = [spokenDay(parsed.start), parsed.guessed ? parsed.time+' · vorgeschlagen' : parsed.time+' Uhr',
    parsed.duration ? durationLabel(parsed.duration) : '', ruleLabel(parsed.rule)].filter(Boolean);
  $('parsedChips').replaceChildren(...chips.map(chip => el('li','',chip)));
  $('createSpoken').disabled = !parsed.title;
  return parsed;
}
$('examples').replaceChildren(...spokenExamples.map(example => {
  const button = el('button','',example);
  button.type = 'button';
  button.onclick = () => { $('spoken').value = example; renderSpoken(); };
  return button;
}));
$('speak').onclick = () => {
  closeSwipe();
  $('spoken').value = '';
  renderSpoken();
  $('speech').showModal();
  // Focus inside the tap so the iPhone keyboard with its dictation key opens right away.
  $('spoken').focus();
};
$('spoken').addEventListener('input', renderSpoken);
$('spoken').addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); $('speechForm').requestSubmit(); }
});
$('speechForm').onsubmit = async event => {
  event.preventDefault();
  const parsed = renderSpoken();
  if (!parsed.title) { $('spoken').focus(); return; }
  const task = {id:crypto.randomUUID(), title:parsed.title, start:parsed.start, time:parsed.time, duration:parsed.duration,
    reminder:-1, rule:parsed.rule, done:[]};
  const day = firstOccurrence(task);
  try {
    flash = {id:task.id, origin:day};
    const saved = await write(task.id, current => current ? undefined : task);
    $('speech').close();
    selectDay(day);
    flash = null;
    if (!saved) return;
    toast(task.title+' angelegt', () => undoChange(task.id, null, saved, 'Anlegen rückgängig gemacht'), {label:'Bearbeiten', action:() => {
      const current = tasks.find(item => item.id === task.id);
      if (current && occurrencesOn(current, day).includes(day)) openEditor(current, day, day);
    }});
  } catch { flash = null; error(); }
};
function readForm(){
  const title=$('title').value.trim(), start=$('start').value, unit=mode(), custom=$('repeat').value==='custom';
  if(!title){$('title').setCustomValidity('Gib einen Titel ein.');$('title').reportValidity();return;}
  const duration=$('duration').value==='custom'?Number($('hours').value)*60+Number($('minutes').value):Number($('duration').value);
  if($('duration').value==='custom'&&!duration){$('minutes').setCustomValidity('Gib mindestens eine Minute an.');$('minutes').reportValidity();return;}
  return {id:editing?.id||crypto.randomUUID(),title,start,time:$('time').value,duration,favorite:$('favorite').checked || (editing?.favorite === undefined ? undefined : false),reminder:Number($('reminder').value),meal:mealChosen ? $('meal').checked : undefined,rule:unit==='once'?null:{unit,every:custom?Number($('interval').value):1,days:unit==='week'?[...chosenDays].sort():[]}};
}
$('form').addEventListener('input',()=>{for(const id of ['title','minutes'])$(id).setCustomValidity('');});
$('editor').addEventListener('close',()=>{for(const id of ['title','minutes'])$(id).setCustomValidity('');});
$('form').onsubmit=async e=>{
  e.preventDefault();const task=readForm();if(!task)return;
  const original=editing, btn=e.submitter; if(btn)btn.disabled=true;
  try{
    const origin = editorOrigin, day = editorDay, priority = $('priority').checked;
    const saved=await write(task.id,current=>saveEditorTask(original,task,current,origin,day,priority));
    if(!saved){
      alert('Diese Aufgabe wurde zwischenzeitlich geändert oder gelöscht. Öffne sie erneut, um den aktuellen Stand zu sehen.');
      return;
    }
    $('editor').close();
    const target = editorOccurrence(saved, origin);
    const dayToShow = saved.moves?.[target] || target;
    if (dayToShow !== selected) selectDay(dayToShow);
    toast('Aufgabe gespeichert');
  }catch{error();}finally{if(btn)btn.disabled=false;}
};
$('postpone').onclick = async () => {
  if (formFields() !== originalFields && !confirm('Ungespeicherte Eingaben verwerfen und den gespeicherten Termin verschieben?')) return;
  const button = $('postpone');
  button.disabled = true;
  try { await postpone(editing, editorOrigin, editorDay, true); } catch { error(); }
  finally { button.disabled = false; }
};
let pendingDelete;
function askDelete(task, origin, day, entireSeries = false) {
  pendingDelete = {task, origin, day, entireSeries};
  closeSwipe();
  $('deleteHeading').textContent = entireSeries ? 'Gesamte Serie löschen?' : 'Termin löschen?';
  const source = !entireSeries && origin !== day
    ? ' · verschoben vom '+format(origin,{day:'numeric', month:'numeric', year:'numeric'}) : '';
  $('deleteDetails').textContent = task.title+' · '+targetLabel(day)+' · '+timeOf(task, origin)+source;
  const keepsFood = (entireSeries || !task.rule) && Object.values(task.meals || {}).some(items => items.length);
  $('deleteScope').textContent = [entireSeries ? 'Alle Termine dieser Serie werden gelöscht.'
    : task.rule ? 'Die übrigen Termine der Serie bleiben erhalten.' : '',
    keepsFood ? 'Eingetragenes Essen bleibt für Vorschläge erhalten.' : ''].filter(Boolean).join(' ');
  $('confirmDelete').textContent = entireSeries ? 'Serie löschen' : 'Termin löschen';
  $('deletion').showModal();
}
$('removeOccurrence').onclick = () => askDelete(editing, editorOrigin, editorDay);
$('remove').onclick = () => askDelete(editing, editorOrigin, editorDay, true);
$('cancelDelete').onclick = () => $('deletion').close();
$('deletion').addEventListener('close', () => { pendingDelete = null; });
$('confirmDelete').onclick = async () => {
  if (!pendingDelete) return;
  const {task, origin, day, entireSeries} = pendingDelete;
  const button = $('confirmDelete');
  button.disabled = true;
  try {
    let before;
    const result = await write(task.id, current => {
      if (!current || current.title !== task.title || current.time !== task.time ||
          Boolean(current.rule) !== Boolean(task.rule) || !occurrencesOn(current, day).includes(origin)) return undefined;
      before = current;
      return entireSeries ? deleteTask(current) : deleteOccurrence(current, origin, day);
    });
    $('deletion').close();
    if (result === undefined) { alert('Dieser Termin wurde inzwischen geändert. Öffne ihn erneut.'); return; }
    if ($('editor').open) $('editor').close();
    toast(entireSeries ? 'Serie gelöscht' : 'Termin gelöscht',
      () => undoChange(task.id, before, result, 'Löschen rückgängig gemacht'));
  } catch { error(); } finally { button.disabled = false; }
};
$('export').onclick=()=>{
  if(!$('form').reportValidity())return;
  const task=readForm();if(!task)return;
  download(new Blob([calendarFile({...editing, ...task})],{type:'text/calendar;charset=utf-8'}), 'Tagesliste-'+task.start+'.ics');
};
const backupKey = 'daily-tasks:lastBackup';
function renderBackupInfo() {
  const last = localStorage.getItem(backupKey);
  $('backupInfo').textContent = last ? 'Zuletzt gesichert am '+format(last,{day:'numeric', month:'numeric', year:'numeric'}) : 'Noch nicht gesichert';
}
$('exportData').onclick = async () => {
  try {
    download(new Blob([backupFile(await all())],{type:'application/json'}), 'Tagesliste-Sicherung-'+nowKey()+'.json');
    localStorage.setItem(backupKey, nowKey());
    renderBackupInfo();
  } catch { error(); }
};
$('importData').onclick = () => $('importFile').click();
$('importFile').onchange = async () => {
  const file = $('importFile').files[0];
  $('importFile').value = '';
  if (!file) return;
  let rows;
  try { rows = parseBackup(await file.text()); } catch (problem) { alert(problem.message); return; }
  const stored = new Set(tasks.map(task => task.id));
  const replaced = rows.filter(row => stored.has(row.id)).length;
  const question = rows.length+(rows.length === 1 ? ' Eintrag' : ' Einträge')+' aus der Sicherung übernehmen?'
    + (replaced ? ' '+replaced+' vorhandene '+(replaced === 1 ? 'Aufgabe wird' : 'Aufgaben werden')+' durch den Stand der Sicherung ersetzt.' : '')
    + ' Alle anderen Aufgaben bleiben erhalten.';
  if (!confirm(question)) return;
  try {
    await putAll(rows);
    channel?.postMessage('changed');
    requestPersistence();
    await refresh();
    toast('Sicherung übernommen');
  } catch { error(); }
};
renderBackupInfo();
let lastReminder=Date.now()-1000;
function tick(){
  const today=nowKey(), now=Date.now();
  if(today!==observedToday){if(selected===observedToday)selected=today;observedToday=today;render();}
  if(document.hidden){lastReminder=now;return;}
  const due=[];
  for(const k of [today,shift(today,1)])for(const t of tasks){
    if(t.reminder<0)continue;
    for (const origin of occurrencesOn(t,k)) {
      const time = timeOf(t, origin);
      const at=new Date(k+'T'+time+':00').getTime()-60000*t.reminder;
      if (at>Math.max(lastReminder,now-60000) && at<=now && !t.done.includes(origin)) due.push(t.title+' · '+time);
    }
  }
  lastReminder=now;
  if (due.length) {
    const dialog = $('notice'), messages = $('noticeText');
    if (!dialog.open) messages.replaceChildren();
    for (const message of due) messages.append(el('p','',message));
    if (!dialog.open) dialog.showModal();
  }
}
await refresh().catch(error);setInterval(tick,5000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){refresh().then(tick).catch(error);}});
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', {updateViaCache: 'none'}).then(registration => {
    const checkForUpdate = () => {
      if (!document.hidden && navigator.onLine) registration.update().catch(() => {});
    };
    document.addEventListener('visibilitychange', checkForUpdate);
    window.addEventListener('online', checkForUpdate);
    checkForUpdate();
  }).catch(() => toast('Offline-Modus konnte nicht aktiviert werden.'));
}
