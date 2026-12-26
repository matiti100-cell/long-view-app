"use strict";
const $ = (s, r = document) => r.querySelector(s), main = $("#main");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const href = u => /^https?:\/\//.test(u || "") ? esc(u) : "#";
const ok = v => v !== null && v !== undefined && isFinite(v);
const pct = (v, d = 0) => ok(v) ? (v * 100).toFixed(d).replace(/^-/, "−") + "%" : "–";
const sgn = (v, d = 1) => ok(v) ? (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(d) + "%" : "–";
const usd = v => ok(v) ? "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "–";
const big = v => { if (!ok(v)) return "–"; const a = Math.abs(v), [d, s] = a >= 1e12 ? [1e12, "T"] : a >= 1e9 ? [1e9, "B"] : [1e6, "M"]; return (v < 0 ? "−" : "") + "$" + (a / d).toFixed(a / d < 100 ? 1 : 0) + s; };
const dir = v => v > 0 ? "up" : v < 0 ? "down" : "";
const tag = r => `<span class="tag ${r || "None"}">${r || "Not rated"}</span>`;
const day = d => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const ago = ts => { const h = (Date.now() / 1000 - ts) / 3600; return h < 1 ? "under an hour ago" : h < 24 ? Math.round(h) + "h ago" : Math.round(h / 24) + "d ago"; };
const x = v => v.toFixed(2) + "×";
const slug = t => t.replace(".", "-"), files = {};
const file = n => files[n] ||= LOCK.read(n).catch(e => { delete files[n]; throw e; });
/* The watchlist starts as the one on the Mac. Changes made here are remembered on this phone only. */
let mine; try { mine = JSON.parse(localStorage.getItem("longview-watch")); } catch {}
async function watched() { return Array.isArray(mine) ? mine : (await file("core")).today.watch.map(r => r.t); }
async function get(u) {
  const c = await file("core"), p = u.split("/").slice(2);
  if (p[0] === "today") { const w = await watched(), by = new Map([...c.today.watch, ...c.stocks].map(r => [r.t, r])); return { ...c.today, watch: w.map(t => c.today.watch.find(r => r.t === t) || by.get(t)).filter(Boolean) }; }
  if (p[0] === "stocks") return { rows: c.stocks };
  if (p[0] !== "stock") return c[p[0]];
  const t = decodeURIComponent(p[1]), k = c.stocks.find(r => slug(r.t) === slug(t))?.t || t, s = (await file("companies-" + (/[A-Z]/.test(k[0]) ? k[0] : "A")))[k];
  if (!s) throw new Error("That company isn't in the phone edition. Look it up in the app on your Mac.");
  return { ...s, ...c.shared, spy: c.spy, watched: (await watched()).includes(k) };
}
async function post(u, b) { const w = (await watched()).filter(t => t !== b.t); if (b.on) w.push(b.t); mine = w; try { localStorage.setItem("longview-watch", JSON.stringify(w)); } catch {} return { watch: w }; }
const newsRow = n => `<div><a href="${href(n.link)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a><div class="small mute">${[n.source, n.ts ? ago(n.ts) : "", n.kind && n.kind !== "General" ? n.kind : ""].filter(Boolean).map(esc).join(" · ")}</div></div>`;

const co = s => s.replace(/,? (Inc|Corporation|Corp|Company|Co|Ltd|Limited|plc|N\.?V)\b\.?.*$/i, "").replace(/^The /, "");
/* The lead story: a real rating change first, then a serious warning on a leader, then the top score */
function leadStory(d) {
  const all = [...d.picks, ...d.held], w = new Set(d.watch.map(r => r.t)), ch = [...d.changes.items].sort((a, b) => w.has(b.t) - w.has(a.t))[0];
  if (ch) return { t: ch.t, name: ch.name, tag: ch.now, h: `${co(ch.name)} ${ch.up ? "raised" : "cut"} to ${ch.now}`, p: `${ch.why} ${ch.s0 === ch.s1 ? `Its score is unchanged at ${ch.s1}, but a new concern affects the rating.` : `The score moved from ${ch.s0} to ${ch.s1} since ${day(d.changes.since)}.`}` };
  const s = d.held.find(r => (r.warn || []).some(x => x.level === "serious"));
  if (s) return { t: s.t, name: s.name, tag: s.rating, h: `${co(s.name)} scores ${s.score} but stays at Hold`, p: s.limits.map(l => /^(Notified|Told|Filed|Received|Changed|Took) /.test(l) ? co(s.name) + " " + l[0].toLowerCase() + l.slice(1) : l).join(" ") + " The rating can't rise until that is settled." };
  const b = all[0];
  return b && { t: b.t, name: b.name, tag: b.rating, h: `${co(b.name)} leads the list with a score of ${b.score}`, p: [b.good[0], b.bad[0]].filter(Boolean).join(" ") };
}
function read(d) {
  const sp = d.market.find(m => m.s === ".SPX"), v = d.market.find(m => m.s === ".VIX"), out = [];
  if (sp) out.push(`The S&P 500 last stood at ${Math.round(sp.v).toLocaleString()}, ${sp.chg >= 0 ? "up" : "down"} ${Math.abs(sp.chg).toFixed(1)}% on the day` + (ok(sp.off) ? sp.off > -.01 ? " and near its high for the year." : ` and ${pct(-sp.off)} below its high for the year.` : "."));
  if (d.rates) { const c = d.rates.y10 - d.rates.y10_year_ago; out.push(`A 10-year Treasury pays ${d.rates.y10.toFixed(2)}%${Math.abs(c) >= .15 ? `, ${c > 0 ? "up" : "down"} from ${d.rates.y10_year_ago.toFixed(2)}% a year ago` : ""}, so a stock has to promise more than that to be worth the risk.`); }
  if (d.median_fpe) out.push(`The typical large company costs ${d.median_fpe.toFixed(0)} times next year's expected profit.`);
  if (v && v.v > 28) out.push("Markets are unusually jumpy right now.");
  return out.join(" ");
}
const cents = v => "$" + v.toFixed(2), plus = v => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v * 100).toFixed(0) + "¢";
function labHtml(L) {
  if (!L.day) return `<p>The first round of testing runs after today's update. Check back in a few minutes.</p>`;
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length, t = L.table;
  return `<p class="lead">Once a week this app looks for better ways to score stocks. It tries ${L.tried} other sets of rules on ${L.start_years.length} past years and follows the top picks for three years each. It switches only when a new set passes three checks.</p>
  <div class="note"><p><b>${day(L.day)}: ${L.adopted ? "the rules changed." : "no change."}</b> The best alternative was “${esc(L.lead.name)}”. ${L.adopted ? "It passed every check, so ratings now use it." : "It didn't pass every check, so the current rules stay."}</p></div>
  <div class="card list">${L.tests.map(q => `<div class="head"><span>${esc(q.q)}</span><span><b class="${q.ok ? "up" : "down"}">${q.ok ? "Passed" : "Not passed"}</b> <span class="mute">${esc(q.a.replace(/^-/, "−"))}</span></span></div>`).join("")}</div>
  <p style="margin-top:14px">The checks are strict because trying many rules always turns up one that looks good by luck.</p>
  <h2>How the picks did</h2><p>What one dollar became after three years, on average, for the top-scoring companies chosen at the end of each year.</p>
  <div class="card tbl"><table><thead><tr><th>Chosen in</th>${L.start_years.map(y => `<th>${y}</th>`).join("")}<th>Average</th></tr></thead><tbody>${[["Rules in use", L.current], ["Best alternative", L.lead.gains], ["S&P 500", L.spy]].map(([n, a]) => `<tr><td>${n}</td>${a.map(v => `<td>${cents(v)}</td>`).join("")}<td><b>${cents(avg(a))}</b></td></tr>`).join("")}</tbody></table></div>
  <h2>This app's real picks</h2>${L.live.length ? `<p>How each month's Buys have done since, against the S&P 500 over the same days.</p><div class="card tbl"><table><thead><tr><th>Rated on</th><th>Buys</th><th>Average change</th><th>S&P 500</th></tr></thead><tbody>${L.live.map(r => `<tr><td>${day(r.day)}</td><td>${r.n}</td><td class="${dir(r.buys)}">${sgn(r.buys * 100)}</td><td>${sgn(r.spy * 100)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="mute">The record starts with this app's first week. After that, every month's Buys are tracked here against the S&P 500. This is the fairest test, because nobody can know the answer in advance.</p>`}
  <h2>Everything it tried</h2><details class="card pad"><summary>${L.tried} alternatives, best first</summary><div class="tbl" style="margin-top:12px"><table><thead><tr><th>Rules</th><th>$1 became</th><th>Against current rules</th><th>Years better</th></tr></thead><tbody>${t.map(r => `<tr><td>${esc(r.name)}</td><td>${cents(r.avg)}</td><td>${r.name === "Rules in use" ? "–" : plus(r.margin)}</td><td>${r.name === "Rules in use" ? "–" : r.wins + " of " + L.start_years.length}</td></tr>`).join("")}</tbody></table></div></details>
  ${L.log.length > 1 || L.changes.length ? `<h2>Research log</h2><div class="card list">${L.log.slice(0, 12).map(l => `<div class="head"><span>${l.adopted ? "Changed to" : "Kept the rules. Best alternative:"} “${esc(l.lead)}”</span><span class="mute small">${day(l.day)}</span></div>`).join("")}</div>` : ""}
  <h2>Where the ideas come from</h2><p>The ingredients being tested come from published studies: <a href="https://www.nber.org/papers/W15940" target="_blank" rel="noopener noreferrer">gross profit on assets</a> and <a href="https://alphaarchitect.com/2023/03/research-and-development/" target="_blank" rel="noopener noreferrer">research spending</a>, along with slow expansion and price momentum. <a href="https://econpapers.repec.org/RePEc:bla:jfinan:v:71:y:2016:i:1:p:5-32" target="_blank" rel="noopener noreferrer">Another study</a> found that such signals weaken after they are published, which is why the app checks them again and doesn't take them on trust.</p>
  <p class="small mute">Companies that have since left the stock market are missing from these tests. Returns leave out dividends, and gains are capped at five times so one stock can't decide a result.</p>`;
}
async function research() {
  const [s, L] = await Promise.all([get("/api/study"), get("/api/lab")]), W = n => s.windows.find(w => w.name === n), T = W("2016-2026"), A = W("2016-2021"), B = W("2021-2026"), dr = T.drivers;
  const f = (k, v) => { const m = s.labels[k][2]; return m === "pct" ? pct(v) : m === "n" ? v + " of 3" : v.toFixed(1) + "×"; };
  const edge = (w, k) => { const t = w.traits.find(q => q.k === k); return t ? t.best.beat - t.worst.beat : null; };
  const pts = v => ok(v) ? (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v * 100).toFixed(0) : "–";
  const rows = T.traits.map(t => ({ k: t.k, a: edge(A, t.k), b: edge(B, t.k), t })).sort((p, q) => Math.min(q.a, q.b) - Math.min(p.a, p.b));
  const past = `<p class="lead">This takes every US company with over $2 billion in sales that was listed in late 2016 or late 2021, and compares what its reports showed then with what its shares did next. Disappointments count as well as successes.</p>
  <h2>What drove the biggest winners</h2><p>Among the 40 best performers from 2016 to 2026, the typical one rose ${dr.x.toFixed(0)}×. That came from these things multiplying together:</p>
  <div class="strip"><div><span>Sales grew</span><b>${dr.rev.toFixed(1)}×</b></div><div><span>Profit margin grew</span><b>${dr.mar.toFixed(1)}×</b></div><div><span>Price per dollar of profit grew</span><b>${dr.mult.toFixed(1)}×</b></div><div><span>Effect of fewer shares</span><b>${dr.sh.toFixed(1)}×</b></div></div>
  <p style="margin-top:14px">Growth alone wasn't enough. The big winners also became much more profitable, and investors came to pay more for each dollar of profit. That last part depends on mood, and nothing in the accounts predicted it reliably.</p>
  <h2>Could you have spotted them early?</h2><p>Mostly no. The numbers show how much more often the best fifth on each trait beat the S&P 500 than the worst fifth, in percentage points. A trait is only useful if it helped in both periods.</p>
  <div class="card tbl"><table><thead><tr><th>Trait at the start</th><th>2016–2021</th><th>2021–2026</th><th class="l">Held up?</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(s.labels[r.k][0])}</td><td>${pts(r.a)}</td><td>${pts(r.b)}</td><td class="l">${r.a >= .05 && r.b >= .05 ? "Yes" : r.a > 0 && r.b > 0 ? "Weakly" : "No"}</td></tr>`).join("")}</tbody></table></div>
  <p style="margin-top:14px">Heavy research spending held up best, but it largely marks out technology and drug companies, which had an exceptional decade.</p>
  <h2>Would this app's Buys have won?</h2><p>The same scoring rules, using only reports already filed at the start of each period. Figures show what one dollar became on average.</p>
  <div class="card tbl"><table><thead><tr><th>Period</th><th>Rated Buy</th><th>Rated Hold</th><th>Rated Avoid</th><th>S&P 500</th><th>Buys that beat it</th><th>Buys that lost money</th></tr></thead><tbody>${s.backtest.map(b => `<tr><td>${b.name.replace("-", "–")}</td>${["Buy", "Hold", "Avoid"].map(k => `<td>$${b.groups[k].mean.toFixed(2)}</td>`).join("")}<td><b>$${b.bench.toFixed(2)}</b></td><td>${pct(b.groups.Buy.beat)}</td><td>${pct(b.groups.Buy.lost)}</td></tr>`).join("")}</tbody></table></div>
  <p style="margin-top:14px">The Buys trailed the S&P 500 in every period and did not reliably beat the Holds. The score is a good way to read a company quickly. It is not a proven way to beat the market.</p>
  <h2>The names</h2><div class="two"><div class="card pad"><h3>Biggest winners, 2016–2026</h3>${mini(T.winners.slice(0, 10))}</div><div class="card pad"><h3>Looked just as good, then disappointed</h3><p class="small mute">Sales growing over 10% a year and high returns on capital in 2015.</p>${mini(T.flops.slice(0, 8))}</div></div>
  <h2>Limits of this study</h2><p>${T.base.gone} of the ${T.base.gone + T.base.n + T.base.noprice} companies from 2016 are no longer listed, so their results are missing. Some were bought at a good price and some failed. Returns leave out dividends, for the companies and the index alike. The test of the Buys covers the numbers only, not the checks on news, filings, latest quarter and forecasts. Two periods from one decade is a small sample.</p>`;
  showResearch(labHtml(L), past);
}
const tidy = s => s === s.toUpperCase() || / [A-Z]{4,}/.test(s) ? s.toLowerCase().replace(/(^|[ .&-])[a-z]/g, c => c.toUpperCase()) : s;
const mini = l => `<table><tbody>${l.map(r => `<tr><td><b>${esc(r.t)}</b> <span class="mute">${esc(tidy(r.name).length > 24 ? tidy(r.name).slice(0, 23) + "…" : tidy(r.name))}</span></td><td>${r.x.toFixed(r.x < 10 ? 1 : 0)}×</td></tr>`).join("")}</tbody></table>`;

function tipOn(el, fn) { const t = $("#tip"); el.onpointermove = e => { const h = fn(e); if (!h) { t.hidden = true; return; } t.innerHTML = h; t.hidden = false; t.style.left = Math.min(e.clientX + 14, innerWidth - t.offsetWidth - 8) + "px"; t.style.top = e.clientY + 16 + "px"; }; el.onpointerleave = () => { t.hidden = true; el.querySelector(".cross")?.setAttribute("opacity", 0); }; }
function lineChart(el, a, b, name) {
  const W = Math.max(300, el.clientWidth || 1000), H = W < 520 ? 230 : 290, L = 52, R = 14, T = 12, B = 28, m = new Map(b);
  let last = null; const d = a.map(([t, v]) => { if (m.has(t)) last = m.get(t); return [t, v, last]; }).filter(r => r[2]);
  if (d.length < 5) { el.innerHTML = `<p class="mute">Not enough price history to chart.</p>`; return; }
  const p0 = d[0][1], s0 = d[0][2], pts = d.map(r => [r[0], r[1] / p0 * 100, r[2] / s0 * 100, r[1]]), all = pts.flatMap(r => [r[1], r[2]]);
  const lo = Math.log(Math.min(...all) * .95), hi = Math.log(Math.max(...all) * 1.05), X = i => L + i / (pts.length - 1) * (W - L - R), Y = v => T + (hi - Math.log(v)) / (hi - lo) * (H - T - B);
  let ticks = [1, 2.5, 5, 10, 25, 50, 100, 200, 400, 800, 1600, 3200, 6400, 12800].filter(v => Math.log(v) > lo && Math.log(v) < hi); if (ticks.length < 4) ticks = [25, 35, 50, 75, 100, 150, 200, 300, 400, 600, 800, 1200].filter(v => Math.log(v) > lo && Math.log(v) < hi);
  const yrs = []; pts.forEach((p, i) => { const y = p[0].slice(0, 4); if (i && y !== pts[i - 1][0].slice(0, 4)) yrs.push([i, y]); }); const step = Math.ceil(yrs.length / Math.floor(W / 62));
  const path = k => pts.map((p, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(p[k]).toFixed(1)).join("");
  el.innerHTML = `<div class="legend"><span><i style="background:var(--s1)"></i>${esc(name)} (${x(pts.at(-1)[1] / 100)})</span><span><i style="background:var(--s2)"></i>S&P 500 fund (${x(pts.at(-1)[2] / 100)})</span></div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Growth of $100 in ${esc(name)} and the S&P 500 since ${pts[0][0]}">${ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">$${v.toLocaleString()}</text>`).join("")}${yrs.filter((_, i) => i % step === 0).map(([i, y]) => `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${y}</text>`).join("")}<path d="${path(2)}" fill="none" stroke="var(--s2)" stroke-width="2" stroke-linejoin="round"/><path d="${path(1)}" fill="none" stroke="var(--s1)" stroke-width="2" stroke-linejoin="round"/><line class="cross" y1="${T}" y2="${H - B}" stroke="var(--ink2)" opacity="0"/></svg><p class="small mute">What $100 became, before dividends. Each step up the scale is the same percentage gain.</p>`;
  const svg = $("svg", el); tipOn(svg, e => { const r = svg.getBoundingClientRect(), i = Math.round(((e.clientX - r.left) / r.width * W - L) / (W - L - R) * (pts.length - 1)); if (i < 0 || i >= pts.length) return ""; const c = $(".cross", svg); c.setAttribute("x1", X(i)); c.setAttribute("x2", X(i)); c.setAttribute("opacity", 1); const p = pts[i]; return `<b>${day(p[0])}</b><br>${esc(name)}: $${p[1].toFixed(0)} (share price ${usd(p[3])})<br>S&P 500 fund: $${p[2].toFixed(0)}`; });
}
function barChart(el, data, title) {
  const v = data.filter(d => ok(d.v)); if (v.length < 3) { el.innerHTML = `<h3>${title}</h3><p class="mute">Not reported.</p>`; return; }
  const W = Math.max(280, el.clientWidth || 460), H = 190, T = 18, B = 24, mx = Math.max(0, ...v.map(d => d.v)), mn = Math.min(0, ...v.map(d => d.v)), Y = q => T + (mx - q) / (mx - mn || 1) * (H - T - B), w = W / v.length, bw = Math.min(30, w - 6);
  el.innerHTML = `<h3>${title}</h3><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${title} by year">${v.map((d, i) => { const cx = i * w + w / 2, y = Math.min(Y(d.v), Y(0)), h = Math.max(1, Math.abs(Y(d.v) - Y(0))), r = Math.min(4, h), up = d.v >= 0, l = cx - bw / 2, e = cx + bw / 2; return `<g data-i="${i}"><rect x="${i * w}" y="0" width="${w}" height="${H}" fill="transparent"/><path fill="var(--s1)" d="${up ? `M${l} ${y + h}V${y + r}Q${l} ${y} ${l + r} ${y}H${e - r}Q${e} ${y} ${e} ${y + r}V${y + h}Z` : `M${l} ${y}V${y + h - r}Q${l} ${y + h} ${l + r} ${y + h}H${e - r}Q${e} ${y + h} ${e} ${y + h - r}V${y}Z`}"/>${i === v.length - 1 || i === 0 ? `<text x="${Math.min(W - 22, Math.max(22, cx))}" y="${up ? y - 5 : y + h + 13}" text-anchor="middle">${big(d.v)}</text>` : ""}<text x="${cx}" y="${H - 4}" text-anchor="middle">${String(d.y).slice(2).padStart(3, "’")}</text></g>`; }).join("")}<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--line)"/></svg>`;
  tipOn($("svg", el), e => { const g = e.target.closest("g[data-i]"); if (!g) return ""; const d = v[g.dataset.i]; return `<b>Fiscal ${d.y}</b><br>${title}: ${big(d.v)}`; });
}

async function stock(t) {
  const d = await get("/api/stock/" + encodeURIComponent(t)), m = d.m || {}, a = d.analysts || {}, q = d.quarters || [], an = d.annual || [];
  const verdict = !d.scored ? "" : d.rating === "Buy" ? "The numbers are strong and nothing in recent filings or news held it back." : d.limits.length ? "The numbers score high enough for a Buy, but the rating is held back:" : d.rating === "Hold" ? "Some real strengths, but not enough overall to stand out at this price." : "Weaker than most large companies on these measures, or too expensive for what it earns.";
  const flips = !d.scored ? [] : [d.limits.length && d.rating === "Hold" && d.score >= d.buy ? "The issue above being resolved" : "", d.pillars.value < 50 ? "A lower price, or profit growing faster than expected" : "The price rising well ahead of profit", ok(m.rev3) ? `Sales growth ${m.rev3 > .05 ? "slowing sharply from" : "picking up from"} its recent ${pct(m.rev3)} a year` : "", d.pillars.balance < 40 ? "Paying down debt" : "A large increase in debt", (d.warn || []).length ? "" : "A late filing, a restatement or a change of auditor"].filter(s => typeof s === "string" && s);
  main.innerHTML = `<div class="id head"><div><h1>${esc(d.name)}</h1><p class="mute">${esc(d.t)}${d.industry ? " · " + esc(d.industry) : d.kind ? " · " + esc(d.kind) : ""}${d.ir ? ` · <a href="${href(d.ir)}" target="_blank" rel="noopener noreferrer">Company website</a>` : ""}</p></div><div class="right"><div class="px">${usd(d.price)}</div><div class="small"><span class="${dir(d.day)}">${sgn(d.day, 2)}</span> <span class="mute">${esc(d.when)}</span></div></div></div>
  <button class="btn" id="w">${d.watched ? "Remove from watchlist" : "Add to watchlist"}</button>
  ${d.etf ? `<div class="note" style="margin-top:20px"><p>${esc(d.etf.what)}. Costs ${d.etf.fee.toFixed(2)}% a year${ok(d.etf.yield) ? ` and pays out ${d.etf.yield.toFixed(1)}%` : ""}. Its worst fall from a peak was ${pct(-d.etf.worst)}.</p></div>` : d.kind === "Exchange Traded Fund" ? `<p class="mute" style="margin-top:20px">This fund isn't on the app's comparison list, so only its price history is shown.</p>` : ""}
  ${d.scored ? `<div class="two" style="margin-top:22px"><div class="card pad"><p>${tag(d.rating)} <b>&nbsp;Score ${d.score} of 100</b></p><p>${verdict}</p>${d.limits.map(l => `<p class="warn">${esc(l)}</p>`).join("")}<p class="small mute">50 is average among ${d.n} large US companies. ${d.buy} or more can be a Buy, under ${d.hold} is an Avoid.${ok(d.pillars.record) ? "" : " The long-term record is only scored for the leading companies and your watchlist."}</p></div><div class="card pad">${Object.entries(d.pillar_names).map(([k, n]) => `<div class="pill"><span>${n}</span><span class="track"><i style="width:${d.pillars[k] ?? 0}%"></i></span><span class="right">${d.pillars[k] ?? "–"}</span></div>`).join("")}</div></div>
  <h2>The case for and against</h2><div class="two"><div class="card pad"><h3>For</h3><ul class="pro">${d.good.map(g => `<li>${esc(g)}</li>`).join("") || "<li>Nothing stands out against other large companies.</li>"}</ul></div><div class="card pad"><h3>Against</h3><ul class="con">${d.bad.map(g => `<li>${esc(g)}</li>`).join("") || "<li>No measure falls in the bottom third. That doesn't mean there is no risk.</li>"}</ul></div></div>
  <h2>What would change this rating</h2><ul>${flips.map(f => `<li>${esc(f)}</li>`).join("")}</ul>` : d.etf || d.kind === "Exchange Traded Fund" ? "" : `<div class="note" style="margin-top:20px"><p><b>Not rated.</b> The app rates US companies worth over $10 billion. It leaves out property trusts, partnerships and foreign listings, because its measures don't fit them. Prices, reports and news are below.</p></div>`}
  ${(d.warn || []).length ? `<h2>Filing warnings</h2>${d.warn.map(w => `<p class="warn"><a href="${href(w.url)}" target="_blank" rel="noopener noreferrer">${esc(w.text)}</a> <span class="mute">${day(w.date)}</span></p>`).join("")}` : ""}
  <h2>Price history</h2><div class="card pad"><div id="pc"></div></div>
  ${an.length ? `<h2>Annual results</h2><div class="two"><div class="card pad" id="c1"></div><div class="card pad" id="c2"></div></div>` : ""}
  ${q.length ? `<h2>Recent quarters</h2><div class="card tbl"><table><thead><tr><th>Quarter ended</th><th>Sales</th><th>Against a year earlier</th><th>Net profit</th><th>Profit per share</th><th>Against a year earlier</th></tr></thead><tbody>${[...q].reverse().slice(0, 8).map(r => `<tr><td>${day(r.end)}</td><td>${big(r.rev)}</td><td class="${dir(r.rev_yoy)}">${ok(r.rev_yoy) ? sgn(r.rev_yoy * 100) : "–"}</td><td>${big(r.ni)}</td><td>${ok(r.eps) ? (r.eps < 0 ? "−" : "") + usd(Math.abs(r.eps)) : "–"}</td><td class="${dir(r.eps_yoy)}">${ok(r.eps_yoy) ? sgn(r.eps_yoy * 100) : "–"}</td></tr>`).join("")}</tbody></table></div>` : ""}
  ${a.pe || a.fpe || a.key ? `<h2>What analysts expect</h2><div class="card pad">${ok(a.fpe) && a.fpe > 0 ? `<p>Analysts' average forecast puts the shares at ${a.fpe.toFixed(1)} times next year's profit${ok(a.pe) && a.pe > 0 ? `, against ${a.pe.toFixed(1)} times the past year's` : ""}.${ok(a.eps_next) ? ` That implies profit ${a.eps_next >= 0 ? "rising" : "falling"} about ${pct(Math.abs(a.eps_next))}.` : ""}</p>` : ""}${a.error ? `<p class="mute">${esc(a.error)}</p>` : ""}${(a.trend || []).length ? `<div class="tbl"><table><thead><tr><th>Month</th><th>Strong buy</th><th>Buy</th><th>Hold</th><th>Sell</th><th>Strong sell</th></tr></thead><tbody>${[...a.trend].reverse().map(r => `<tr><td>${day(r.period)}</td><td>${+r.strongBuy}</td><td>${+r.buy}</td><td>${+r.hold}</td><td>${+r.sell}</td><td>${+r.strongSell}</td></tr>`).join("")}</tbody></table></div>` : ""}${(a.surprise || []).length ? `<p style="margin-top:12px">Last ${a.surprise.length} earnings reports against forecasts: ${a.surprise.map(s => `${day(s.period)} ${ok(s.surprisePercent) ? sgn(s.surprisePercent) : "–"}`).join(", ")}.</p>` : ""}</div>` : ""}
  ${(d.filings || []).length ? `<h2>Company reports</h2><div class="card list">${d.filings.map(f => `<div class="head"><a href="${href(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.label)}</a><span class="mute small">${esc(f.form)} · ${day(f.date)}</span></div>`).join("")}</div>` : d.filings_error ? `<h2>Company reports</h2><p class="mute">The SEC didn't answer. Try again shortly.</p>` : ""}
  ${d.scored && !d.news ? `<p class="foot">Reports, recent quarters and news for this company are in the app on your Mac.</p>` : ""}
  ${d.news ? `<h2>News</h2><div class="filters"><div class="seg" id="nf"></div></div><div class="card list news" id="nl"></div>` : ""}`;
  $("#w").onclick = async e => { const r = await post("/api/watch", { t: d.t, on: !d.watched }); d.watched = r.watch.includes(d.t); e.target.textContent = d.watched ? "Remove from watchlist" : "Add to watchlist"; };
  lineChart($("#pc"), d.bars, d.spy, d.t);
  if (an.length) { barChart($("#c1"), an.map(r => ({ y: r.y, v: r.rev })), "Sales"); barChart($("#c2"), an.map(r => ({ y: r.y, v: r.ni })), "Net profit"); }
  if (d.news) { const kinds = ["All", ...new Set(d.news.map(n => n.kind))]; const draw = k => { $("#nf").innerHTML = kinds.map(n => `<button class="${n === k ? "on" : ""}" aria-pressed="${n === k}">${n}</button>`).join(""); $("#nf").querySelectorAll("button").forEach(b => b.onclick = () => draw(b.textContent)); $("#nl").innerHTML = d.news.filter(n => k === "All" || n.kind === k).map(newsRow).join("") || `<div class="mute">No recent headlines found.</div>`; }; draw("All"); }
}

/* ---------- phone: industry icons ---------- */
const KINDS = {
  "Technology": ["#2f6fde", "M7 7h10v10H7zM10 3.500V7M14 3.500V7M10 17v3.500M14 17v3.500M3.500 10H7M3.500 14H7M17 10h3.500M17 14h3.500"],
  "Financials": ["#0f7a52", "M4 9.500L12 5l8 4.500zM6 10v7M10 10v7M14 10v7M18 10v7M4 19.500h16"],
  "Industrials": ["#b8620e", "M4 20V11l5 3v-3l5 3V5h5v15z"],
  "Health care": ["#d13b5c", "M12 19.500S4 15 4 9.300A4.100 4.100 0 0 1 12 7.600a4.100 4.100 0 0 1 8 1.700C20 15 12 19.500 12 19.500z"],
  "Retail and wholesale": ["#8a4fd0", "M5.500 8.500h13l1 11.500h-15zM9 11V7.500a3 3 0 0 1 6 0V11"],
  "Business services": ["#3b5a9a", "M4 8.500h16V19H4zM9 8.500V5.500h6v3M4 13h16"],
  "Utilities": ["#9a6f00", "M13 3.500L6 13.500h5l-1 7 7.500-10.500H12z"],
  "Consumer goods": ["#cf4a8c", "M4 10h16l-2 9.500H6zM8 10l3-5.500M16 10l-3-5.500"],
  "Materials": ["#7a5a3c", "M12 3.500l7.500 4.200v8.600L12 20.500l-7.500-4.200V7.700zM4.500 7.700L12 12l7.500-4.300M12 12v8.500"],
  "Energy": ["#c8471f", "M12 3.500c1 4 5.500 5.500 5.500 10.500a5.500 5.500 0 0 1-11 0c0-2.500 1.500-3.500 2-5.500 1.500 1 2 2 2 3 1-2 1.500-4.500 1.500-8z"],
  "Media and telecom": ["#6a43c9", "M12 13v7.500M8.500 14.500a5 5 0 1 1 7 0M5.500 17a9 9 0 1 1 13 0M12 11h.01"],
  "Transport": ["#0d7f95", "M3.500 6.500H14V17H3.500zM14 10h3.500l3 3.500V17H14M7.500 17v2M17 17v2"],
  "Travel and services": ["#0b7f7a", "M5 8.500h14V20H5zM9 8.500V4.500h6v4M9 12v5M15 12v5"],
  "Autos": ["#4c5a66", "M4 17v-4.500l2-5.500h12l2 5.500V17zM4 12.500h16M6.500 17v2M17.500 17v2"],
  "Real estate": ["#5f7a1d", "M4 11.500L12 5l8 6.500M6 10v10h12V10M10 20v-5.500h4V20"]
};
const FUND = "M11 5a7.500 7.500 0 1 0 8 8h-8zM14.500 3.500a7 7 0 0 1 6 6h-6z", ROLES = { "Core US": "#0f7a52", "Core world": "#0f7a52", "International": "#2f6fde", "Growth": "#8a4fd0", "Dividends": "#9a6f00", "Small companies": "#b8620e", "Bonds": "#0d7f95", "Cash-like": "#0d7f95", "Real estate": "#5f7a1d", "Value": "#7a5a3c", "Quality": "#cf4a8c", "Sector": "#3b5a9a" };
const icon = (c, p) => `<span class="ic" style="--c:${c}" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${p}"/></svg></span>`;
const secIcon = s => icon(...(KINDS[s] || ["#66756c", "M6 12h.01M12 12h.01M18 12h.01"])), fundIcon = f => icon(ROLES[f.role] || "#66756c", FUND);

/* ---------- phone: today ---------- */
const num = (v, d) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const FOOT = `<p class="foot">Research from public data, scored by fixed rules. It doesn't know your finances, and it isn't advice from a licensed adviser.</p>`;
const pill = r => `<span class="tag ${r.rating || "None"}">${r.rating ? r.rating + " " + r.score : "Not rated"}</span>`;
const story = r => `<a class="story" href="#s-${slug(r.t)}"><div class="top">${secIcon(r.sector)}<span><b>${esc(co(r.name))}</b><span class="small" style="display:block">${esc(r.t)} · ${usd(r.m.price)}<br>${esc(r.sector)}</span></span>${pill(r)}</div>${r.limits.length ? r.limits.slice(0, 2).map(t => `<p>${esc(t)}</p>`).join("") : r.good.slice(0, 2).map(t => `<p>${esc(t)}</p>`).join("") + r.bad.slice(0, 1).map(t => `<p class="down">${esc(t)}</p>`).join("")}</a>`;
const stockRow = (r, extra) => `<a class="row s" href="#s-${slug(r.t)}">${secIcon(r.sector)}<span class="l"><b>${esc(r.t)}</b><i>${esc(co(r.name))}</i></span><span class="r"><b>${usd(r.m.price)}</b>${extra || `<i class="${dir(r.day)}">${sgn(r.day, 2)}</i>`}</span>${pill(r)}</a>`;
async function today() {
  const d = await get("/api/today"), b = d.backtest, c = d.changes, L = leadStory(d);
  const short = { "10-year Treasury": "10-yr yield", "Volatility index": "Volatility", "Small companies": "Small caps" };
  main.innerHTML = `<div class="card mk">${d.market.map(m => { const y = m.s === "US10Y"; return `<div><span>${esc(short[m.n] || m.n)}</span><b>${y ? m.v.toFixed(2) + "%" : num(m.v, m.v > 1000 ? 0 : 2)}</b><span class="${m.s === ".VIX" || y ? "" : dir(m.chg)}">${y ? (m.abs >= 0 ? "+" : "−") + Math.abs(m.abs).toFixed(2) : sgn(m.chg, 2)}</span></div>`; }).join("")}</div>
  ${L ? `<div class="card pad top1"><p class="k">Top story</p><h2><a href="#s-${slug(L.t)}">${esc(L.h)}</a></h2><p>${esc(L.p)}</p><div id="lc"></div><a class="btn wide" href="#s-${slug(L.t)}">Read the full analysis</a></div>` : ""}
  <h2>Watchlist</h2>${d.watch.length ? `<div class="card list">${d.watch.map(r => stockRow(r)).join("")}</div>` : `<div class="card pad mute">Open any company and tap “Add to watchlist”. It will be kept here on this phone.</div>`}
  <h2>Worth researching</h2><p class="sub">The top-scoring Buys among ${d.n} large US companies, at most two per industry group. ${d.counts.Buy} are rated Buy, ${d.counts.Hold} Hold and ${d.counts.Avoid} Avoid.</p>
  ${b ? `<div class="note"><p><b>Know this first:</b> applied to 2016 with only what was known then, these rules' Buys grew ${x(b.groups.Buy.mean)} on average by 2026. The S&P 500 grew ${x(b.bench)}. Use this list to find companies to study, and let a <a href="#funds">broad fund</a> be the default. <a href="#research">See the full test</a></p></div>` : ""}
  <div class="card list">${d.picks.map(story).join("")}</div>
  ${d.held.length ? `<h2>High scores held back</h2><p class="sub">The numbers look strong, but something needs an answer before these count as Buys.</p><div class="card list">${d.held.map(story).join("")}</div>` : ""}
  <h2>What changed</h2>${!c.since ? `<div class="card pad mute">The first edition has nothing to compare with. Rating changes will show here from the next one.</div>` : c.items.length ? `<p class="sub">Since ${day(c.since)}</p><div class="card list">${c.items.slice(0, 7).map(i => `<a class="story" href="#s-${slug(i.t)}"><b>${esc(co(i.name))}</b><div style="margin:4px 0">${tag(i.was)} to ${tag(i.now)}</div><div class="small">${esc(i.why)}</div></a>`).join("")}</div>${c.items.length > 7 ? `<p class="sub">And ${c.items.length - 7} more.</p>` : ""}` : `<div class="card pad mute">No ratings have changed since ${day(c.since)}.</div>`}
  <h2>The market</h2><div class="card pad"><p>${esc(read(d))}</p></div>
  <h2>News</h2><div class="card list news">${d.news.slice(0, 10).map(newsRow).join("") || `<div class="mute">The news feeds didn't answer when this edition was made.</div>`}</div>
  ${d.lab ? `<h2>Weekly research</h2><div class="card pad"><p>${d.lab.adopted ? `The scoring rules changed on ${day(d.lab.day)} to “${esc(d.lab.lead)}”, after it passed every check.` : `On ${day(d.lab.day)} the app tested ${d.lab.tried} other sets of rules. None passed every check, so the scoring stays the same.`}${d.lab.live.length ? ` Buys from ${day(d.lab.live[0].day)} have moved ${sgn(d.lab.live[0].buys * 100)}, against ${sgn(d.lab.live[0].spy * 100)} for the S&P 500.` : ""} <a href="#research">See the research</a></p></div>` : ""}
  <p class="foot">Edition made ${new Date(d.at * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}. Prices and news are from then.</p>${FOOT}`;
  if (L) get("/api/stock/" + L.t).then(q => { const el = $("#lc"); if (el) lineChart(el, q.bars, q.spy, co(L.name)); }).catch(() => {});
}

/* ---------- phone: stocks and funds ---------- */
const view = { q: "", rating: "", sector: "", sort: "score", flip: false, n: 60 };
/* key, menu label, value, short label in the row, how it reads, lowest first */
const SORTS = [["score", "Score", r => r.score], ["t", "Ticker", r => r.t, , , true], ["price", "Price", r => r.m.price], ["rev5", "Sales growth, 5 years", r => r.m.rev5, "Sales", v => pct(v) + " a year"], ["nm", "Profit margin", r => r.m.nm, "Margin", v => pct(v)], ["fpe", "Price to profit", r => r.m.fpe, "Price/profit", v => v.toFixed(0), true], ["shares", "Share count change", r => r.m.shares, "Shares", v => pct(v, 1), true], ["off", "From year high", r => r.m.off_high, "Off high", v => pct(v)], ["cap", "Company value", r => r.m.cap, "Value", big]];
const segs = (id, items, on) => `<div class="segs" id="${id}" role="group">${items.map(([k, n]) => `<button data-k="${k}" aria-pressed="${k === on}">${n}</button>`).join("")}</div>`;
const segsOn = (id, fn) => $("#" + id).onclick = e => { const b = e.target.closest("button"); if (!b) return; $("#" + id).querySelectorAll("button").forEach(q => q.setAttribute("aria-pressed", q === b)); fn(b.dataset.k); };
async function stocks() {
  const { rows } = await get("/api/stocks"), etfs = await get("/api/etfs"), secs = [...new Set(rows.map(r => r.sector))].sort();
  main.innerHTML = `<div class="find"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.500" cy="8.500" r="5.500"/><path d="M12.800 12.800L17 17"/></svg><input id="q" type="search" placeholder="Company or ticker" aria-label="Company or ticker" autocomplete="off" autocorrect="off" enterkeyhint="search"></div>
  ${segs("fr", [["", "All"], ["Buy", "Buy"], ["Hold", "Hold"], ["Avoid", "Avoid"]], view.rating)}
  <div class="menus"><select id="fs" aria-label="Industry group"><option value="">All industries</option>${secs.map(k => `<option>${esc(k)}</option>`).join("")}</select><select id="so" aria-label="Sort by">${SORTS.map(s => `<option value="${s[0]}">${s[1]}</option>`).join("")}</select><button id="fl" aria-label="Reverse the order">↑↓</button></div>
  <div id="tb"></div><button class="btn wide" id="more">Show more</button>`;
  $("#q").value = view.q; $("#fs").value = view.sector; $("#so").value = view.sort;
  const draw = () => {
    const [key, , f, short, show, low] = SORTS.find(s => s[0] === view.sort), up = !!low !== view.flip, q = view.q.trim().toLowerCase();
    const hit = (t, n) => !q || t.toLowerCase().startsWith(q) || n.toLowerCase().includes(q);
    const v = rows.filter(r => hit(r.t, r.name) && (!view.rating || r.rating === view.rating) && (!view.sector || r.sector === view.sector)).sort((a, b) => { if (q) { const e = (b.t.toLowerCase() === q) - (a.t.toLowerCase() === q); if (e) return e; } const p = f(a), s = f(b); if (!p && p !== 0) return 1; if (!s && s !== 0) return -1; return (p > s ? 1 : p < s ? -1 : 0) * (up ? 1 : -1); });
    const fs = q && !view.rating && !view.sector ? etfs.filter(e => hit(e.t, e.name + " " + e.what)) : [];
    $("#more").hidden = v.length <= view.n; $("#more").style.display = v.length <= view.n ? "none" : "";
    $("#tb").innerHTML = (fs.length ? `<p class="sub" style="margin-top:0">Funds</p><div class="card list">${fs.map(fundRow).join("")}</div>` : "") + (v.length ? `<p class="sub" style="margin-top:0">${v.length} ${v.length === 1 ? "company" : "companies"}</p><div class="card list">${v.slice(0, view.n).map(r => stockRow(r, short ? `<i>${short} ${ok(f(r)) ? show(f(r)) : "–"}</i>` : "")).join("")}</div>` : fs.length ? "" : `<div class="card pad mute">No match. The app rates US companies worth over $10 billion.</div>`);
  };
  $("#q").oninput = e => { view.q = e.target.value; draw(); }; $("#q").onkeydown = e => { if (e.key === "Enter") e.target.blur(); };
  segsOn("fr", k => { view.rating = k; draw(); }); $("#fs").onchange = e => { view.sector = e.target.value; draw(); }; $("#so").onchange = e => { view.sort = e.target.value; view.flip = false; draw(); }; $("#fl").onclick = () => { view.flip = !view.flip; draw(); };
  $("#more").onclick = () => { view.n += 100; draw(); }; draw();
}
const fundRow = f => `<a class="row" href="#s-${slug(f.t)}">${fundIcon(f)}<span class="l"><b>${f.t} <em>${esc(f.role)}</em></b><i class="w">${esc(f.what)}</i><i class="w">Fee ${f.fee.toFixed(2)}%${ok(f.yield) ? ` · Pays ${f.yield.toFixed(1)}%` : ""}</i></span><span class="r"><b class="${dir(f.ret)}">${pct(f.ret, 1)}</b><i>a year${ok(f.years) ? `, ${Math.round(f.years)} yrs` : ""}</i><i>Worst ${pct(f.worst)}</i></span></a>`;
async function funds() {
  const e = await get("/api/etfs");
  main.innerHTML = `<div class="card pad"><p>For long-term money, a cheap fund that owns the whole market is hard to beat. In this app's own test, about seven in ten large companies did worse than the S&P 500 over ten years.</p></div>
  <div class="card list">${e.map(fundRow).join("")}</div>
  <p class="foot">Figures on the right show price growth a year and the worst fall from a peak. Funds aren't rated Buy or Hold, because picking them by past returns tends to backfire.</p><p class="foot" style="margin-top:10px">Price growth leaves out payouts, which matter most for the bond and dividend funds. Fees are from the app's own list and can change, so check the fund's website before you buy.</p>`;
}

/* ---------- phone: research and guide ---------- */
let part = "tests";
function showResearch(tests, past) {
  main.innerHTML = segs("rs", [["tests", "Testing the rules"], ["past", "Past winners"]], part) + `<div id="rb"></div>`;
  const draw = () => { $("#rb").innerHTML = part === "tests" ? tests : past; };
  segsOn("rs", k => { part = k; draw(); scrollTo(0, 0); }); draw();
}
async function guide() {
  const s = await get("/api/settings"), d = await get("/api/today");
  main.innerHTML = `<div class="card pad"><p>Made for ${new Date(d.day + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}, covering ${d.n} companies. A new one is made every morning. Company reports, recent quarters and news come with the top scorers.</p></div>
  <h2>How the score works</h2><div class="card pad"><p>Each company is ranked against the others on ${Object.keys(s.weights).length} things. Banks and insurers are compared only with each other.</p>${Object.entries(s.weights).map(([k, v]) => `<div class="pill"><span>${k}</span><span class="track"><i style="width:${v / Math.max(...Object.values(s.weights)) * 100}%"></i></span><span class="right">${v}%</span></div>`).join("")}</div>
  <div class="card pad"><p>A high score isn't enough for a Buy. Late filings, restatements, trouble in the news, shrinking sales, profits at an unusual peak or a price that already assumes a lot will hold it at Hold.</p><p>The app tests these weights every week and changes them only on strong evidence. <a href="#research">See how well they hold up</a></p></div>
  <h2>Where the data comes from</h2><div class="card list">${[["Results and company filings", "SEC EDGAR, the official source"], ["Prices, valuation and forecast profit", "CNBC's public quote feed, for personal use. It isn't an official service and could change without notice."], ["Interest rates", "US Treasury"], ["News", "Google News, CNBC and MarketWatch headlines"]].map(([a, b]) => `<div><b style="font-weight:600">${a}</b><div class="small mute">${b}</div></div>`).join("")}</div>
  <h2>Privacy</h2><div class="card pad"><p>The paper stays unlocked on this phone until you lock it. Your watchlist is kept only here.</p><button class="btn wide" id="relock">Lock this phone</button></div>${FOOT}`;
}

/* ---------- phone: moving around ---------- */
/* Each screen keeps its place, like an app. Tapping the tab you are on goes back to the top. */
history.scrollRestoration = "manual";
const place = {}; let here = "", home = "today", moves = 0, turn = 0;
addEventListener("scroll", () => { if (here) place[here] = scrollY; }, { passive: true });
document.querySelector(".tabs").addEventListener("click", e => { const a = e.target.closest("a"); if (a && a.dataset.nav === here) { e.preventDefault(); scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); } });
/* A company page is shared with the Mac app; this adds its icon and colours the score bars: strong, middling, weak. */
async function dress(t) {
  const c = await file("core"), s = c.stocks.find(r => slug(r.t) === t.toUpperCase()), f = c.etfs.find(e => e.t === t.toUpperCase());
  if (s || f) $(".id").insertAdjacentHTML("afterbegin", s ? secIcon(s.sector) : fundIcon(f));
  const chg = $(".id .right .small"); if (chg && chg.textContent.trim() === "–") chg.remove();
  main.querySelectorAll(".pill").forEach(p => { const v = parseFloat(p.lastElementChild.textContent), i = $("i", p); if (v < 34) i.className = "low"; else if (v < 67) i.className = "mid"; });
}
/* The large title at the top of each screen. It is part of the page and scrolls away with it. */
async function title() {
  const d = home === "today" && (await get("/api/today")).day;
  main.insertAdjacentHTML("afterbegin", `<header class="big"><h1>${{ today: "The Long View", stocks: "Stocks", funds: "Funds", research: "Research", guide: "Guide" }[home]}</h1>${d ? `<p>${new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>` : ""}</header>`);
}
async function route() {
  const now = location.hash.slice(1) || "today", me = ++turn, one = now.startsWith("s-"), screens = { today, stocks, funds, research, guide };
  here = ""; $("#tip").hidden = true;
  if (!one) home = screens[now] ? now : "today";
  document.querySelectorAll(".tabs a").forEach(a => { const on = a.dataset.nav === home; a.classList.toggle("on", on); on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
  const slow = setTimeout(() => { if (me === turn) main.innerHTML = `<div class="load">Loading…</div>`; }, 250);
  try {
    if (one) { await stock(decodeURIComponent(now.slice(2)).toUpperCase()); if (me !== turn) return; const bar = document.createElement("div"); bar.className = "nav"; bar.innerHTML = `<button class="back" aria-label="Back"><svg viewBox="0 0 22 22" aria-hidden="true"><path d="M13.500 4.500L7 11l6.500 6.500"/></svg></button>`; bar.append($("#w")); main.prepend(bar); main.insertAdjacentHTML("beforeend", FOOT); await dress(now.slice(2)); $(".back").onclick = () => moves ? history.back() : location.replace("#" + home); }
    else { await screens[home](); if (me !== turn) return; await title(); }
  } catch (e) { if (me === turn) { main.innerHTML = `<div class="card pad"><h3>This didn't load</h3><p class="mute">${esc(e.message)}</p><button class="btn wide" id="again">Try again</button></div>`; $("#again").onclick = () => route(); } }
  clearTimeout(slow); if (me !== turn) return;
  scrollTo(0, one ? 0 : place[now] || 0); here = now;
}
addEventListener("hashchange", () => { moves++; route(); }); route();
