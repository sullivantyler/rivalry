const sections = {
  roster: { selector: '.panel-head h2', minimum: 3 },
  draft: { selector: '.panel-head h2', minimum: 3 },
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
}

export function revealCurrentRoute(nav) {
  if (!nav || nav.scrollWidth <= nav.clientWidth) return;
  const active = nav.querySelector('[aria-current="page"]');
  if (!active) return;
  const delta = active.getBoundingClientRect().left - nav.getBoundingClientRect().left
    + active.clientWidth / 2 - nav.clientWidth / 2;
  nav.scrollLeft = Math.max(0, Math.min(nav.scrollWidth - nav.clientWidth, nav.scrollLeft + delta));
}
