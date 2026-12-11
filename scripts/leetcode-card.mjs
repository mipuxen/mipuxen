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

const themes = {
  dark: {
    text: "#F5F5F5", muted: "#8B949E", track: "#21262D", border: "#30363D",
    accent: "#FFA116", levels: ["#3FB950", "#D29922", "#F85149"],
  },
  light: {
    text: "#1F2328", muted: "#656D76", track: "#EAEEF2", border: "#D0D7DE",
    accent: "#E8890C", levels: ["#1A7F37", "#BF8700", "#CF222E"],
  },
};

const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";
const format = (n) => Number(n).toLocaleString("en-US");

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
        transform="rotate(-90 ${cx} ${cy})"/>`;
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
    <text x="${x}" y="${top}" font-family="${SANS}" font-size="11" font-weight="600" letter-spacing="1.4" fill="${t.levels[i]}">${level.name.toUpperCase()}</text>
    <text x="${x + width}" y="${top}" text-anchor="end" font-family="${SANS}" font-size="12" fill="${t.muted}"><tspan fill="${t.text}" font-weight="600">${format(level.solved)}</tspan> / ${format(level.total)}</text>
    <rect x="${x}" y="${top + 8}" width="${width}" height="6" rx="3" fill="${t.track}"/>
    ${fill ? `<rect x="${x}" y="${top + 8}" width="${fill.toFixed(2)}" height="6" rx="3" fill="${t.levels[i]}"/>` : ""}`;
    })
    .join("");
}

function card(stats, t) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="262" viewBox="0 0 560 262" role="img" aria-label="LeetCode: ${stats.solved} problems solved">
  <title>LeetCode stats for ${USERNAME}</title>
  <rect x="0.5" y="0.5" width="559" height="261" rx="16" fill="none" stroke="${t.border}"/>

  <!-- KS seal -->
  <g transform="translate(28 22)">
    <circle cx="22" cy="22" r="21" fill="none" stroke="${t.text}" stroke-width="1.4"/>
    <circle cx="22" cy="22" r="17.5" fill="none" stroke="${t.text}" stroke-width="0.6" stroke-opacity="0.7"/>
    <text x="22" y="27.5" text-anchor="middle" font-family="${SERIF}" font-size="15" fill="${t.text}">KS</text>
  </g>
  <text x="84" y="40" font-family="${SANS}" font-size="16" font-weight="600" fill="${t.text}">Khoshimov · Bruce</text>
  <text x="84" y="58" font-family="${SANS}" font-size="10.5" letter-spacing="2" fill="${t.muted}">LEETCODE · <tspan fill="${t.accent}">${USERNAME.toUpperCase()}</tspan></text>

  <text x="532" y="40" text-anchor="end" font-family="${SANS}" font-size="16" font-weight="600" fill="${t.text}">${stats.ranking ? "#" + format(stats.ranking) : "—"}</text>
  <text x="532" y="58" text-anchor="end" font-family="${SANS}" font-size="10.5" letter-spacing="2" fill="${t.muted}">GLOBAL RANK</text>

  <line x1="28" y1="80" x2="532" y2="80" stroke="${t.border}"/>

  ${ring(stats, t, 86, 145, 44)}
  <text x="86" y="151" text-anchor="middle" font-family="${SANS}" font-size="28" font-weight="700" fill="${t.text}">${format(stats.solved)}</text>
  <text x="86" y="170" text-anchor="middle" font-family="${SANS}" font-size="9" letter-spacing="1.6" fill="${t.muted}">SOLVED</text>
  ${bars(stats, t, 170, 112, 362)}

  <line x1="28" y1="212" x2="532" y2="212" stroke="${t.border}"/>
  <text x="28" y="240" font-family="${SANS}" font-size="10.5" letter-spacing="1.6" fill="${t.muted}">STREAK  <tspan fill="${t.accent}" font-weight="700">${format(stats.streak)}</tspan></text>
  <text x="280" y="240" text-anchor="middle" font-family="${SANS}" font-size="10.5" letter-spacing="1.6" fill="${t.muted}">ACTIVE DAYS  <tspan fill="${t.text}" font-weight="700">${format(stats.activeDays)}</tspan></text>
  <text x="532" y="240" text-anchor="end" font-family="${SANS}" font-size="10.5" letter-spacing="1.6" fill="${t.muted}">BEGINNER → MASTER</text>
</svg>
`;
}

const stats = toStats(await loadStats());
for (const [name, t] of Object.entries(themes)) {
  await writeFile(new URL(`../assets/leetcode-${name}.svg`, import.meta.url), card(stats, t));
}
console.log(`LeetCode card updated: ${stats.solved} solved`);
