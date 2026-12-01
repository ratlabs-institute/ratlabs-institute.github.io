export type Language = 'en' | 'no';

export const languages: Language[] = ['en', 'no'];

export function otherLanguage(language: Language): Language {
  return language === 'en' ? 'no' : 'en';
}
