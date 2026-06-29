'use client'

import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

export function EmptyState({
  emoji = '📭', title, body, actionLabel, onAction,
}: {
  emoji?: string
  title: string
  body?: string
  actionLabel?: string
  onAction?: () => void
}) {
  return (
    <Card>
      <CardContent className="py-12 px-6 text-center">
        <div className="text-5xl mb-3" aria-hidden>{emoji}</div>
        <h3 className="text-base font-semibold text-slate-900 mb-1">{title}</h3>
        {body && <p className="text-sm text-slate-500 mb-4 max-w-md mx-auto">{body}</p>}
        {actionLabel && onAction && (
          <Button onClick={onAction} className="bg-orange-600 hover:bg-orange-700 text-white">{actionLabel}</Button>
        )}
      </CardContent>
    </Card>
  )
}
