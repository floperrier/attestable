import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

/**
 * What the visitor reads on a screen, with the markup taken out: the tests
 * assert on the sentence, never on the tags, the Tailwind classes or the order
 * the JSX happens to be written in.
 */
export function text(node: ReactNode): string {
  return renderToStaticMarkup(node)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * What one form control announces to a screen reader, attribute by attribute. A
 * test reads the field by the identifier the label points at, and never by where
 * it sits in the JSX nor by the order its props are written in.
 */
export function control(node: ReactNode, id: string): Record<string, string> {
  const tag = renderToStaticMarkup(node)
    .match(/<input [^>]*>/g)
    ?.find((input) => input.includes(`id="${id}"`))
  if (tag === undefined) throw new Error(`aucun champ « ${id} » sur cet écran`)

  return Object.fromEntries(
    [...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name!, value!]),
  )
}

/** The identifiers a control names as its description, in no particular order. */
export function describedBy(attributes: Record<string, string>): string[] {
  return (attributes['aria-describedby'] ?? '').split(' ').filter((id) => id !== '')
}
