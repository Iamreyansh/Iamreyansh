// Draws every image in the profile README, in a dark and a light version.
// Usage: node generate.mjs   (needs Node 20+, no packages)
import { writeFile } from "node:fs/promises";

const USER = "Iamreyansh";
const FONT = `font-family="-apple-system,'Segoe UI',Helvetica,Arial,sans-serif"`;
const THEMES = {
  dark: { text: "#f0f3f6", muted: "#a3adb8", levels: ["#262c34", "#7a2f2c", "#b5423f", "#f0614e", "#ffa184"] },
  light: { text: "#110d12", muted: "#59636e", levels: ["#e9edf1", "#ffcfc4", "#ff9c87", "#f0573f", "#b52d3d"] },
};
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const svg = (w, h, title, css, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}" ${FONT}>
<style>${css}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>
${body}
</svg>
`;

const face = (cx, clip) => `<clipPath id="${clip}"><ellipse cx="${cx}" cy="96" rx="19" ry="22"/></clipPath><g clip-path="url(#${clip})"><rect x="${cx - 20}" y="70" width="40" height="52" fill="#fff"/><g class="look"><circle cx="${cx}" cy="99" r="10" fill="#110d12"/><circle cx="${cx + 4}" cy="95" r="3" fill="#fff"/></g><rect class="lid" x="${cx - 20}" y="46" width="40" height="42" fill="#ee4f5e"/></g>`;

// The word breathes in and out while a bored blob watches the page.
function hero(t, font) {
  const css = `@font-face{font-family:N;font-weight:100 900;font-stretch:50% 150%;src:url(data:font/woff2;base64,${font}) format("woff2")}
.n{font-family:N,Impact,sans-serif;font-size:122px;font-weight:850;font-stretch:92%;animation:n 7s ease-in-out infinite}
@keyframes n{0%,100%{font-stretch:92%;font-weight:850}30%{font-stretch:60%;font-weight:600}65%{font-stretch:112%;font-weight:900}}
.blob{transform-origin:420px 178px;animation:b 3.5s ease-in-out infinite alternate}@keyframes b{from{transform:scale(1.03,.96)}to{transform:scale(.97,1.04)}}
.look{animation:l 8s ease-in-out infinite}@keyframes l{0%,18%,100%{transform:translate(0,0)}25%,42%{transform:translate(-9px,5px)}50%,68%{transform:translate(9px,5px)}76%{transform:translate(5px,-10px)}84%{transform:translate(-6px,-10px)}}
.lid{animation:i 5s infinite}@keyframes i{0%,94%,100%{transform:translateY(0)}97%{transform:translateY(34px)}}`;
  return svg(840, 310, "A bored blob above the word whatever", css, `<defs><radialGradient id="g" cx=".34" cy=".2" r=".95"><stop stop-color="#ffdc9c"/><stop offset=".36" stop-color="#ff7352"/><stop offset=".72" stop-color="#ee3f78"/><stop offset="1" stop-color="#8b2bd0"/></radialGradient></defs>
<g class="blob"><path d="M420 14c56-4 96 34 94 84 0 50-40 82-92 80-56 0-94-30-96-78-2-50 40-84 94-86z" fill="url(#g)"/><ellipse cx="378" cy="44" rx="24" ry="10" fill="#fff" opacity=".6" transform="rotate(-32 378 44)"/>${face(396, "a")}${face(444, "c")}<path d="M407 138q14 2 28-4" fill="none" stroke="#110d12" stroke-width="4.5" stroke-linecap="round"/></g>
<text class="n" x="420" y="298" text-anchor="middle" fill="${t.text}">WHATEVER</text>`);
}

function board(t, days, total) {
  const first = new Date(days[0].date + "T00:00:00Z");
  const offset = first.getUTCDay();
  const cols = [];
  days.forEach((d, i) => (cols[Math.floor((i + offset) / 7)] ??= []).push({ ...d, row: (i + offset) % 7 }));
  const step = 15, x0 = Math.round((840 - cols.length * step + 3) / 2), y0 = 62;
  let lastX = -99, months = "", body = "";
  cols.forEach((col, c) => {
    const x = x0 + c * step;
    const start = col.find((d) => d.date.endsWith("-01"));
    if (start && x - lastX > 34 && c < cols.length - 1) {
      lastX = x;
      months += `<text x="${x}" y="52" font-size="12" fill="${t.muted}">${new Date(start.date + "T00:00:00Z").toLocaleString("en", { month: "short", timeZone: "UTC" })}</text>`;
    }
    const cell = (d, fill, dy) => `<rect x="${x}" y="${y0 + d.row * 16 + dy}" width="12" height="12" rx="6" fill="${fill}"/>`;
    body += `<g class="w" style="animation-delay:${(c * 0.045).toFixed(2)}s">${col.map((d) => cell(d, t.levels[d.level], 0)).join("")}</g>\n`;
  });
  const label = `${total} contributions in the last year`;
  return svg(840, 184, label, `.w{animation:w 6s ease-out infinite}@keyframes w{0%,8%,100%{transform:translateY(0)}3%{transform:translateY(-6px)}}`,
    `<text x="${x0}" y="24" font-size="18" font-weight="600" fill="${t.text}">${label}</text>${months}\n${body}`);
}

// The same graph any visitor sees, so private work is never read here.
async function contributions() {
  const res = await fetch(`https://github.com/users/${USER}/contributions`, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  const html = await res.text();
  const days = [...html.matchAll(/<td[^>]*data-date="([\d-]+)"[^>]*>/g)]
    .map((m) => ({ date: m[1], level: Number(m[0].match(/data-level="(\d)"/)?.[1]) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const total = html.match(/([\d,]+)\s+contributions?\s+in the last year/)?.[1];
  if (days.length < 360 || !total || days.some((d) => !(d.level >= 0 && d.level <= 4))) throw new Error("GitHub's contribution page changed, so the old images were kept");
  return { days, total };
}

// Only the letters of the word, so the font adds a few KB. Anybody is under the SIL Open Font License.
async function wordFont() {
  const get = async (url) => {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36" } });
    if (!res.ok) throw new Error(`Google Fonts answered ${res.status}`);
    return res;
  };
  const css = await (await get("https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@50..150,100..900&text=WHATEVER")).text();
  const url = css.match(/url\((https:[^)]+)\) format\('woff2'\)/)?.[1];
  if (!url) throw new Error("Google Fonts sent no woff2 file");
  return Buffer.from(await (await get(url)).arrayBuffer()).toString("base64");
}

const [{ days, total }, font] = await Promise.all([contributions(), wordFont()]);
const out = [];
for (const [name, t] of Object.entries(THEMES)) {
  out.push([`hero-${name}`, hero(t, font)], [`contributions-${name}`, board(t, days, total)]);
}
await Promise.all(out.map(([f, s]) => writeFile(new URL(`./assets/${f}.svg`, import.meta.url), s)));
console.log(`Drew ${out.length} images, ${total} contributions`);
