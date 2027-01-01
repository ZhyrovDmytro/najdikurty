import React from "react";
import { Cookie, Scale, ShieldCheck } from "lucide-react";
import { ANALYTICS_CONSENT_STORAGE_KEY } from "./analytics-consent";
import i18n, { LANGUAGE_STORAGE_KEY, type LanguageCode } from "./i18n";
import { Badge, Card } from "./ui";

export const FIND_COURT_SORT_STORAGE_KEY = "mamekurt-results-sort";
export const ALL_CLUBS_SORT_STORAGE_KEY = "mamekurt-all-clubs-sort";
const SERVICE_OPERATOR_NAME = "Dmytro Zhyrov";

export function PrivacyPage({ inlinePromotion, language }: { inlinePromotion?: React.ReactNode; language: LanguageCode }) {
  const t = i18n.getFixedT(language);

  return (
    <LegalPage
      language={language}
      badgeIcon={<ShieldCheck size={16} />}
      badgeText={t("legal.badgeLegal")}
      title={t("legal.privacyTitle")}
      intro={t("legal.privacyIntro")}
    >
      <LegalSection title={t("legal.privacySection1Title")}>
        <p>
          <strong>{SERVICE_OPERATOR_NAME}</strong>
          <br />
          {t("legal.contact")} <a href="mailto:dmytrozhyrov@gmail.com">dmytrozhyrov@gmail.com</a>.
        </p>
      </LegalSection>
      <LegalSection title={t("legal.privacySection2Title")}>
        <p>
          {t("legal.privacySection2Body1")} <code>mamekurt-theme</code> / <code>{LANGUAGE_STORAGE_KEY}</code> /{" "}
          <code>mamekurt-results-view</code> / <code>{FIND_COURT_SORT_STORAGE_KEY}</code> /{" "}
          <code>{ALL_CLUBS_SORT_STORAGE_KEY}</code> / <code>{ANALYTICS_CONSENT_STORAGE_KEY}</code>.
        </p>
        <p>{t("legal.privacySection2Body2")}</p>
      </LegalSection>
      {inlinePromotion}
      <LegalSection title={t("legal.privacySection3Title")}>
        <p>{t("legal.privacySection3Body")}</p>
      </LegalSection>
      <LegalSection title={t("legal.privacySection4Title")}>
        <p>{t("legal.privacySection4Body")}</p>
      </LegalSection>
    </LegalPage>
  );
}

export function TermsPage({ inlinePromotion, language }: { inlinePromotion?: React.ReactNode; language: LanguageCode }) {
  const t = i18n.getFixedT(language);

  return (
    <LegalPage
      language={language}
      badgeIcon={<Scale size={16} />}
      badgeText={t("legal.badgeTerms")}
      title={t("legal.termsTitle")}
      intro={t("legal.termsIntro")}
    >
      <LegalSection title={t("legal.termsSection1Title")}>
        <p>{t("legal.termsSection1Body")}</p>
      </LegalSection>
      <LegalSection title={t("legal.termsSection2Title")}>
        <p>{t("legal.termsSection2Body")}</p>
      </LegalSection>
      {inlinePromotion}
      <LegalSection title={t("legal.termsSection3Title")}>
        <p>{t("legal.termsSection3Body")}</p>
      </LegalSection>
      <LegalSection title={t("legal.termsSection4Title")}>
        <p>{t("legal.termsSection4Body")}</p>
      </LegalSection>
    </LegalPage>
  );
}

export function CookiePolicyPage({ inlinePromotion, language }: { inlinePromotion?: React.ReactNode; language: LanguageCode }) {
  const t = i18n.getFixedT(language);

  return (
    <LegalPage
      language={language}
      badgeIcon={<Cookie size={16} />}
      badgeText={t("legal.badgeCookies")}
      title={t("legal.cookiesTitle")}
      intro={t("legal.cookiesIntro")}
    >
      <LegalSection title={t("legal.cookiesSection1Title")}>
        <p>{t("legal.cookiesSection1Body")}</p>
      </LegalSection>
      <LegalSection title={t("legal.cookiesSection2Title")}>
        <p>{t("legal.cookiesSection2Body")}</p>
      </LegalSection>
      {inlinePromotion}
      <LegalSection title={t("legal.cookiesSection3Title")}>
        <p>{t("legal.cookiesSection3Body")}</p>
      </LegalSection>
      <LegalSection title={t("legal.cookiesSection4Title")}>
        <p>{t("legal.cookiesSection4Body")}</p>
      </LegalSection>
    </LegalPage>
  );
}

function LegalPage({
  language,
  badgeIcon,
  badgeText,
  title,
  intro,
  children
}: {
  language: LanguageCode;
  badgeIcon: React.ReactNode;
  badgeText: string;
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  const t = i18n.getFixedT(language);

  return (
    <section className="legalPage" aria-labelledby="legal-title">
      <div className="legalHero">
        <Badge tone="blue" className="legalBadge">
          {badgeIcon}
          {badgeText}
        </Badge>
        <h1 id="legal-title">{title}</h1>
        <p>{intro}</p>
        <span>{t("legal.lastUpdated")}</span>
      </div>
      <Card className="legalContent">{children}</Card>
    </section>
  );
}

function LegalSection({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <section className="legalSection">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
