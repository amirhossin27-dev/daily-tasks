// A short drag reveals a button. Releasing beyond half a row activates it.
export function setupSwipe(list) {
  let opened, drag, suppressClick = false;
  function show(row, side) {
    row.classList.toggle('revealed', side !== 0);
    row.classList.toggle('reveal-delete', side === 1);
    row.classList.remove('dragging','armed');
    delete row.dataset.swipe;
    row.style.removeProperty('--offset');
    row.querySelector('.move').inert = side !== -1;
    row.querySelector('.erase').inert = side !== 1;
    opened = side ? row : null;
  }
  function close() {
    if (opened) show(opened, 0);
  }
  document.addEventListener('pointerdown', event => {
    suppressClick = false;
    if (opened && !opened.contains(event.target)) close();
  }, true);
  // Activate the revealed control on a stationary tap, even if the browser
  // suppresses synthesized clicks immediately after a horizontal gesture.
  let actionTap;
  list.addEventListener('touchstart', event => {
    const button = event.target.closest('.swipe-action');
    const touch = event.touches[0];
    actionTap = button && opened?.contains(button) && event.touches.length === 1
      ? {button, x:touch.clientX, y:touch.clientY} : null;
  }, {passive:true});
  list.addEventListener('touchmove', event => {
    if (drag?.sliding && event.cancelable) event.preventDefault();
    if (!actionTap) return;
    const touch = event.touches[0];
    if (Math.hypot(touch.clientX - actionTap.x, touch.clientY - actionTap.y) > 8) actionTap = null;
  }, {passive:false});
  list.addEventListener('touchcancel', () => { actionTap = null; });
  list.addEventListener('touchend', event => {
    if (!actionTap) return;
    const {button} = actionTap;
    actionTap = null;
    if (!opened?.contains(button) || !event.cancelable) return;
    event.preventDefault();
    button.click();
  }, {passive:false});
  list.addEventListener('pointerdown', event => {
    const row = event.target.closest('li');
    if (!row || !event.isPrimary || event.button !== 0 || event.target.closest('.swipe-action')) return;
    const side = opened === row ? (row.classList.contains('reveal-delete') ? 1 : -1) : 0;
    drag = {row, id:event.pointerId, x:event.clientX, y:event.clientY, side, sliding:false,
      width:row.clientWidth, startOffset:side * row.querySelector('.move').offsetWidth};
  });
  list.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    // A row lifted for reordering moves vertically only.
    if (list.classList.contains('reordering') && !drag.sliding) { drag = null; return; }
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.sliding) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      if (Math.abs(dy) >= Math.abs(dx)) { drag = null; return; }
      drag.sliding = true;
      drag.row.setPointerCapture(event.pointerId);
      drag.row.classList.add('dragging');
    }
    const offset = Math.max(-drag.width, Math.min(drag.width, dx + drag.startOffset));
    drag.row.dataset.swipe = offset < 0 ? 'move' : 'erase';
    drag.row.classList.toggle('armed', Math.abs(offset) >= drag.width / 2);
    drag.row.style.setProperty('--offset', offset+'px');
  });
  function finish(event) {
    if (!drag || drag.id !== event.pointerId) return;
    const gesture = drag;
    drag = null;
    if (!gesture.sliding) return;
    const {row, side, startOffset, width} = gesture;
    const dx = event.clientX - gesture.x;
    const offset = dx + startOffset;
    if (event.type === 'pointercancel') {
      show(row, side);
    } else if (Math.abs(offset) >= width / 2) {
      const direction = Math.sign(offset);
      show(row, direction);
      row.querySelector(direction < 0 ? '.move' : '.erase').click();
      close();
    } else {
      show(row, Math.abs(offset) >= 30 ? Math.sign(offset) : 0);
    }
    suppressClick = true;
  }
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', finish);
  list.addEventListener('click', event => {
    // Keyboard and assistive activation have no pointer click count.
    if (event.detail === 0) return;
    if (suppressClick || (opened?.contains(event.target) && !event.target.closest('.swipe-action'))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!suppressClick) close();
      suppressClick = false;
    }
  }, true);
  list.addEventListener('keydown', event => { if (event.key === 'Escape' && opened) {
    opened.querySelector('.task').focus();
    close();
  }});
  return () => { close(); drag = null; };
}
