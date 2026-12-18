import {dropTime} from './model.js?v=13';

// Hold a row still for a moment to lift it, then drag it up or down.
// The row takes the time between its new neighbors; onDrop(row, time) saves it.
const holdDelay = 400, slop = 8, edge = 70;
const timeOfRow = row => row?.querySelector('time')?.dateTime || null;

export function setupReorder(list, onDrop) {
  let pending = null, lift = null, suppressClick = false, scrolling = 0;
  const cancelPending = () => { if (pending) clearTimeout(pending.timer); pending = null; };

  list.addEventListener('pointerdown', event => {
    suppressClick = false;
    if (!event.isPrimary || event.button !== 0 || lift) return;
    const row = event.target.closest('li');
    if (!row || row.classList.contains('revealed') || event.target.closest('.swipe-action') || list.children.length < 2) return;
    cancelPending();
    pending = {row, id:event.pointerId, x:event.clientX, y:event.clientY, timer:setTimeout(start, holdDelay)};
  });

  function start() {
    const {row, id, y} = pending;
    pending = null;
    if (!row.isConnected || row.classList.contains('dragging')) return;
    const rows = [...list.children], index = rows.indexOf(row), rect = row.getBoundingClientRect();
    const clock = row.querySelector('time');
    lift = {row, id, index, target:index, startY:y, lastY:y, scrollStart:window.scrollY, height:rect.height,
      top:rect.top + window.scrollY, clock, originalText:clock?.textContent, originalTime:timeOfRow(row), time:null,
      others:rows.filter(other => other !== row).map(other => {
        const box = other.getBoundingClientRect();
        return {row:other, middle:box.top + window.scrollY + box.height / 2};
      })};
    try { row.setPointerCapture(id); } catch { /* The pointer may already be gone. */ }
    list.classList.add('reordering');
    row.classList.add('lifted');
    navigator.vibrate?.(10);
    move(y);
  }

  function move(clientY) {
    lift.lastY = clientY;
    const offset = clientY - lift.startY + window.scrollY - lift.scrollStart;
    lift.row.style.setProperty('--lift', offset+'px');
    const center = lift.top + offset + lift.height / 2;
    const target = lift.others.filter(other => other.middle < center).length;
    lift.others.forEach((other, i) => {
      const shift = i < lift.index && i >= target ? lift.height : i >= lift.index && i < target ? -lift.height : 0;
      other.row.style.setProperty('--shift', shift+'px');
    });
    lift.target = target;
    lift.time = target === lift.index ? null
      : dropTime(timeOfRow(lift.others[target - 1]?.row), timeOfRow(lift.others[target]?.row));
    const changed = Boolean(lift.time && lift.time !== lift.originalTime);
    if (lift.clock) {
      lift.clock.classList.toggle('changed', changed);
      lift.clock.dataset.was = lift.originalText;
      lift.clock.textContent = changed ? lift.time : lift.originalText;
    }
    autoScroll(clientY);
  }

  // Scroll the page while the row is held near the top or bottom edge.
  function autoScroll(clientY) {
    const speed = clientY < edge ? -(edge - clientY) / 4 : clientY > innerHeight - edge ? (clientY - innerHeight + edge) / 4 : 0;
    cancelAnimationFrame(scrolling);
    if (!speed || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    scrolling = requestAnimationFrame(() => {
      if (!lift) return;
      window.scrollBy(0, speed);
      move(lift.lastY);
    });
  }

  function reset() {
    cancelAnimationFrame(scrolling);
    const {row, clock, originalText, others} = lift;
    list.classList.remove('reordering');
    row.classList.remove('lifted');
    row.style.removeProperty('--lift');
    for (const other of others) other.row.style.removeProperty('--shift');
    if (clock) { clock.classList.remove('changed'); clock.textContent = originalText; delete clock.dataset.was; }
    lift = null;
  }

  list.addEventListener('pointermove', event => {
    if (pending && pending.id === event.pointerId &&
        Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > slop) cancelPending();
    if (lift && lift.id === event.pointerId) move(event.clientY);
  });
  // Without this the page would scroll instead of moving the lifted row.
  list.addEventListener('touchmove', event => { if (lift && event.cancelable) event.preventDefault(); }, {passive:false});
  list.addEventListener('contextmenu', event => { if (pending || lift) event.preventDefault(); });
  window.addEventListener('scroll', () => { if (pending) cancelPending(); }, {passive:true});

  function finish(event) {
    if (pending?.id === event.pointerId) cancelPending();
    if (!lift || lift.id !== event.pointerId) return;
    const {row, time, originalTime} = lift;
    reset();
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 400);
    if (event.type !== 'pointercancel' && time && time !== originalTime) onDrop(row, time);
  }
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', finish);
  // Releasing a lifted row must not open the task underneath the finger.
  list.addEventListener('click', event => {
    if (!suppressClick) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  return () => { cancelPending(); if (lift) reset(); };
}
