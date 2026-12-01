/** UI strings. English is the source; Arabic and Urdu are provided so RTL layouts are exercised for real.
 *  Missing keys in a locale fall back to English. */
export const en = {
  "app.skip": "Skip to content",
  "nav.home": "Home", "nav.translate": "Translator", "nav.documents": "Documents", "nav.camera": "Camera & OCR",
  "nav.dictionary": "Dictionary", "nav.history": "History", "nav.favorites": "Favorites", "nav.models": "Translation Models",
  "nav.settings": "Settings", "nav.more": "More", "nav.primary": "Primary navigation", "nav.collapse": "Collapse sidebar", "nav.expand": "Expand sidebar",
  "common.copy": "Copy", "common.paste": "Paste", "common.clear": "Clear", "common.translate": "Translate", "common.cancel": "Cancel",
  "common.close": "Close", "common.search": "Search", "common.retry": "Try again", "common.download": "Download", "common.remove": "Remove",
  "common.save": "Save", "common.online": "Online", "common.offline": "Offline", "common.copied": "Copied to clipboard",
  "tr.detect": "Detect language", "tr.detectShort": "Auto", "tr.detected": "Detected", "tr.swap": "Swap languages", "tr.source": "Source text", "tr.target": "Translation",
  "tr.placeholder": "Type or paste text to translate", "tr.outputEmpty": "The translation appears here.",
  "tr.words": "words", "tr.chars": "characters", "tr.from": "From", "tr.to": "To", "tr.useDetected": "Use {lang}",
  "tr.searchLang": "Search languages", "tr.noLang": "No languages match", "tr.pasteFailed": "Paste was blocked by the browser. Press Ctrl+V in the text box instead.",
  "settings.title": "Settings", "settings.appearance": "Appearance", "settings.theme": "Theme", "settings.language": "Interface language",
  "theme.light": "Light", "theme.dark": "Dark", "theme.system": "System",
} as const;
export type StringKey = keyof typeof en;

export const ar: Partial<Record<StringKey, string>> = {
  "app.skip": "انتقل إلى المحتوى",
  "nav.home": "الرئيسية", "nav.translate": "المترجم", "nav.documents": "المستندات", "nav.camera": "الكاميرا والتعرّف على النص",
  "nav.dictionary": "القاموس", "nav.history": "السجل", "nav.favorites": "المفضلة", "nav.models": "نماذج الترجمة",
  "nav.settings": "الإعدادات", "nav.more": "المزيد", "nav.primary": "التنقل الرئيسي", "nav.collapse": "طيّ الشريط الجانبي", "nav.expand": "توسيع الشريط الجانبي",
  "common.copy": "نسخ", "common.paste": "لصق", "common.clear": "مسح", "common.translate": "ترجمة", "common.cancel": "إلغاء",
  "common.close": "إغلاق", "common.search": "بحث", "common.retry": "حاول مرة أخرى", "common.download": "تنزيل", "common.remove": "إزالة",
  "common.save": "حفظ", "common.online": "متصل", "common.offline": "غير متصل", "common.copied": "تم النسخ إلى الحافظة",
  "tr.detect": "اكتشاف اللغة", "tr.detected": "تم اكتشاف", "tr.swap": "تبديل اللغتين", "tr.source": "النص الأصلي", "tr.target": "الترجمة",
  "tr.placeholder": "اكتب النص المراد ترجمته أو الصقه هنا", "tr.outputEmpty": "تظهر الترجمة هنا.",
  "tr.words": "كلمات", "tr.chars": "حرفًا", "tr.from": "من", "tr.to": "إلى", "tr.useDetected": "استخدام {lang}",
  "tr.searchLang": "ابحث عن لغة", "tr.noLang": "لا توجد لغات مطابقة",
  "settings.title": "الإعدادات", "settings.appearance": "المظهر", "settings.theme": "السمة", "settings.language": "لغة الواجهة",
  "theme.light": "فاتح", "theme.dark": "داكن", "theme.system": "النظام",
};

export const ur: Partial<Record<StringKey, string>> = {
  "app.skip": "مواد پر جائیں",
  "nav.home": "ہوم", "nav.translate": "مترجم", "nav.documents": "دستاویزات", "nav.camera": "کیمرہ اور متن کی شناخت",
  "nav.dictionary": "لغت", "nav.history": "ہسٹری", "nav.favorites": "پسندیدہ", "nav.models": "ترجمے کے ماڈلز",
  "nav.settings": "ترتیبات", "nav.more": "مزید", "nav.primary": "بنیادی نیویگیشن", "nav.collapse": "سائیڈ بار سمیٹیں", "nav.expand": "سائیڈ بار کھولیں",
  "common.copy": "کاپی", "common.paste": "پیسٹ", "common.clear": "صاف کریں", "common.translate": "ترجمہ کریں", "common.cancel": "منسوخ کریں",
  "common.close": "بند کریں", "common.search": "تلاش", "common.retry": "دوبارہ کوشش کریں", "common.download": "ڈاؤن لوڈ", "common.remove": "ہٹائیں",
  "common.save": "محفوظ کریں", "common.online": "آن لائن", "common.offline": "آف لائن", "common.copied": "کلپ بورڈ پر کاپی ہو گیا",
  "tr.detect": "زبان کی شناخت", "tr.detected": "شناخت شدہ", "tr.swap": "زبانیں بدلیں", "tr.source": "اصل متن", "tr.target": "ترجمہ",
  "tr.placeholder": "ترجمے کے لیے متن لکھیں یا پیسٹ کریں", "tr.outputEmpty": "ترجمہ یہاں نظر آئے گا۔",
  "tr.words": "الفاظ", "tr.chars": "حروف", "tr.from": "سے", "tr.to": "میں", "tr.useDetected": "{lang} استعمال کریں",
  "tr.searchLang": "زبان تلاش کریں", "tr.noLang": "کوئی زبان نہیں ملی",
  "settings.title": "ترتیبات", "settings.appearance": "ظاہری شکل", "settings.theme": "تھیم", "settings.language": "انٹرفیس کی زبان",
  "theme.light": "روشن", "theme.dark": "گہرا", "theme.system": "سسٹم",
};

export const LOCALES = [
  { code: "en", label: "English", dir: "ltr" },
  { code: "ar", label: "العربية", dir: "rtl" },
  { code: "ur", label: "اردو", dir: "rtl" },
] as const;
export type UiLocale = (typeof LOCALES)[number]["code"];
export const dictionaries: Record<UiLocale, Partial<Record<StringKey, string>>> = { en, ar, ur };
