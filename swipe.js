// The row follows the finger. Only a separate tap on the exposed action moves the task.
export function setupSwipe(list) {
  let opened, drag, suppressClick = false;
  function show(row, open) {
    row.classList.toggle('revealed', open);
    row.classList.remove('dragging');
    row.style.removeProperty('--offset');
    row.querySelector('.move').inert = !open;
    opened = open ? row : null;
  }
  function close() {
    if (opened) show(opened, false);
  }
  document.addEventListener('pointerdown', event => {
    suppressClick = false;
    if (opened && !opened.contains(event.target)) close();
  }, true);
  // Activate the revealed control on a stationary tap, even if the browser
  // suppresses synthesized clicks immediately after a horizontal gesture.
  let actionTap;
  list.addEventListener('touchstart', event => {
    const button = event.target.closest('.move');
    const touch = event.touches[0];
    actionTap = button && opened?.contains(button) && event.touches.length === 1
      ? {button, x:touch.clientX, y:touch.clientY} : null;
  }, {passive:true});
  list.addEventListener('touchmove', event => {
    if (!actionTap) return;
    const touch = event.touches[0];
    if (Math.hypot(touch.clientX - actionTap.x, touch.clientY - actionTap.y) > 8) actionTap = null;
  }, {passive:true});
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
    if (!row || !event.isPrimary || event.button !== 0 || event.target.closest('.move')) return;
    drag = {row, id:event.pointerId, x:event.clientX, y:event.clientY, open:opened === row, sliding:false};
  });
  list.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.sliding) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      if (Math.abs(dy) >= Math.abs(dx) || (!drag.open && dx > 0)) { drag = null; return; }
      drag.sliding = true;
      drag.row.setPointerCapture(event.pointerId);
      drag.row.classList.add('dragging');
    }
    const width = drag.row.querySelector('.move').offsetWidth;
    const offset = Math.max(-width, Math.min(0, dx - (drag.open ? width : 0)));
    drag.row.style.setProperty('--offset', offset+'px');
  });
  function finish(event) {
    if (!drag || drag.id !== event.pointerId) return;
    if (drag.sliding) {
      const dx = event.clientX - drag.x;
      const open = event.type === 'pointercancel' ? drag.open : drag.open ? dx < 30 : dx < -30;
      show(drag.row, open);
      suppressClick = true;
    }
    drag = null;
  }
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', finish);
  list.addEventListener('click', event => {
    if (suppressClick || (opened?.contains(event.target) && !event.target.closest('.move'))) {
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
