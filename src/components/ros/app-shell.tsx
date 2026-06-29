'use client'

import { useEffect, useState, useMemo } from 'react'
import { useAuth } from '@/hooks/use-auth'
import { useViewStore } from '@/stores/pos-store'
import { ROLE_NAV, NAV_GROUPS, NAV_ITEMS, ROLE_LABELS } from '@/lib/constants'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { useNotifications } from '@/hooks/use-notifications'
import { timeAgo } from '@/lib/utils'
import { DashboardView } from './dashboard-view'
import { PosView } from './pos-view'
import { KitchenView } from './kitchen-view'
import { TablesView } from './tables-view'
import { OrdersView } from './orders-view'
import { MenuView } from './menu-view'
import { InventoryView } from './inventory-view'
import { FinanceView } from './finance-view'
import { HrView } from './hr-view'
import { TasksView } from './tasks-view'
import { CustomersView } from './customers-view'
import { ChatView } from './chat-view'
import { AnalyticsView } from './analytics-view'
import { ReportsView } from './reports-view'
import { SettingsView } from './settings-view'
import { ReservationsView } from './reservations-view'
import { CateringView } from './catering-view'
import { DeliveryView } from './delivery-view'
import { ComplianceView } from './compliance-view'
import { AuditLogView } from './audit-log-view'

export function AppShell({ user }: { user: { userId: string; role: string; name: string; featureAccess?: string | null; canManage?: boolean; mustChangePassword?: boolean } }) {
  const { logout } = useAuth()
  const { currentView, setView } = useViewStore()
  const [flags, setFlags] = useState<Record<string, boolean>>({})
  const [searchOpen, setSearchOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications()

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); setSearchOpen(true) } }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  useEffect(() => {
    fetch('/api/feature-flags', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        const map: Record<string, boolean> = {}
        for (const f of data.flags ?? []) map[f.key] = f.enabled
        map.dashboard = !!user.canManage; map.settings = true
        if (user.featureAccess) { try { const ek = JSON.parse(user.featureAccess) as string[]; for (const key of Object.keys(map)) { if (key !== 'settings' && !ek.includes(key)) map[key] = false } } catch {} }
        setFlags(map)
      })
      .catch(() => { const map: Record<string, boolean> = {}; for (const n of NAV_ITEMS) map[n.flag] = true; map.dashboard = !!user.canManage; setFlags(map) })
  }, [user.featureAccess, user.canManage])

  const allowedViews = ROLE_NAV[user.role] ?? ['dashboard']
  const visibleGroups = useMemo(() => NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((item) => allowedViews.includes(item.id) && flags[item.flag] !== false) })).filter((g) => g.items.length > 0), [allowedViews, flags])

  useEffect(() => {
    if (Object.keys(flags).length === 0) return
    const cur = NAV_ITEMS.find((n) => n.id === currentView)
    if (cur && flags[cur.flag] === false) setView(user.canManage ? 'dashboard' : 'tasks')
    if (currentView === 'dashboard' && !user.canManage) setView('tasks')
  }, [flags, currentView, setView, user.canManage])

  const renderView = () => {
    switch (currentView) {
      case 'dashboard': return <DashboardView />
      case 'pos': return <PosView />
      case 'kitchen': return <KitchenView />
      case 'tables': return <TablesView />
      case 'orders': return <OrdersView />
      case 'menu': return <MenuView />
      case 'inventory': return <InventoryView />
      case 'finance': return <FinanceView />
      case 'hr': return <HrView />
      case 'tasks': return <TasksView />
      case 'customers': return <CustomersView />
      case 'chat': return <ChatView />
      case 'analytics': return <AnalyticsView />
      case 'reports': return <ReportsView />
      case 'reservations': return <ReservationsView />
      case 'catering': return <CateringView />
      case 'delivery': return <DeliveryView />
      case 'compliance': return <ComplianceView />
      case 'audit-log': return <AuditLogView />
      case 'settings': return <SettingsView />
      default: return <DashboardView />
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-white focus:px-4 focus:py-2 focus:rounded focus:shadow-lg focus:text-orange-700">Skip to main content</a>
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30" role="banner">
        <div className="flex items-center justify-between px-4 h-14">
          <div className="flex items-center gap-3">
            <button className="md:hidden p-2 -ml-2 rounded-lg hover:bg-slate-100" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation menu">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 12h18M3 6h18M3 18h18"/></svg>
            </button>
            <span className="text-2xl" aria-hidden>🍽️</span>
            <div><div className="font-bold text-slate-900 leading-tight">Food Palace</div><div className="text-[10px] text-slate-500 leading-tight">Restaurant OS</div></div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setSearchOpen(true)} className="h-9 hidden sm:flex items-center gap-2 text-slate-500" aria-label="Search">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              <span className="text-xs">Search</span>
              <kbd className="px-1.5 py-0.5 text-[10px] bg-slate-100 border border-slate-300 rounded">⌘K</kbd>
            </Button>
            <button onClick={() => setNotifOpen(true)} className="relative p-2 rounded-lg hover:bg-slate-100 h-9 w-9 flex items-center justify-center" aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
              {unreadCount > 0 && <span className="absolute top-1 right-1 min-w-4 h-4 px-1 bg-red-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center">{unreadCount > 9 ? '9+' : unreadCount}</span>}
            </button>
            <div className="text-right hidden sm:block"><div className="text-sm font-medium text-slate-900">{user.name}</div><div className="text-[10px] text-slate-500">{ROLE_LABELS[user.role] ?? user.role}</div></div>
            <div className="w-9 h-9 rounded-full bg-orange-600 text-white flex items-center justify-center text-sm font-semibold" aria-hidden>{user.name.charAt(0).toUpperCase()}</div>
            <Button variant="ghost" size="sm" onClick={() => logout()} className="text-slate-600 hover:text-red-600 h-9" aria-label="Sign out">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/></svg>
            </Button>
          </div>
        </div>
      </header>
      <div className="flex flex-1">
        <aside className="hidden md:flex w-60 flex-col bg-white border-r border-slate-200 p-3 gap-3 overflow-y-auto" aria-label="Primary navigation">
          {visibleGroups.map((group) => (
            <div key={group.id}>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-3 mb-1">{group.label}</div>
              <nav className="flex flex-col gap-0.5">
                {group.items.map((item) => (
                  <button key={item.id} onClick={() => setView(item.id)} aria-current={currentView === item.id ? 'page' : undefined} className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${currentView === item.id ? 'bg-orange-100 text-orange-900 font-semibold' : 'text-slate-700 hover:bg-slate-100'}`}>
                    <span className="text-xl" aria-hidden>{item.emoji}</span><span className="text-sm">{item.label}</span>
                  </button>
                ))}
              </nav>
            </div>
          ))}
        </aside>
        {mobileNavOpen && (
          <div className="md:hidden fixed inset-0 z-40 bg-black/50" onClick={() => setMobileNavOpen(false)}>
            <aside className="absolute left-0 top-0 bottom-0 w-72 bg-white p-3 overflow-y-auto" onClick={(e) => e.stopPropagation()} aria-label="Mobile navigation">
              <div className="flex items-center justify-between mb-3"><div className="font-bold text-slate-900">Menu</div><Button variant="ghost" size="sm" onClick={() => setMobileNavOpen(false)} aria-label="Close">✕</Button></div>
              {visibleGroups.map((group) => (
                <div key={group.id} className="mb-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-3 mb-1">{group.label}</div>
                  <nav className="flex flex-col gap-0.5">{group.items.map((item) => (
                    <button key={item.id} onClick={() => { setView(item.id); setMobileNavOpen(false) }} aria-current={currentView === item.id ? 'page' : undefined} className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-left ${currentView === item.id ? 'bg-orange-100 text-orange-900 font-semibold' : 'text-slate-700 hover:bg-slate-100'}`}>
                      <span className="text-xl" aria-hidden>{item.emoji}</span><span className="text-sm">{item.label}</span>
                    </button>
                  ))}</nav>
                </div>
              ))}
            </aside>
          </div>
        )}
        <main id="main-content" className="flex-1 overflow-auto" role="main">{renderView()}</main>
      </div>
      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="p-0 max-w-2xl overflow-hidden">
          <DialogHeader className="sr-only"><DialogTitle>Global Search</DialogTitle></DialogHeader>
          <Command>
            <CommandInput placeholder="Search pages, customers, orders..." />
            <CommandList>
              <CommandEmpty>No results found.</CommandEmpty>
              <CommandGroup heading="Pages">{visibleGroups.flatMap((g) => g.items).map((item) => (
                <CommandItem key={item.id} onSelect={() => { setView(item.id); setSearchOpen(false) }} className="cursor-pointer"><span className="text-xl mr-2" aria-hidden>{item.emoji}</span><span>{item.label}</span></CommandItem>
              ))}</CommandGroup>
              <CommandGroup heading="Quick Actions">
                <CommandItem onSelect={() => { setView('pos'); setSearchOpen(false) }} className="cursor-pointer">🛒 Take a new order</CommandItem>
                <CommandItem onSelect={() => { setView('reservations'); setSearchOpen(false) }} className="cursor-pointer">📅 New reservation</CommandItem>
                <CommandItem onSelect={() => { setView('tables'); setSearchOpen(false) }} className="cursor-pointer">🪑 View floor plan</CommandItem>
                <CommandItem onSelect={() => { setView('inventory'); setSearchOpen(false) }} className="cursor-pointer">📦 Stock in / out</CommandItem>
                {user.canManage && <CommandItem onSelect={() => { setView('finance'); setSearchOpen(false) }} className="cursor-pointer">💰 Daily cash close</CommandItem>}
              </CommandGroup>
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
      <Dialog open={notifOpen} onOpenChange={setNotifOpen}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="flex items-center justify-between"><span>Notifications</span>{unreadCount > 0 && <Button variant="ghost" size="sm" onClick={markAllAsRead} className="text-xs h-7">Mark all read</Button>}</DialogTitle></DialogHeader>
          <div className="space-y-2">
            {notifications.length === 0 ? <p className="text-center text-sm text-slate-500 py-8">No notifications yet.</p>
            : notifications.map((n) => (
              <button key={n.id} onClick={() => { if (!n.read) markAsRead(n.id); if (n.link) setView(n.link); setNotifOpen(false) }} className={`w-full text-left p-3 rounded-lg border ${n.read ? 'bg-white border-slate-200' : 'bg-orange-50 border-orange-200'}`}>
                <div className="flex items-start justify-between gap-2"><div className="flex-1 min-w-0"><div className="text-sm font-semibold text-slate-900">{n.title}</div><div className="text-xs text-slate-600 mt-0.5">{n.body}</div><div className="text-[10px] text-slate-400 mt-1">{timeAgo(n.createdAt)}</div></div>{!n.read && <div className="w-2 h-2 rounded-full bg-orange-500 mt-1" aria-label="Unread" />}</div>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
