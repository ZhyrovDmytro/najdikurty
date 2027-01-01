import React from "react";
import { ArrowUpRight } from "lucide-react";
import type { LanguageCode } from "./i18n";

const campaignCopy = {
  cz: {
    topbar: "Vybrané cviky pro lepší pohyb v padelu",
    side: "Příprava na padel začíná doma",
    article: "Trénujte kdekoli. Vyhrávejte na kurtu.",
    articleDescription: "Cviky na práci nohou a rovnováhu pro padel.",
    action: "Tréninkový plán",
  },
  en: {
    topbar: "Curated drills for better padel movement",
    side: "Your padel prep starts at home",
    article: "Train anywhere. Win on court.",
    articleDescription: "Guided padel drills for footwork and balance.",
    action: "Training plan",
  },
  ua: {
    topbar: "Добірка вправ для кращого руху в паделі",
    side: "Підготовка до паделу починається вдома",
    article: "Тренуйтеся будь-де. Перемагайте на корті.",
    articleDescription: "Вправи для роботи ніг і рівноваги в паделі.",
    action: "План тренувань",
  },
};

const images = {
  topbar: { file: "strength.webp", width: 512, height: 768 },
  side: { file: "home-workout.webp", width: 480, height: 560 },
  article: { file: "padel-court.webp", width: 320, height: 180 },
};

const publicBase = import.meta.env?.BASE_URL ??
  (process.env.GITHUB_PAGES === "true" && process.env.GITHUB_PAGES_CUSTOM_DOMAIN !== "true" ? "/najdikurty/" : "/");

export type AxyroPlacement = "below_topbar" | "sidebar" | "inline" | "article_end";

export function AxyroPromotion({ language, variant, placement }: {
  language: LanguageCode;
  variant: keyof typeof images;
  placement: AxyroPlacement;
}) {
  const copy = campaignCopy[language];
  const photo = images[variant];

  return (
    <a
      className={`axyroPromotion axyroPromotion-${variant}`}
      href="https://axyro.app/"
      target="_blank"
      rel="noopener"
      data-axyro-placement={placement}
      data-axyro-language={language}
    >
      <span className="axyroPromotionCopy">
        <span className="axyroPromotionBrand">
          <img src={`${publicBase}axyro/brand-mark.png`} alt="" width={16} height={16} />
          Axyro
        </span>
        <strong>{copy[variant]}</strong>
        {variant === "article" ? <span className="axyroPromotionDescription">{copy.articleDescription}</span> : null}
        <span className="axyroPromotionAction">
          {copy.action}
          <ArrowUpRight aria-hidden="true" size={14} />
        </span>
      </span>
      <img
        className="axyroPromotionPhoto"
        src={`${publicBase}axyro/${photo.file}`}
        alt=""
        width={photo.width}
        height={photo.height}
        loading={variant === "topbar" ? "eager" : "lazy"}
        decoding="async"
      />
    </a>
  );
}
