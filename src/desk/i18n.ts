import { useSyncExternalStore } from "react";

/**
 * The desk's own words (sections, desk names, the masthead's tools) in the
 * reader's language. The news itself stays in each newsroom's own language:
 * that is the point of reading it from the source. Chosen from the browser's
 * language, or by the reader, kept in this browser only.
 */
export const LANGS = { en: "English", es: "Español", fr: "Français", de: "Deutsch", pt: "Português", ar: "العربية", zh: "中文", hi: "हिन्दी", ja: "日本語" } as const;
export type Lang = keyof typeof LANGS;

const T: Record<string, Partial<Record<Lang, string>>> = {
  // sections
  Overview: { es: "Resumen", fr: "Vue d'ensemble", de: "Überblick", pt: "Visão geral", ar: "نظرة عامة", zh: "总览", hi: "अवलोकन", ja: "概要" },
  News: { es: "Noticias", fr: "Actualités", de: "Nachrichten", pt: "Notícias", ar: "الأخبار", zh: "新闻", hi: "समाचार", ja: "ニュース" },
  Markets: { es: "Mercados", fr: "Marchés", de: "Märkte", pt: "Mercados", ar: "الأسواق", zh: "市场", hi: "बाज़ार", ja: "市場" },
  Countries: { es: "Países", fr: "Pays", de: "Länder", pt: "Países", ar: "الدول", zh: "国家", hi: "देश", ja: "国" },
  "People & power": { es: "Personas y poder", fr: "Personnes et pouvoir", de: "Menschen & Macht", pt: "Pessoas e poder", ar: "الناس والسلطة", zh: "人物与权力", hi: "लोग और सत्ता", ja: "人と権力" },
  Power: { es: "Poder", fr: "Pouvoir", de: "Macht", pt: "Poder", ar: "السلطة", zh: "权力", hi: "सत्ता", ja: "権力" },
  Today: { es: "Hoy", fr: "Aujourd'hui", de: "Heute", pt: "Hoje", ar: "اليوم", zh: "今天", hi: "आज", ja: "今日" },
  World: { es: "Mundo", fr: "Monde", de: "Welt", pt: "Mundo", ar: "العالم", zh: "世界", hi: "दुनिया", ja: "世界" },
  Watch: { es: "En vivo", fr: "En direct", de: "Live", pt: "Ao vivo", ar: "مباشر", zh: "直播", hi: "लाइव", ja: "ライブ" },
  Predictions: { es: "Predicciones", fr: "Prédictions", de: "Prognosen", pt: "Previsões", ar: "التوقعات", zh: "预测", hi: "पूर्वानुमान", ja: "予測" },
  "Paper trade": { es: "Operar con dinero ficticio", fr: "Trading fictif", de: "Papierhandel", pt: "Negociação simulada", ar: "تداول تجريبي", zh: "模拟交易", hi: "पेपर ट्रेड", ja: "模擬取引" },
  Wallet: { es: "Cartera", fr: "Portefeuille", de: "Depot", pt: "Carteira", ar: "المحفظة", zh: "钱包", hi: "वॉलेट", ja: "ウォレット" },
  Travel: { es: "Viajes", fr: "Voyages", de: "Reisen", pt: "Viagens", ar: "السفر", zh: "出行", hi: "यात्रा", ja: "旅行" },
  // desks
  "World news": { es: "Noticias del mundo", fr: "Actualités mondiales", de: "Weltnachrichten", pt: "Notícias do mundo", ar: "أخبار العالم", zh: "世界新闻", hi: "विश्व समाचार", ja: "世界のニュース" },
  Livestreams: { es: "En directo", fr: "En direct", de: "Livestreams", pt: "Ao vivo", ar: "بث مباشر", zh: "直播", hi: "लाइव", ja: "ライブ" },
  Elections: { es: "Elecciones", fr: "Élections", de: "Wahlen", pt: "Eleições", ar: "الانتخابات", zh: "选举", hi: "चुनाव", ja: "選挙" },
  Charts: { es: "Gráficos", fr: "Graphiques", de: "Charts", pt: "Gráficos", ar: "الرسوم البيانية", zh: "图表", hi: "चार्ट", ja: "チャート" },
  "Country file": { es: "Ficha de país", fr: "Fiche pays", de: "Länderakte", pt: "Ficha do país", ar: "ملف الدولة", zh: "国家档案", hi: "देश फ़ाइल", ja: "国別ファイル" },
  Economies: { es: "Economías", fr: "Économies", de: "Volkswirtschaften", pt: "Economias", ar: "الاقتصادات", zh: "经济体", hi: "अर्थव्यवस्थाएँ", ja: "経済" },
  Wealth: { es: "Riqueza", fr: "Richesse", de: "Vermögen", pt: "Riqueza", ar: "الثروة", zh: "财富", hi: "संपत्ति", ja: "富" },
  Living: { es: "Vivir", fr: "Vivre", de: "Leben", pt: "Viver", ar: "المعيشة", zh: "生活", hi: "जीवन", ja: "暮らし" },
  Banks: { es: "Bancos", fr: "Banques", de: "Banken", pt: "Bancos", ar: "البنوك", zh: "银行", hi: "बैंक", ja: "銀行" },
  Crypto: { es: "Cripto", fr: "Crypto", de: "Krypto", pt: "Cripto", ar: "العملات المشفرة", zh: "加密货币", hi: "क्रिप्टो", ja: "暗号資産" },
  Technology: { es: "Tecnología", fr: "Technologie", de: "Technologie", pt: "Tecnologia", ar: "التكنولوجيا", zh: "科技", hi: "प्रौद्योगिकी", ja: "テクノロジー" },
  Founders: { es: "Fundadores", fr: "Fondateurs", de: "Gründer", pt: "Fundadores", ar: "المؤسسون", zh: "创始人", hi: "संस्थापक", ja: "創業者" },
  "Gov sites": { es: "Sitios de gobierno", fr: "Sites publics", de: "Regierungsseiten", pt: "Sites do governo", ar: "مواقع الحكومة", zh: "政府网站", hi: "सरकारी साइटें", ja: "政府サイト" },
  Infra: { es: "Infraestructura", fr: "Infrastructure", de: "Infrastruktur", pt: "Infraestrutura", ar: "البنية التحتية", zh: "基础设施", hi: "इन्फ्रा", ja: "インフラ" },
  Agencies: { es: "Agencias", fr: "Agences", de: "Behörden", pt: "Agências", ar: "الوكالات", zh: "机构", hi: "एजेंसियाँ", ja: "機関" },
  Entity: { es: "Entidad", fr: "Entité", de: "Einheit", pt: "Entidade", ar: "كيان", zh: "实体", hi: "इकाई", ja: "エンティティ" },
  // masthead
  search: { es: "buscar", fr: "rechercher", de: "suchen", pt: "buscar", ar: "بحث", zh: "搜索", hi: "खोजें", ja: "検索" },
  "markets open": { es: "mercados abiertos", fr: "marchés ouverts", de: "Märkte offen", pt: "mercados abertos", ar: "أسواق مفتوحة", zh: "个市场开盘", hi: "बाज़ार खुले", ja: "市場が開場中" },
  language: { es: "idioma", fr: "langue", de: "Sprache", pt: "idioma", ar: "اللغة", zh: "语言", hi: "भाषा", ja: "言語" },
};

const KEY = "bosley:lang";
const listeners = new Set<() => void>();
const pick = (): Lang => {
  try {
    const kept = localStorage.getItem(KEY);
    if (kept && kept in LANGS) return kept as Lang;
  } catch {
    /* private mode */
  }
  const tag = (typeof navigator !== "undefined" ? navigator.language : "en").slice(0, 2).toLowerCase();
  return (tag in LANGS ? tag : "en") as Lang;
};

export function useLang() {
  const lang = useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), pick, () => "en" as Lang);
  const set = (l: Lang) => {
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* private mode */
    }
    listeners.forEach((f) => f());
  };
  const t = (s: string) => (lang === "en" ? s : T[s]?.[lang] ?? s);
  return { lang, set, t, dir: lang === "ar" ? ("rtl" as const) : ("ltr" as const) };
}
