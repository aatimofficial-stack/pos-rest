'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/hooks/use-auth'
import { toast } from 'sonner'

export function LoginScreen() {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!username || !password) {
      toast.error('Please enter your username and password.')
      return
    }
    setSubmitting(true)
    try {
      const user = await login(username, password)
      toast.success(`Welcome back, ${user.name}!`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Login failed.')
    } finally {
      setSubmitting(false)
    }
  }

  const fillDemo = (u: string, p: string) => {
    setUsername(u)
    setPassword(p)
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-orange-50 via-amber-50 to-yellow-50 p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="text-6xl mb-3">🍽️</div>
          <h1 className="text-3xl font-bold text-slate-900">Food Palace</h1>
          <p className="text-slate-600 mt-1">Restaurant Operating System</p>
        </div>

        <Card className="shadow-lg border-orange-200">
          <CardHeader>
            <CardTitle className="text-center text-2xl">Sign In</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username" className="text-base">Username</Label>
                <Input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your username"
                  className="h-12 text-base"
                  autoComplete="username"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password" className="text-base">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="h-12 text-base"
                  autoComplete="current-password"
                />
              </div>
              <Button
                type="submit"
                disabled={submitting}
                className="w-full h-12 text-base bg-orange-600 hover:bg-orange-700 text-white"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
              </Button>
            </form>

            <div className="mt-6 pt-6 border-t border-slate-200">
              <p className="text-xs text-slate-500 mb-2 text-center font-medium">Quick demo logins (click to fill):</p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button onClick={() => fillDemo('owner', 'owner123')} className="p-2 rounded border border-slate-200 hover:bg-slate-50 text-left">
                  <div className="font-semibold text-slate-700">Owner</div>
                  <div className="text-slate-500">owner / owner123</div>
                </button>
                <button onClick={() => fillDemo('cashier', 'cashier123')} className="p-2 rounded border border-slate-200 hover:bg-slate-50 text-left">
                  <div className="font-semibold text-slate-700">Cashier</div>
                  <div className="text-slate-500">cashier / cashier123</div>
                </button>
                <button onClick={() => fillDemo('cook', 'cook123')} className="p-2 rounded border border-slate-200 hover:bg-slate-50 text-left">
                  <div className="font-semibold text-slate-700">Cook</div>
                  <div className="text-slate-500">cook / cook123</div>
                </button>
                <button onClick={() => fillDemo('manager', 'manager123')} className="p-2 rounded border border-slate-200 hover:bg-slate-50 text-left">
                  <div className="font-semibold text-slate-700">Manager</div>
                  <div className="text-slate-500">manager / manager123</div>
                </button>
              </div>
            </div>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-slate-500 mt-6">
          Works offline · No internet required · Data stays on your device
        </p>
      </div>
    </div>
  )
}
