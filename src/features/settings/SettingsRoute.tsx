import { PageHeader } from '@/components/shared/PageHeader'
import { CategoriesSection } from '@/features/categories/components/CategoriesSection'
import { useCurrentWorkspace } from '@/features/workspaces/currentWorkspace'
import { workspaceKindInfo } from '@/features/workspaces/workspaceKinds'

export function SettingsRoute() {
  const workspace = useCurrentWorkspace()
  return (
    <>
      <PageHeader
        eyebrow={`Ambiente ${workspaceKindInfo[workspace.kind].label}`}
        title="Configurações"
        description="Ajustes que valem só para este ambiente."
      />
      <div className="mt-8">
        <CategoriesSection workspaceId={workspace.id} />
      </div>
    </>
  )
}
