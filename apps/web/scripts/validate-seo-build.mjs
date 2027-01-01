import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE_ORIGIN = "https://hledejkurty.cz";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, "..");
const distDir = path.join(appDir, "dist");
const sitemap = await readFile(path.join(distDir, "sitemap.xml"), "utf8");
const robots = await readFile(path.join(distDir, "robots.txt"), "utf8");
const notFound = await readFile(path.join(distDir, "404.html"), "utf8");
const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
const sitemapDates = [...sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((match) => match[1]);
const errors = [];
try {
  const favicon = await readFile(path.join(distDir, "favicon.ico"));
  check(favicon.readUInt16LE(0) === 0 && favicon.readUInt16LE(2) === 1 && favicon.readUInt16LE(4) > 0, "Root favicon must be a valid ICO file");
} catch {
  errors.push("Missing or unreadable /favicon.ico fallback");
}
const titles = new Map();
const descriptions = new Map();
const appSource = await readFile(path.join(appDir, "src/main.tsx"), "utf8");
const catalog = JSON.parse(await readFile(path.join(appDir, "src/club-facts.json"), "utf8"));
const localizedPrices = JSON.parse(await readFile(path.join(appDir, "src/editorial-prices.json"), "utf8"));
const editorialPages = JSON.parse(await readFile(path.join(appDir, "src/editorial-content.json"), "utf8"));
const articleImages = JSON.parse(await readFile(path.join(appDir, "src/article-images.json"), "utf8"));
const sourceClubSlugs = new Set(catalog.map(club => club.slug));
const sourceClubs = new Map(catalog.map(club => [club.slug, club]));
const editorialCopy = JSON.parse(await readFile(path.join(appDir, "src/editorial-copy.json"), "utf8"));
const newsSlugs = ["the-court-opening", "padelmanie-chodov"];
const expectedLocationCount = (7 + newsSlugs.length + sourceClubSlugs.size) * 3 + editorialPages.reduce((total, page) => total + (page.czechOnly ? 1 : 3), 0);

check(locations.length === expectedLocationCount, `Expected ${expectedLocationCount} sitemap URLs, found ${locations.length}`);
check(new Set(locations).size === locations.length, "Sitemap contains duplicate URLs");
check(catalog.every(club => appSource.includes(`"${club.slug}":`)), "Every catalog club must retain a booking URL function");
check(sourceClubs.size === sourceClubSlugs.size, "Could not read every club's SEO facts from the app catalog");
check(sitemapDates.length === locations.length, "Every sitemap URL must have one lastmod value");
check(sitemapDates.every((value) => /^\d{4}-\d{2}-\d{2}$/.test(value)), "Sitemap lastmod values must use YYYY-MM-DD");
check(!sitemapDates.some((value) => value > new Date().toISOString().slice(0, 10)), "Sitemap contains a future lastmod value");
check(robots.includes("User-agent: *"), "robots.txt is missing the general user-agent rule");
check(robots.includes("Allow: /"), "robots.txt does not allow the public site");
check(robots.includes(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`), "robots.txt has the wrong sitemap URL");
check(!/^\s*Disallow:/m.test(robots), "robots.txt unexpectedly blocks crawling");
check(/<meta name="robots" content="noindex,follow"\s*\/>/.test(notFound), "404 fallback must be noindex,follow");
check(
  appSource.includes('setMetaTag("name", "robots", isIndexablePath(window.location.pathname) ? "index,follow" : "noindex,follow")'),
  "The client must preserve noindex on unknown and malformed paths"
);
check(!appSource.includes('segments[0] === "news"'), "The removed /news/ alias must not render indexable content on the 404 shell");

for (const image of Object.values(articleImages)) {
  for (const width of [640, 1200]) {
    const file = image.file.replace("-1200", `-${width}`);
    try { await access(path.join(distDir, file)); }
    catch { errors.push(`Missing generated article photo: ${file}`); }
  }
}

for (const location of locations) {
  const url = new URL(location);
  check(url.origin === SITE_ORIGIN, `Wrong sitemap origin: ${location}`);
  check(!url.search && !url.hash, `Sitemap URL is not canonical: ${location}`);
  check(url.pathname.endsWith("/"), `Canonical path needs a trailing slash: ${location}`);

  const htmlPath = url.pathname === "/"
    ? path.join(distDir, "index.html")
    : path.join(distDir, url.pathname.replace(/^\//, ""), "index.html");
  let html;
  try {
    html = await readFile(htmlPath, "utf8");
  } catch {
    errors.push(`Missing generated HTML for ${location}`);
    continue;
  }

  const title = match(html, /<title>([^<]+)<\/title>/i);
  const description = metaContent(html, "name", "description");
  const canonical = match(html, /<link\s+rel="canonical"\s+href="([^"]+)"\s*\/>/i);
  const htmlLanguage = match(html, /<html\s+lang="([^"]+)"/i);
  const hreflangs = new Map([...html.matchAll(/<link\s+rel="alternate"\s+hreflang="([^"]+)"\s+href="([^"]+)"\s*\/>/gi)].map((entry) => [entry[1], entry[2]]));
  const ogUrl = metaContent(html, "property", "og:url");
  const ogImageAlt = metaContent(html, "property", "og:image:alt");
  const h1Count = (html.match(/<h1(?:\s[^>]*)?>/gi) ?? []).length;
  const h2Count = (html.match(/<h2(?:\s[^>]*)?>/gi) ?? []).length;
  const structuredData = match(html, /<script id="seo-structured-data" type="application\/ld\+json">([^<]+)<\/script>/i);
  const stylesheetHref = match(html, /<link rel="preload" as="style" href="([^"]+\.css)"/i);
  const criticalCss = match(html, /<style id="critical-css">([^<]+)<\/style>/i);
  const initialContent = match(html, /<div id="root">([\s\S]*)<\/div>\s*<\/body>/i);
  const initialWordCount = initialContent.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
  const languagePrefix = url.pathname.match(/^\/(en|ua)(?:\/|$)/)?.[1] ?? "cs";
  const expectedLanguage = languagePrefix === "en" ? "en" : languagePrefix === "ua" ? "uk" : "cs";
  const expectedLanguageHome = new URL(languagePrefix === "cs" ? "/" : `/${languagePrefix}/`, SITE_ORIGIN).toString();
  const basePath = url.pathname.replace(/^\/(?:en|ua)(?=\/)/, "") || "/";
  const editorial = editorialPages.find(page => page.path === basePath);
  const localizedUrl = (prefix) => new URL(prefix ? `${prefix}${basePath}` : basePath, SITE_ORIGIN).toString();
  const isAuditedContentPage = /^(?:\/(?:en|ua))?\/$/.test(url.pathname) || /^(?:\/(?:en|ua))?\/clubs\/$/.test(url.pathname) || /^(?:\/(?:en|ua))?\/clubs\/[^/]+\/$/.test(url.pathname);

  check(Boolean(title), `${location} has no title`);
  check(html.includes('sizes="96x96" href="/favicon.ico"'), `${location} does not link the root favicon`);
  check(Boolean(description), `${location} has no meta description`);
  check(!descriptions.has(description), `${location} shares its description with ${descriptions.get(description)}`);
  descriptions.set(description, location);
  if (["/privacy-policy/", "/terms-of-use/", "/cookie-policy/"].includes(basePath)) {
    check(initialContent.includes('class="legalPage"') && (initialContent.match(/<h2\b/g) ?? []).length >= 4,
      `${location} omits full policy content from initial HTML`);
  }
  if (basePath === "/") {
    const prefix = languagePrefix === "cs" ? "" : `/${languagePrefix}`;
    for (const slug of newsSlugs) {
      check(initialContent.includes(`href="${prefix}/blog/${slug}/"`), `${location} omits the homepage link to ${slug}`);
    }
  }
  check(description.length >= 70 && description.length <= 180, `${location} description length is ${description.length}`);
  check(canonical === location, `${location} canonical is ${canonical || "missing"}`);
  check(htmlLanguage === expectedLanguage, `${location} html language is ${htmlLanguage || "missing"}`);
  check(hreflangs.get("cs") === localizedUrl(""), `${location} has a wrong Czech alternate`);
  check(hreflangs.get("en") === (editorial?.czechOnly ? undefined : localizedUrl("/en")), `${location} has a wrong English alternate`);
  check(hreflangs.get("uk") === (editorial?.czechOnly ? undefined : localizedUrl("/ua")), `${location} has a wrong Ukrainian alternate`);
  check(hreflangs.get("x-default") === localizedUrl(""), `${location} has a wrong x-default alternate`);
  check(ogUrl === location, `${location} Open Graph URL is ${ogUrl || "missing"}`);
  check(Boolean(ogImageAlt), `${location} has no Open Graph image description`);
  check(h1Count === 1, `${location} has ${h1Count} initial HTML h1 elements`);
  check(!html.includes('<div id="root"></div>'), `${location} has an empty initial app shell`);
  check(Boolean(stylesheetHref), `${location} does not preload the full stylesheet`);
  check(html.includes(`<noscript><link rel="stylesheet" href="${stylesheetHref}"></noscript>`), `${location} has no stylesheet fallback without JavaScript`);
  check(criticalCss.length > 0 && criticalCss.length < 5000, `${location} has missing or oversized critical CSS`);

  if (isAuditedContentPage) {
    check(html.includes('<nav class="seoPrerenderNav"'), `${location} has no initial semantic navigation`);
    check(h2Count >= 3, `${location} has only ${h2Count} initial HTML h2 elements`);
    check(initialWordCount >= 120, `${location} has only ${initialWordCount} visible initial words`);
  }

  if (stylesheetHref) {
    try {
      await access(path.join(distDir, stylesheetHref.replace(/^\//, "")));
    } catch {
      errors.push(`${location} references a missing stylesheet: ${stylesheetHref}`);
    }
  }

  if (title) {
    if (titles.has(title)) errors.push(`Duplicate title on ${locations[titles.get(title)]} and ${location}: ${title}`);
    titles.set(title, locations.indexOf(location));
  }

  try {
    const data = JSON.parse(structuredData);
    check(data["@context"] === "https://schema.org", `${location} has an invalid structured-data context`);
    check(Array.isArray(data["@graph"]), `${location} structured data has no graph`);
    const graph = Array.isArray(data["@graph"]) ? data["@graph"] : [];
    const article = graph.find((item) => ["Article", "BlogPosting"].includes(item["@type"]));
    const breadcrumb = graph.find((item) => item["@type"] === "BreadcrumbList");
    const clubSchema = graph.find((item) => item["@type"] === "SportsActivityLocation");
    const clubSlug = url.pathname.match(/^\/(?:en\/|ua\/)?clubs\/([^/]+)\/$/)?.[1];
    if (clubSlug) {
      const sourceClub = sourceClubs.get(decodeURIComponent(clubSlug));
      check(Boolean(sourceClub), `${location} has no matching app catalog entry`);
      check(clubSchema?.name === sourceClub?.name, `${location} club name disagrees with the app catalog`);
      check(clubSchema?.address?.streetAddress === sourceClub?.address, `${location} club address disagrees with the app catalog`);
    }
    if (url.pathname.includes("/blog/") && !url.pathname.endsWith("/blog/")) {
      check(Boolean(article?.author?.name), `${location} article has no author`);
      check(Boolean(article?.publisher?.name), `${location} article has no publisher`);
      check(Boolean(article?.publisher?.logo?.url), `${location} article publisher has no logo`);
      check(Boolean(article?.dateModified), `${location} article has no modification date`);
    }
    if (url.pathname !== "/" && url.pathname !== "/en/" && url.pathname !== "/ua/") {
      const items = breadcrumb?.itemListElement ?? [];
      check(items.length >= 2, `${location} has no useful breadcrumb structured data`);
      check(items[0]?.item === expectedLanguageHome, `${location} breadcrumb starts at the wrong language home`);
      check(items.at(-1)?.item === location, `${location} breadcrumb does not end at its canonical URL`);
    }
  } catch {
    errors.push(`${location} has invalid JSON-LD`);
  }

  for (const [, href] of html.matchAll(/<a\b[^>]*href="([^"#?]+)[^"]*"/g)) {
    if (href.startsWith("/") && !href.startsWith("//")) {
      check(locations.includes(new URL(href, SITE_ORIGIN).toString()), `${location} links to an unbuilt page: ${href}`);
    }
  }
  if (["/", "/clubs/", "/blog/", "/about/"].includes(basePath)) {
    for (const guide of editorialPages.filter(page => page.kind !== "article")) {
      const prefix = languagePrefix === "cs" ? "" : `/${languagePrefix}`;
      check(initialContent.includes(`href="${prefix}${guide.path}"`), `${location} hides guide ${guide.path}`);
    }
  }
  if (basePath === "/blog/") {
    for (const post of editorialPages.filter(page => page.kind === "article" && (!page.czechOnly || languagePrefix === "cs"))) {
      check(html.includes(post.path), `${location} omits article ${post.path}`);
    }
    for (const slug of newsSlugs) {
      check(html.includes(`/blog/${slug}/`), `${location} omits news article ${slug}`);
    }
  }
  if (basePath === "/padel-praha/") check(!initialContent.includes("<table>"), `${location} duplicates the price table`);
  if (editorial) {
    if (editorial.czechOnly) {
      check(languagePrefix === "cs", `${location} unexpectedly has a translated route`);
      check(editorial.sections.length >= 5, `${location} is missing expanded article sections`);
    }
    for (const className of ["newsArticleHeader", "newsArticleHeroImage", "newsArticleContent"]) {
      check(html.includes(`class="${className}"`), `${location} is missing the shared article layout: ${className}`);
    }
    check(html.includes(editorialCopy[languagePrefix === "cs" ? "cz" : languagePrefix].byline), `${location} has no visible editorial byline`);
    check(html.toLowerCase().includes(`datetime="${editorial.publishedAt ?? "2026-10-31"}"`), `${location} has no visible content date`);
    check(html.includes(editorialCopy[languagePrefix === "cs" ? "cz" : languagePrefix].sources), `${location} has no source section`);
  }
  if (url.pathname === "/en/") {
    check(title.includes("Available padel courts"), `${location} title must describe availability clearly`);
    check(!/free padel courts/i.test(initialContent + description), `${location} implies free-of-charge courts`);
  }
  if (basePath.startsWith("/clubs/") && basePath !== "/clubs/") {
    const club = sourceClubs.get(basePath.split("/")[2]);
    const price = languagePrefix === "cs" ? club.priceInfo : localizedPrices[languagePrefix][club.slug];
    check(Boolean(price) && initialContent.includes(price.replaceAll("&", "&amp;").replaceAll('"', "&quot;")), `${location} is missing its localized catalog price`);
    if (club.slug === "padel-cakovice") {
      check(initialContent.includes('href="https://czpadel.cz/kluby/sportstars/"'), `${location} is missing the federation venue source`);
      check(initialContent.includes('href="tel:+420608033177"'), `${location} is missing the booking system’s published phone number`);
    }
    check(title.includes(club.locality), `${location} club title omits its location`);
    check(initialContent.includes('class="breadcrumbs"'), `${location} has no visible breadcrumbs`);
    if (languagePrefix === "cs") check(!/\b(?:indoor courts?|outdoor courts?|single court)\b/.test(initialContent), `${location} leaks English court labels`);
    check(!html.includes("Aktuální zveřejněné ceny najdete v přehledu klubu"), `${location} still uses a placeholder price`);
  }
  const image = metaContent(html, "property", "og:image");
  if (image?.startsWith(`${SITE_ORIGIN}/`)) {
    const imagePath = new URL(image).pathname.replace(/^\//, "");
    try {
      await access(path.join(distDir, imagePath));
    } catch {
      errors.push(`${location} references a missing social image: ${image}`);
    }
  }
}

const sitemapClubSlugs = new Set(locations.flatMap((location) => {
  const match = new URL(location).pathname.match(/^\/clubs\/([^/]+)\/$/);
  return match ? [decodeURIComponent(match[1])] : [];
}));
check(sameSet(sourceClubSlugs, sitemapClubSlugs), "Sitemap club pages do not match the club catalog");

if (errors.length > 0) {
  console.error(`SEO validation failed:\n- ${errors.join("\n- ")}`);
  process.exit(1);
}

console.log(`SEO validation passed for ${locations.length} canonical pages.`);

function check(condition, message) {
  if (!condition) errors.push(message);
}

function match(value, pattern) {
  return value.match(pattern)?.[1]?.trim() ?? "";
}

function metaContent(html, attribute, key) {
  const tag = html.match(new RegExp(`<meta\\b(?=[^>]*\\b${attribute}="${escapeRegExp(key)}")[^>]*>`, "i"))?.[0] ?? "";
  return tag.match(/content="([^"]*)"/i)?.[1]?.trim() ?? "";
}

function sameSet(left, right) {
  return left.size === right.size && [...left].every((value) => right.has(value));
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
