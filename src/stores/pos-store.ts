'use client'

import { create } from 'zustand'

export type CartModifier = {
  groupName: string
  optionName: string
  priceDelta: number
}

export type CartItem = {
  lineId: string
  itemId: string
  itemName: string
  itemPrice: number // base price per unit, in paisa
  emoji?: string
  quantity: number
  notes?: string
  modifiers?: CartModifier[]
}

type AddItemArgs = {
  itemId: string
  itemName: string
  itemPrice: number
  emoji?: string
  quantity?: number
  notes?: string
  modifiers?: CartModifier[]
}

type PosState = {
  cart: CartItem[]
  selectedTableId: string | null
  selectedTableName: string | null
  orderNotes: string

  // Order-level adjustments (kept in raw PKR / points for UI; converted to paisa on send)
  tipPaisa: number
  discountType: 'amount' | 'percent'
  discountInput: string // PKR when amount, percent number when percent
  loyaltyRedeem: number // points

  addItem: (item: AddItemArgs) => void
  updateLine: (lineId: string, patch: Partial<Omit<CartItem, 'lineId' | 'itemId'>>) => void
  removeLine: (lineId: string) => void
  incrementQty: (lineId: string) => void
  decrementQty: (lineId: string) => void
  clearCart: () => void

  setTipPaisa: (paisa: number) => void
  setDiscount: (input: string, type: 'amount' | 'percent') => void
  setLoyaltyRedeem: (points: number) => void

  selectTable: (tableId: string, tableName: string) => void
  clearTable: () => void
  setOrderNotes: (notes: string) => void
}

function makeLineId(): string {
  return Math.random().toString(36).slice(2, 11)
}

function sameModifiers(a?: CartModifier[], b?: CartModifier[]): boolean {
  if (!a && !b) return true
  if (!a || !b) return false
  if (a.length !== b.length) return false
  // Order-insensitive comparison
  const key = (m: CartModifier) => `${m.groupName}::${m.optionName}::${m.priceDelta}`
  const sa = a.map(key).sort().join('|')
  const sb = b.map(key).sort().join('|')
  return sa === sb
}

export const usePosStore = create<PosState>((set) => ({
  cart: [],
  selectedTableId: null,
  selectedTableName: null,
  orderNotes: '',
  tipPaisa: 0,
  discountType: 'amount',
  discountInput: '',
  loyaltyRedeem: 0,

  addItem: (item) =>
    set((state) => {
      // Merge with an identical line (same item, same modifiers, same notes)
      const existing = state.cart.find(
        (c) =>
          c.itemId === item.itemId &&
          sameModifiers(c.modifiers, item.modifiers) &&
          (c.notes ?? '') === (item.notes ?? '')
      )
      if (existing) {
        return {
          cart: state.cart.map((c) =>
            c.lineId === existing.lineId
              ? { ...c, quantity: c.quantity + (item.quantity ?? 1) }
              : c
          ),
        }
      }
      return {
        cart: [
          ...state.cart,
          {
            lineId: makeLineId(),
            itemId: item.itemId,
            itemName: item.itemName,
            itemPrice: item.itemPrice,
            emoji: item.emoji,
            quantity: item.quantity ?? 1,
            notes: item.notes,
            modifiers: item.modifiers,
          },
        ],
      }
    }),

  updateLine: (lineId, patch) =>
    set((state) => ({
      cart: state.cart.map((c) => (c.lineId === lineId ? { ...c, ...patch } : c)),
    })),

  removeLine: (lineId) =>
    set((state) => ({
      cart: state.cart.filter((c) => c.lineId !== lineId),
    })),

  incrementQty: (lineId) =>
    set((state) => ({
      cart: state.cart.map((c) =>
        c.lineId === lineId ? { ...c, quantity: c.quantity + 1 } : c
      ),
    })),

  decrementQty: (lineId) =>
    set((state) => ({
      cart: state.cart
        .map((c) => (c.lineId === lineId ? { ...c, quantity: c.quantity - 1 } : c))
        .filter((c) => c.quantity > 0),
    })),

  clearCart: () =>
    set({
      cart: [],
      selectedTableId: null,
      selectedTableName: null,
      orderNotes: '',
      tipPaisa: 0,
      discountType: 'amount',
      discountInput: '',
      loyaltyRedeem: 0,
    }),

  setTipPaisa: (tipPaisa) => set({ tipPaisa: Math.max(0, Math.round(tipPaisa)) }),
  setDiscount: (discountInput, discountType) => set({ discountInput, discountType }),
  setLoyaltyRedeem: (loyaltyRedeem) =>
    set({ loyaltyRedeem: Math.max(0, Math.round(loyaltyRedeem)) }),

  selectTable: (tableId, tableName) =>
    set({ selectedTableId: tableId, selectedTableName: tableName }),

  clearTable: () => set({ selectedTableId: null, selectedTableName: null }),

  setOrderNotes: (orderNotes) => set({ orderNotes }),
}))

// Current view store — controls which view is shown in the SPA shell
type ViewState = {
  currentView: string
  setView: (view: string) => void
}

export const useViewStore = create<ViewState>((set) => ({
  currentView: 'dashboard',
  setView: (currentView) => set({ currentView }),
}))
