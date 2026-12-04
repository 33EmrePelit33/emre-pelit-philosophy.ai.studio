#!/usr/bin/env node
/**
 * Full-Corpus Bilingual (TR / EN) Sitemap, Academic Scholar Sitemap & Live Blogger Snapshot Generator
 *
 * - Supports `--sync` to fetch 100% of live published articles from https://emrepelit7337.blogspot.com
 *   into .blogger-all-304-cache.json and /public/data/corpus-snapshot.json
 * - Merges all live Blogger articles with curated flagship works + SciPhi-Clone & HOLO-KAPU projects
 * - Emits clean HTTP-200-guaranteed TR/EN canonical XML sitemaps:
 *   /sitemap_index.xml, /sitemap.xml, /sitemap-articles.xml, /sitemap-scholar.xml, /sitemap-projects.xml
 * - Emits crawler-inclusive /robots.txt allowing all major web search, academic, and AI discovery crawlers
 * - Generates /dist/en/index.html static entry shell with English metadata
 * - Preserves Google Search Console verification files (/google5d3436c931b6024c.html)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, 'dist');
const PUBLIC_DIR = path.join(ROOT, 'public');
const FLAGSHIP_SRC = path.join(ROOT, 'src', 'data', 'flagshipCorpus.ts');
const BLOGGER_CACHE_PATH = path.join(ROOT, '.blogger-all-304-cache.json');
const BLOGGER_ORIGIN = 'https://emrepelit7337.blogspot.com';
const CANONICAL_ORIGIN = (
  process.env.VITE_CANONICAL_DOMAIN || 'https://philosophy-emrepelit.ai.studio'
).replace(/\/+$/, '');

const SHOULD_SYNC_LIVE = process.argv.includes('--sync');

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildSemanticSlug(title, fallbackId, postNumber) {
  const charMap = {
    ç: 'c', Ç: 'c', ğ: 'g', Ğ: 'g', ı: 'i', İ: 'i',
    ö: 'o', Ö: 'o', ş: 's', Ş: 's', ü: 'u', Ü: 'u',
    ä: 'ae', Ä: 'ae', ß: 'ss',
    é: 'e', É: 'e', è: 'e', È: 'e', ê: 'e', Ê: 'e', ë: 'e', Ë: 'e',
    à: 'a', À: 'a', á: 'a', Á: 'a', â: 'a', Â: 'a', ã: 'a', Ã: 'a', å: 'a', Å: 'a',
    î: 'i', Î: 'i', ï: 'i', Ï: 'i', í: 'i', Í: 'i', ì: 'i', Ì: 'i',
    ó: 'o', Ó: 'o', ò: 'o', Ò: 'o', ô: 'o', Ô: 'o', õ: 'o', Õ: 'o', ø: 'o', Ø: 'o',
    ú: 'u', Ú: 'u', ù: 'u', Ù: 'u', û: 'u', Û: 'u', ñ: 'n', Ñ: 'n',
  };
  const base = String(title || '')
    .split('')
    .map((ch) => charMap[ch] || ch)
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72)
    .replace(/-+$/g, '');
  if (!base) return String(fallbackId || `article-${postNumber || 1}`);
  return postNumber ? `${base}-${postNumber}` : base;
}

function stripHtml(raw = '') {
  return String(raw)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h1|h2|h3|h4|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function inferCategoryAndSim(title = '', text = '', tags = []) {
  const hay = `${title} ${text.slice(0, 600)} ${tags.join(' ')}`.toLowerCase();
  if (/kuantum|quantum|schr|qasm|dolaşıklık|entangle|entropi|entropy|planck/.test(hay)) {
    return { category: 'Kuantum Fiziği', simulationType: 'quantum' };
  }
  if (/evren|kozmoloji|cosmolog|big bang|karadelik|black hole|hologra/.test(hay)) {
    return { category: 'Kozmoloji & Holografi', simulationType: 'holographic' };
  }
  if (/zaman|relativity|görelilik|uzay-zaman|spacetime/.test(hay)) {
    return { category: 'Zaman & Görelilik', simulationType: 'spacetime' };
  }
  if (/yapay zeka|robot|algoritma|sciphi|holo-kapu|simülasyon|simulation|yazılım|makine/.test(hay)) {
    return { category: 'Yazılım & Uygulama Projeleri', simulationType: 'software' };
  }
  if (/parçacık|higgs|cern|proton|kuark|quark/.test(hay)) {
    return { category: 'Parçacık Fiziği', simulationType: 'higgs' };
  }
  if (/kaos|chaos|epistemoloji|epistemology|olasılık|belirsizlik/.test(hay)) {
    return { category: 'Epistemoloji & Kaos', simulationType: 'chaos' };
  }
  return { category: 'Zihin Felsefesi', simulationType: 'consciousness' };
}

async function syncLiveBloggerFeed() {
  const pageSize = 150;
  let startIndex = 1;
  let totalResults = 0;
  let blogTitle = 'Emre Pelit — Sci-Phil Bilim, Felsefe ve Simülasyon Arşivi';
  const allRawEntries = [];

  while (true) {
    const url = `${BLOGGER_ORIGIN}/feeds/posts/default?alt=json&start-index=${startIndex}&max-results=${pageSize}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'EmrePelit-SciPhil-Prerender/6.0' },
    });
    if (!res.ok) throw new Error(`Blogger HTTP ${res.status}`);
    const data = await res.json();
    if (startIndex === 1) {
      totalResults = parseInt(data?.feed?.openSearch$totalResults?.$t || '0', 10);
      blogTitle = data?.feed?.title?.$t || blogTitle;
    }
    const entries = data?.feed?.entry || [];
    if (entries.length === 0) break;
    allRawEntries.push(...entries);
    startIndex += entries.length;
    if (totalResults > 0 && allRawEntries.length >= totalResults) break;
  }

  const effectiveTotal = Math.max(totalResults, allRawEntries.length);
  const parsedEntries = allRawEntries.map((entry, idx) => {
    const postNumber = Math.max(1, effectiveTotal - idx);
    const rawId = entry?.id?.$t || `post-${postNumber}`;
    const postIdMatch = rawId.match(/post-(\d+)/);
    const bloggerPostId = postIdMatch ? postIdMatch[1] : String(postNumber);
    const title = String(entry?.title?.$t || `Emre Pelit Makalesi #${postNumber}`).trim();
    const publishedIso = entry?.published?.$t || new Date().toISOString();
    const updatedIso = entry?.updated?.$t || publishedIso;
    const publishedAt = publishedIso.slice(0, 10);
    const altLink = (entry?.link || []).find((l) => l.rel === 'alternate');
    const bloggerUrl = altLink?.href || BLOGGER_ORIGIN;
    const rawHtml = entry?.content?.$t || entry?.summary?.$t || '';
    const imgMatch = rawHtml.match(/<img[^>]+src=["']([^"']+)["']/i);
    const imageUrl = entry?.media$thumbnail?.url?.replace(/\/s\d+(-c)?\//, '/s1200/') || imgMatch?.[1] || null;
    const plain = stripHtml(rawHtml);
    const paragraphs = plain
      .split(/\n+/)
      .map((p) => p.trim())
      .filter((p) => p.length > 12);
    const safeParagraphs = paragraphs.length > 0 ? paragraphs : [plain || title];
    const abstract = safeParagraphs.slice(0, 2).join(' ').slice(0, 480);
    const keyFindings = safeParagraphs.slice(0, 3).map((p) => p.slice(0, 220));
    const tags = (entry?.category || []).map((c) => c.term).filter(Boolean);
    const { category, simulationType } = inferCategoryAndSim(title, plain, tags);
    const wordCount = plain.split(/\s+/).filter(Boolean).length;
    const readTimeMinutes = Math.max(2, Math.min(25, Math.ceil(wordCount / 190)));
    const sha256Signature = crypto
      .createHash('sha256')
      .update(`EmrePelit::${bloggerPostId}::${title}::${plain.slice(0, 500)}`)
      .digest('hex');

    return {
      id: `blogger-${bloggerPostId}`,
      bloggerPostId,
      postNumber,
      title,
      publishedAt,
      publishedIso,
      updatedIso,
      bloggerUrl,
      imageUrl,
      category,
      simulationType,
      abstract,
      keyFindings,
      paragraphs: safeParagraphs,
      readTimeMinutes,
      sha256Signature,
    };
  });

  const nextCache = {
    fullTextVersion: 2,
    blogTitle,
    blogUrl: BLOGGER_ORIGIN,
    totalResults: effectiveTotal,
    latestPostId: allRawEntries[0]?.id?.$t || '',
    latestUpdatedIso: allRawEntries[0]?.updated?.$t || new Date().toISOString(),
    syncedAt: new Date().toISOString(),
    entries: parsedEntries,
  };

  fs.writeFileSync(BLOGGER_CACHE_PATH, JSON.stringify(nextCache), 'utf-8');

  const snapshotPayload = JSON.stringify(
    {
      syncedAt: nextCache.syncedAt,
      blogUrl: BLOGGER_ORIGIN,
      blogTitle: nextCache.blogTitle,
      totalArticles: parsedEntries.length,
      latestPostId: nextCache.latestPostId,
      latestUpdatedIso: nextCache.latestUpdatedIso,
      articles: parsedEntries,
    },
    null,
    2
  );
  for (const baseDir of [PUBLIC_DIR, DIST_DIR]) {
    if (fs.existsSync(baseDir)) {
      const dataDir = path.join(baseDir, 'data');
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(path.join(dataDir, 'corpus-snapshot.json'), snapshotPayload, 'utf-8');
    }
  }

  console.log(`[prerender] Synced ${parsedEntries.length} live Blogger articles from ${BLOGGER_ORIGIN}.`);
  return parsedEntries;
}

function loadCachedBloggerEntries() {
  if (!fs.existsSync(BLOGGER_CACHE_PATH)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(BLOGGER_CACHE_PATH, 'utf-8'));
    return Array.isArray(parsed?.entries) ? parsed.entries : [];
  } catch {
    return [];
  }
}

function extractFlagshipSlugs() {
  if (!fs.existsSync(FLAGSHIP_SRC)) return [];
  const raw = fs.readFileSync(FLAGSHIP_SRC, 'utf-8');
  const slugs = [];
  const regex = /slug:\s*'([a-z0-9-]+)'/g;
  let match;
  while ((match = regex.exec(raw)) !== null) {
    if (!slugs.includes(match[1])) slugs.push(match[1]);
  }
  return slugs;
}

function buildArticleRecords(flagshipSlugs, bloggerEntries) {
  const seen = new Set();
  const records = [];
  const today = new Date().toISOString().slice(0, 10);

  for (const entry of bloggerEntries) {
    const slug = buildSemanticSlug(entry.title, entry.id, entry.postNumber);
    if (seen.has(slug)) continue;
    seen.add(slug);
    const lastmod = /^\d{4}-\d{2}-\d{2}/.test(entry.publishedAt || '')
      ? entry.publishedAt.slice(0, 10)
      : today;
    records.push({ slug, lastmod });
  }

  for (const slug of flagshipSlugs) {
    if (seen.has(slug)) continue;
    seen.add(slug);
    records.push({ slug, lastmod: today });
  }

  return records;
}

function buildMainSitemapXml(articleRecords) {
  const today = new Date().toISOString().slice(0, 10);
  const urlEntries = [];

  const addBilingualPair = (trPath, enPath, priority, changefreq = 'weekly', lastmod = today) => {
    const trUrl = `${CANONICAL_ORIGIN}${trPath}`;
    const enUrl = `${CANONICAL_ORIGIN}${enPath}`;
    for (const loc of [trUrl, enUrl]) {
      urlEntries.push(
        `  <url>\n` +
          `    <loc>${escapeXml(loc)}</loc>\n` +
          `    <lastmod>${escapeXml(lastmod)}</lastmod>\n` +
          `    <changefreq>${changefreq}</changefreq>\n` +
          `    <priority>${priority}</priority>\n` +
          `    <xhtml:link rel="alternate" hreflang="tr" href="${escapeXml(trUrl)}" />\n` +
          `    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(enUrl)}" />\n` +
          `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(trUrl)}" />\n` +
          `  </url>`
      );
    }
  };

  addBilingualPair('/', '/en/', '1.0', 'daily');
  addBilingualPair('/archive', '/en/archive', '0.95', 'daily');
  addBilingualPair('/projects', '/en/projects', '0.95', 'weekly');
  addBilingualPair('/projects/sciphi-clone', '/en/projects/sciphi-clone', '0.95', 'monthly');
  addBilingualPair('/projects/holo-kapu', '/en/projects/holo-kapu', '0.90', 'monthly');
  addBilingualPair('/arena', '/en/arena', '0.85', 'weekly');

  for (const rec of articleRecords) {
    addBilingualPair(`/tr/makale/${rec.slug}`, `/en/article/${rec.slug}`, '0.90', 'weekly', rec.lastmod);
  }

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n` +
    `        xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
    `${urlEntries.join('\n')}\n` +
    `</urlset>\n`
  );
}

function buildArticlesSitemapXml(articleRecords) {
  const urlEntries = [];
  for (const rec of articleRecords) {
    const trUrl = `${CANONICAL_ORIGIN}/tr/makale/${rec.slug}`;
    const enUrl = `${CANONICAL_ORIGIN}/en/article/${rec.slug}`;
    for (const loc of [trUrl, enUrl]) {
      urlEntries.push(
        `  <url>\n` +
          `    <loc>${escapeXml(loc)}</loc>\n` +
          `    <lastmod>${escapeXml(rec.lastmod)}</lastmod>\n` +
          `    <changefreq>weekly</changefreq>\n` +
          `    <priority>0.92</priority>\n` +
          `    <xhtml:link rel="alternate" hreflang="tr" href="${escapeXml(trUrl)}" />\n` +
          `    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(enUrl)}" />\n` +
          `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(trUrl)}" />\n` +
          `  </url>`
      );
    }
  }
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n` +
    `        xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
    `${urlEntries.join('\n')}\n` +
    `</urlset>\n`
  );
}

function buildScholarSitemapXml(articleRecords) {
  const today = new Date().toISOString().slice(0, 10);
  const nodes = [
    `  <url>\n    <loc>${escapeXml(`${CANONICAL_ORIGIN}/projects/sciphi-clone`)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>1.0</priority>\n  </url>`,
    `  <url>\n    <loc>${escapeXml(`${CANONICAL_ORIGIN}/en/projects/sciphi-clone`)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>1.0</priority>\n  </url>`,
    `  <url>\n    <loc>${escapeXml(`${CANONICAL_ORIGIN}/projects/holo-kapu`)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.95</priority>\n  </url>`,
    `  <url>\n    <loc>${escapeXml(`${CANONICAL_ORIGIN}/en/projects/holo-kapu`)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.95</priority>\n  </url>`,
    ...articleRecords.map(
      (rec) =>
        `  <url>\n    <loc>${escapeXml(`${CANONICAL_ORIGIN}/tr/makale/${rec.slug}`)}</loc>\n    <lastmod>${escapeXml(rec.lastmod)}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.95</priority>\n  </url>`
    ),
  ];
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `${nodes.join('\n')}\n` +
    `</urlset>\n`
  );
}

function buildProjectsSitemapXml() {
  const today = new Date().toISOString().slice(0, 10);
  const pairs = [
    ['/projects', '/en/projects'],
    ['/projects/sciphi-clone', '/en/projects/sciphi-clone'],
    ['/projects/holo-kapu', '/en/projects/holo-kapu'],
  ];
  const nodes = pairs.flatMap(([trPath, enPath]) => {
    const trUrl = `${CANONICAL_ORIGIN}${trPath}`;
    const enUrl = `${CANONICAL_ORIGIN}${enPath}`;
    return [trUrl, enUrl].map(
      (loc) =>
        `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.95</priority>\n    <xhtml:link rel="alternate" hreflang="tr" href="${escapeXml(trUrl)}" />\n    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(enUrl)}" />\n    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(trUrl)}" />\n  </url>`
    );
  });
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n` +
    `        xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
    `${nodes.join('\n')}\n` +
    `</urlset>\n`
  );
}

function buildSitemapIndexXml() {
  const today = new Date().toISOString().slice(0, 10);
  const maps = ['sitemap.xml', 'sitemap-articles.xml', 'sitemap-scholar.xml', 'sitemap-projects.xml'];
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    maps
      .map(
        (m) =>
          `  <sitemap>\n    <loc>${escapeXml(`${CANONICAL_ORIGIN}/${m}`)}</loc>\n    <lastmod>${today}</lastmod>\n  </sitemap>`
      )
      .join('\n') +
    `\n</sitemapindex>\n`
  );
}

function buildRobotsTxt() {
  const crawlers = [
    'Googlebot', 'Google-InspectionTool', 'Googlebot-News', 'Googlebot-Image', 'Googlebot-Scholar',
    'Feedfetcher-Google', 'Google-Extended', 'Bingbot', 'msnbot', 'DuckDuckBot', 'Applebot',
    'Applebot-Extended', 'Bravesearch', 'Yandex', 'Baiduspider', 'Yeti', 'SeznamBot', 'Qwantify',
    'Ecosia', 'ia_archiver', 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'anthropic-ai',
    'PerplexityBot', 'GrokBot', 'xAI-Bot', 'SemanticScholarBot', 'OpenAlex', 'COREBot', 'BASEBot', 'OpenAIRE',
  ];
  return [
    ...crawlers.flatMap((ua) => [`User-agent: ${ua}`, 'Allow: /', '']),
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /*?section=',
    'Disallow: /*?tab=',
    '',
    `Sitemap: ${CANONICAL_ORIGIN}/sitemap_index.xml`,
    `Sitemap: ${CANONICAL_ORIGIN}/sitemap.xml`,
    `Sitemap: ${CANONICAL_ORIGIN}/sitemap-articles.xml`,
    `Sitemap: ${CANONICAL_ORIGIN}/sitemap-scholar.xml`,
    `Sitemap: ${CANONICAL_ORIGIN}/sitemap-projects.xml`,
    `Sitemap: ${CANONICAL_ORIGIN}/rss.xml`,
    `Sitemap: ${CANONICAL_ORIGIN}/atom.xml`,
    '',
  ].join('\n');
}

async function run() {
  let bloggerEntries = [];
  if (SHOULD_SYNC_LIVE) {
    try {
      bloggerEntries = await syncLiveBloggerFeed();
    } catch (err) {
      console.warn('[prerender] Live Blogger sync failed, falling back to cache:', err?.message || err);
      bloggerEntries = loadCachedBloggerEntries();
    }
  } else {
    bloggerEntries = loadCachedBloggerEntries();
  }

  const flagshipSlugs = extractFlagshipSlugs();
  const articleRecords = buildArticleRecords(flagshipSlugs, bloggerEntries);

  const outputs = {
    'sitemap_index.xml': buildSitemapIndexXml(),
    'sitemap.xml': buildMainSitemapXml(articleRecords),
    'sitemap-articles.xml': buildArticlesSitemapXml(articleRecords),
    'sitemap-scholar.xml': buildScholarSitemapXml(articleRecords),
    'sitemap-projects.xml': buildProjectsSitemapXml(),
    'robots.txt': buildRobotsTxt(),
  };

  for (const [fileName, content] of Object.entries(outputs)) {
    fs.writeFileSync(path.join(PUBLIC_DIR, fileName), content, 'utf-8');
    if (fs.existsSync(DIST_DIR)) {
      fs.writeFileSync(path.join(DIST_DIR, fileName), content, 'utf-8');
    }
  }

  if (fs.existsSync(DIST_DIR)) {
    const distIndexPath = path.join(DIST_DIR, 'index.html');
    if (fs.existsSync(distIndexPath)) {
      const baseHtml = fs.readFileSync(distIndexPath, 'utf-8');
      const enHtml = baseHtml
        .replace('<html lang="tr">', '<html lang="en">')
        .replace(
          /<link rel="canonical" href="[^"]*"\s*\/>/,
          `<link rel="canonical" href="${CANONICAL_ORIGIN}/en/" />`
        )
        .replace(
          /<title>[^<]*<\/title>/,
          '<title>Emre Pelit Sci-Phil — Philosophy of Science, Kalam &amp; Technical Simulation Archive</title>'
        );
      const enDir = path.join(DIST_DIR, 'en');
      fs.mkdirSync(enDir, { recursive: true });
      fs.writeFileSync(path.join(enDir, 'index.html'), enHtml, 'utf-8');
    }
  }

  console.log(
    `[prerender] Generated full TR/EN canonical sitemaps & robots.txt (${bloggerEntries.length} live Blogger articles + ${flagshipSlugs.length} flagship works = ${articleRecords.length} total canonical articles, canonical=${CANONICAL_ORIGIN}).`
  );
}

run();
