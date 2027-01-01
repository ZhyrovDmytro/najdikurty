import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LatestNewsCards, NEWS_ARTICLES, NewsArticlePage, NewsIndexPage, localizedNewsArticle, newsArticle, newsPath, newsPostPath } from "./news";

describe("localized news", () => {
  it("provides complete Czech, English, and Ukrainian versions of every post", () => {
    for (const article of NEWS_ARTICLES) {
      for (const language of ["cz", "en", "ua"] as const) {
        const post = localizedNewsArticle(article, language);
        expect(post.title.length).toBeGreaterThan(20);
        expect(post.excerpt.length).toBeGreaterThan(70);
        expect(post.highlights).toHaveLength(3);
        expect(post.sections).toHaveLength(4);
        expect(post.sections.every((section) => section.paragraphs.length >= 2)).toBe(true);
      }
    }
  });

  it("lists the same new guides on every language's blog index", () => {
    for (const language of ["cz", "en", "ua"] as const) {
      const prefix = language === "cz" ? "" : `/${language}`;
      const markup = renderToStaticMarkup(<NewsIndexPage language={language} onOpenPost={() => undefined} />);
      expect(markup).toContain(`href="${prefix}/blog/pravidla-padelu/"`);
      expect(markup).toContain(`href="${prefix}/blog/padel-turnaje-praha/"`);
      expect(markup).toContain(`href="${prefix}/padel-praha-ceny/"`);
    }
  });
  it("builds localized index and article routes", () => {
    expect(newsPath("cz")).toBe("/blog/");
    expect(newsPath("en")).toBe("/en/blog/");
    expect(newsPostPath("the-court-opening", "ua")).toBe("/ua/blog/the-court-opening/");
  });

  it("links the opening article to The Court's Instagram profile", () => {
    const markup = renderToStaticMarkup(
      <NewsArticlePage article={newsArticle("the-court-opening")!} language="en" onOpenClub={() => undefined} />
    );
    expect(markup).toContain('href="https://www.instagram.com/the_court_padel_/"');
  });

  it("links the Padelmanie article to its localized club page and booking source", () => {
    const markup = renderToStaticMarkup(
      <NewsArticlePage article={newsArticle("padelmanie-chodov")!} language="en" onOpenClub={() => undefined} />
    );
    expect(markup).toContain('href="/en/clubs/padelmanie/"');
    expect(markup).toContain("booking.reservanto.cz/Modal/?id=24706");
    expect(markup).toContain("/clubs/optimized/padelmanie-1200.webp");
  });

  it("renders the latest article as a tagged home-page card", () => {
    const markup = renderToStaticMarkup(<LatestNewsCards language="en" onOpenPost={() => undefined} />);

    expect(markup).toContain("Latest from the blog");
    expect(markup).toContain("New padel club");
    expect(markup).toContain('href="/en/blog/the-court-opening/"');
  });
});
