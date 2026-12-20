const SITE = "https://jansevapoint.shop";

const categories = {
  travel: [
    "India travel booking services",
    "India tour packages customer demand",
    "India train bus flight booking"
  ],
  services: [
    "Himachal online government services",
    "India CSC PAN card online services",
    "Himachal digital service centre"
  ],
  admissions: [
    "India online distance education admission",
    "India online MBA BBA BCA admission",
    "UGC DEB recognised universities India"
  ],
  webdesign: [
    "India website design services",
    "small business website development India",
    "India ecommerce website development"
  ]
};

const esc = s => String(s ?? "").replace(/&amp;/g, "&").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
async function searchWeb(query) {
  const url = "https://html.duckduckgo.com/html/?q=" + encodeURIComponent(query);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9"
      }
    });

    if (!res.ok) throw new Error("Search HTTP " + res.status);

    const html = await res.text();
    const matches = [
      ...html.matchAll(
        /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi
      )
    ];

    return matches.slice(0, 8).map(m => {
      let link = m[1];

      try {
        const u = new URL(link, "https://duckduckgo.com");
        if (u.hostname.includes("duckduckgo.com")) link = u.searchParams.get("uddg") || link;
      } catch {}

      return {
        title: m[2].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(),
        url: link
      };
    }).filter(x => /^https?:\/\//.test(x.url));
  } finally {
    clearTimeout(timer);
  }
}

async function marketResearch(category) {
  const key = categories[category] ? category : "all";
  const queries = key === "all"
    ? Object.values(categories).map(list => list[0])
    : categories[key];

  const settled = await Promise.allSettled(queries.map(q => searchWeb(q)));

  const results = [];
  settled.forEach(r => {
    if (r.status === "fulfilled") results.push(...r.value);
  });

  const unique = [...new Map(results.map(x => [x.url, x])).values()];

  const label = key === "all"
    ? "all categories"
    : key;

  const body = unique.map(x => `
    <div style="padding:10px 0;border-bottom:1px solid #e4e8f0">
      <b>${esc(x.title || "Untitled result")}</b><br>
      <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.url)}</a>
    </div>
  `).join("");

  const status = unique.length
    ? ""
    : `<p><b>No results returned.</b> The public search endpoint did not give results for this run (it often blocks automated requests). Try again, or pick a single category.</p>`;

  return `
    <h2>Market Research Results</h2>
    <p>Category: <b>${esc(label)}</b> · Queries used: ${esc(queries.join(" | "))}</p>
    <p class="muted">Public search results only. No search volumes, rankings or traffic numbers are provided. Verify each source yourself.</p>
    ${status}
    ${body || ""}
  `;
}

async function websiteAudit() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  let html = "";

  try {
    const res = await fetch(SITE, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; JSPResearchDemo/1.0)" }
    });
    if (!res.ok) throw new Error("Website HTTP " + res.status);
    html = await res.text();
  } finally {
    clearTimeout(timer);
  }

  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() || "";
  const description =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)/i)?.[1] || "";
  const h1 = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)];
  const h2 = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)];

  return `
    <h2>Website SEO Audit</h2>
    <p><b>Website:</b> ${SITE}</p>
    <ul>
      <li><b>Page title:</b> ${esc(title || "Missing")}</li>
      <li><b>Meta description:</b> ${esc(description || "Missing")}</li>
      <li><b>H1 count:</b> ${h1.length}</li>
      <li><b>H2 count:</b> ${h2.length}</li>
    </ul>
    <h3>Recommended improvements</h3>
    <ul>
      <li>Improve page titles and descriptions.</li>
      <li>Add useful H1 and H2 headings.</li>
      <li>Improve internal linking.</li>
      <li>Add WhatsApp enquiry buttons.</li>
      <li>Check indexing in Google Search Console.</li>
    </ul>
  `;
}

export default async (req) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "POST required" }), {
      status: 405,
      headers: { "Content-Type": "application/json" }
    });
  }

  try {
    const body = await req.json();
    const agent = body.agent || "market";
    let html = "";

    if (agent === "market") {
      html = await marketResearch(body.category);
    } else if (agent === "competitor") {
      html = await marketResearch(body.category);
    } else if (agent === "audit") {
      html = await websiteAudit();
    } else {
      html = await marketResearch(body.category);
      html += "<hr>" + await websiteAudit();
    }

    return new Response(JSON.stringify({ html }), {
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message || "Research error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
};
