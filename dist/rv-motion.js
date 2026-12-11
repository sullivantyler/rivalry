/* RIVALRY motion: card-to-profile expansion, number rolls and card flashes on live score changes.
   Everything here is progressive: reduced-motion users and browsers without the Web Animations API get the plain behaviour. */
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches || typeof Element.prototype.animate !== "function";
const EASE = "cubic-bezier(.2,.8,.2,1)";

/* ---- Score changes ---- */
export function snapshotNumbers(root = document) {
  const map = new Map();
  root.querySelectorAll("[data-rv-num]").forEach((el) => map.set(el.dataset.rvNum, el.textContent.trim()));
  return map;
}
export function rollChanges(prev, root = document) {
  if (!prev || !prev.size || calm()) return;
  root.querySelectorAll("[data-rv-num]").forEach((el) => {
    const before = prev.get(el.dataset.rvNum), after = el.textContent.trim();
    if (before === undefined || before === after) return;
    const up = parseFloat(after) >= parseFloat(before);
    el.classList.add("rv-rolling");
    el.innerHTML = `<span class="rv-roll-old">${before}</span><span class="rv-roll-new">${after}</span>`;
    const dir = up ? 1 : -1, h = 0.9;
    el.querySelector(".rv-roll-old").animate([{ transform: "none", opacity: 1 }, { transform: `translateY(${-dir * h}em)`, opacity: 0 }], { duration: 520, easing: EASE, fill: "forwards" });
    el.querySelector(".rv-roll-new").animate([{ transform: `translateY(${dir * h}em)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 520, easing: EASE, fill: "both" })
      .finished.then(() => { el.classList.remove("rv-rolling"); el.textContent = after; }).catch(() => {});
    const card = el.closest(".rv-player-card, .rv-matchup, .rv-market-card");
    card?.animate([{ boxShadow: `0 0 0 0 ${up ? "rgba(127,227,180,.7)" : "rgba(255,143,143,.6)"}` }, { boxShadow: `0 0 0 6px rgba(0,0,0,0)` }], { duration: 900, easing: EASE });
  });
}

/* ---- Card to profile ---- */
const radius = (el) => parseFloat(getComputedStyle(el).borderTopLeftRadius) || 22;
const inset = (from, box) => `inset(${from.top - box.top}px ${box.right - from.right}px ${box.bottom - from.bottom}px ${from.left - box.left}px round ${radius(from.el)}px)`;
let origin = null;
export function rememberOrigin(card) { origin = card ? { id: card.dataset.player, el: card } : null; }
const rectOf = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, el }; };

export function expandFromCard(dialog) {
  const card = origin?.el;
  origin = card ? { id: origin.id, el: card } : null;
  if (!card || !card.isConnected || calm()) return false;
  const box = dialog.getBoundingClientRect(), from = rectOf(card);
  if (!box.width || !box.height) return false;
  dialog.style.animation = "none";
  dialog.animate([{ clipPath: inset(from, box), opacity: .6 }, { clipPath: `inset(0 0 0 0 round ${radius(dialog)}px)`, opacity: 1 }], { duration: 460, easing: EASE })
    .finished.then(() => { dialog.style.animation = ""; }).catch(() => {});
  document.documentElement.animate([{ "--rv-dim": 0 }, { "--rv-dim": 1 }], { duration: 300 });
  card.animate([{ opacity: 1 }, { opacity: .35 }], { duration: 300, fill: "forwards" }).finished.then(() => {}).catch(() => {});
  return true;
}
function restoreCard(id) {
  document.querySelectorAll(`[data-player="${CSS.escape(id || "")}"]`).forEach((c) => c.getAnimations().forEach((a) => a.cancel()));
}
/* Close with the reverse motion when the profile was opened from a card still on screen. */
/* Mobile bottom sheet: slide down and fade the backdrop, then close. Shared by drag-down, X and Esc. */
export function closeSheet(dialog) {
  const done = () => { dialog.classList.remove("rv-sheet-out"); dialog.style.transition = ""; dialog.style.transform = ""; dialog.close(); restoreCard(origin?.id); origin = null; };
  if (!dialog.open || calm() || !dialog.animate) return done();
  const m = /translateY\((-?[\d.]+)px\)/.exec(dialog.style.transform || "");
  const from = m ? Number(m[1]) : 0;
  dialog.style.transition = "none";
  dialog.classList.add("rv-sheet-out");
  const a = dialog.animate([{ transform: `translateY(${from}px)` }, { transform: "translateY(100%)" }], { duration: 260, easing: EASE, fill: "forwards" });
  a.finished.then(() => { done(); a.cancel(); }).catch(done);
}
export function closeToCard(dialog) {
  const finish = () => { dialog.close(); dialog.style.opacity = ""; restoreCard(origin?.id); origin = null; };
  const card = origin && document.querySelector(`[data-player="${CSS.escape(origin.id || "")}"]`);
  if (dialog.open && !card && matchMedia("(max-width:700px)").matches) return closeSheet(dialog);
  if (!dialog.open || !card || calm()) return finish();
  const box = dialog.getBoundingClientRect(), from = rectOf(card);
  const a = dialog.animate([{ clipPath: `inset(0 0 0 0 round ${radius(dialog)}px)`, opacity: 1 }, { clipPath: inset(from, box), opacity: .5 }], { duration: 340, easing: EASE, fill: "forwards" });
  a.finished.then(() => { finish(); a.cancel(); }).catch(finish);
}
export function installDialogMotion(dialog) {
  dialog.addEventListener("cancel", (e) => { if (dialog.classList.contains("rv-player-dialog") && (origin || matchMedia("(max-width:700px)").matches)) { e.preventDefault(); closeToCard(dialog); } });
  dialog.addEventListener("close", () => { restoreCard(origin?.id); origin = null; });
}

/* ---- Prev/next player inside the profile ---- */
let list = [];
export function setPlayerList(card) {
  const scope = card.closest(".rv-lineup, .rv-prooms");
  list = scope ? [...new Set([...scope.querySelectorAll("[data-player]")].filter((e) => e.offsetParent !== null || e === card).map((e) => e.dataset.player))] : [];
}
export function adjacentPlayer(id, dir) {
  const i = list.indexOf(String(id));
  if (i < 0 || list.length < 2) return null;
  const j = (i + dir + list.length) % list.length;
  const nextId = list[j];
  if (dir) {
    const el = document.querySelector(`[data-player="${CSS.escape(nextId)}"]`);
    origin = el && (el.classList.contains("rv-player-card") || el.classList.contains("rv-prow")) ? { id: nextId, el } : null;
    el?.scrollIntoView?.({ block: "nearest", inline: "center" });
  }
  return { id: nextId, index: j, total: list.length };
}

/* ---- Immersion: tilt + sheen on player cards, team-colour ambience, game-day mode ---- */
const fine = () => matchMedia("(hover:hover) and (pointer:fine)").matches;
export function installImmersion() {
  if (window.__rvImmersion) return;
  window.__rvImmersion = true;
  const root = document.documentElement;
  const dayOn = () => { try { return localStorage.getItem("rivalry-gameday") === "1"; } catch { return false; } };
  root.classList.toggle("rv-gameday", dayOn());
  let card = null;
  document.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || calm() || !fine()) return;
    const c = e.target.closest?.(".rv-pc");
    if (card && card !== c) { card.style.removeProperty("--rx"); card.style.removeProperty("--ry"); card.classList.remove("rv-tilting"); }
    card = c;
    if (!c) return;
    const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    c.classList.add("rv-tilting");
    c.style.setProperty("--rx", ((.5 - y) * 9).toFixed(2) + "deg");
    c.style.setProperty("--ry", ((x - .5) * 11).toFixed(2) + "deg");
    c.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
    c.style.setProperty("--my", (y * 100).toFixed(1) + "%");
  }, { passive: true });
  document.addEventListener("pointerover", (e) => {
    const c = e.target.closest?.(".rv-pc[data-nfl-team]");
    const col = c && getComputedStyle(c).getPropertyValue("--team").trim();
    root.style.setProperty("--rv-amb", col || "transparent");
  });
  document.addEventListener("pointerleave", () => root.style.setProperty("--rv-amb", "transparent"));
}
export function toggleGameDay() {
  const on = !document.documentElement.classList.contains("rv-gameday");
  document.documentElement.classList.toggle("rv-gameday", on);
  try { localStorage.setItem("rivalry-gameday", on ? "1" : "0"); } catch {}
  document.querySelectorAll("[data-action=gameday]").forEach((b) => b.setAttribute("aria-pressed", String(on)));
  return on;
}
