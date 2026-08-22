import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="max-w-xl">
      <h1 className="text-[23px] font-semibold tracking-tight">Page introuvable</h1>
      <p className="mt-2.5 text-sm leading-relaxed text-text-secondary">
        Cette adresse ne correspond à aucun relevé. Un relevé est conservé, mais son adresse est
        celle que l’analyse vous a donnée.
      </p>
      <p className="mt-6 text-[13px]">
        <Link href="/" className="text-brand underline decoration-1 underline-offset-2">
          Lancer une analyse
        </Link>
      </p>
    </div>
  )
}
