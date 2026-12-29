// Search a snapshot of playable tracks. All text and preferences stay in this view.
window.quickFind = function quickFind(root, api) {
  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  const button = (text, label, action) => {
    const el = make('button', '', text);
    el.type = 'button';
    el.setAttribute('aria-label', label);
    el.onclick = action;
    return el;
  };
  // Keep vowel marks in non-Latin scripts. Ignore Latin accents, case and punctuation.
  const fold = s => String(s ?? '').normalize('NFKD').toLowerCase()
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1').replace(/['’]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
  const library = new Map(api.tracks().map(t => [t.id, t]));
  const ids = rows => [...new Set(rows.map(t => t?.id).filter(id => library.has(id)))];
  const recent = ids(api.recent()), likes = ids(api.likes());
  const groups = [
    ['All', [...new Set([...recent, ...likes, ...library.keys()])]],
    ['Favorites', likes],
    ['Recent', recent]
  ];
  const index = new Map();
  const search = make('input');
  search.type = 'search';
  search.placeholder = 'Song, artist or album';
  search.setAttribute('aria-label', 'Find a song, artist or album');
  search.enterKeyHint = 'go';
  search.autocomplete = 'off';
  search.spellcheck = false;
  const filters = make('div', 'qp-chips');
  filters.setAttribute('role', 'group');
  filters.setAttribute('aria-label', 'Search in');
  const count = make('p', 'qp-note');
  count.setAttribute('role', 'status');
  const list = make('div');
  const more = button('Show more', 'Show more results', () => {
    const first = list.childElementCount;
    page();
    list.children[first]?.firstElementChild.focus({preventScroll:true});
  });
  let group = 0, matches = [];
  groups.forEach(([name], i) => filters.append(button(name, name, () => {
    group = i;
    render();
  })));
  root.replaceChildren(search, filters, count, list, more);

  function page() {
    const start = list.childElementCount;
    for (const id of matches.slice(start, start + 25)) {
      const track = library.get(id);
      const title = track.title || 'Untitled';
      const label = [title, track.artist].filter(Boolean).join(' by ');
      const row = make('div', 'qp-row');
      const play = button('', 'Play ' + label, () => api.play(track));
      play.className = 'qp-info';
      play.style.cssText = 'display:block;text-align:left;background:transparent;padding-inline:2px';
      play.append(make('b', '', title), make('small', '', [track.artist, track.album].filter(Boolean).join(' · ')));
      row.append(play, button('Next', 'Play ' + label + ' next', () => api.add(track, true)),
        button('+', 'Add ' + label + ' to queue', () => api.add(track, false)));
      list.append(row);
    }
    more.hidden = list.childElementCount >= matches.length;
    more.style.display = more.hidden ? 'none' : '';
  }
  let timer, pending=false, playWhenReady=false;
  function render() {
    clearTimeout(timer);
    pending=playWhenReady=false;
    root.scrollTop=0;
    [...filters.children].forEach((b, i) => b.setAttribute('aria-pressed', String(group === i)));
    list.replaceChildren();
    more.hidden=true;
    const query = fold(search.value);
    const tokens = query.split(' ');
    const buckets = [[], [], [], []];
    const [, pool] = groups[group];
    if (!query) matches = pool;
    else {
      // Bound work per event, including the first pass over unindexed titles.
      let cursor=0;
      const scan = () => {
        const deadline=performance.now()+6;
        while(cursor<pool.length){
          if(cursor%64===0 && performance.now()>deadline){
            if(!pending) count.textContent='Searching…';
            pending=true;
            timer=setTimeout(scan,0);
            return;
          }
          const id=pool[cursor++];
          if (!index.has(id)) {
            const track = library.get(id);
            const title = fold(track.title), artist = fold(track.artist);
            const text = [title, artist, fold(track.album)].map(field => field + ' ' + field.replace(/ /g, '')).join(' ');
            index.set(id, {title, artist, text});
          }
          const {title, artist, text} = index.get(id);
          if (!tokens.every(token => text.includes(token))) continue;
          const score = title === query ? 0 : title.startsWith(query) ? 1 : artist.startsWith(query) ? 2 : 3;
          buckets[score].push(id);
        }
        matches=buckets.flat();
        finish();
      };
      scan();
      return;
    }
    finish();
    function finish(){
      pending=false;
      if(playWhenReady && matches.length) return api.play(library.get(matches[0]));
      playWhenReady=false;
      count.textContent = matches.length
      ? matches.length + (matches.length === 1 ? ' song' : ' songs') + ' · Tap a title to play'
      : !pool.length ? ['No playable songs yet.', 'No playable favorites yet.', 'No recent plays available.'][group]
      : 'No matches. Try fewer words or another filter.';
      page();
    }
  }
  search.oninput = render;
  search.onkeydown = event => {
    if (event.isComposing) return;
    if(event.key==='ArrowDown' && list.firstElementChild){
      event.preventDefault();
      event.stopPropagation();
      list.firstElementChild.firstElementChild.focus();
      return;
    }
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    if (pending) {playWhenReady=true;return}
    if (matches.length && !event.repeat) api.play(library.get(matches[0]));
  };
  list.onkeydown = e => {
    if (!e.target.matches('.qp-info') || !['ArrowUp','ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    const row=e.target.parentElement;
    if(e.key==='ArrowUp') (row.previousElementSibling?.firstElementChild || search).focus();
    else {
      if(!row.nextElementSibling && !more.hidden) page();
      row.nextElementSibling?.firstElementChild.focus();
    }
  };
  render();
  search.focus({preventScroll:true});
  return () => {
    clearTimeout(timer);
    [search, filters, count, list, more].forEach(node => node.remove());
  };
};
