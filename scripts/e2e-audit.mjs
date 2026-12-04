#!/usr/bin/env node
/**
 * G6: Automated End-to-End (E2E) SEO, 12-Language SSR, FAQPage Schema & Accessibility Verification Suite
 * Run: npm run test:e2e
 */

const BASE_URL = (process.env.E2E_BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const CANONICAL_LANGUAGES = ['tr', 'en'];
const RETIRED_UNTRANSLATED_LANGUAGES = ['fi', 'ga', 'rm', 'ms', 'ta', 'es', 'de', 'fr', 'ru', 'ar', 'zh', 'ja'];

let passed = 0;
let failed = 0;
const failures = [];

function assertCheck(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`  [PASS] ${name}${detail ? ` (${detail})` : ''}`);
  } else {
    failed += 1;
    failures.push(`${name}${detail ? `: ${detail}` : ''}`);
    console.error(`  [FAIL] ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function fetchText(path) {
  const res = await fetch(`${BASE_URL}${path}`, { redirect: 'follow' });
  const text = await res.text();
  return { status: res.status, headers: res.headers, text };
}

async function fetchNoRedirect(path) {
  const res = await fetch(`${BASE_URL}${path}`, { redirect: 'manual' });
  const text = await res.text().catch(() => '');
  return { status: res.status, headers: res.headers, location: res.headers.get('location') || '', text };
}

async function fetchJson(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

async function run() {
  console.log(`\n=== E2E SEO, 12-Language SSR & Accessibility Audit (${BASE_URL}) ===\n`);

  // 1. Root HTML SEO & Accessibility Audit
  console.log('1. Root HTML, Meta Length & Accessibility');
  const root = await fetchText('/');
  assertCheck('Root / returns HTTP 200', root.status === 200, `status=${root.status}`);
  const titleMatch = root.text.match(/<title>([^<]+)<\/title>/i);
  const titleLen = titleMatch ? titleMatch[1].trim().length : 0;
  assertCheck('Root <title> exists and is concise (20–85 chars)', titleLen >= 20 && titleLen <= 85, `len=${titleLen}`);
  const descMatch = root.text.match(/<meta\s+name="description"\s+content="([^"]+)"/i);
  const descLen = descMatch ? descMatch[1].trim().length : 0;
  assertCheck('Root meta description exists (100–170 chars)', descLen >= 100 && descLen <= 170, `len=${descLen}`);
  assertCheck('OpenGraph og:title & og:description present', root.text.includes('property="og:title"') && root.text.includes('property="og:description"'));
  assertCheck('Native dark/light color-scheme meta present', root.text.includes('name="color-scheme"'));
  assertCheck('HTML lang attribute present for accessibility', /<html[^>]+lang="/i.test(root.text));

  // 2. Canonical TR & EN Routes + HTTP 301 Consolidation of Retired Untranslated Languages
  console.log('\n2. Canonical TR & EN Routes & HTTP 301 Consolidation of Untranslated Language Paths');
  for (const lang of CANONICAL_LANGUAGES) {
    const target = lang === 'tr' ? '/' : `/${lang}/`;
    const res = await fetchText(target);
    const hasHtml = res.text.includes('<!doctype html') || res.text.includes('<html');
    assertCheck(`Canonical language route ${target} returns HTTP 200 HTML`, res.status === 200 && hasHtml, `status=${res.status}`);
  }
  const retiredChecks = await Promise.all(
    RETIRED_UNTRANSLATED_LANGUAGES.map(async (lang) => {
      const res = await fetchNoRedirect(`/${lang}/`);
      return { lang, status: res.status, location: res.location };
    })
  );
  assertCheck(
    'All retired untranslated language roots (/fi/, /ga/, /rm/, /ms/, /ta/, /es/, /de/, etc.) permanently HTTP 301 redirect to canonical TR/EN',
    retiredChecks.every((c) => c.status === 301 && c.location.length > 0),
    `checked=${retiredChecks.length}, sample=${retiredChecks[0]?.lang}->${retiredChecks[0]?.status}:${retiredChecks[0]?.location}`
  );

  // 3. Discovery & Sitemap Feeds
  console.log('\n3. Sitemaps, RSS, Atom & Robots');
  for (const endpoint of [
    '/sitemap_index.xml',
    '/sitemap.xml',
    '/sitemap-lang-tr.xml',
    '/sitemap-lang-en.xml',
    '/rss.xml',
    '/atom.xml',
    '/robots.txt',
    '/google5d3436c931b6024c.html',
    '/emrepelit7337indexnow.txt',
  ]) {
    const r = await fetchText(endpoint);
    assertCheck(`${endpoint} returns HTTP 200 non-empty`, r.status === 200 && r.text.trim().length > 10, `bytes=${r.text.length}`);
  }
  for (const legacySm of ['/sitemap-23-languages.xml', '/sitemap-12-languages.xml', '/sitemap-turkish-12-languages.xml']) {
    const r = await fetchNoRedirect(legacySm);
    assertCheck(`Legacy sitemap ${legacySm} permanently consolidates via HTTP 301`, r.status === 301 && r.location.includes('sitemap'), `status=${r.status}, loc=${r.location}`);
  }

  const gscExact = await fetchText('/google5d3436c931b6024c.html');
  const gscFakeProbe = await fetchText('/google0000000000000000.html');
  const randomHtmlProbe = await fetchText('/nonexistent-gsc-probe-98765.html');
  assertCheck(
    'GSC HTML file returns exact 53-byte verification body and nonexistent google*.html / *.html probes strictly return HTTP 404',
    gscExact.status === 200 &&
      gscExact.text === 'google-site-verification: google5d3436c931b6024c.html' &&
      gscFakeProbe.status === 404 &&
      randomHtmlProbe.status === 404,
    `exact=${gscExact.status}/${gscExact.text.length}B, fakeGoogle=${gscFakeProbe.status}, fakeHtml=${randomHtmlProbe.status}`
  );

  // 4. Bilingual (TR & EN) SSR Article FAQPage JSON-LD & Microdata Verification
  console.log('\n4. Canonical TR & EN Article SSR FAQPage JSON-LD & Schema Microdata');
  const smEn = await fetchText('/sitemap-lang-en.xml');
  const sampleEnMatch = smEn.text.match(/https?:\/\/[^<"]+(\/en\/article\/[^<"]+)/);
  const sampleEnPath = sampleEnMatch ? sampleEnMatch[1] : '/en/article/the-fundamental-difference-between-a-qpu-and-the-heart-318';
  const sampleSlug = sampleEnPath.replace(/^\/en\/article\//, '');

  for (const lang of ['en', 'tr']) {
    const artRes = await fetchText(`/${lang}/article/${sampleSlug}`);
    const hasFaqJsonLd = artRes.text.includes('"@type":"FAQPage"');
    const hasFaqMicrodata = artRes.text.includes('itemtype="https://schema.org/FAQPage"');
    const hasBlogPosting = artRes.text.includes('"@type":"BlogPosting"');
    assertCheck(
      `SSR /${lang}/article/${sampleSlug.slice(0, 32)}… has FAQPage JSON-LD + Microdata + BlogPosting`,
      artRes.status === 200 && hasFaqJsonLd && hasFaqMicrodata && hasBlogPosting,
      `status=${artRes.status}`
    );
  }
  const retiredArticleRes = await fetchNoRedirect(`/fi/article/${sampleSlug}`);
  assertCheck(
    `Retired untranslated article path /fi/article/${sampleSlug.slice(0, 24)}… returns HTTP 301 to canonical TR/EN`,
    retiredArticleRes.status === 301 && retiredArticleRes.location.includes('/article/'),
    `status=${retiredArticleRes.status}, loc=${retiredArticleRes.location}`
  );

  // 5. G1, G2, G3 & G4 API Health Checks
  console.log('\n5. Backend API Health (G1 Translation Cache, G2 SMTP Status, G3 Webmaster API, G4 Auth Guard)');
  const cacheStats = await fetchJson('/api/ai/translation-cache/stats');
  assertCheck(
    'G1 /api/ai/translation-cache/stats responds with 2 canonical languages (TR & EN)',
    cacheStats.status === 200 && cacheStats.json?.success === true && cacheStats.json?.supportedLanguagesCount === 2,
    `langs=${cacheStats.json?.supportedLanguagesCount}`
  );

  const ownerStatus = await fetchJson('/api/security/owner-status');
  assertCheck(
    'G2 /api/security/owner-status reports valid SMTP provider state',
    ownerStatus.status === 200 && typeof ownerStatus.json?.smtpProvider === 'string'
  );

  const webmaster = await fetchJson('/api/indexing/webmaster-live');
  assertCheck(
    'G3 /api/indexing/webmaster-live returns GSC + Bing Webmaster status',
    webmaster.status === 200 &&
      webmaster.json?.success === true &&
      Boolean(webmaster.json?.googleSearchConsole) &&
      Boolean(webmaster.json?.bingWebmaster)
  );

  const unauthBookmarks = await fetchJson('/api/user/bookmarks');
  assertCheck(
    'G4 /api/user/bookmarks enforces Firebase Auth (returns HTTP 401 without token)',
    unauthBookmarks.status === 401,
    `status=${unauthBookmarks.status}`
  );

  // 6. KVKK (Law No. 6698) & EU GDPR (2016/679) Compliance Audit
  console.log('\n6. KVKK (6698) & EU GDPR (2016/679) Compliance Checks');
  assertCheck(
    'Root HTML contains NO pre-consent fonts.googleapis.com stylesheet link (GDPR IP isolation)',
    !root.text.includes('fonts.googleapis.com/css2')
  );
  const permPolicy = root.headers.get('permissions-policy') || '';
  const refPolicy = root.headers.get('referrer-policy') || '';
  assertCheck(
    'Privacy HTTP headers include Permissions-Policy (interest-cohort=()) & Referrer-Policy',
    permPolicy.includes('interest-cohort=()') && refPolicy.includes('strict-origin-when-cross-origin')
  );

  const manifest = await fetchJson('/api/privacy/compliance-manifest');
  assertCheck(
    'GET /api/privacy/compliance-manifest returns KVKK + GDPR metadata',
    manifest.status === 200 &&
      manifest.json?.success === true &&
      manifest.json?.privacyByDesign?.preConsentThirdPartyFontsBlocked === true &&
      manifest.json?.privacyByDesign?.gpcAndDntHonored === true &&
      manifest.json?.privacyByDesign?.thirdPartyRelayPiiMinimized === true
  );

  const unauthExport = await fetchJson('/api/privacy/export-my-data');
  assertCheck(
    'GET /api/privacy/export-my-data enforces auth (returns HTTP 401 without token)',
    unauthExport.status === 401,
    `status=${unauthExport.status}`
  );

  const unauthDelete = await fetchJson('/api/privacy/delete-my-data', { method: 'DELETE' });
  assertCheck(
    'DELETE /api/privacy/delete-my-data enforces auth (returns HTTP 401 without token)',
    unauthDelete.status === 401,
    `status=${unauthDelete.status}`
  );

  const ssrKvkk = await fetchText('/tr/kvkk');
  assertCheck(
    'SSR /tr/kvkk returns HTTP 200 with KVKK (6698) & GDPR disclosures',
    ssrKvkk.status === 200 && ssrKvkk.text.includes('6698') && ssrKvkk.text.includes('GDPR'),
    `status=${ssrKvkk.status}`
  );

  const ssrPrivacyEn = await fetchText('/en/privacy');
  assertCheck(
    'SSR /en/privacy returns HTTP 200 with GDPR (2016/679) & KVKK disclosures',
    ssrPrivacyEn.status === 200 &&
      ssrPrivacyEn.text.includes('GDPR') &&
      ssrPrivacyEn.text.includes('6698'),
    `status=${ssrPrivacyEn.status}`
  );

  // E2: Server-side KVKK/GDPR explicit consent enforcement on Q&A POST endpoints
  const qaNoConsent = await fetchJson('/api/ai/article-qa', {
    method: 'POST',
    body: JSON.stringify({ question: 'Test question without consent' }),
  });
  assertCheck(
    'E2 POST /api/ai/article-qa enforces server-side kvkkConsentAccepted === true (HTTP 400 without consent)',
    qaNoConsent.status === 400 && qaNoConsent.json?.requiresKvkkConsent === true,
    `status=${qaNoConsent.status}`
  );

  const escalateNoConsent = await fetchJson('/api/qa/escalate-email', {
    method: 'POST',
    body: JSON.stringify({ question: 'Test escalation without consent', askerEmail: 'reader@example.com' }),
  });
  assertCheck(
    'E2 POST /api/qa/escalate-email enforces server-side kvkkConsentAccepted === true (HTTP 400 without consent)',
    escalateNoConsent.status === 400 && escalateNoConsent.json?.requiresKvkkConsent === true,
    `status=${escalateNoConsent.status}`
  );

  // E4: Built-in HTTP gzip/brotli compression check
  const compRes = await fetch(`${BASE_URL}/api/privacy/compliance-manifest`, {
    headers: { 'Accept-Encoding': 'gzip, br' },
  });
  const contentEncoding = compRes.headers.get('content-encoding') || '';
  assertCheck(
    'E4 Server supports HTTP gzip/brotli response compression on large JSON/HTML payloads',
    compRes.status === 200 && /^(gzip|br)$/i.test(contentEncoding),
    `encoding=${contentEncoding || 'none'}`
  );

  // 7. Research Projects & All 18 Academic Indexes Verification
  console.log('\n7. Research Projects (SciPhi-Clone & HOLO-KAPU v1.0) & Academic Indexes');
  for (const slug of ['sciphi-clone', 'holo-kapu']) {
    const pHtml = await fetchText(`/projects/${slug}`);
    assertCheck(
      `SSR /projects/${slug} has Highwire citation_* + DC.* + BibTeX/RIS/OAI links`,
      pHtml.status === 200 &&
        pHtml.text.includes('citation_title') &&
        pHtml.text.includes('citation_pdf_url') &&
        pHtml.text.includes('citation_technical_report_number') &&
        pHtml.text.includes(`/projects/${slug}.bib`) &&
        pHtml.text.includes(`/projects/${slug}.ris`),
      `status=${pHtml.status}`
    );
  }
  const acIndex = await fetchJson('/academic-citation-index.json');
  assertCheck(
    '/academic-citation-index.json contains both projects (SciPhi-Clone & HOLO-KAPU v1.0)',
    acIndex.status === 200 &&
      acIndex.json?.totalProjects >= 2 &&
      Array.isArray(acIndex.json?.projects) &&
      acIndex.json.projects.some((p) => p.projectId === 'sciphi-clone') &&
      acIndex.json.projects.some((p) => p.projectId === 'holo-kapu')
  );
  const oaiRes = await fetchText('/oai?verb=ListRecords&metadataPrefix=oai_dc&set=projects');
  assertCheck(
    'OAI-PMH 2.0 /oai?verb=ListRecords&set=projects returns valid XML with both projects',
    oaiRes.status === 200 &&
      oaiRes.text.includes('<OAI-PMH') &&
      oaiRes.text.includes('project/sciphi-clone') &&
      oaiRes.text.includes('project/holo-kapu')
  );
  for (const acPath of ['/projects-citations.bib', '/projects-citations.ris', '/projects-csl.json', '/CITATION.cff', '/sitemap-projects.xml', '/sitemap-scholar.xml']) {
    const r = await fetchText(acPath);
    assertCheck(
      `${acPath} returns HTTP 200 and includes both projects`,
      r.status === 200 &&
        (r.text.includes('SciPhi-Clone') || r.text.includes('sciphi-clone')) &&
        (r.text.includes('HOLO-KAPU') || r.text.includes('holo-kapu')),
      `bytes=${r.text.length}`
    );
  }

  // 8. 301 Network Project Publication, 100% Authority Consolidation & Exact 12-Site + Cumulative Analytics Math
  console.log('\n[8] 301 Network Projects (12 Nodes), 100% Authority Consolidation onto philosophy-emrepelit.ai.studio');
  const synRes = await fetchJson('/api/network301/syndication-status');
  const syn = synRes.json;
  assertCheck(
    'GET /api/network301/syndication-status returns all 12 websites (3 live including philosophy-emrepelit.ai.studio + 9 HTTP 301 including emrepelit-sciphi.ai.studio)',
    synRes.status === 200 &&
      syn?.totalSitesCount === 12 &&
      syn?.liveSitesCount === 3 &&
      syn?.redirect301SitesCount === 9 &&
      Array.isArray(syn?.sites) &&
      syn.sites.length === 12 &&
      syn.sites.some((s) => s.domain === 'philosophy-emrepelit.ai.studio' && s.isLiveWebsite) &&
      syn.sites.some((s) => s.domain === 'emrepelit-sciphi.ai.studio' && s.httpStatus === 301),
    `sites=${syn?.sites?.length}, live=${syn?.liveSitesCount}, 301=${syn?.redirect301SitesCount}`
  );
  const liveHttp200Count = (syn?.sites || []).filter((s) => s.isLiveWebsite && s.httpStatus === 200).length;
  const retiredHttp301Count = (syn?.sites || []).filter((s) => !s.isLiveWebsite && s.httpStatus === 301).length;
  assertCheck(
    'All 3 live websites report HTTP 200 and all 9 retired 301 nodes report HTTP 301',
    liveHttp200Count === 3 && retiredHttp301Count === 9,
    `live200=${liveHttp200Count}, retired301=${retiredHttp301Count}`
  );
  const all12Have2Projects = (syn?.sites || []).every(
    (s) =>
      s.projectsPublishedCount === 2 &&
      Array.isArray(s.publishedProjects) &&
      s.publishedProjects.some((p) => p.slug === 'sciphi-clone') &&
      s.publishedProjects.some((p) => p.slug === 'holo-kapu')
  );
  assertCheck(
    'Both projects (SciPhi-Clone & HOLO-KAPU v1.0) published across ALL 12 301-network websites (24 instances)',
    syn?.projectsCount === 2 && syn?.total301ProjectInstances === 24 && all12Have2Projects,
    `projects=${syn?.projectsCount}, instances=${syn?.total301ProjectInstances}`
  );
  const hubSite = (syn?.sites || []).find((s) => s.domain === 'philosophy-emrepelit.ai.studio');
  const donorSites = (syn?.sites || []).filter((s) => s.domain !== 'philosophy-emrepelit.ai.studio');
  const sumPreAuth = (syn?.sites || []).reduce((acc, s) => acc + (Number(s.preConsolidationAuthority) || 0), 0);
  assertCheck(
    '100% authority consolidated exclusively onto philosophy-emrepelit.ai.studio (100/100 + 11 donor nodes)',
    hubSite?.authorityScore === 100 &&
      hubSite?.postConsolidationAuthority === 100 &&
      donorSites.length === 11 &&
      donorSites.every((s) => s.authorityScore === 0 && s.authorityTransferredToMainHubPercent === 100) &&
      syn?.authorityConsolidation?.consolidatedAuthorityPoolTotal === sumPreAuth,
    `hubScore=${hubSite?.authorityScore}, donors=${donorSites.length}, pool=${syn?.authorityConsolidation?.consolidatedAuthorityPoolTotal}`
  );
  const sumViews = (syn?.sites || []).reduce((acc, s) => acc + (Number(s.totalViewsSinceLaunch) || 0), 0);
  const sumReads = (syn?.sites || []).reduce((acc, s) => acc + (Number(s.netReadsSinceLaunch) || 0), 0);
  const sumReadMins = (syn?.sites || []).reduce((acc, s) => acc + (Number(s.readingMinutesTotal) || 0), 0);
  const sumAudioMins = (syn?.sites || []).reduce((acc, s) => acc + (Number(s.audioMinutesTotal) || 0), 0);
  const sumUnique = (syn?.sites || []).reduce((acc, s) => acc + (Number(s.uniqueReadersSinceLaunch) || 0), 0);
  const sumSims = (syn?.sites || []).reduce((acc, s) => acc + (Number(s.simulatorRunsSinceLaunch) || 0), 0);
  const sumShares = Number(
    (syn?.sites || []).reduce((acc, s) => acc + (Number(s.sharePercent) || 0), 0).toFixed(2)
  );
  const cumHub = syn?.cumulativeStatsForMainHub;
  const shareSumOk = sumReads === 0 ? sumShares === 0 : Math.abs(sumShares - 100) < 0.01;
  assertCheck(
    'Sum of all 12 sites matches cumulativeStatsForMainHub identically on philosophy-emrepelit.ai.studio',
    cumHub?.hubDomain === 'philosophy-emrepelit.ai.studio' &&
      cumHub?.arithmeticVerified === true &&
      cumHub?.totalViews === sumViews &&
      cumHub?.totalNetReads === sumReads &&
      cumHub?.totalReadingMinutes === sumReadMins &&
      cumHub?.totalAudioMinutes === sumAudioMins &&
      cumHub?.totalUniqueReaders === sumUnique &&
      cumHub?.totalSimulatorRuns === sumSims &&
      shareSumOk,
    `views=${sumViews}, reads=${sumReads}, readMins=${sumReadMins}, shareSum=${sumShares}%`
  );

  const maxAuthRes = await fetchJson('/api/seo/maximize-301-authority', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assertCheck(
    'POST /api/seo/maximize-301-authority publishes 2 projects across 12 sites in canonical TR & EN with 0 errors',
    maxAuthRes.status === 200 &&
      maxAuthRes.json?.maximized === true &&
      maxAuthRes.json?.totalSitesMaximized === 12 &&
      maxAuthRes.json?.totalProjectsPerSite === 2 &&
      maxAuthRes.json?.total301ProjectInstances === 24 &&
      maxAuthRes.json?.languagesCount === 2 &&
      maxAuthRes.json?.authorityConsolidatedExclusivelyOnMainHub === true &&
      maxAuthRes.json?.publicationErrorsRemaining === 0,
    `sites=${maxAuthRes.json?.totalSitesMaximized}, projInstances=${maxAuthRes.json?.total301ProjectInstances}, langs=${maxAuthRes.json?.languagesCount}`
  );

  const projIdxRes = await fetchJson('/projects-index.json');
  assertCheck(
    '/projects-index.json exposes all 12 301 websites and 100% authority consolidation hub philosophy-emrepelit.ai.studio',
    projIdxRes.status === 200 &&
      projIdxRes.json?.publishedOnAll301WebsitesCount === 12 &&
      projIdxRes.json?.total301ProjectInstances === 24 &&
      projIdxRes.json?.authorityConsolidationHub === 'https://philosophy-emrepelit.ai.studio' &&
      !JSON.stringify(projIdxRes.json).toLowerCase().includes('orcid'),
    `sites=${projIdxRes.json?.publishedOnAll301WebsitesCount}, instances=${projIdxRes.json?.total301ProjectInstances}`
  );

  const llmsRes = await fetchText('/llms.txt');
  assertCheck(
    '/llms.txt reflects canonical hub philosophy-emrepelit.ai.studio, both projects, zero 404 contradiction, zero fake ORCID IDs',
    llmsRes.status === 200 &&
      llmsRes.text.includes('philosophy-emrepelit.ai.studio') &&
      llmsRes.text.includes('SciPhi-Clone') &&
      llmsRes.text.includes('HOLO-KAPU') &&
      !llmsRes.text.includes('Pasif Arşiv · 404') &&
      !/0000-000\d-\d{4}-\d{3}[\dX]/i.test(llmsRes.text)
  );

  console.log('\n[9] Per-Article, Cumulative Article & Per-Project Statistics (philosophy-emrepelit.ai.studio)');
  const apRes = await fetchJson('/api/analytics/articles-and-projects');
  const apArticles = Array.isArray(apRes.json?.articles) ? apRes.json.articles : [];
  const apProjects = Array.isArray(apRes.json?.projects) ? apRes.json.projects : [];
  const cumArt = apRes.json?.cumulativeArticleStats || {};
  const cumProj = apRes.json?.cumulativeProjectStats || {};

  assertCheck(
    'GET /api/analytics/articles-and-projects returns individual stats for all 320+ articles and both projects',
    apRes.status === 200 &&
      apRes.json?.success === true &&
      apArticles.length >= 320 &&
      apProjects.length === 2 &&
      apProjects.some((p) => p.projectId === 'sciphi-clone') &&
      apProjects.some((p) => p.projectId === 'holo-kapu'),
    `articles=${apArticles.length}, projects=${apProjects.length}`
  );

  const sumArtViews = apArticles.reduce((s, a) => s + Number(a.views || 0), 0);
  const sumArtReads = apArticles.reduce((s, a) => s + Number(a.reads || 0), 0);
  const sumArtUnique = apArticles.reduce((s, a) => s + Number(a.uniqueReaders || 0), 0);
  const sumArtReadMins = apArticles.reduce((s, a) => s + Number(a.totalReadingMinutes || 0), 0);
  const sumArtAudioMins = apArticles.reduce((s, a) => s + Number(a.audioListenMinutes || 0), 0);
  const sumArtSims = apArticles.reduce((s, a) => s + Number(a.simulatorRuns || 0), 0);
  const sumArtCites = apArticles.reduce((s, a) => s + Number(a.citations || 0), 0);
  const sumArtReadPct = Number(apArticles.reduce((s, a) => s + Number(a.readSharePercent || 0), 0).toFixed(2));
  const sumArtViewPct = Number(apArticles.reduce((s, a) => s + Number(a.viewSharePercent || 0), 0).toFixed(2));

  assertCheck(
    'Sum of all individual articles matches cumulativeArticleStats identically & shares sum to exact 100.00%',
    sumArtViews === cumArt.totalViews &&
      sumArtReads === cumArt.totalReads &&
      sumArtUnique === cumArt.totalUniqueReaders &&
      sumArtReadMins === cumArt.totalReadingMinutes &&
      sumArtAudioMins === cumArt.totalAudioMinutes &&
      sumArtSims === cumArt.totalSimulatorRuns &&
      sumArtCites === cumArt.totalCitations &&
      sumArtReadPct === 100 &&
      sumArtViewPct === 100,
    `views=${sumArtViews}, reads=${sumArtReads}, readMins=${sumArtReadMins}, share=${sumArtReadPct}%/${sumArtViewPct}%`
  );

  const sumProjViews = apProjects.reduce((s, p) => s + Number(p.views || 0), 0);
  const sumProjReads = apProjects.reduce((s, p) => s + Number(p.reads || 0), 0);
  const sumProjUnique = apProjects.reduce((s, p) => s + Number(p.uniqueReaders || 0), 0);
  const sumProjReadMins = apProjects.reduce((s, p) => s + Number(p.totalReadingMinutes || 0), 0);
  const sumProjSims = apProjects.reduce((s, p) => s + Number(p.simulatorRuns || 0), 0);
  const sumProjPdf = apProjects.reduce((s, p) => s + Number(p.pdfDownloads || 0), 0);
  const sumProjCites = apProjects.reduce((s, p) => s + Number(p.citations || 0), 0);
  const sumProjReadPct = Number(apProjects.reduce((s, p) => s + Number(p.readSharePercent || 0), 0).toFixed(2));
  const sumProjViewPct = Number(apProjects.reduce((s, p) => s + Number(p.viewSharePercent || 0), 0).toFixed(2));

  const expectedProjReadShare = sumProjReads > 0 ? 100 : 0;
  const expectedProjViewShare = sumProjViews > 0 ? 100 : 0;
  assertCheck(
    'Sum of both individual projects matches cumulativeProjectStats identically (real zero-synthetic telemetry)',
    sumProjViews === cumProj.totalViews &&
      sumProjReads === cumProj.totalReads &&
      sumProjUnique === cumProj.totalUniqueReaders &&
      sumProjReadMins === cumProj.totalReadingMinutes &&
      sumProjSims === cumProj.totalSimulatorRuns &&
      sumProjPdf === cumProj.totalPdfDownloads &&
      sumProjCites === cumProj.totalCitations &&
      sumProjReadPct === expectedProjReadShare &&
      sumProjViewPct === expectedProjViewShare &&
      !JSON.stringify(apRes.json).toLowerCase().includes('orcid'),
    `views=${sumProjViews}, reads=${sumProjReads}, sims=${sumProjSims}, share=${sumProjReadPct}%/${sumProjViewPct}%`
  );

  const webCum = apRes.json?.websiteCumulativeStats || {};
  assertCheck(
    'websiteCumulativeStats equals exact sum of cumulativeArticleStats + cumulativeProjectStats across all metrics',
    webCum.arithmeticVerified === true &&
      webCum.totalArticles === cumArt.totalArticles &&
      webCum.totalProjects === cumProj.totalProjects &&
      webCum.totalItems === cumArt.totalArticles + cumProj.totalProjects &&
      webCum.totalViews === cumArt.totalViews + cumProj.totalViews &&
      webCum.totalReads === cumArt.totalReads + cumProj.totalReads &&
      webCum.totalUniqueReaders === cumArt.totalUniqueReaders + cumProj.totalUniqueReaders &&
      webCum.totalReadingMinutes === cumArt.totalReadingMinutes + cumProj.totalReadingMinutes &&
      webCum.totalAudioMinutes === cumArt.totalAudioMinutes + cumProj.totalAudioMinutes &&
      webCum.totalVideoPlays === cumArt.totalVideoPlays + cumProj.totalVideoPlays &&
      webCum.totalVideoWatchSeconds === cumArt.totalVideoWatchSeconds + cumProj.totalVideoWatchSeconds &&
      webCum.totalSimulatorRuns === cumArt.totalSimulatorRuns + cumProj.totalSimulatorRuns &&
      webCum.totalCitations === cumArt.totalCitations + cumProj.totalCitations,
    `items=${webCum.totalItems}, views=${webCum.totalViews}, reads=${webCum.totalReads}, sims=${webCum.totalSimulatorRuns}`
  );

  console.log('\n[10] Active 301 Websites Full Publication (320+ Articles & 2 Projects) & 100% Authority Consolidation');
  const pubActiveRes = await fetchJson('/api/network301/publish-active-sites', { method: 'POST' });
  const pubActiveSites = Array.isArray(pubActiveRes.json?.activeWebsites)
    ? pubActiveRes.json.activeWebsites
    : [];
  const pubRetiredSites = Array.isArray(pubActiveRes.json?.retired301Websites)
    ? pubActiveRes.json.retired301Websites
    : [];
  const pubMainHub = pubActiveSites.find((s) => s.domain === 'philosophy-emrepelit.ai.studio');
  const pubDonorActiveSites = pubActiveSites.filter((s) => s.domain !== 'philosophy-emrepelit.ai.studio');

  assertCheck(
    'POST /api/network301/publish-active-sites publishes all 320+ articles & 2 projects across all 3 active websites with 0 errors',
    pubActiveRes.status === 200 &&
      pubActiveRes.json?.success === true &&
      pubActiveRes.json?.activeLiveWebsitesCount === 3 &&
      pubActiveSites.length === 3 &&
      pubActiveRes.json?.articlesPerActiveWebsite >= 320 &&
      pubActiveRes.json?.projectsPerActiveWebsite === 2 &&
      pubActiveRes.json?.publicationErrorsCount === 0 &&
      pubActiveSites.every(
        (s) =>
          s.httpStatus === 200 &&
          s.isLiveWebsite === true &&
          s.articlesPublishedCount >= 320 &&
          s.projectsPublishedCount === 2 &&
          s.publicationErrors === 0
      ),
    `activeSites=${pubActiveSites.length}, articles=${pubActiveRes.json?.articlesPerActiveWebsite}, projects=${pubActiveRes.json?.projectsPerActiveWebsite}`
  );

  assertCheck(
    '100% of authority points are consolidated solely on philosophy-emrepelit.ai.studio (100/100) while 2 active donor sites & 9 retired 301 sites retain 0',
    pubActiveRes.json?.soleAuthorityConsolidationHub === 'https://philosophy-emrepelit.ai.studio' &&
      pubMainHub?.authorityScore === 100 &&
      pubMainHub?.postConsolidationAuthority === 100 &&
      pubDonorActiveSites.length === 2 &&
      pubDonorActiveSites.every(
        (s) =>
          s.authorityScore === 0 &&
          s.postConsolidationAuthority === 0 &&
          s.consolidatedAuthorityPoolHeld === 0 &&
          s.authorityTransferredToMainHubPercent === 100 &&
          s.authorityRecipientHub === 'https://philosophy-emrepelit.ai.studio'
      ) &&
      pubRetiredSites.length === 9 &&
      pubRetiredSites.some((s) => s.domain === 'emrepelit-sciphi.ai.studio') &&
      pubRetiredSites.every(
        (s) =>
          s.httpStatus === 301 &&
          s.authorityScore === 0 &&
          s.postConsolidationAuthority === 0 &&
          s.authorityTransferredToMainHubPercent === 100
      ) &&
      !JSON.stringify(pubActiveRes.json).toLowerCase().includes('orcid'),
    `mainHub=${pubMainHub?.authorityScore}/${pubMainHub?.consolidatedAuthorityPoolHeld}, donors=${pubDonorActiveSites.length}, retired=${pubRetiredSites.length}`
  );

  const syndRes = await fetchJson('/active-301-syndication.json');
  const syndArticles = Array.isArray(syndRes.json?.articles) ? syndRes.json.articles : [];
  const syndProjects = Array.isArray(syndRes.json?.projects) ? syndRes.json.projects : [];
  assertCheck(
    'GET /active-301-syndication.json exposes all 3 active websites, 320+ articles & 2 projects with canonical URLs strictly on philosophy-emrepelit.ai.studio',
    syndRes.status === 200 &&
      syndRes.json?.activeLiveWebsitesCount === 3 &&
      Array.isArray(syndRes.json?.activeWebsites) &&
      syndRes.json.activeWebsites.length === 3 &&
      syndArticles.length >= 320 &&
      syndProjects.length === 2 &&
      syndArticles.every(
        (a) =>
          typeof a.canonicalUrl === 'string' &&
          a.canonicalUrl.startsWith('https://philosophy-emrepelit.ai.studio/') &&
          Array.isArray(a.publishedOnActiveWebsites) &&
          a.publishedOnActiveWebsites.length === 3 &&
          a.publishedOnActiveWebsites.every((w) => w.canonicalTarget === a.canonicalUrl)
      ) &&
      syndProjects.every(
        (p) =>
          typeof p.canonicalUrl === 'string' &&
          p.canonicalUrl.startsWith('https://philosophy-emrepelit.ai.studio/projects/') &&
          Array.isArray(p.publishedOnActiveWebsites) &&
          p.publishedOnActiveWebsites.length === 3 &&
          p.publishedOnActiveWebsites.every((w) => w.canonicalTarget === p.canonicalUrl)
      ) &&
      !JSON.stringify(syndRes.json).toLowerCase().includes('orcid'),
    `articles=${syndArticles.length}, projects=${syndProjects.length}`
  );

  const ghRes = await fetchJson('/api/network/github-33emrepelit33');
  assertCheck(
    'GET /api/network/github-33emrepelit33 exposes 320+ articles, 2 projects, 0 retained authority & 100% transfer to philosophy-emrepelit.ai.studio',
    ghRes.status === 200 &&
      ghRes.json?.syncedArticlesCount >= 320 &&
      ghRes.json?.syncedProjectsCount === 2 &&
      ghRes.json?.authorityScore === 0 &&
      ghRes.json?.authorityTransferredToMainHubPercent === 100 &&
      ghRes.json?.canonicalAuthorityHub === 'https://philosophy-emrepelit.ai.studio' &&
      !JSON.stringify(ghRes.json).toLowerCase().includes('orcid'),
    `articles=${ghRes.json?.syncedArticlesCount}, projects=${ghRes.json?.syncedProjectsCount}, auth=${ghRes.json?.authorityScore}`
  );

  const [bloggerBundleRes, githubBundleRes] = await Promise.all([
    fetchText('/api/network301/active-site-bundle/blogger'),
    fetchText('/api/network301/active-site-bundle/github'),
  ]);
  assertCheck(
    'Active site canonical bundles (/blogger & /github) include both projects, rel="canonical" to philosophy-emrepelit.ai.studio, and zero ORCID',
    bloggerBundleRes.status === 200 &&
      bloggerBundleRes.text.includes('rel="canonical" href="https://philosophy-emrepelit.ai.studio/"') &&
      bloggerBundleRes.text.includes('SciPhi-Clone') &&
      bloggerBundleRes.text.includes('HOLO-KAPU') &&
      !bloggerBundleRes.text.toLowerCase().includes('orcid') &&
      githubBundleRes.status === 200 &&
      githubBundleRes.text.includes('https://philosophy-emrepelit.ai.studio') &&
      githubBundleRes.text.includes('SciPhi-Clone') &&
      githubBundleRes.text.includes('HOLO-KAPU') &&
      !githubBundleRes.text.toLowerCase().includes('orcid'),
    `bloggerLen=${bloggerBundleRes.text.length}, githubLen=${githubBundleRes.text.length}`
  );

  console.log('\n[11] KVKK/GDPR Granular Privacy, Sec-GPC & Self-Hosted Zero-CDN Animation Compliance');
  const gpcManifestRaw = await fetch(`${BASE_URL}/api/privacy/compliance-manifest`, {
    headers: { 'Sec-GPC': '1', DNT: '1' },
  });
  const gpcManifestJson = await gpcManifestRaw.json();
  const pbd = gpcManifestJson?.privacyByDesign || {};
  assertCheck(
    'GET /api/privacy/compliance-manifest enforces 4 granular consent categories, self-hosted zero-CDN animations, zero motion fingerprinting & Sec-GPC detection',
    gpcManifestRaw.status === 200 &&
      pbd.granularConsentCategories === 4 &&
      pbd.selfHostedZeroCdnAnimations === true &&
      pbd.zeroMotionOrScrollFingerprinting === true &&
      pbd.wcagReducedMotionHonored === true &&
      pbd.requestGpcHeaderDetected === true &&
      (gpcManifestRaw.headers.get('vary') || '').toLowerCase().includes('sec-gpc') &&
      gpcManifestRaw.headers.get('tk') === 'N',
    `cats=${pbd.granularConsentCategories}, zeroCdnAnim=${pbd.selfHostedZeroCdnAnimations}, gpcDetected=${pbd.requestGpcHeaderDetected}`
  );

  assertCheck(
    'Root HTML loads ZERO pre-consent external animation CDNs (lottie/gsap/jsdelivr/unpkg/cdnjs) and ZERO tracking scripts',
    !root.text.includes('fonts.googleapis.com') &&
      !root.text.includes('googletagmanager.com') &&
      !root.text.includes('lottie') &&
      !root.text.includes('cdnjs.cloudflare.com') &&
      !root.text.includes('cdn.jsdelivr.net') &&
      !root.text.includes('unpkg.com') &&
      !root.text.includes('Pasif Arşiv · 404')
  );

  // 12. Conceptual Comprehension Priority Queues & Equal-Priority Parallel Grouping
  console.log('\n[12] Conceptual Comprehension Priority Queues & Equal-Priority Steps');
  const pqAll = await fetchText('/api/articles/priority-queues');
  let pqAllJson = null;
  try {
    pqAllJson = JSON.parse(pqAll.text);
  } catch {
    pqAllJson = null;
  }
  assertCheck(
    'GET /api/articles/priority-queues returns HTTP 200 with all 320+ articles mapped, zero orphans, and equal-priority steps',
    pqAll.status === 200 &&
      pqAllJson?.success === true &&
      pqAllJson?.totalArticlesMapped >= 320 &&
      pqAllJson?.zeroOrphanArticles === true &&
      pqAllJson?.totalEqualPrioritySteps > 0 &&
      !pqAll.text.toLowerCase().includes('orcid'),
    `status=${pqAll.status}, mapped=${pqAllJson?.totalArticlesMapped}, orphans=${pqAllJson?.zeroOrphanArticles}, eqSteps=${pqAllJson?.totalEqualPrioritySteps}`
  );

  const pqSampleSlug = pqAllJson?.articles?.[0]?.slug || pqAllJson?.articles?.[0]?.articleId;
  const pqSingle = await fetchText(
    `/api/articles/${encodeURIComponent(String(pqSampleSlug || 'missing'))}/priority-queue`
  );
  let pqSingleJson = null;
  try {
    pqSingleJson = JSON.parse(pqSingle.text);
  } catch {
    pqSingleJson = null;
  }
  const singleStepsValid =
    Array.isArray(pqSingleJson?.steps) &&
    pqSingleJson.steps.length >= 2 &&
    pqSingleJson.steps.every(
      (step) =>
        typeof step.stepNumber === 'number' &&
        step.priorityRank === step.stepNumber &&
        step.isEqualPriorityGroup === (step.items.length > 1) &&
        step.items.every((it) => it.priorityRank === step.stepNumber)
    );
  const currentStepObj = Array.isArray(pqSingleJson?.steps)
    ? pqSingleJson.steps.find((s) => s.stepNumber === pqSingleJson.currentStepNumber)
    : null;
  const currentArticlePlaced =
    Boolean(currentStepObj) &&
    currentStepObj.containsCurrentArticle === true &&
    currentStepObj.items.some((it) => it.isCurrentArticle === true);

  assertCheck(
    'GET /api/articles/:idOrSlug/priority-queue returns exact current-step rank, all related articles, and valid equal-priority grouping',
    pqSingle.status === 200 &&
      pqSingleJson?.success === true &&
      pqSingleJson?.currentStepNumber >= 1 &&
      pqSingleJson?.currentStepNumber <= pqSingleJson?.totalSteps &&
      pqSingleJson?.totalRelatedArticles >= 5 &&
      singleStepsValid &&
      currentArticlePlaced,
    `status=${pqSingle.status}, step=${pqSingleJson?.currentStepNumber}/${pqSingleJson?.totalSteps}, related=${pqSingleJson?.totalRelatedArticles}, stepsValid=${singleStepsValid}, placed=${currentArticlePlaced}`
  );

  // 13. All 12 301-Network Nodes Since Launch + Niche Benchmark Cumulative Reconciliation
  console.log('\n[13] All 12 301-Network Nodes Since Launch & Niche Ranking Cumulative Reconciliation');
  const [net301Res, nicheRes, healthRes] = await Promise.all([
    fetchJson('/api/analytics/network-301-verified'),
    fetchJson('/api/analytics/niche-benchmark'),
    fetchJson('/health'),
  ]);
  const net301 = net301Res.json || {};
  const niche = nicheRes.json || {};
  const snap = niche.ownSiteSnapshot || {};
  assertCheck(
    'GET /health returns lightweight JSON 200 OK',
    healthRes.status === 200 && healthRes.json?.status === 'ok',
    `status=${healthRes.status}`
  );
  assertCheck(
    'GET /api/analytics/network-301-verified returns all 12 nodes with launchDate="24 Nisan 2026" and verified cumulative totals',
    net301Res.status === 200 &&
      Array.isArray(net301.nodes) &&
      net301.nodes.length === 12 &&
      net301.nodes.every((n) => n.launchDate === '24 Nisan 2026') &&
      net301.arithmeticVerified === true &&
      net301.totalVerifiedContentCount >= 352 &&
      net301.totalVerifiedViews >= 100,
    `nodes=${net301.nodes?.length}, works=${net301.totalVerifiedContentCount}, views=${net301.totalVerifiedViews}, reads=${net301.totalVerifiedReads}`
  );
  assertCheck(
    'GET /api/analytics/niche-benchmark computes rankings directly from 12-node 301-network cumulative total on philosophy-emrepelit.ai.studio',
    nicheRes.status === 200 &&
      niche.website === 'https://philosophy-emrepelit.ai.studio' &&
      snap.total301NodesCount === 12 &&
      snap.totalViews === net301.totalVerifiedViews &&
      snap.totalReads === net301.totalVerifiedReads &&
      snap.totalWorksAcross301Network === net301.totalVerifiedContentCount &&
      snap.totalUniqueReaders === net301.totalVerifiedUniqueReaders &&
      snap.totalReadingMinutes === net301.totalVerifiedReadingMinutes &&
      snap.totalSimulatorRuns === net301.totalVerifiedSimulatorRuns &&
      snap.totalVideoPlays === net301.totalVerifiedVideoPlays &&
      snap.totalVerifiedEvents === net301.totalVerifiedEvents &&
      Boolean(niche.regions?.turkey && niche.regions?.europe && niche.regions?.asia && niche.regions?.america && niche.regions?.global),
    `views=${snap.totalViews}, reads=${snap.totalReads}, works=${snap.totalWorksAcross301Network}`
  );

  // 14. 301 Main Hub Headers, Social Publishing Engine & 3P OAuth2 Verification
  console.log('\n[14] 301 Main Hub Consolidation Headers, Social Publishing & 3P OAuth2');
  const rootLinkHeader = root.headers.get('link') || '';
  const rootMainHubHeader = root.headers.get('x-301-network-main-hub') || '';
  const rootNodeHeader = root.headers.get('x-301-network-node') || '';
  assertCheck(
    'Root HTTP headers declare X-301-Network-Main-Hub=https://philosophy-emrepelit.ai.studio, node=philosophy-emrepelit.ai.studio & Link rel="canonical"',
    rootMainHubHeader === 'https://philosophy-emrepelit.ai.studio' &&
      rootNodeHeader === 'philosophy-emrepelit.ai.studio' &&
      rootLinkHeader.includes('<https://philosophy-emrepelit.ai.studio/>; rel="canonical"'),
    `hub=${rootMainHubHeader}, node=${rootNodeHeader}`
  );

  const [socialChRes, xOauthRes] = await Promise.all([
    fetchJson('/api/social/channels-status'),
    fetchJson('/api/social/oauth/x/url'),
  ]);
  assertCheck(
    'GET /api/social/channels-status reports all 9 Direct-API-capable channels & OAuth providers',
    socialChRes.status === 200 &&
      socialChRes.json?.success === true &&
      socialChRes.json?.totalDirectApiCapable === 9 &&
      Boolean(socialChRes.json?.channels?.x) &&
      Boolean(socialChRes.json?.channels?.linkedin) &&
      Boolean(socialChRes.json?.channels?.github),
    `capable=${socialChRes.json?.totalDirectApiCapable}, connected=${socialChRes.json?.directApiConnectedCount}`
  );

  assertCheck(
    'GET /api/social/oauth/x/url returns HTTP 200 with valid /api/social/oauth/x/callback redirectUri',
    xOauthRes.status === 200 &&
      typeof xOauthRes.json?.redirectUri === 'string' &&
      xOauthRes.json.redirectUri.endsWith('/api/social/oauth/x/callback'),
    `redirectUri=${xOauthRes.json?.redirectUri}`
  );

  const pubSocialRes = await fetchJson('/api/social/publish-approved', {
    method: 'POST',
    body: JSON.stringify({
      language: 'tr',
      defaultUsername: '@emrepelit109',
      platforms: [
        {
          id: 'soc-x-twitter',
          platformName: 'X (Twitter)',
          username: '@emrepelit109',
          title: 'Bilim & Felsefe',
          content: '352 eser ve 2 Ar-Ge projesi https://philosophy-emrepelit.ai.studio adresinde.',
          hashtags: '#Bilim #Felsefe',
          maxChars: 280,
          shareIntentUrl: 'https://twitter.com/intent/tweet?text=Test',
        },
      ],
    }),
  });
  assertCheck(
    'POST /api/social/publish-approved processes rich object payloads with exact username attribution',
    pubSocialRes.status === 200 &&
      pubSocialRes.json?.success === true &&
      pubSocialRes.json?.approvedCount === 1 &&
      Array.isArray(pubSocialRes.json?.results) &&
      pubSocialRes.json.results[0]?.username === '@emrepelit109' &&
      pubSocialRes.json?.canonicalMainHub === 'https://philosophy-emrepelit.ai.studio',
    `approved=${pubSocialRes.json?.approvedCount}, user=${pubSocialRes.json?.results?.[0]?.username}`
  );

  // 15. Strategic Improvement Roadmap Credibility, Two-Track, Citation Guard & 24 Nisan 2026 301 Audit Across All 12 Nodes
  console.log('\n[15] Strategic Improvement Roadmap Verification Across All 12 Nodes (Identifiers, Citations, Two-Track, Zero-Hype, 24 Nisan 2026)');
  const demoRes = await fetchJson('/api/analytics/audience-demographics');
  const combinedCredibilityText = `${root.text}\n${JSON.stringify(acIndex.json || {})}\n${JSON.stringify(demoRes.json || {})}`;
  assertCheck(
    'Zero occurrences of invalid ISSN 2980-7337, invalid ORCID 0009-0000-8391-4210, fake institute title, or Silikon Vadisi hype',
    !combinedCredibilityText.includes('2980-7337') &&
      !combinedCredibilityText.includes('0009-0000-8391-4210') &&
      !combinedCredibilityText.includes('Bilim ve Felsefe Merkezi Enstitüsü') &&
      !combinedCredibilityText.includes('Silikon Vadisi'),
    `demoStatus=${demoRes.status}`
  );

  const acArticles = Array.isArray(acIndex.json?.articles) ? acIndex.json.articles : [];
  const theologyEssay = acArticles.find((a) =>
    /tövbe|garaudy|dua|ibadet|iman/i.test(String(a.title || ''))
  );
  const theologyCites = Array.isArray(theologyEssay?.priorResearchFoundation)
    ? theologyEssay.priorResearchFoundation.map((x) => String(x)).join(' ')
    : '';
  assertCheck(
    'Strict in-text citation guard prevents mechanical Planck/Gödel/Friston injection on unrelated theology/essay entries',
    acArticles.length > 0 &&
      acArticles.every((a) => Boolean(a.publicationTrack)) &&
      (!theologyEssay || !/(Max Planck|Kurt Gödel|Karl Friston|John Stewart Bell)/i.test(theologyCites)),
    `works=${acArticles.length}, sampleTheology=${theologyEssay?.title?.slice(0, 36) || 'none'}, cites=${theologyEssay?.priorResearchFoundation?.length ?? 0}`
  );

  assertCheck(
    'All 12 301-network nodes report 6/6 Strategic Roadmap compliance and launchDate="24 Nisan 2026"',
    syn?.roadmapComplianceAppliedAll12Nodes === true &&
      Array.isArray(syn?.sites) &&
      syn.sites.length === 12 &&
      syn.sites.every(
        (s) =>
          s.launchDate === '24 Nisan 2026' &&
          s.roadmapCompliance?.canonicalMainHub === 'https://philosophy-emrepelit.ai.studio' &&
          s.roadmapCompliance?.roadmapRulesAppliedCount === 6
      ) &&
      net301.earliestNodeLaunchDate === '24 Nisan 2026' &&
      Array.isArray(net301.nodes) &&
      net301.nodes.length === 12 &&
      net301.arithmeticVerified === true,
    `since=${net301.earliestNodeLaunchDate}, nodes=${net301.nodes?.length}, roadmapAll12=${syn?.roadmapComplianceAppliedAll12Nodes}`
  );

  console.log(`\n=== Summary: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) {
    console.error('Failed checks:', failures);
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('E2E Audit crashed:', err);
  process.exit(1);
});
