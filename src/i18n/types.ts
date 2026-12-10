export type Language = 'zh' | 'en';

export function pickText(lang: Language, zh: string, en: string): string {
  return lang === 'en' ? en : zh;
}
