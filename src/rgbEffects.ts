import type { LanguageCode } from "./i18n";

export type ExtendedRgbEffect = "twinPulse" | "aurora" | "ember";

const EFFECT_LABELS: Partial<Record<LanguageCode, Record<ExtendedRgbEffect, string>>> = {
  ru: { twinPulse: "Двойной пульс", aurora: "Аврора", ember: "Жар / угли" },
  en: { twinPulse: "Twin pulse", aurora: "Aurora drift", ember: "Ember glow" },
  uk: { twinPulse: "Подвійний пульс", aurora: "Аврора", ember: "Жар / вуглинки" },
  pl: { twinPulse: "Podwójny puls", aurora: "Zorza", ember: "Żar" },
  de: { twinPulse: "Doppelimpuls", aurora: "Aurora", ember: "Glut" },
  fr: { twinPulse: "Double pulsation", aurora: "Aurore", ember: "Braise" },
  es: { twinPulse: "Pulso doble", aurora: "Aurora", ember: "Brasa" },
  pt: { twinPulse: "Pulso duplo", aurora: "Aurora", ember: "Brasa" },
  "zh-CN": { twinPulse: "双区脉冲", aurora: "极光", ember: "余烬" },
  ja: { twinPulse: "ツインパルス", aurora: "オーロラ", ember: "残り火" },
  ko: { twinPulse: "트윈 펄스", aurora: "오로라", ember: "불씨" },
  tr: { twinPulse: "Çift darbe", aurora: "Aurora", ember: "Kor" },
  ar: { twinPulse: "نبض مزدوج", aurora: "الشفق", ember: "الجمر" },
  hi: { twinPulse: "डुअल पल्स", aurora: "ऑरोरा", ember: "अंगारे" },
  id: { twinPulse: "Denyut ganda", aurora: "Aurora", ember: "Bara api" },
};

type PreferenceKey = "visualHeading" | "visualDescription" | "compactTitle" | "compactDescription" | "motionTitle" | "motionDescription" | "savedLocally";

const PREFERENCE_LABELS: Partial<Record<LanguageCode, Record<PreferenceKey, string>>> = {
  ru: {
    visualHeading: "Внешний вид",
    visualDescription: "Настрой плотность карточек и движение интерфейса.",
    compactTitle: "Компактные карточки",
    compactDescription: "Показывать больше устройств на одном экране.",
    motionTitle: "Уменьшить анимацию интерфейса",
    motionDescription: "Отключить декоративные движения и переходы.",
    savedLocally: "Эти параметры сохраняются только на этом компьютере.",
  },
  en: {
    visualHeading: "Appearance",
    visualDescription: "Adjust device-card density and interface motion.",
    compactTitle: "Compact device cards",
    compactDescription: "Fit more devices on the screen.",
    motionTitle: "Reduce interface motion",
    motionDescription: "Disable decorative movement and transitions.",
    savedLocally: "These preferences are saved on this computer only.",
  },
  uk: {
    visualHeading: "Зовнішній вигляд",
    visualDescription: "Налаштуй щільність карток і рух інтерфейсу.",
    compactTitle: "Компактні картки",
    compactDescription: "Показувати більше пристроїв на одному екрані.",
    motionTitle: "Зменшити анімацію інтерфейсу",
    motionDescription: "Вимкнути декоративний рух і переходи.",
    savedLocally: "Ці параметри зберігаються лише на цьому комп’ютері.",
  },
  pl: {
    visualHeading: "Wygląd",
    visualDescription: "Dostosuj gęstość kart i ruch interfejsu.",
    compactTitle: "Kompaktowe karty",
    compactDescription: "Więcej urządzeń na jednym ekranie.",
    motionTitle: "Ogranicz animacje interfejsu",
    motionDescription: "Wyłącz dekoracyjne ruchy i przejścia.",
    savedLocally: "Ustawienia są zapisywane tylko na tym komputerze.",
  },
};

export function effectLabel(effect: ExtendedRgbEffect, language: LanguageCode): string {
  return EFFECT_LABELS[language]?.[effect] ?? EFFECT_LABELS.en![effect];
}

export function preferenceText(language: LanguageCode, key: PreferenceKey): string {
  return PREFERENCE_LABELS[language]?.[key] ?? PREFERENCE_LABELS.en![key];
}
