/**
 * What `next/navigation` does to a Server Component or a Server Action, as an
 * exception a test can look at: outside a request, a redirection and a 404 are
 * the only two ways out of this code, and both leave by throwing.
 */

export class Redirection extends Error {
  target: string

  constructor(target: string) {
    super(`redirection vers ${target}`)
    this.target = target
  }
}

export function redirect(target: string): never {
  throw new Redirection(target)
}

export function notFound(): never {
  throw new Error('introuvable')
}

/**
 * The router the auto-refresh of a relevé en cours asks for. A server render
 * runs no effect, so nothing it hands back is ever called.
 */
export function useRouter() {
  return { refresh: () => {} }
}
