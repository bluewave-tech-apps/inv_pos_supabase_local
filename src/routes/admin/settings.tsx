import { createFileRoute } from '@tanstack/react-router'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Settings, Save } from 'lucide-react'

export const Route = createFileRoute('/admin/settings')({
  component: AdminSettingsPage,
})

function AdminSettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-white">
          System Configuration
        </h1>
        <p className="text-xs text-slate-400">
          Global store preferences, financial parameters, and operational modes.
        </p>
      </div>

      <Card className="max-w-2xl">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-amber-400" />
            <CardTitle>Global Store Settings</CardTitle>
          </div>
          <CardDescription>
            Configure POS receipts, default taxation, and currency standards.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300">
              Primary Store Name
            </label>
            <Input defaultValue="Main Operations HQ" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">
                Default Currency
              </label>
              <Input defaultValue="USD" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">
                Tax Rate (%)
              </label>
              <Input type="number" defaultValue="8.5" />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300">
              Receipt Header Note
            </label>
            <Input defaultValue="Thank you for dining with us! Local Supabase POS." />
          </div>

          <Button className="flex items-center gap-2">
            <Save className="h-3.5 w-3.5" />
            Save Configuration
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
