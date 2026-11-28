---
name: hledejkurty-seo
description: Audit or fix technical SEO for hledejkurty.cz, including Search Console indexing, redirects, robots.txt, sitemaps, canonical tags, and Czech, English, and Ukrainian hreflang.
---

# Hledejkurty technical SEO

- Check the Search Console report date. Compare all known pages with the submitted sitemap to identify exclusions that affect canonical URLs.
- For redirect errors, record each live HTTP status and destination. Check that the final URL is in the sitemap, returns 200, and declares itself canonical. Preserve working redirects from legacy URLs.
- For a missing canonical URL, check the live response, robots.txt, robots meta tag, X-Robots-Tag, canonical, sitemap entry, and crawlable internal links. In URL Inspection, compare the last recorded crawl and Google's selected canonical with the live test. When asked to resolve an eligible missing URL, request indexing if appropriate and verify acceptance separately from index status.
- Check reciprocal hreflang links for affected page families. Hledejkurty uses cs, en, and uk for routes rooted at /, /en/, and /ua/. Each alternate should resolve to its own canonical and link back to the other locales. Compare HTML and sitemap alternates.
- For build changes, consult apps/web/scripts/generate-seo-pages.mjs and apps/web/scripts/validate-seo-build.mjs. Run `npm run build -w @mamekurt/web` from the repository root to regenerate and validate the SEO output. Check production responses separately when diagnosing a live issue.

Adapted from the [Claude SEO sitemap](https://github.com/AgriciDaniel/claude-seo/blob/v2.6.3/skills/seo-sitemap/SKILL.md) and [hreflang](https://github.com/AgriciDaniel/claude-seo/blob/v2.6.3/skills/seo-hreflang/SKILL.md) workflows.
