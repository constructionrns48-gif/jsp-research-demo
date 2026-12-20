const CATEGORIES = {
  "Tours & Travel": [
    "train ticket booking", "travel booking services", "tour packages"
  ],
  "All Services": [
    "online government services", "PAN card services",
    "Himcare card assistance", "CSC services"
  ],
  "Admissions": [
    "online admission", "distance education admission",
    "online university courses"
  ],
  "Website Design": [
    "business website design", "ecommerce website development",
    "website design services"
  ]
};

const SEARCH_URL = "https://html.duckduckgo.com/html/";
const SEARCH_TIMEOUT = 3500;
const PAGE_TIMEOUT = 6000;
const MAX_PAGES = 5;

function clean(text = "") {
  return text.replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ").trim();
}

function looksBlocked(html) {
  return !/result__a/.test(html) &&
    /anomaly|captcha|challenge|unusual traffic|too many requests/i.test(html);
}

function extractResults(html) {
  const results = [];
  const blocks = html.match(/<div class="result[^"]*"[\s\S]*?<\/div>\s*<\/div>/g) || [];

  for (const block of blocks) {
    const link = block.match(/class="result__a"[^>]*href="([^"]+)"/);
    const title = block.match(/class="result__a"[^>]*>([\s\S]*?)<\/a>/);
    const snippet = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/);

    if (!link || !title) continue;

    let url = link[1].replace(/&amp;/g, "&");

    try {
      const parsed = new URL(url, "https://duckduckgo.com");
      const redirected = parsed.searchParams.get("uddg");
      if (redirected) url = decodeURIComponent(redirected);
    } catch {}

    if (!url.startsWith("http")) continue;

    results.push({
      title: clean(title[1]),
      url,
      snippet: clean(snippet?.[1] || "")
    });
  }

  return results.slice(0, 8);
}

const AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0 Safari/537.36"
];

let active = 0;
const waiting = [];

async function limit() {
  if (active >= 4) await new Promise(resolve => waiting.push(resolve));
  active++;
}

function release() {
  active--;
  const next = waiting.shift();
  if (next) next();
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function searchOnce(query, attempt) {
  const url = SEARCH_URL + "?q=" + encodeURIComponent(query);

  const response = await fetch(url, {
    headers: {
      "User-Agent": AGENTS[attempt % AGENTS.length],
      "Accept": "text/html,application/xhtml+xml",
      "Accept-Language": "en-US,en;q=0.9"
    },
    signal: AbortSignal.timeout(SEARCH_TIMEOUT)
  });

  if (!response.ok) throw new Error("Public search unavailable");

  const html = await response.text();
  const results = extractResults(html);

  if (!results.length && looksBlocked(html)) {
    throw new Error("Search provider is rate-limiting automated requests; try again in a few minutes");
  }

  return results;
}

let call = 0;

async function searchWeb(query) {
  await limit();

  try {
    return await searchOnce(query, call++);
  } finally {
    release();
  }
}

async function researchQueries(queries) {
  const settled = await Promise.allSettled(queries.map(q => searchWeb(q)));

  return settled.map((outcome, i) => {
    if (outcome.status === "fulfilled") {
      return { query: queries[i], results: outcome.value };
    }
    return {
      query: queries[i],
      results: [],
      error: outcome.reason?.message || "Search unavailable or rate-limited"
    };
  });
}

function uniqueResults(groups) {
  const map = new Map();

  for (const group of groups) {
    for (const result of group.results || []) {
      if (!map.has(result.url)) map.set(result.url, result);
    }
  }

  return [...map.values()];
}

async function marketResearch(category) {
  const keywords = CATEGORIES[category];
  if (!keywords) throw new Error("Invalid category");

  const queries = [
    ...keywords.slice(0, 2).map(k => `${k} India search trends`),
    ...keywords.slice(0, 2).map(k => `${k} frequently asked questions India`),
    ...keywords.slice(0, 2).map(k => `${k} guide services India`),
    `${category} India customer questions`
  ];

  const research = await researchQueries(queries);

  return {
    agent: "Market Research",
    category,
    SEO: {
      focus: keywords,
      findings: research.slice(0, 3)
    },
    AEO: {
      focus: "Customer questions and answer opportunities",
      findings: research.slice(3, 6)
    },
    GEO: {
      focus: "Useful, authoritative sources that may support AI-search visibility",
      findings: research.slice(6)
    },
    sources: uniqueResults(research),
    limitations: "Search results are discovery evidence, not verified search volumes or ranking positions."
  };
}

async function competitorResearch(category) {
  const keywords = CATEGORIES[category];
  if (!keywords) throw new Error("Invalid category");

  const queries = [
    ...keywords.slice(0, 3).map(k => `best ${k} India websites`),
    ...keywords.slice(0, 2).map(k => `${k} FAQ India`),
    `${category} India leading websites`
  ];

  const research = await researchQueries(queries);
  const competitors = uniqueResults(research);

  return {
    agent: "Competitor Research",
    category,
    SEO: {
      findings: research.slice(0, 3)
    },
    AEO: {
      findings: research.slice(3, 5)
    },
    GEO: {
      findings: research.slice(5),
      note: "These are discoverable web sources, not confirmed ChatGPT, Gemini or Perplexity citations."
    },
    competitors,
    comparisonStatus: "Discovery only. Detailed competitor metrics require further page-level analysis.",
    sources: competitors
  };
}

async function fetchPage(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; JanSevaPointAudit/1.0)" },
    redirect: "follow",
    signal: AbortSignal.timeout(PAGE_TIMEOUT)
  });

  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const html = await response.text();

  return {
    url,
    status: response.status,
    title: clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || ""),
    description: clean(
      html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)/i)?.[1] ||
      html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i)?.[1] || ""
    ),
    h1: [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map(m => clean(m[1])),
    h2Count: [...html.matchAll(/<h2[\s>]/gi)].length,
    canonical: html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)/i)?.[1] || "",
    hasSchema: /application\/ld\+json/i.test(html),
    hasFaq: /FAQPage|Frequently Asked Questions/i.test(html),
    internalLinks: [...html.matchAll(/<a[^>]+href=["']([^"'#]+)["']/gi)]
      .map(m => m[1])
      .filter(h => h.startsWith("/") || h.includes(new URL(url).hostname))
      .slice(0, 30)
  };
}

async function websiteAudit(site) {
  const base = new URL(site);
  const pages = [base.href];
  const checked = [];
  const issues = [];

  const first = await fetchPage(pages[0]).catch(error => {
    issues.push(`${pages[0]}: Page could not be checked (${error.message})`);
    return null;
  });

  if (first) {
    checked.push(first);
    for (const link of first.internalLinks) {
      if (pages.length >= MAX_PAGES) break;
      try {
        const absolute = new URL(link, base).href;
        if (new URL(absolute).hostname === base.hostname && !pages.includes(absolute)) {
          pages.push(absolute);
        }
      } catch {}
    }

    const extra = pages.slice(1);
    const settled = await Promise.allSettled(extra.map(u => fetchPage(u)));

    settled.forEach((outcome, i) => {
      if (outcome.status === "fulfilled") checked.push(outcome.value);
      else issues.push(`${extra[i]}: Page could not be checked (${outcome.reason?.message || "fetch failed"})`);
    });
  }

  for (const page of checked) {
    if (!page.title) issues.push(`${page.url}: Missing title`);
    if (!page.description) issues.push(`${page.url}: Missing meta description`);
    if (page.h1.length !== 1) issues.push(`${page.url}: Expected one H1; found ${page.h1.length}`);
    if (!page.hasSchema) issues.push(`${page.url}: No JSON-LD schema detected`);
    if (!page.canonical) issues.push(`${page.url}: Canonical tag not detected`);
  }

  const technical = {
    pagesChecked: checked.length,
    pages,
    issues,
    pageDetails: checked
  };

  return {
    agent: "Website Audit",
    SEO: technical,
    AEO: {
      faqPagesDetected: checked.filter(p => p.hasFaq).map(p => p.url),
      recommendations: [
        "Answer real customer questions clearly.",
        "Use descriptive headings and concise answers.",
        "Add relevant FAQ content where it genuinely helps visitors."
      ]
    },
    GEO: {
      schemaDetected: checked.filter(p => p.hasSchema).map(p => p.url),
      recommendations: [
        "Publish accurate business details and service information.",
        "Use trustworthy references for factual claims.",
        "Create helpful, original and well-structured service pages."
      ]
    },
    sources: checked.map(p => p.url),
    limitations: "This is a basic public-page crawl, not a Google ranking or AI citation measurement."
  };
}

export default async (req) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ success: false, error: "POST required" }), {
      status: 405,
      headers: { "Content-Type": "application/json" }
    });
  }

  try {
    const body = await req.json();
    const action = body.action;
    const category = body.category || "All Services";

    let result;

    if (action === "market") {
      result = await marketResearch(category);
    } else if (action === "competitor") {
      result = await competitorResearch(category);
    } else if (action === "audit") {
      if (!body.websiteUrl) throw new Error("Website URL is required");
      const site = new URL(body.websiteUrl);
      if (!["http:", "https:"].includes(site.protocol)) {
        throw new Error("Invalid website URL");
      }
      result = await websiteAudit(site.href);
    } else if (action === "all") {
      if (!body.websiteUrl) throw new Error("Website URL is required");
      const site = new URL(body.websiteUrl);
      if (!["http:", "https:"].includes(site.protocol)) {
        throw new Error("Invalid website URL");
      }
      const [market, competitor, audit] = await Promise.all([
        marketResearch(category),
        competitorResearch(category),
        websiteAudit(site.href)
      ]);
      result = { market, competitor, audit };
    } else {
      throw new Error("Unknown action");
    }

    return new Response(JSON.stringify({
      success: true,
      generatedAt: new Date().toISOString(),
      result
    }), {
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
    });

  } catch (error) {
    return new Response(JSON.stringify({
      success: false,
      error: error.message
    }), {
      status: 400,
      headers: { "Content-Type": "application/json" }
    });
  }
};
