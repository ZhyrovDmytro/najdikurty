import React from "react";
import type { LanguageCode } from "./i18n";

export function ArticleContents({ headings, language }: { headings: string[]; language: LanguageCode }) {
  const label = language === "cz" ? "V článku" : language === "en" ? "In this article" : "У статті";
  return <nav className="articleContents" aria-label={label}>
    <p>{label}</p>
    <ol>{headings.map((heading, index) => <li key={heading}><a href={`#section-${index + 1}`}>{heading}</a></li>)}</ol>
  </nav>;
}

export function ArticleLayout({ language, title, description, meta, image, children }: {
  language: LanguageCode;
  title: string;
  description: string;
  meta: React.ReactNode;
  image: { src: string; alt: string; srcSet?: string; caption?: string };
  children: React.ReactNode;
}) {
  const prefix = language === "cz" ? "" : `/${language}`;
  const actions = {
    cz: { search: "Najít volný kurt", blog: "Všechny články" },
    en: { search: "Find a court", blog: "Browse the blog" },
    ua: { search: "Знайти корт", blog: "Усі статті" }
  }[language];
  return <article className="newsArticle" aria-labelledby="article-title">
    <header className="newsArticleHeader">
      {meta}
      <h1 id="article-title">{title}</h1>
      <p>{description}</p>
    </header>
    <figure className="newsArticleFigure">
      <img className="newsArticleHeroImage" src={image.src} alt={image.alt} srcSet={image.srcSet} sizes="(max-width: 760px) 100vw, 420px" width="1200" height="670" />
      {image.caption ? <figcaption className="newsArticleImageCaption">{image.caption}</figcaption> : null}
    </figure>
    <div className="newsArticleContent">
      {children}
      <div className="newsArticleNext">
        <a className="uiButton uiButton-md uiButton-primary" href={`${prefix}/`}>{actions.search}</a>
        <a className="uiButton uiButton-md uiButton-secondary" href={`${prefix}/blog/`}>{actions.blog}</a>
      </div>
    </div>
  </article>;
}
