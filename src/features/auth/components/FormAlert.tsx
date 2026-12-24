import { CircleAlert } from 'lucide-react'

/** Mensagem de erro do formulário inteiro (anunciada por leitores de tela). */
export function FormAlert({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <div
      role="alert"
      className="border-expense/25 bg-expense-soft text-expense flex gap-2.5 rounded-lg border px-3 py-2.5 text-sm"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>{message}</p>
    </div>
  )
}
