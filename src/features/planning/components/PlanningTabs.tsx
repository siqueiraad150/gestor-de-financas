import { PiggyBank, Wallet } from 'lucide-react'
import { SectionTabs } from '@/components/shared/SectionTabs'

/** Subnavegação de Planejamento: orçamento do mês e metas. */
export function PlanningTabs({ workspaceId }: { workspaceId: string }) {
  const base = `/app/${workspaceId}/planejamento`
  return (
    <SectionTabs
      label="Seções do planejamento"
      tabs={[
        { to: base, label: 'Orçamento', icon: Wallet },
        { to: `${base}/metas`, label: 'Metas', icon: PiggyBank },
      ]}
    />
  )
}
