// Builds assets/leetcode-dark.svg and assets/leetcode-light.svg from public LeetCode stats.
// Run by .github/workflows/leetcode-card.yml; no dependencies, Node 20+.
//   node scripts/leetcode-card.mjs                 -> fetch live stats
//   FIXTURE=stats.json node scripts/leetcode-card.mjs -> use a saved stats file
import { readFile, writeFile } from "node:fs/promises";

const USERNAME = "mipuxen";

const QUERY = `query card($username: String!) {
  allQuestionsCount { difficulty count }
  matchedUser(username: $username) {
    profile { ranking }
    submitStatsGlobal { acSubmissionNum { difficulty count } }
    userCalendar { streak totalActiveDays }
  }
}`;

async function loadStats() {
  if (process.env.FIXTURE) {
    return JSON.parse(await readFile(process.env.FIXTURE, "utf8"));
  }
  const res = await fetch("https://leetcode.com/graphql", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      referer: `https://leetcode.com/u/${USERNAME}/`,
      "user-agent": "Mozilla/5.0 (profile card)",
    },
    body: JSON.stringify({ query: QUERY, variables: { username: USERNAME } }),
  });
  if (!res.ok) throw new Error(`LeetCode answered ${res.status}`);
  const json = await res.json();
  if (!json.data?.matchedUser) throw new Error("User not found or no data");
  return json.data;
}

function toStats(data) {
  const pick = (list, level) => list.find((item) => item.difficulty === level)?.count ?? 0;
  const solved = data.matchedUser.submitStatsGlobal.acSubmissionNum;
  const total = data.allQuestionsCount;
  const calendar = data.matchedUser.userCalendar ?? {};
  return {
    solved: pick(solved, "All"),
    levels: ["Easy", "Medium", "Hard"].map((name) => ({
      name,
      solved: pick(solved, name),
      total: pick(total, name),
    })),
    ranking: data.matchedUser.profile.ranking,
    streak: calendar.streak ?? 0,
    activeDays: calendar.totalActiveDays ?? 0,
  };
}

const black = {
  bg: "#0A0A0A", text: "#FAFAFA", muted: "#8A8A8A", track: "#1F1F1F", border: "#262626",
  accent: "#FFA116", levels: ["#2CBB5D", "#FFB800", "#EF4743"],
};
const themes = { dark: black, light: black }; // black card in both GitHub modes

const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";
const format = (n) => Number(n).toLocaleString("en-US");

// Animation: numbers count up from 0, the rank counts down from far behind
const START = 0.15; // seconds
const LENGTH = 1.6; // seconds
const ease = (x) => 1 - Math.pow(1 - x, 3);

function steps(from, to, count = 24) {
  const list = [];
  for (let i = 0; i <= count; i++) {
    const value = Math.round(from + (to - from) * ease(i / count));
    if (list[list.length - 1] !== value) list.push(value);
  }
  return list;
}

// One <text> per step; each is shown for a moment, the last one stays
function counter(from, to, attrs, label) {
  const list = steps(from, to);
  if (list.length === 1) return `<text ${attrs}>${label(to)}</text>`; // nothing to count
  const slot = LENGTH / list.length;
  return list
    .map((value, i) => {
      const begin = (START + i * slot).toFixed(3);
      const end = (START + (i + 1) * slot).toFixed(3);
      if (i === list.length - 1) {
        return `<text ${attrs}>${label(value)}<set attributeName="opacity" to="0" begin="0s" end="${begin}s"/></text>`;
      }
      return `<text ${attrs} opacity="0">${label(value)}<set attributeName="opacity" to="1" begin="${i === 0 ? "0" : begin}s" end="${end}s"/></text>`;
    })
    .join("\n  ");
}

const grow = (attr, from, to) =>
  `<animate attributeName="${attr}" from="${from}" to="${to}" begin="0s" dur="${(START + LENGTH).toFixed(2)}s" calcMode="spline" keyTimes="0;1" keySplines="0.2 0.8 0.2 1" fill="freeze"/>`;

// Ring split into easy / medium / hard parts of everything solved
function ring(stats, t, cx, cy, r) {
  const length = 2 * Math.PI * r;
  const gap = stats.solved > 1 ? 4 : 0;
  let offset = 0;
  const parts = stats.levels
    .map((level, i) => {
      if (!level.solved) return "";
      const size = (level.solved / stats.solved) * length;
      const part = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${t.levels[i]}" stroke-width="8" stroke-linecap="butt"
        stroke-dasharray="${Math.max(size - gap, 1).toFixed(2)} ${length.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"
        transform="rotate(-90 ${cx} ${cy})">${grow("stroke-dasharray", `0 ${length.toFixed(2)}`, `${Math.max(size - gap, 1).toFixed(2)} ${length.toFixed(2)}`)}</circle>`;
      offset += size;
      return part;
    })
    .join("");
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${t.track}" stroke-width="8"/>${parts}`;
}

function bars(stats, t, x, y, width) {
  return stats.levels
    .map((level, i) => {
      const top = y + i * 38;
      const share = level.total ? level.solved / level.total : 0;
      const fill = level.solved ? Math.max(share * width, 6) : 0;
      return `
    <text x="${x}" y="${top}" font-family="${SANS}" font-size="10.5" font-weight="700" letter-spacing="2.2" fill="${t.levels[i]}">${level.name.toUpperCase()}</text>
    ${counter(0, level.solved, `x="${x + width}" y="${top}" text-anchor="end" font-family="${SANS}" font-size="12" fill="${t.muted}"`, (n) => `<tspan fill="${t.text}" font-weight="700">${format(n)}</tspan> / ${format(level.total)}`)}
    <rect x="${x}" y="${top + 8}" width="${width}" height="6" rx="3" fill="${t.track}"/>
    ${fill ? `<rect x="${x}" y="${top + 8}" width="${fill.toFixed(2)}" height="6" rx="3" fill="${t.levels[i]}">${grow("width", 0, fill.toFixed(2))}</rect>` : ""}`;
    })
    .join("");
}

function card(stats, t) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="262" viewBox="0 0 560 262" role="img" aria-label="Bruce on LeetCode: ${stats.solved} problems solved">
  <title>Bruce on LeetCode</title>
  <defs>
    <radialGradient id="glow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(40 20) scale(320 200)">
      <stop offset="0" stop-color="#FFA116" stop-opacity="0.10"/>
      <stop offset="1" stop-color="#FFA116" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="0.5" y="0.5" width="559" height="261" rx="18" fill="${t.bg}" stroke="${t.border}"/>
  <rect x="0.5" y="0.5" width="559" height="261" rx="18" fill="url(#glow)"/>

  <!-- LeetCode logo -->
  <g transform="translate(28 22) scale(0.36)">
    <path fill="#FFA116" d="M67.506,83.066 C70.000,80.576 74.037,80.582 76.522,83.080 C79.008,85.578 79.002,89.622 76.508,92.112 L65.435,103.169 C55.219,113.370 38.560,113.518 28.172,103.513 C28.112,103.455 23.486,98.920 8.227,83.957 C-1.924,74.002 -2.936,58.074 6.616,47.846 L24.428,28.774 C33.910,18.621 51.387,17.512 62.227,26.278 L78.405,39.362 C81.144,41.577 81.572,45.598 79.361,48.342 C77.149,51.087 73.135,51.515 70.395,49.300 L54.218,36.217 C48.549,31.632 38.631,32.262 33.739,37.500 L15.927,56.572 C11.277,61.552 11.786,69.574 17.146,74.829 C28.351,85.816 36.987,94.284 36.997,94.294 C42.398,99.495 51.130,99.418 56.433,94.123 L67.506,83.066 Z"/>
    <path fill="${t.text}" d="M49.412,2.023 C51.817,-0.552 55.852,-0.686 58.423,1.722 C60.994,4.132 61.128,8.173 58.723,10.749 L15.928,56.572 C11.277,61.551 11.786,69.573 17.145,74.829 L36.909,94.209 C39.425,96.676 39.468,100.719 37.005,103.240 C34.542,105.760 30.506,105.804 27.990,103.336 L8.226,83.956 C-1.924,74.002 -2.936,58.074 6.617,47.846 L49.412,2.023 Z"/>
    <path fill="#B3B3B3" d="M40.606,72.001 C37.086,72.001 34.231,69.142 34.231,65.614 C34.231,62.087 37.086,59.228 40.606,59.228 L87.624,59.228 C91.145,59.228 94,62.087 94,65.614 C94,69.142 91.145,72.001 87.624,72.001 L40.606,72.001 Z"/>
  </g>
  <text x="72" y="39" font-family="${SANS}" font-size="20" font-weight="700" letter-spacing="-0.2" fill="${t.text}">Bruce</text>
  <text x="72" y="58" font-family="${SANS}" font-size="10" font-weight="600" letter-spacing="2.6" fill="${t.accent}">LEETCODE</text>

  ${stats.ranking ? counter(stats.ranking * 2, stats.ranking, `x="532" y="40" text-anchor="end" font-family="${SANS}" font-size="18" font-weight="700" letter-spacing="-0.2" fill="${t.text}"`, (n) => "#" + format(n)) : `<text x="532" y="40" text-anchor="end" font-family="${SANS}" font-size="16" font-weight="600" fill="${t.text}">—</text>`}
  <text x="532" y="58" text-anchor="end" font-family="${SANS}" font-size="10" font-weight="600" letter-spacing="2.6" fill="${t.muted}">GLOBAL RANK</text>

  <line x1="28" y1="80" x2="532" y2="80" stroke="${t.border}"/>

  ${ring(stats, t, 86, 145, 44)}
  ${counter(0, stats.solved, `x="86" y="151" text-anchor="middle" font-family="${SANS}" font-size="32" font-weight="800" letter-spacing="-0.5" fill="${t.text}"`, format)}
  <text x="86" y="170" text-anchor="middle" font-family="${SANS}" font-size="9" font-weight="600" letter-spacing="2.4" fill="${t.muted}">SOLVED</text>
  ${bars(stats, t, 170, 112, 362)}

  <line x1="28" y1="212" x2="532" y2="212" stroke="${t.border}"/>
  <text x="28" y="240" font-family="${SANS}" font-size="10" font-weight="600" letter-spacing="2.2" fill="${t.muted}">STREAK  <tspan fill="${t.accent}" font-weight="700">${format(stats.streak)}</tspan></text>
  <text x="280" y="240" text-anchor="middle" font-family="${SANS}" font-size="10" font-weight="600" letter-spacing="2.2" fill="${t.muted}">ACTIVE DAYS  <tspan fill="${t.text}" font-weight="700">${format(stats.activeDays)}</tspan></text>
  <text x="532" y="240" text-anchor="end" font-family="${SANS}" font-size="10" font-weight="600" letter-spacing="2.2" fill="${t.muted}">BEGINNER → MASTER</text>
</svg>
`;
}

const stats = toStats(await loadStats());
for (const [name, t] of Object.entries(themes)) {
  await writeFile(new URL(`../assets/leetcode-${name}.svg`, import.meta.url), card(stats, t));
}
console.log(`LeetCode card updated: ${stats.solved} solved`);
