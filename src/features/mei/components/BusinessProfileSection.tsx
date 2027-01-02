import { useEffect, useState, type FormEvent } from 'react'
import { CircleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { FormAlert } from '@/features/auth/components/FormAlert'
import { getBusinessProfile, saveBusinessProfile } from '@/features/mei/api'
import { digitsOnly, formatTaxId } from '@/features/mei/taxId'
import type { BusinessProfile } from '@/features/mei/types'
import { validateProfile, type Errors, type Values } from '@/features/mei/profileValidation'

const toValues = (p: BusinessProfile | null): Values => ({
  legalName: p?.legalName ?? '',
  tradeName: p?.tradeName ?? '',
  cnpj: p?.cnpj ? formatTaxId(p.cnpj) : '',
  openedOn: p?.openedOn ?? '',
  activity: p?.activity ?? '',
  doesCommerce: p?.doesCommerce ?? false,
  doesIndustry: p?.doesIndustry ?? false,
  doesServices: p?.doesServices ?? false,
  city: p?.city ?? '',
  state: p?.state ?? '',
  hasEmployee: p?.hasEmployee ?? false,
})

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; exists: boolean }

export function BusinessProfileSection({ workspaceId }: { workspaceId: string }) {
  const [load, setLoad] = useState<LoadState>({ status: 'loading' })
  const [values, setValues] = useState<Values>(toValues(null))
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    void getBusinessProfile(workspaceId).then((r) => {
      if (!active) return
      if (!r.ok) {
        setLoad({ status: 'error', message: r.message })
        return
      }
      setValues(toValues(r.data))
      setLoad({ status: 'ready', exists: r.data !== null })
    })
    return () => {
      active = false
    }
  }, [workspaceId, attempt])

  const set = <K extends keyof Values>(k: K, v: Values[K]) => {
    setValues((s) => ({ ...s, [k]: v }))
    if (k in errors) setErrors((e) => ({ ...e, [k]: undefined }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (load.status !== 'ready') return
    setFormError(null)
    const v = validateProfile(values)
    if (!v.ok) {
      setErrors(v.errors)
      return
    }
    setSaving(true)
    const result = await saveBusinessProfile(workspaceId, v.data, load.exists)
    setSaving(false)
    if (!result.ok) {
      setFormError(result.message)
      return
    }
    setLoad({ status: 'ready', exists: true })
    toast.success('Perfil do negócio salvo')
  }

  const text = (
    id: string,
    label: string,
    key: 'legalName' | 'tradeName' | 'activity' | 'city',
    max: number,
  ) => (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        maxLength={max}
        value={values[key]}
        onChange={(e) => set(key, e.target.value)}
      />
    </Field>
  )
  const toggle = (
    id: string,
    label: string,
    key: 'doesCommerce' | 'doesIndustry' | 'doesServices' | 'hasEmployee',
  ) => (
    <div className="flex items-center justify-between gap-4 py-2">
      <label htmlFor={id} className="text-foreground text-sm">
        {label}
      </label>
      <Switch id={id} checked={values[key]} onCheckedChange={(c) => set(key, c)} />
    </div>
  )

  return (
    <section aria-labelledby="config-negocio">
      <h2 id="config-negocio" className="text-lg font-semibold tracking-tight">
        Perfil do negócio
      </h2>
      <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
        Aparece no relatório fiscal e ajusta as obrigações ao ano de abertura. Todos os campos são
        opcionais.
      </p>
      <div className="border-border bg-card mt-4 rounded-xl border p-5 shadow-xs">
        {load.status === 'loading' && (
          <div role="status">
            <span className="sr-only">Carregando perfil…</span>
            <Skeleton className="h-48" />
          </div>
        )}
        {load.status === 'error' && (
          <div role="alert" className="flex flex-wrap items-center gap-3">
            <CircleAlert className="text-expense size-5" aria-hidden="true" />
            <p className="flex-1 text-sm">{load.message}</p>
            <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>
              Tentar novamente
            </Button>
          </div>
        )}
        {load.status === 'ready' && (
          <form onSubmit={submit} noValidate className="grid gap-5">
            <FieldGroup>
              <FormAlert message={formError} />
              <div className="grid gap-4 sm:grid-cols-2">
                {text('bp-legal', 'Razão social / nome empresarial', 'legalName', 150)}
                {text('bp-trade', 'Nome fantasia', 'tradeName', 150)}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!errors.cnpj}>
                  <FieldLabel htmlFor="bp-cnpj">CNPJ</FieldLabel>
                  <Input
                    id="bp-cnpj"
                    inputMode="numeric"
                    className="numeric"
                    maxLength={18}
                    value={values.cnpj}
                    onChange={(e) => set('cnpj', e.target.value)}
                    onBlur={() =>
                      digitsOnly(values.cnpj).length === 14 &&
                      set('cnpj', formatTaxId(digitsOnly(values.cnpj)))
                    }
                    aria-invalid={!!errors.cnpj}
                    aria-describedby={errors.cnpj ? 'bp-cnpj-error' : undefined}
                  />
                  {errors.cnpj && <FieldError id="bp-cnpj-error">{errors.cnpj}</FieldError>}
                </Field>
                <Field data-invalid={!!errors.openedOn}>
                  <FieldLabel htmlFor="bp-opened">Data de abertura</FieldLabel>
                  <Input
                    id="bp-opened"
                    type="date"
                    className="numeric"
                    value={values.openedOn}
                    onChange={(e) => set('openedOn', e.target.value)}
                    aria-invalid={!!errors.openedOn}
                    aria-describedby={errors.openedOn ? 'bp-opened-error' : 'bp-opened-hint'}
                  />
                  {errors.openedOn ? (
                    <FieldError id="bp-opened-error">{errors.openedOn}</FieldError>
                  ) : (
                    <FieldDescription id="bp-opened-hint">
                      No ano de abertura, os lembretes começam no mês de abertura.
                    </FieldDescription>
                  )}
                </Field>
              </div>
              {text('bp-activity', 'Atividade principal (como está no CNPJ)', 'activity', 300)}
              <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
                {text('bp-city', 'Município', 'city', 100)}
                <Field data-invalid={!!errors.state}>
                  <FieldLabel htmlFor="bp-state">UF</FieldLabel>
                  <Input
                    id="bp-state"
                    maxLength={2}
                    className="uppercase"
                    value={values.state}
                    onChange={(e) => set('state', e.target.value)}
                    aria-invalid={!!errors.state}
                    aria-describedby={errors.state ? 'bp-state-error' : undefined}
                  />
                  {errors.state && <FieldError id="bp-state-error">{errors.state}</FieldError>}
                </Field>
              </div>
              <fieldset className="border-border divide-border grid divide-y rounded-lg border px-4 py-1">
                <legend className="text-muted-foreground px-1 text-xs font-medium">
                  O que o negócio faz
                </legend>
                {toggle('bp-commerce', 'Vende mercadorias (comércio)', 'doesCommerce')}
                {toggle('bp-industry', 'Fabrica produtos (indústria)', 'doesIndustry')}
                {toggle('bp-services', 'Presta serviços', 'doesServices')}
                {toggle('bp-employee', 'Tem empregado registrado', 'hasEmployee')}
              </fieldset>
            </FieldGroup>
            <div>
              <Button type="submit" disabled={saving} aria-busy={saving}>
                {saving && <Spinner data-icon="inline-start" aria-hidden="true" />}
                {saving ? 'Salvando…' : 'Salvar perfil'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </section>
  )
}
