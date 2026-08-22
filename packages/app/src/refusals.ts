/**
 * Why a demande d'analyse is turned down, and what the visitor reads about it.
 * The action redirects back to the form with the key; the form renders the
 * sentence. Nothing but a key travels in the URL.
 */
export const REFUSALS = {
  url: "Cette adresse n'est pas une URL de site. Elle doit commencer par https:// ou http://.",
  email:
    "Cette adresse email est incomplète. Aucun crawl ne démarre avant qu'un email ait été fourni.",
  private:
    "Cette adresse pointe vers un réseau privé ou local, que l'analyse publique ne parcourt pas.",
  daily:
    "Une analyse par adresse email et par jour. La vôtre a déjà servi aujourd'hui : réessayez demain, ou lancez le relevé en ligne de commande.",
  failed: "La demande n'a pas pu être enregistrée. Réessayez dans un instant.",
} as const

export type Refusal = keyof typeof REFUSALS

/**
 * Which field a refusal is about, so that the sentence is not only read out but
 * attached to the input it concerns. `daily` and `failed` are about neither: the
 * demande was well formed, and nothing in it is to be corrected.
 */
export const REFUSED_FIELD: Partial<Record<Refusal, 'url' | 'email'>> = {
  url: 'url',
  private: 'url',
  email: 'email',
}

export function isRefusal(key: string | undefined): key is Refusal {
  return key !== undefined && key in REFUSALS
}
