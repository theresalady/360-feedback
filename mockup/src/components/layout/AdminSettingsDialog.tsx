import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { FormField } from '@/components/shared/States'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { actions, errorMessage } from '@/store/actions'
import { useDb } from '@/store/appStore'
import type { AdminRole } from '@/types'

export function AdminSettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const db = useDb()
  const [resetting, setResetting] = useState(false)

  const update = async (patch: Parameters<typeof actions.updateSettings>[0]) => {
    try {
      await actions.updateSettings(patch)
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Demo &amp; privacy settings</DialogTitle>
          <DialogDescription>These controls stand in for role-based access that Supabase Row Level Security will enforce in production.</DialogDescription>
        </DialogHeader>

        <FormField label="Signed-in role (demo)" htmlFor="role" hint="HR Admin can open raw responses and reopen submitted assessments. HR Viewer sees anonymised results only.">
          <Select value={db.settings.adminRole ?? undefined} onValueChange={(v) => void update({ adminRole: v as AdminRole })}>
            <SelectTrigger id="role">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="hr_admin">HR Admin</SelectItem>
              <SelectItem value="hr_viewer">HR Viewer</SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <FormField label="Minimum responses to show results" htmlFor="threshold" hint="A leader’s scores and comments stay hidden until at least this many assessments are submitted, so individual respondents can’t be identified.">
          <Input
            id="threshold"
            type="number"
            min={3}
            max={20}
            className="w-28"
            value={db.settings.minResponseThreshold}
            onChange={(e) => {
              const n = Number(e.target.value)
              if (Number.isInteger(n) && n >= 3 && n <= 20) void update({ minResponseThreshold: n })
            }}
          />
        </FormField>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-slate-50 p-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900">Reset demo data</p>
            <p className="text-xs text-muted-foreground">Restores the original 48 employees and 80 assignments.</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={resetting}
            onClick={async () => {
              setResetting(true)
              try {
                await actions.resetDemo()
                toast.success('Demo data restored')
                onOpenChange(false)
              } catch (e) {
                toast.error(errorMessage(e))
              } finally {
                setResetting(false)
              }
            }}
          >
            <RotateCcw /> Reset
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
