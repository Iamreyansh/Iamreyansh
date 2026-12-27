// Draws a side-scrolling game level from the GitHub contribution graph.
// Every column is one week and its height is that week's contributions.
// Usage: node generate.mjs   (needs Node 20+, no packages)
import { writeFile } from "node:fs/promises";

const USER = "Iamreyansh";
const COL = 78, BLOCK = 18, W = 840, H = 360, SCENE = 312, GROUND = 270, HERO = 250, SECONDS = 58;

async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36" } });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res;
}

// The same graph any visitor sees, so private work is never read here.
async function contributions() {
  const html = await (await get(`https://github.com/users/${USER}/contributions`)).text();
  const date = new Map([...html.matchAll(/data-date="([\d-]+)" id="([^"]+)"/g)].map((m) => [m[2], m[1]]));
  const days = [...html.matchAll(/<tool-tip[^>]*for="([^"]+)"[^>]*>\s*(No|[\d,]+) contribution/g)]
    .map((m) => ({ date: date.get(m[1]), n: m[2] === "No" ? 0 : Number(m[2].replace(",", "")) }))
    .filter((d) => d.date).sort((a, b) => a.date.localeCompare(b.date));
  if (days.length < 360) throw new Error("GitHub's contribution page changed, so the old image was kept");
  return days;
}

// Only the letters used, so the font adds a few KB. Silkscreen is under the SIL Open Font License.
async function pixelFont(text) {
  const css = await (await get(`https://fonts.googleapis.com/css2?family=Silkscreen&text=${encodeURIComponent([...new Set(text)].sort().join(""))}`)).text();
  const url = css.match(/url\((https:[^)]+)\) format\('woff2'\)/)?.[1];
  if (!url) throw new Error("Google Fonts sent no woff2 file");
  return Buffer.from(await (await get(url)).arrayBuffer()).toString("base64");
}

const days = await contributions();
const total = days.reduce((a, d) => a + d.n, 0), active = days.filter((d) => d.n).length;
const weeks = [];
days.forEach((d, i) => { (weeks[Math.floor(i / 7)] ??= { n: 0, date: d.date }).n += d.n; });
const most = Math.max(1, ...weeks.map((w) => w.n));
const levels = weeks.map((w) => (w.n ? Math.max(1, Math.round((w.n / most) * 7)) : 0));
const left = (i) => HERO + i * COL;
const height = (x) => (levels[Math.floor((x - HERO) / COL)] ?? 0) * BLOCK;

// The bar at the bottom names the month and has an opinion about it.
const EMPTY = ["NOTHING.", "STILL NOTHING.", "SEND WATER.", "ANYONE HOME?", "THE CACTI HAVE NAMES NOW."];
const sums = [...new Set(days.map((d) => d.date.slice(0, 7)))].map((m) => {
  const list = days.filter((d) => d.date.startsWith(m));
  return { m, week: Math.floor(days.indexOf(list[0]) / 7), n: list.reduce((a, d) => a + d.n, 0), size: list.length };
}).filter((s) => s.size > 9);
const best = Math.max(...sums.map((s) => s.n));
let dry = 0, small = 0, some = 0;
const SMALL = ["A BRAVE ATTEMPT.", "LET'S NOT TALK ABOUT IT.", "ONE DOES WHAT ONE CAN."], SOME = ["SIGNS OF LIFE!", "GUILT IS A GREAT MANAGER.", "WHO IS THIS PERSON?"];
for (const s of sums) {
  s.name = new Date(`${s.m}-15T00:00:00Z`).toLocaleString("en", { month: "short", timeZone: "UTC" }).toUpperCase();
  s.say = !s.n ? EMPTY[Math.min(dry++, EMPTY.length - 1)] : ((dry = 0), s.n === best ? "FULLY LOCKED IN." : s.n < 10 ? SMALL[small++ % 3] : SOME[some++ % 3]);
}

const cacti = weeks.flatMap((w, i) => (i > 0 && !levels[i] && !levels[i - 1] && !levels[i + 1] && i % 2 ? [left(i) + COL / 2] : []));

// The hero's path: the ground, plus an arc for each step and each cactus.
const travel = weeks.length * COL + 58;
const jumps = cacti.map((x) => [x - 68, x + 68, 0, 0, 74]);
for (let i = 0; i <= weeks.length; i++) {
  const a = (levels[i - 1] ?? 0) * BLOCK, b = (levels[i] ?? 0) * BLOCK, d = Math.abs(a - b), x = left(i);
  if (d) jumps.push(b > a ? [x - 74, x - 4, a, b, 24 + d * 0.42] : [x + 2, x + 70, a, b, 20 + d * 0.3]);
}
const heroY = (x) => jumps.reduce((y, [from, to, a, b, up]) => {
  if (x < from || x > to) return y;
  const k = (x - from) / (to - from);
  return Math.max(y, a + (b - a) * k + Math.sin(k * Math.PI) * up);
}, Math.max(height(x - 14), height(x + 14)));
const RUN = 92, STEPS = 420; // the run takes 92% of the loop, then the hero gets to enjoy the view
let path = "", prev = null;
for (let s = 0; s <= STEPS; s++) {
  const y = Math.round(heroY(HERO + (travel * s) / STEPS));
  const next = s < STEPS ? Math.round(heroY(HERO + (travel * (s + 1)) / STEPS)) : null;
  if (y !== prev || y !== next) path += `${((s / STEPS) * RUN).toFixed(2)}%{transform:translateY(${-y}px)}`;
  prev = y;
}

const esc = (t) => t.replace(/&/g, "&amp;");
const box = (x, y, w, h, f, more = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${more}/>`;
const text = (x, y, size, t, fill, more = "") => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${more}>${esc(t)}</text>`;
const END = "YOU SURVIVED. NOW DO IT AGAIN.";
const font = await pixelFont(sums.map((s) => s.name + s.say).join("") + END + "0123456789/ END");
const world = left(weeks.length) + W;
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

let art = box(0, GROUND, world, SCENE - GROUND, "#3b1236") + box(0, GROUND, world, 7, "#ff7a3d") + box(0, GROUND + 7, world, 4, "#a33a4a");
for (let x = 20; x < world; x += 34 + rnd() * 60) art += box(Math.round(x), GROUND + 17 + Math.round(rnd() * 14), 6 + Math.round(rnd() * 12), 4, "#5c2350");
levels.forEach((n, i) => {
  for (let b = 0; b < n; b++) for (let q = 0; q < 4; q++) {
    const x = left(i) + q * 19.5, y = GROUND - (b + 1) * BLOCK, top = b === n - 1;
    art += box(x + 0.75, y + 0.75, 18, 16.5, top ? "#d4ff3a" : "#2f49ff") + box(x + 0.75, y + 0.75, 18, 4, top ? "#f4ffb8" : "#7c8dff") + box(x + 0.75, y + 13.5, 18, 3.75, top ? "#8fbf00" : "#1526b0");
  }
});
cacti.forEach((x, k) => {
  const g = "#1f9d5b", d = "#0f6b3a", part = (a, b, w, h) => box(x + a, GROUND - b, w, h, g) + box(x + a + w - 4, GROUND - b, 4, h, d);
  art += part(-7, 50, 15, 50) + part(-23, 37, 9, 18) + box(x - 23, GROUND - 24, 17, 8, d) + part(14, 44, 9, 20) + box(x + 7, GROUND - 28, 16, 8, d) + box(x - 3, GROUND - 40, 3, 5, "#0a0a0c") + box(x + 3, GROUND - 40, 3, 5, "#0a0a0c");
  if (k % 3 === 1) art += box(x - 5, GROUND - 57, 11, 7, "#ff8fd0");
});
const px = left(weeks.length) + 96;
art += box(px, GROUND - 150, 7, 150, "#0a0a0c") + `<g class="flag">${box(px + 7, GROUND - 150, 74, 44, "#d4ff3a")}${text(px + 18, GROUND - 121, 20, "END", "#0a0a0c")}</g>`;

// Flat-topped hills in steps, like everything else here.
const hills = (base, tall, wide) => { let d = `M0 ${SCENE}`; for (let x = 0; x < 2300;) { const h = Math.round((base - rnd() * tall) / 9) * 9, w = wide * (0.6 + rnd()); d += `V${h + 18}H${x + 14}V${h}H${Math.round(x + w - 14)}V${h + 18}H${Math.round(x + w)}`; x = Math.round(x + w); } return `${d}V${SCENE}z`; };
const cloud = (x, y, s) => `<g fill="#fff" opacity=".85">${[[0, 14, 74, 12], [12, 5, 44, 12], [24, -3, 20, 10]].map(([a, b, w, h]) => `<rect x="${x + a * s}" y="${y + b * s}" width="${w * s}" height="${h * s}"/>`).join("")}</g>`;
const stars = Array.from({ length: 46 }, () => box(Math.round(rnd() * W), Math.round(rnd() * 170), 3, 3, "#fff", `opacity="${(0.4 + rnd() * 0.6).toFixed(2)}"`)).join("");

const when = (week) => Math.max(0, (((left(week) - HERO) / travel) * RUN)).toFixed(2);
const show = (name, from, to) => `.${name}{opacity:0;animation:${name} ${SECONDS}s steps(1) infinite}@keyframes ${name}{0%{opacity:${from <= 0 ? 1 : 0}}${from > 0 ? `${from}%{opacity:1}` : ""}${to}%{opacity:0}}`;
let bar = "", css = "", score = 0;
sums.forEach((s, i) => {
  score += s.n;
  css += show(`m${i}`, i ? Number(when(s.week)) : 0, i < sums.length - 1 ? Number(when(sums[i + 1].week)) : RUN + 0.5);
  bar += `<g class="m${i}">${text(22, SCENE + 33, 28, s.name, "#d4ff3a")}${text(100, SCENE + 31, 17, `${s.n ? `${s.n}. ` : ""}${s.say}`, "#fff")}${text(W - 22, SCENE + 31, 17, `${score}/${total}`, "#d4ff3a", 'text-anchor="end"')}</g>`;
});
bar += `<g class="end">${text(22, SCENE + 31, 19, END, "#d4ff3a")}${text(W - 22, SCENE + 31, 17, `${total}/${total}`, "#d4ff3a", 'text-anchor="end"')}</g>`;

const label = `A side-scrolling game level built from ${total} GitHub contributions made on ${active} days. It is mostly desert.`;
const loop = `${SECONDS}s linear infinite`;
const slide = (name, by) => `.${name}{animation:${name} ${loop}}@keyframes ${name}{0%{transform:translateX(0)}${RUN}%,100%{transform:translateX(${-by}px)}}`;
const sky = (id, a, b) => `<linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
await writeFile(new URL("./assets/level.svg", import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">
<style>@font-face{font-family:P;src:url(data:font/woff2;base64,${font}) format("woff2")}
text{font-family:P,monospace}rect,path{shape-rendering:crispEdges}
${slide("world", travel)}${slide("far", 420)}${slide("near", 1100)}${slide("clouds", 700)}
.hero{animation:hero ${loop}}@keyframes hero{${path}}
.a{animation:leg .32s steps(1) infinite}.b{animation:leg .32s steps(1) -.16s infinite}@keyframes leg{50%{transform:translateY(-7px)}}
.bob{animation:bob .32s steps(1) infinite}@keyframes bob{50%{transform:translateY(-2px)}}
.lid{animation:lid 4.6s steps(1) infinite}@keyframes lid{0%,95%{transform:translateY(0)}96%,99%{transform:translateY(8px)}}
.tail{animation:tail .4s steps(1) infinite}@keyframes tail{50%{transform:translateY(5px)}}
.flag{animation:tail .9s steps(1) infinite}
.noon{opacity:0;animation:noon ${loop}}@keyframes noon{0%,12%{opacity:0}34%,100%{opacity:1}}
.dusk{opacity:0;animation:dusk ${loop}}@keyframes dusk{0%,52%{opacity:0}70%,100%{opacity:1}}
.night{opacity:0;animation:night ${loop}}@keyframes night{0%,76%{opacity:0}88%,100%{opacity:1}}
.sun{animation:sun ${loop}}@keyframes sun{0%{transform:translateY(70px)}40%{transform:translateY(0);opacity:1}62%,100%{transform:translateY(120px);opacity:0}}
.moon{animation:moon ${loop}}@keyframes moon{0%,76%{transform:translateY(-140px)}90%,100%{transform:translateY(0)}}
${css}${show("end", RUN + 0.5, 100)}
.cut{opacity:0;animation:cut ${loop}}@keyframes cut{0%{opacity:1}.8%,99%{opacity:0}100%{opacity:1}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.world{transform:translateX(${-travel}px)}.hero{transform:translateY(${-Math.round(heroY(HERO + travel))}px)}.end,.night,.noon,.dusk{opacity:1}.sun{opacity:0}}</style>
<defs><clipPath id="r"><rect width="${W}" height="${H}" rx="18"/></clipPath><clipPath id="v"><rect width="${W}" height="${SCENE}"/></clipPath>${sky("s1", "#6fcbff", "#ffe6b8")}${sky("s2", "#ffc21f", "#ff8a3d")}${sky("s3", "#ff4f7b", "#ffb35c")}${sky("s4", "#120b3f", "#6a35c9")}</defs>
<g clip-path="url(#r)"><g clip-path="url(#v)">
<rect width="${W}" height="${SCENE}" fill="url(#s1)"/><rect class="noon" width="${W}" height="${SCENE}" fill="url(#s2)"/><rect class="dusk" width="${W}" height="${SCENE}" fill="url(#s3)"/><g class="night"><rect width="${W}" height="${SCENE}" fill="url(#s4)"/>${stars}</g>
<g class="sun">${box(610, 48, 84, 84, "#fff6cf")}${box(598, 60, 108, 60, "#fff6cf")}</g><g class="moon">${box(626, 46, 48, 60, "#f1ecff")}${box(620, 52, 60, 48, "#f1ecff")}${box(634, 60, 10, 10, "#c9bdf5")}${box(654, 78, 12, 10, "#c9bdf5")}</g>
<g class="clouds">${[[90, 56, 1.2], [430, 92, 0.9], [780, 40, 1.4], [1120, 84, 1], [1420, 52, 1.2]].map((c) => cloud(...c)).join("")}</g>
<path class="far" d="${hills(196, 80, 190)}" fill="#8a2f6b" opacity=".34"/><path class="near" d="${hills(238, 62, 140)}" fill="#5c1d55" opacity=".62"/>
<g class="world">${art}</g>
<g class="hero"><g transform="translate(${HERO - 24} ${GROUND - 56})"><g class="tail">${box(-22, 28, 24, 7, "#ff5a2b")}${box(-30, 33, 12, 7, "#ff5a2b")}</g><rect class="a" x="6" y="44" width="12" height="12" fill="#0a0a0c"/><rect class="b" x="29" y="44" width="12" height="12" fill="#0a0a0c"/>
<g class="bob">${box(0, 0, 48, 46, "#0a0a0c")}${box(0, 28, 48, 7, "#ff5a2b")}${box(16, 9, 12, 14, "#fff")}${box(33, 9, 12, 14, "#fff")}${box(22, 15, 6, 8, "#2f49ff")}${box(39, 15, 6, 8, "#2f49ff")}<g class="lid">${box(16, 7, 12, 7, "#0a0a0c")}${box(33, 7, 12, 7, "#0a0a0c")}</g>${box(15, 5, 14, 3, "#d4ff3a")}${box(32, 5, 14, 3, "#d4ff3a")}${box(27, 39, 14, 3, "#fff")}</g></g></g></g>
${box(0, SCENE, W, H - SCENE, "#0a0a0c")}${bar}<rect class="cut" width="${W}" height="${H}" fill="#0a0a0c"/></g>
</svg>
`);
console.log(`Drew ${weeks.length} weeks, ${total} contributions, ${cacti.length} cacti:`, sums.map((s) => `${s.name} ${s.n} ${s.say}`).join(" | "));
