import { List, Repeat } from 'lucide-react'
import { SectionTabs } from '@/components/shared/SectionTabs'

/** Subnavegação de Movimentações: lançamentos do mês e recorrências (mesmo módulo). */
export function MovementsTabs({ workspaceId }: { workspaceId: string }) {
  const base = `/app/${workspaceId}/movimentacoes`
  return (
    <SectionTabs
      label="Seções de movimentações"
      tabs={[
        { to: base, label: 'Lançamentos', icon: List },
        { to: `${base}/recorrencias`, label: 'Recorrências', icon: Repeat },
      ]}
    />
  )
}
