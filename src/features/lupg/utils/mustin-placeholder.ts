export function mustinPlaceholder(
  label: string,
  subItems: string[],
  templatePlaceholder?: string | null
): string {
  if (templatePlaceholder?.trim()) {
    return templatePlaceholder
      .replace(
        /^([ \t]*Tulis temuan untuk:)[ \t]+([a-z]\.[ \t]+[^\r\n]*)/gim,
        (_, heading: string, items: string) =>
          `${heading}\n${items.replace(/;[ \t]+(?=[a-z]\.[ \t])/gi, '\n')}`
      )
      .replace(/^([ \t]*)[a-z]\.[ \t]+/gim, '$1•  ')
  }
  if (subItems.length === 0) {
    return `Tulis temuan / keputusan untuk ${label}...`
  }
  const lines = subItems.map((item) => `•  ${item} …`)
  return `Tulis temuan untuk tiap poin\n${lines.join('\n')}`
}
