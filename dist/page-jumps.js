const sections = {
  roster: { selector: '.panel-head h2', minimum: 3 },
  lab: { selector: '.title-outlook h2, .panel-head h2', minimum: 3 },
  history: { selector: '.panel-head h2', minimum: 3 },
  profile: { selector: '.panel-head h2', minimum: 3 },
  boom: { selector: '.panel-head h2', minimum: 3 },
  players: { selector: '.projection-desk .section-title h2, .panel-head h2', minimum: 2 },
  market: { selector: '.panel-head h2', minimum: 2 },
  rivalries: { selector: '.hero-copy h2, .panel-head h2', minimum: 2 },
};

const shortLabels = new Map([
  ['Drafted roster vs current roster', 'Drafted vs current'],
  ['The lineup desk', 'Lineup desk'],
  ['The player room', 'Player room'],
  ['The road to the trophy', 'Title outlook'],
  ['The road, week by week', 'Weekly paths'],
  ['Lineup hindsight · legally playable points', 'Lineup hindsight'],
  ['The league relationship map', 'Relationship map'],
  ['How close were the closing lines?', 'Closing lines'],
]);

export function jumpSelector(page) {
  return sections[page]?.selector ?? null;
}

export function publicPage(page) {
  return page === 'draft' ? 'roster' : page;
}

export function jumpPageFromHash(hash) {
  const match = /^#section-([a-z]+)-([1-9]\d*)$/.exec(hash);
  return match && sections[match[1]] ? match[1] : null;
}

export function activeJumpIndex(tops, offset) {
  let active = 0;
  tops.forEach((top, index) => { if (top <= offset) active = index; });
  return active;
}

export function tableScrollHint(scrollWidth, clientWidth, scrollLeft) {
  return scrollWidth > clientWidth + 2 && scrollLeft < 2;
}

export function jumpItems(page, titles) {
  const config = sections[page];
  if (!config || titles.length < config.minimum) return [];
  return titles.map((title, index) => ({
    id: `section-${page}-${index + 1}`,
    label: shortLabels.get(title.trim()) ?? title.trim(),
  }));
}

export function enhancePageJumps(root, page) {
  const selector = jumpSelector(page);
  if (!selector) return;
  const headings = [...root.querySelectorAll(selector)];
  const items = jumpItems(page, headings.map((heading) => heading.textContent));
  if (!items.length) return;

  const doc = root.ownerDocument;
  const nav = doc.createElement('nav');
  nav.className = 'page-jumps';
  nav.setAttribute('aria-label', 'On this page');
  const label = doc.createElement('span');
  label.className = 'page-jumps-label';
  label.textContent = 'On this page';
  nav.append(label);
  const track = doc.createElement('div');
  track.className = 'page-jumps-track';
  items.forEach((item, index) => {
    const target = headings[index].closest('section') ?? headings[index];
    target.id = item.id;
    target.tabIndex = -1;
    const link = doc.createElement('a');
    link.href = `#${item.id}`;
    link.textContent = item.label;
    track.append(link);
  });
  nav.append(track);
  const intro = root.querySelector('.page-head, .profile-head');
  if (intro) intro.after(nav);
  else root.prepend(nav);

  const links = [...track.querySelectorAll('a')];
  const targets = items.map((item) => doc.getElementById(item.id));
  const update = () => {
    const offset = nav.getBoundingClientRect().bottom + 12;
    const active = activeJumpIndex(targets.map((target) => target.getBoundingClientRect().top), offset);
    links.forEach((link, index) => {
      if (index === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    const chosen = links[active];
    if (chosen && chosen.offsetLeft < track.scrollLeft) track.scrollLeft = chosen.offsetLeft;
    else if (chosen && chosen.offsetLeft + chosen.offsetWidth > track.scrollLeft + track.clientWidth)
      track.scrollLeft = chosen.offsetLeft + chosen.offsetWidth - track.clientWidth;
  };
  update();
  return update;
}

export function installPageUsability(root, page, win = window) {
  const updateJumps = enhancePageJumps(root, page);
  const wraps = [...root.querySelectorAll('.table-wrap')];
  const updateTables = () => wraps.forEach((wrap) => {
    const overflowing = wrap.scrollWidth > wrap.clientWidth + 2;
    wrap.tabIndex = overflowing ? 0 : -1;
    wrap.classList.toggle('show-scroll-hint', tableScrollHint(wrap.scrollWidth, wrap.clientWidth, wrap.scrollLeft));
  });
  const update = () => { updateJumps?.(); updateTables(); };
  const onScroll = () => updateJumps?.();
  win.addEventListener('scroll', onScroll, { passive: true });
  win.addEventListener('resize', update);
  wraps.forEach((wrap) => wrap.addEventListener('scroll', updateTables, { passive: true }));
  win.requestAnimationFrame(update);
  return () => {
    win.removeEventListener('scroll', onScroll);
    win.removeEventListener('resize', update);
    wraps.forEach((wrap) => wrap.removeEventListener('scroll', updateTables));
  };
}

export function revealCurrentRoute(nav) {
  if (!nav || nav.scrollWidth <= nav.clientWidth) return;
  const active = nav.querySelector('[aria-current="page"]');
  if (!active) return;
  const delta = active.getBoundingClientRect().left - nav.getBoundingClientRect().left
    + active.clientWidth / 2 - nav.clientWidth / 2;
  nav.scrollLeft = Math.max(0, Math.min(nav.scrollWidth - nav.clientWidth, nav.scrollLeft + delta));
}
