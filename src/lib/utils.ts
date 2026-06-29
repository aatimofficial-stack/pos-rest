import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(paisa: number, currency = 'PKR'): string {
  const symbols: Record<string, string> = { PKR: '₨', USD: '$', EUR: '€', GBP: '£', AED: 'AED', SAR: 'SAR' }
  const symbol = symbols[currency] ?? currency + ' '
  const pkr = Math.round(paisa / 100)
  const formatted = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(pkr)
  return `${symbol} ${formatted}`
}

export function formatCurrencyPrecise(paisa: number, currency = 'PKR'): string {
  const symbols: Record<string, string> = { PKR: '₨', USD: '$', EUR: '€', GBP: '£', AED: 'AED', SAR: 'SAR' }
  const symbol = symbols[currency] ?? currency + ' '
  const pkr = paisa / 100
  const formatted = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(pkr)
  return `${symbol} ${formatted}`
}

export function pkrToPaisa(pkr: number): number { return Math.round(pkr * 100) }
export function paisaToPkr(paisa: number): number { return paisa / 100 }

export function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function formatTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
}

export function formatDateTime(date: Date | string): string {
  return `${formatDate(date)} · ${formatTime(date)}`
}

export function timeAgo(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  const seconds = Math.floor((Date.now() - d.getTime()) / 1000)
  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.floor(hours / 24)
  return `${days} day${days > 1 ? 's' : ''} ago`
}

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '').slice(-10)
}
