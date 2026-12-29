// Manual queue positions matter: two appearances of the same song are separate picks.
window.quickQueue = (root, api) => {
  let tracks = [], ids = [], undo = null, expanded = -1, editing = false;
  const same = (a,b) => a.length === b.length && a.every((id,i) => id === b[i]);
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  function button(label, action, title) {
    const b = el('button', '', label);
    b.type = 'button';
    b.onclick = action;
    if (title) { b.setAttribute('aria-label', title); b.title = title; }
    return b;
  }
  const top = el('div','qp-chips');
  const add = button('Add songs', () => api.tab('find'));
  const revert = button('Undo', () => {
    if (undo) apply(undo.before, undo.index, 'Change undone.', false);
  });
  const form = el('form');
  const name = el('input');
  name.placeholder = 'Playlist name';
  name.maxLength = 80;
  name.setAttribute('aria-label', name.placeholder);
  const save = button('Save playlist', () => {
    form.hidden = !form.hidden;
    save.setAttribute('aria-expanded', String(!form.hidden));
    if (!form.hidden) name.focus();
  });
  save.setAttribute('aria-expanded','false');
  const submit = el('button', 'qp-primary', 'Save');
  submit.type = 'submit';
  const hint = el('p','qp-note');
  form.append(name, hint, submit);
  form.hidden = true;
  form.onsubmit = e => {
    e.preventDefault();
    const fresh = api.queue();
    if (!same(ids, fresh.map(t => t.id))) return stale();
    const available = fresh.filter(t => !t.unavailable);
    if (!available.length) return stale();
    api.save(name.value.trim() || 'Up next', available);
    form.hidden = true;
    save.setAttribute('aria-expanded','false');
    name.value = '';
    save.focus();
    status.textContent = 'Playlist saved · ' + available.length + ' tracks';
  };
  const status = el('p','qp-note');
  status.setAttribute('role','status');
  const list = el('div');
  top.append(add, save, revert);
  root.replaceChildren(top, form, status, list);

  function stale() {
    undo = null;
    expanded = -1;
    render('The queue changed. Review the updated order and try again.');
  }
  function apply(next, index, message, remember = true) {
    const before = ids.slice();
    editing = true;
    let success;
    try { success = api.replace(before.slice(), next); }
    finally { editing = false; }
    if (!success) return stale();
    undo = remember ? {before, after:next.slice(), index:expanded} : null;
    expanded = index;
    render(message);
    (list.children[expanded]?.querySelector('button') || (undo ? revert : add)).focus();
  }
  function move(i, to) {
    const next = ids.slice();
    next.splice(to, 0, next.splice(i, 1)[0]);
    apply(next, to, 'Moved to position ' + (to+1) + '.');
  }
  function render(message) {
    tracks = api.queue();
    const fresh = tracks.map(t => t.id);
    if (!same(ids, fresh) && !editing && !message) expanded = -1;
    if (undo && !same(undo.after, fresh)) undo = null;
    ids = fresh;
    revert.disabled = !undo;
    const playable = tracks.filter(t => !t.unavailable).length;
    save.disabled = !playable;
    if (!playable) { form.hidden = true; save.setAttribute('aria-expanded','false'); }
    hint.textContent = playable + ' playable · repeats kept' +
      (playable < tracks.length ? ' · unavailable tracks omitted' : '');
    status.textContent = message || (tracks.length
      ? tracks.length + ' queued · Tap Edit to reorder or remove.'
      : 'Your queue is empty. Add a song to play it next.');
    const fragment = document.createDocumentFragment();
    tracks.forEach((t,i) => {
      const item = el('div');
      const row = el('div','qp-row');
      const info = el('div','qp-info');
      const title = t.title || 'Unknown track';
      info.append(el('b','',title), el('small','',[t.unavailable ? 'Unavailable' : '',t.artist].filter(Boolean).join(' · ')));
      const edit = button(expanded === i ? 'Done' : 'Edit', () => {
        expanded = expanded === i ? -1 : i;
        render();
        list.children[i]?.querySelector('button')?.focus({preventScroll:true});
      }, (expanded === i ? 'Done editing ' : 'Edit ') + (i+1) + ' · ' + title);
      edit.setAttribute('aria-expanded',String(i === expanded));
      row.append(el('span','qp-note',String(i+1)),info,edit);
      item.append(row);
      if (expanded === i) {
        const actions = el('div','qp-chips');
        const first = button('Play next', () => move(i,0), 'Move to front of queue');
        const up = button('↑', () => move(i,i-1), 'Move up');
        const down = button('↓', () => move(i,i+1), 'Move down');
        first.disabled = up.disabled = i === 0;
        down.disabled = i === ids.length-1;
        const remove = button('Remove', () => {
          const next = ids.slice();
          next.splice(i,1);
          apply(next,-1,'Removed ' + title + '. Undo to restore.');
        });
        actions.append(first,up,down,remove);
        item.append(actions);
      }
      fragment.append(item);
    });
    list.replaceChildren(fragment);
  }
  const refresh = () => { if (!editing) render(); };
  window.addEventListener('quickqueuechange',refresh);
  render();
  return () => window.removeEventListener('quickqueuechange',refresh);
};
