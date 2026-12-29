export interface Preset {
  id: string
  nameKey: string
  descriptionKey: string
  load: (lang: string) => Promise<string>
}

const LOCALIZED_MARKDOWN = import.meta.glob<string>('../lib/src/i18n/*/*.md', {
  import: 'default',
  query: '?raw',
})

export async function loadLocalizedMarkdown(
  lang: string,
  file: 'README.md' | 'default-template.md' | 'gfm-spec.md' | 'markdown-spec.md'
): Promise<string> {
  const loader =
    LOCALIZED_MARKDOWN[`../lib/src/i18n/${lang}/${file}`] ??
    LOCALIZED_MARKDOWN[`../lib/src/i18n/en/${file}`]
  return loader()
}

export const presets: Preset[] = [
  {
    id: 'gfm',
    nameKey: 'presetGfmName',
    descriptionKey: 'presetGfmDesc',
    load: (lang: string) => loadLocalizedMarkdown(lang, 'gfm-spec.md'),
  },
  {
    id: 'markdown',
    nameKey: 'presetMarkdownName',
    descriptionKey: 'presetMarkdownDesc',
    load: (lang: string) => loadLocalizedMarkdown(lang, 'markdown-spec.md'),
  },
]

export function getPreset(id: string): Preset | undefined {
  return presets.find(p => p.id === id)
}
