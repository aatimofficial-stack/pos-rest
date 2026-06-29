'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { toast } from 'sonner'
import { Download, Upload, Trash2, Shield } from 'lucide-react'
import { ConfirmDialog } from './confirm-dialog'

type Settings = Record<string, string>
type Flag = { id: string; key: string; label: string; emoji: string | null; enabled: boolean }

export function SettingsView() {
  const [settings, setSettings] = useState<Settings>({})
  const [flags, setFlags] = useState<Flag[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)
  const [clearPassword, setClearPassword] = useState('')
  const [userRole, setUserRole] = useState('')

  useEffect(() => {
    fetch('/api/auth/me', { cache: 'no-store' }).then(r => r.json()).then(d => setUserRole(d.user?.role ?? ''))
    Promise.all([
      fetch('/api/settings', { cache: 'no-store' }).then(r => r.json()),
      fetch('/api/feature-flags', { cache: 'no-store' }).then(r => r.json()),
    ]).then(([s, f]) => { setSettings(s.settings ?? {}); setFlags(f.flags ?? []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  const canManage = ['owner', 'manager'].includes(userRole)
  const canToggleFlags = canManage

  const save = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settings }) })
      if (!res.ok) throw new Error('Failed')
      toast.success('Settings saved.')
    } catch { toast.error('Failed to save.') } finally { setSaving(false) }
  }

  const toggleFlag = async (key: string, enabled: boolean) => {
    setFlags(prev => prev.map(f => f.key === key ? { ...f, enabled } : f))
    await fetch('/api/feature-flags', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, enabled }) })
  }

  const backup = async () => {
    try {
      const res = await fetch('/api/backup', { cache: 'no-store' })
      const data = await res.json()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `food-palace-backup-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('Backup downloaded.')
    } catch { toast.error('Backup failed.') }
  }

  const restore = async (file: File) => {
    try {
      const text = await file.text()
      const data = JSON.parse(text)
      const res = await fetch('/api/backup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      if (!res.ok) throw new Error('Failed')
      toast.success('Restore complete. Reloading...')
      setTimeout(() => window.location.reload(), 1500)
    } catch { toast.error('Restore failed. Invalid backup file.') }
  }

  const clearData = async () => {
    try {
      const res = await fetch('/api/settings/clear-data', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: clearPassword }) })
      const data = await res.json()
      if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
      toast.success('All data cleared. Reloading...')
      setClearOpen(false); setClearPassword('')
      setTimeout(() => window.location.reload(), 1500)
    } catch { toast.error('Clear failed.') }
  }

  if (loading) return <div className="p-6 animate-pulse"><div className="h-40 bg-slate-200 rounded" /></div>

  const set = (key: string, value: string) => setSettings(prev => ({ ...prev, [key]: value }))

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div><h1 className="text-2xl font-bold text-slate-900">Settings</h1><p className="text-slate-600 mt-1">Restaurant configuration, features, and data management</p></div>

      <Accordion type="single" collapsible defaultValue="features" className="space-y-3">
        {/* Features */}
        <AccordionItem value="features" className="border rounded-lg px-4">
          <AccordionTrigger className="text-base font-semibold">🎛️ Feature Toggles</AccordionTrigger>
          <AccordionContent className="space-y-2 pt-2">
            <p className="text-sm text-slate-500">Show or hide modules from navigation.</p>
            {flags.map(f => (
              <div key={f.id} className="flex items-center justify-between p-2 rounded border">
                <div className="flex items-center gap-2"><span className="text-lg">{f.emoji}</span><span className="text-sm font-medium">{f.label}</span></div>
                <Switch checked={f.enabled} onCheckedChange={(v) => toggleFlag(f.key, v)} disabled={!canToggleFlags} />
              </div>
            ))}
          </AccordionContent>
        </AccordionItem>

        {/* Restaurant Details */}
        <AccordionItem value="details" className="border rounded-lg px-4">
          <AccordionTrigger className="text-base font-semibold">🏪 Restaurant Details</AccordionTrigger>
          <AccordionContent className="space-y-3 pt-2">
            <div><Label>Restaurant Name</Label><Input value={settings.restaurantName ?? ''} onChange={e => set('restaurantName', e.target.value)} className="h-11" disabled={!canManage} /></div>
            <div><Label>Tagline</Label><Input value={settings.tagline ?? ''} onChange={e => set('tagline', e.target.value)} className="h-11" disabled={!canManage} /></div>
            <div className="grid grid-cols-2 gap-2">
              <div><Label>Phone</Label><Input value={settings.contactPhone ?? ''} onChange={e => set('contactPhone', e.target.value)} className="h-11" disabled={!canManage} /></div>
              <div><Label>Currency</Label><Select value={settings.currency ?? 'PKR'} onValueChange={v => set('currency', v)} disabled={!canManage}><SelectTrigger className="h-11"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="PKR">PKR (₨)</SelectItem><SelectItem value="USD">USD ($)</SelectItem><SelectItem value="EUR">EUR (€)</SelectItem><SelectItem value="GBP">GBP (£)</SelectItem><SelectItem value="AED">AED</SelectItem><SelectItem value="SAR">SAR</SelectItem></SelectContent></Select></div>
            </div>
            <div><Label>Address</Label><Input value={settings.address ?? ''} onChange={e => set('address', e.target.value)} className="h-11" disabled={!canManage} /></div>
            <div className="grid grid-cols-2 gap-2">
              <div><Label>Tax Rate (decimal)</Label><Input type="number" step="0.01" value={settings.taxRate ?? '0.05'} onChange={e => set('taxRate', e.target.value)} className="h-11" disabled={!canManage} /></div>
              <div><Label>Service Charge (%)</Label><Input type="number" step="0.1" value={settings.serviceChargePercent ?? '0'} onChange={e => set('serviceChargePercent', e.target.value)} className="h-11" disabled={!canManage} /></div>
            </div>
            <div className="flex items-center gap-2"><Switch id="taxInc" checked={settings.taxInclusive === 'true'} onCheckedChange={v => set('taxInclusive', String(v))} disabled={!canManage} /><Label htmlFor="taxInc">Tax-inclusive pricing (menu prices include tax)</Label></div>
          </AccordionContent>
        </AccordionItem>

        {/* Branding */}
        <AccordionItem value="branding" className="border rounded-lg px-4">
          <AccordionTrigger className="text-base font-semibold">🎨 Branding</AccordionTrigger>
          <AccordionContent className="space-y-3 pt-2">
            <div><Label>Logo URL</Label><Input value={settings.logoUrl ?? ''} onChange={e => set('logoUrl', e.target.value)} placeholder="https://..." className="h-11" disabled={!canManage} /></div>
            <div><Label>Brand Color</Label><div className="flex gap-2"><Input type="color" value={settings.brandColor ?? '#ea580c'} onChange={e => set('brandColor', e.target.value)} className="w-16 h-11 p-1" disabled={!canManage} /><Input value={settings.brandColor ?? '#ea580c'} onChange={e => set('brandColor', e.target.value)} className="h-11 flex-1" disabled={!canManage} /></div></div>
            <div><Label>Theme</Label><Select value={settings.theme ?? 'default'} onValueChange={v => set('theme', v)} disabled={!canManage}><SelectTrigger className="h-11"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="default">Default (Light)</SelectItem><SelectItem value="dark">Dark</SelectItem></SelectContent></Select></div>
          </AccordionContent>
        </AccordionItem>

        {/* Receipt & Printing */}
        <AccordionItem value="receipt" className="border rounded-lg px-4">
          <AccordionTrigger className="text-base font-semibold">🧾 Receipt & Printing</AccordionTrigger>
          <AccordionContent className="space-y-3 pt-2">
            <div><Label>Receipt Header Text</Label><Input value={settings.receiptHeader ?? ''} onChange={e => set('receiptHeader', e.target.value)} placeholder="Thank you for dining with us!" className="h-11" disabled={!canManage} /></div>
            <div><Label>Receipt Footer Text</Label><Input value={settings.receiptFooter ?? ''} onChange={e => set('receiptFooter', e.target.value)} placeholder="Please come again" className="h-11" disabled={!canManage} /></div>
            <div><Label>Footer Note</Label><Input value={settings.footerNote ?? ''} onChange={e => set('footerNote', e.target.value)} className="h-11" disabled={!canManage} /></div>
            <Card className="bg-slate-50"><CardContent className="p-3 text-xs font-mono">
              <div className="text-center font-bold">{settings.restaurantName ?? 'Food Palace'}</div>
              <div className="text-center">{settings.tagline ?? ''}</div>
              <div className="text-center">{settings.contactPhone ?? ''}</div>
              <div className="border-t border-dashed border-slate-300 my-1" />
              <div className="text-center italic">{settings.receiptHeader ?? ''}</div>
              <div className="border-t border-dashed border-slate-300 my-1" />
              <div>Item 1..........₨ 500</div>
              <div>Item 2..........₨ 300</div>
              <div className="border-t border-dashed border-slate-300 my-1" />
              <div className="text-center italic">{settings.receiptFooter ?? ''}</div>
              <div className="text-center text-[10px] mt-1">{settings.footerNote ?? ''}</div>
            </CardContent></Card>
          </AccordionContent>
        </AccordionItem>

        {/* Tip Pool */}
        <AccordionItem value="tippool" className="border rounded-lg px-4">
          <AccordionTrigger className="text-base font-semibold">💰 Tip Pool Configuration</AccordionTrigger>
          <AccordionContent className="space-y-3 pt-2">
            <div className="flex items-center gap-2"><Switch id="tipPool" checked={settings.tipPoolEnabled === 'true'} onCheckedChange={v => set('tipPoolEnabled', String(v))} disabled={!canManage} /><Label htmlFor="tipPool">Enable automatic tip pooling</Label></div>
            <div className="grid grid-cols-3 gap-2">
              <div><Label>Waiter Share</Label><Input type="number" step="0.1" value={settings.tipPoolWaiterShare ?? '0.7'} onChange={e => set('tipPoolWaiterShare', e.target.value)} className="h-11" disabled={!canManage} /></div>
              <div><Label>Cook Share</Label><Input type="number" step="0.1" value={settings.tipPoolCookShare ?? '0.2'} onChange={e => set('tipPoolCookShare', e.target.value)} className="h-11" disabled={!canManage} /></div>
              <div><Label>Cleaner Share</Label><Input type="number" step="0.1" value={settings.tipPoolBusShare ?? '0.1'} onChange={e => set('tipPoolBusShare', e.target.value)} className="h-11" disabled={!canManage} /></div>
            </div>
            {(() => { const sum = Number(settings.tipPoolWaiterShare ?? 0) + Number(settings.tipPoolCookShare ?? 0) + Number(settings.tipPoolBusShare ?? 0); return <div className={Math.abs(sum - 1.0) < 0.01 ? 'text-xs text-green-700' : 'text-xs text-red-700'}>Total: {sum.toFixed(2)} {Math.abs(sum - 1.0) < 0.01 ? '✓' : '⚠ Must sum to 1.0'}</div> })()}
          </AccordionContent>
        </AccordionItem>

        {/* Data Management */}
        <AccordionItem value="data" className="border rounded-lg px-4">
          <AccordionTrigger className="text-base font-semibold">💾 Data Management</AccordionTrigger>
          <AccordionContent className="space-y-3 pt-2">
            <Card className="bg-blue-50 border-blue-200"><CardContent className="p-3 space-y-2">
              <div className="flex items-center justify-between"><div><div className="text-sm font-semibold text-blue-900">Backup All Data</div><div className="text-xs text-blue-700">Download a complete JSON backup of every table</div></div><Button onClick={backup} className="bg-blue-600 hover:bg-blue-700 text-white"><Download className="w-4 h-4 mr-1" />Backup</Button></div>
            </CardContent></Card>
            <Card className="bg-green-50 border-green-200"><CardContent className="p-3 space-y-2">
              <div className="flex items-center justify-between"><div><div className="text-sm font-semibold text-green-900">Restore from Backup</div><div className="text-xs text-green-700">Upload a backup JSON file to restore all data</div></div><label className="cursor-pointer"><span className="inline-flex items-center justify-center rounded-md bg-green-600 hover:bg-green-700 text-white h-10 px-4 text-sm font-medium"><Upload className="w-4 h-4 mr-1" />Restore</span><input type="file" accept=".json" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) restore(f); e.target.value = '' }} /></label></div>
            </CardContent></Card>
            <Card className="bg-red-50 border-red-200"><CardContent className="p-3 space-y-2">
              <div className="flex items-center justify-between"><div><div className="text-sm font-semibold text-red-900">Clear All Data</div><div className="text-xs text-red-600">Delete everything. Requires password. Cannot be undone!</div></div><Button variant="destructive" onClick={() => setClearOpen(true)} disabled={userRole !== 'owner'}><Trash2 className="w-4 h-4 mr-1" />Clear All</Button></div>
            </CardContent></Card>
          </AccordionContent>
        </AccordionItem>

        {/* User Guide */}
        <AccordionItem value="guide" className="border rounded-lg px-4">
          <AccordionTrigger className="text-base font-semibold">📖 User Guide</AccordionTrigger>
          <AccordionContent className="space-y-2 pt-2 text-sm text-slate-600">
            <p><strong>Take Order (POS):</strong> Tap items to add to cart. Long-press for modifiers. Enter customer, table, discount, and send to kitchen.</p>
            <p><strong>Kitchen:</strong> View active orders. Mark items as cooking/ready/served. Bump completed tickets.</p>
            <p><strong>Tables:</strong> Drag tables to arrange floor plan. Right-click for status changes. Click to assign.</p>
            <p><strong>Finance:</strong> Track vendors, bills, expenses, assets, liabilities. Close daily cash drawer. Manage petty cash and tips.</p>
            <p><strong>Staff (HR):</strong> Manage employees, attendance, shifts, payroll, trainings, and performance reviews.</p>
            <p><strong>Reports:</strong> 17 report types across 6 categories. Export to CSV or print to A4 PDF.</p>
            <p><strong>Backup:</strong> Regularly download a backup file. Store it safely offline.</p>
            <p><strong>Keyboard:</strong> Press Ctrl+K anywhere for global search. F2 in POS to search items. F9 to send order.</p>
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      <div className="sticky bottom-4 flex justify-end">
        <Button onClick={save} disabled={saving || !canManage} className="bg-orange-600 hover:bg-orange-700 text-white h-12 px-8 shadow-lg">
          {saving ? 'Saving...' : 'Save Settings'}
        </Button>
      </div>

      <ConfirmDialog open={clearOpen} onOpenChange={setClearOpen} title="⚠️ Clear All Data" description="This will permanently delete ALL orders, customers, inventory, finance records, and more. Menu categories, tables, users, and settings will be preserved. This CANNOT be undone!" confirmLabel="Clear Everything" destructive onConfirm={clearData} />
    </div>
  )
}
