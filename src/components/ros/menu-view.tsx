'use client'

import { useEffect, useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Checkbox } from '@/components/ui/checkbox'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { ConfirmDialog } from './confirm-dialog'
import { EmptyState } from './empty-state'
import { formatCurrency, paisaToPkr, pkrToPaisa } from '@/lib/utils'
import { ALL_ALLERGENS, KITCHEN_STATIONS, SPICE_LEVELS } from '@/lib/constants'
import { toast } from 'sonner'
import { Plus, Pencil, Trash2, ChefHat, BarChart3, Lightbulb, TrendingUp, Sliders, CheckSquare, Square } from 'lucide-react'

type Category = { id: string; name: string; emoji: string | null }
type ModifierOption = { id: string; groupId: string; name: string; priceDelta: number; isDefault: boolean }
type ModifierGroup = { id: string; menuItemId: string; name: string; required: boolean; multiple: boolean; sortOrder: number; options: ModifierOption[] }
type Item = {
  id: string
  name: string
  description: string | null
  price: number
  cost: number
  emoji: string | null
  categoryId: string
  category: { id: string; name: string }
  station: string
  isAvailable: boolean
  sortOrder: number
  isVegetarian: boolean
  isVegan: boolean
  spiceLevel: number
  allergens: string | null
  calories: number | null
  protein: number | null
  fat: number | null
  carbs: number | null
  preparationTime: number | null
  barcode: string | null
  modifierGroups?: ModifierGroup[]
}

type InventoryItem = { id: string; name: string; unit: string; costPerUnit: number }
type Recipe = {
  id: string
  menuItemId: string
  menuItemName: string
  menuItemPrice: number
  yield: number
  ingredients: Array<{
    id: string
    itemId: string
    itemName: string
    quantity: number
    unit: string
    costPerUnit: number
    totalCost: number
  }>
  batchCost: number
  batchCostFormatted: string
  costPerPortion: number
  costPerPortionFormatted: string
  totalCost: number
  profit: number
  margin: number
}

export function MenuView() {
  const [categories, setCategories] = useState<Category[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)

  // Item dialog state
  const [itemDialog, setItemDialog] = useState<{ open: boolean; item: Item | null }>({ open: false, item: null })
  const [form, setForm] = useState({
    name: '',
    description: '',
    price: 0,
    cost: 0,
    emoji: '🍽️',
    categoryId: '',
    station: 'General',
    isAvailable: true,
    isVegetarian: false,
    isVegan: false,
    spiceLevel: 0,
    allergens: [] as string[],
    calories: '',
    protein: '',
    fat: '',
    carbs: '',
    preparationTime: '',
    barcode: '',
  })

  // Modifier editor dialog
  const [modDialog, setModDialog] = useState<{ open: boolean; item: Item | null }>({ open: false, item: null })
  const [modGroups, setModGroups] = useState<ModifierGroup[]>([])
  const [modLoading, setModLoading] = useState(false)
  const [newGroupName, setNewGroupName] = useState('')
  const [newGroupRequired, setNewGroupRequired] = useState(false)
  const [newGroupMultiple, setNewGroupMultiple] = useState(false)

  // Category dialog state
  const [catDialog, setCatDialog] = useState(false)
  const [catName, setCatName] = useState('')
  const [catEmoji, setCatEmoji] = useState('🍽️')

  // Recipe state
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([])
  const [recipeDialog, setRecipeDialog] = useState(false)
  const [recipeMenuItemId, setRecipeMenuItemId] = useState('')
  const [recipeYield, setRecipeYield] = useState(1)
  const [recipeLines, setRecipeLines] = useState<Array<{ itemId: string; itemName: string; quantity: number; unit: string; costPerUnit: number }>>([])
  const [lineItemId, setLineItemId] = useState('')
  const [lineQty, setLineQty] = useState(1)

  // Bulk operations
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkDialog, setBulkDialog] = useState<null | 'unavailable' | 'price' | 'category'>(null)
  const [bulkPricePct, setBulkPricePct] = useState(10)
  const [bulkCategoryId, setBulkCategoryId] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Item | null>(null)

  const load = () => {
    setLoading(true)
    Promise.all([
      fetch('/api/menu/categories', { cache: 'no-store' }).then((r) => r.json()),
      fetch('/api/menu/items', { cache: 'no-store' }).then((r) => r.json()),
      fetch('/api/recipes', { cache: 'no-store' }).then((r) => r.json()),
      fetch('/api/inventory/items', { cache: 'no-store' }).then((r) => r.json()),
    ])
      .then(([catData, itemData, recipeData, invData]) => {
        setCategories(catData.categories ?? [])
        setItems(itemData.items ?? [])
        setRecipes(recipeData.recipes ?? [])
        setInventoryItems(invData.items ?? [])
        if (catData.categories?.length > 0) {
          setForm((f) => f.categoryId ? f : { ...f, categoryId: catData.categories[0].id })
        }
        if (invData.items?.length > 0) {
          setLineItemId((cur) => cur || invData.items[0].id)
        }
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }

  // Recipe helpers
  const openRecipeDialog = (recipe: Recipe | null) => {
    if (recipe) {
      setRecipeMenuItemId(recipe.menuItemId)
      setRecipeYield(recipe.yield)
      setRecipeLines(recipe.ingredients.map((ing) => ({
        itemId: ing.itemId,
        itemName: ing.itemName,
        quantity: ing.quantity,
        unit: ing.unit,
        costPerUnit: ing.costPerUnit,
      })))
    } else {
      setRecipeMenuItemId(items[0]?.id ?? '')
      setRecipeYield(1)
      setRecipeLines([])
    }
    setRecipeDialog(true)
  }

  const addRecipeLine = () => {
    const inv = inventoryItems.find((i) => i.id === lineItemId)
    if (!inv) return
    setRecipeLines((prev) => [...prev, {
      itemId: inv.id,
      itemName: inv.name,
      quantity: lineQty,
      unit: inv.unit,
      costPerUnit: inv.costPerUnit,
    }])
    setLineQty(1)
  }

  const removeRecipeLine = (idx: number) => {
    setRecipeLines((prev) => prev.filter((_, i) => i !== idx))
  }

  const saveRecipe = async () => {
    if (!recipeMenuItemId || recipeLines.length === 0) {
      toast.error('Please pick a menu item and add at least one ingredient.')
      return
    }
    try {
      const res = await fetch('/api/recipes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          menuItemId: recipeMenuItemId,
          yield: recipeYield,
          ingredients: recipeLines.map((l) => ({ itemId: l.itemId, quantity: l.quantity, unit: l.unit })),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error ?? 'Failed')
      toast.success('Recipe saved.')
      setRecipeDialog(false)
      setRecipeLines([])
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed')
    }
  }

  const deleteRecipe = async (id: string) => {
    try {
      const res = await fetch(`/api/recipes?id=${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Failed')
      toast.success('Recipe deleted.')
      load()
    } catch {
      toast.error('Failed to delete.')
    }
  }

  const recipeLineTotal = recipeLines.reduce((s, l) => s + l.quantity * l.costPerUnit, 0)
  const recipeMenuItem = items.find((i) => i.id === recipeMenuItemId)

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const openItemDialog = (item: Item | null) => {
    if (item) {
      setForm({
        name: item.name,
        description: item.description ?? '',
        price: paisaToPkr(item.price),
        cost: paisaToPkr(item.cost),
        emoji: item?.emoji ?? "🍽️",
        categoryId: item?.category?.id ?? "",
        station: item?.station ?? "General",
        isAvailable: item?.isAvailable ?? true,
        isVegetarian: item?.isVegetarian ?? false,
        isVegan: item?.isVegan ?? false,
        spiceLevel: item?.spiceLevel ?? 0,
        allergens: item.allergens ? JSON.parse(item.allergens) : [],
        calories: item.calories != null ? String(item.calories) : "",
        protein: item?.protein ?? null != null ? String(item?.protein ?? null) : '',
        fat: item?.fat ?? null != null ? String(item?.fat ?? null) : '',
        carbs: item?.carbs != null ? String(item.carbs) : "",
        preparationTime: item?.preparationTime != null ? String(item.preparationTime) : "",
        barcode: item?.barcode ?? "",
      })
    } else {
      setForm({
        name: '', description: '', price: 0, cost: 0, emoji: '🍽️',
        categoryId: categories[0]?.id ?? '', station: 'General', isAvailable: true,
        isVegetarian: false, isVegan: false, spiceLevel: 0, allergens: [],
        calories: '', protein: '', fat: '', carbs: '', preparationTime: '', barcode: '',
      })
    }
    setItemDialog({ open: true, item })
  }

  const saveItem = async () => {
    if (!form.name.trim() || form.price < 0 || !form.categoryId) {
      toast.error('Please fill in name, price, and category.')
      return
    }
    try {
      const body = {
        name: form.name,
        description: form.description || null,
        price: pkrToPaisa(form.price),
        cost: pkrToPaisa(form.cost),
        emoji: form.emoji,
        categoryId: form.categoryId,
        station: form.station,
        isAvailable: form.isAvailable,
        isVegetarian: form.isVegetarian,
        isVegan: form.isVegan,
        spiceLevel: form.spiceLevel,
        allergens: form.allergens,
        calories: form.calories === '' ? null : Number(form.calories),
        protein: form.protein === '' ? null : Number(form.protein),
        fat: form.fat === '' ? null : Number(form.fat),
        carbs: form.carbs === '' ? null : Number(form.carbs),
        preparationTime: form.preparationTime === '' ? null : Number(form.preparationTime),
        barcode: form.barcode || null,
      }
      const res = await fetch('/api/menu/items', {
        method: itemDialog.item ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(itemDialog.item ? { id: itemDialog.item.id, ...body } : body),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data?.error ?? 'Failed to save')
      }
      toast.success(itemDialog.item ? 'Item updated.' : 'Item added.')
      setItemDialog({ open: false, item: null })
      setSelectedIds(new Set())
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed')
    }
  }

  const toggleAvailability = async (item: Item) => {
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, isAvailable: !i.isAvailable } : i)))
    try {
      const res = await fetch('/api/menu/items', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          name: item.name,
          description: item.description,
          price: item.price,
          cost: item.cost,
          emoji: item?.emoji ?? "🍽️",
          categoryId: item?.category?.id ?? "",
          station: item?.station ?? "General",
          isAvailable: item?.isAvailable ?? true,
          isVegetarian: item?.isVegetarian ?? false,
          isVegan: item?.isVegan ?? false,
          spiceLevel: item?.spiceLevel ?? 0,
          allergens: item?.allergens ?? null,
          calories: item?.calories ?? null,
          protein: item?.protein ?? null,
          fat: item?.fat ?? null,
          carbs: item?.carbs ?? null,
          preparationTime: item?.preparationTime ?? null,
          barcode: item?.barcode ?? null,
        }),
      })
      if (!res.ok) throw new Error('Failed')
    } catch {
      toast.error('Failed to update.')
      load()
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      const res = await fetch(`/api/menu/items?id=${deleteTarget.id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Failed')
      toast.success('Item deleted.')
      setSelectedIds((prev) => { const n = new Set(prev); n.delete(deleteTarget.id); return n })
      setDeleteTarget(null)
      load()
    } catch {
      toast.error('Failed to delete.')
    }
  }

  const saveCategory = async () => {
    if (!catName.trim()) {
      toast.error('Please enter a category name.')
      return
    }
    try {
      const res = await fetch('/api/menu/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: catName, emoji: catEmoji, sortOrder: 0 }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data?.error ?? 'Failed')
      }
      toast.success('Category added.')
      setCatName('')
      setCatEmoji('🍽️')
      setCatDialog(false)
      load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed')
    }
  }

  // === Modifier editor ===
  const openModifierDialog = async (item: Item) => {
    setModDialog({ open: true, item })
    setModLoading(true)
    try {
      const res = await fetch(`/api/menu/items/${item.id}/modifiers`, { cache: 'no-store' })
      const data = await res.json()
      setModGroups(data.groups ?? [])
    } catch {
      setModGroups([])
    } finally {
      setModLoading(false)
    }
    setNewGroupName(''); setNewGroupRequired(false); setNewGroupMultiple(false)
  }

  const reloadModifiers = async (itemId: string) => {
    try {
      const res = await fetch(`/api/menu/items/${itemId}/modifiers`, { cache: 'no-store' })
      const data = await res.json()
      setModGroups(data.groups ?? [])
    } catch {
      /* noop */
    }
  }

  const addModifierGroup = async () => {
    if (!modDialog.item || !newGroupName.trim()) {
      toast.error('Please enter a group name.')
      return
    }
    const res = await fetch(`/api/menu/items/${modDialog.item.id}/modifiers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newGroupName, required: newGroupRequired, multiple: newGroupMultiple, sortOrder: modGroups.length }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    toast.success('Modifier group added.')
    setNewGroupName(''); setNewGroupRequired(false); setNewGroupMultiple(false)
    await reloadModifiers(modDialog.item.id)
  }

  const updateGroup = async (group: ModifierGroup, patch: Partial<ModifierGroup>) => {
    if (!modDialog.item) return
    const res = await fetch(`/api/menu/items/${modDialog.item.id}/modifiers/${group.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    })
    if (!res.ok) { toast.error('Failed to update group.'); return }
    await reloadModifiers(modDialog.item.id)
  }

  const deleteGroup = async (group: ModifierGroup) => {
    if (!modDialog.item) return
    const res = await fetch(`/api/menu/items/${modDialog.item.id}/modifiers/${group.id}`, { method: 'DELETE' })
    if (!res.ok) { toast.error('Failed to delete group.'); return }
    toast.success('Group deleted.')
    await reloadModifiers(modDialog.item.id)
  }

  const addOption = async (group: ModifierGroup, name: string, priceDelta: number, isDefault: boolean) => {
    if (!modDialog.item || !name.trim()) { toast.error('Enter an option name.'); return }
    const res = await fetch(`/api/menu/items/${modDialog.item.id}/modifiers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ groupId: group.id, optionName: name, priceDelta: pkrToPaisa(priceDelta), isDefault }),
    })
    const data = await res.json()
    if (!res.ok) { toast.error(data?.error ?? 'Failed'); return }
    await reloadModifiers(modDialog.item.id)
  }

  const deleteOption = async (group: ModifierGroup, option: ModifierOption) => {
    if (!modDialog.item) return
    // No dedicated endpoint for option delete; reuse group endpoint with option identifier? Use PUT on group item route via POST body
    // Per spec, options live under group; we delete via the group route's DELETE won't work for single option.
    // Workaround: send DELETE to group route with optionId in query (server-side route accepts groupId only) — fall back to toast
    // Use the modifier group route DELETE only deletes group. We'll fetch groups and re-create. Instead, expose dedicated option delete via query string.
    const res = await fetch(`/api/menu/items/${modDialog.item.id}/modifiers/${group.id}?optionId=${option.id}`, { method: 'DELETE' })
    if (!res.ok) { toast.error('Failed to delete option.'); return }
    await reloadModifiers(modDialog.item.id)
  }

  // === Bulk operations ===
  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id); else n.add(id)
      return n
    })
  }

  const selectAll = () => {
    if (selectedIds.size === items.length) setSelectedIds(new Set())
    else setSelectedIds(new Set(items.map((i) => i.id)))
  }

  const runBulk = async () => {
    if (selectedIds.size === 0) { toast.error('Select at least one item.'); return }
    const ids = Array.from(selectedIds)
    try {
      if (bulkDialog === 'unavailable') {
        await Promise.all(ids.map((id) => {
          const item = items.find((i) => i.id === id); if (!item) return
          return fetch('/api/menu/items', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, name: item?.name ?? "", description: item?.description ?? null, price: item?.price ?? 0, cost: item?.cost ?? 0, emoji: item?.emoji ?? "🍽️", categoryId: item?.category?.id ?? "", station: item?.station ?? "General", isAvailable: false, isVegetarian: item?.isVegetarian ?? false, isVegan: item?.isVegan ?? false, spiceLevel: item?.spiceLevel ?? 0, allergens: item?.allergens ?? null, calories: item?.calories ?? null, protein: item?.protein ?? null, fat: item?.fat ?? null, carbs: item?.carbs ?? null, preparationTime: item?.preparationTime ?? null, barcode: item?.barcode ?? null }),
          })
        }))
        toast.success(`${ids.length} item(s) marked unavailable.`)
      } else if (bulkDialog === 'price') {
        const factor = 1 + (bulkPricePct / 100)
        await Promise.all(ids.map((id) => {
          const item = items.find((i) => i.id === id); if (!item) return
          const newPrice = Math.round((item?.price ?? 0) * factor)
          return fetch('/api/menu/items', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, name: item.name, description: item.description, price: newPrice, cost: item?.cost ?? 0, emoji: item?.emoji ?? "🍽️", categoryId: item?.category?.id ?? "", station: item?.station ?? "General", isAvailable: item?.isAvailable ?? true, isVegetarian: item?.isVegetarian ?? false, isVegan: item?.isVegan ?? false, spiceLevel: item?.spiceLevel ?? 0, allergens: item?.allergens ?? null, calories: item?.calories ?? null, protein: item?.protein ?? null, fat: item?.fat ?? null, carbs: item?.carbs ?? null, preparationTime: item?.preparationTime ?? null, barcode: item?.barcode ?? null }),
          })
        }))
        toast.success(`Applied ${bulkPricePct}% price change to ${ids.length} item(s).`)
      } else if (bulkDialog === 'category') {
        if (!bulkCategoryId) { toast.error('Pick a category.'); return }
        await Promise.all(ids.map((id) => {
          const item = items.find((i) => i.id === id); if (!item) return
          return fetch('/api/menu/items', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, name: item?.name ?? "", description: item?.description ?? null, price: item?.price ?? 0, cost: item?.cost ?? 0, emoji: item?.emoji ?? "🍽️", categoryId: bulkCategoryId, station: item?.station ?? "General", isAvailable: item?.isAvailable ?? true, isVegetarian: item?.isVegetarian ?? false, isVegan: item?.isVegan ?? false, spiceLevel: item?.spiceLevel ?? 0, allergens: item?.allergens ?? null, calories: item?.calories ?? null, protein: item?.protein ?? null, fat: item?.fat ?? null, carbs: item?.carbs ?? null, preparationTime: item?.preparationTime ?? null, barcode: item?.barcode ?? null }),
          })
        }))
        toast.success(`Moved ${ids.length} item(s) to new category.`)
      }
      setSelectedIds(new Set())
      setBulkDialog(null)
      load()
    } catch {
      toast.error('Bulk operation failed.')
    }
  }

  if (loading) {
    return (
      <div className="p-6 animate-pulse">
        <div className="h-8 bg-slate-200 rounded w-1/4 mb-4"></div>
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-16 bg-slate-200 rounded-lg"></div>
          ))}
        </div>
      </div>
    )
  }

  const spiceEmoji = (level: number) => SPICE_LEVELS.find((s) => s.value === level)?.emoji ?? '⚪'

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Menu</h1>
        <p className="text-slate-600 mt-1">Add, edit, and manage your menu items with full dietary, allergen, and modifier support</p>
      </div>

      <Tabs defaultValue="items">
        <TabsList>
          <TabsTrigger value="items">Menu Items ({items.length})</TabsTrigger>
          <TabsTrigger value="categories">Categories ({categories.length})</TabsTrigger>
          <TabsTrigger value="recipes">Recipes & Costing ({recipes.length})</TabsTrigger>
          <TabsTrigger value="analysis">📊 Menu Analysis</TabsTrigger>
        </TabsList>

        <TabsContent value="items" className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Button variant="outline" size="sm" onClick={selectAll} className="h-9">
                {selectedIds.size === items.length && items.length > 0 ? <Square className="w-4 h-4 mr-1" /> : <CheckSquare className="w-4 h-4 mr-1" />}
                {selectedIds.size === items.length && items.length > 0 ? 'Clear' : 'Select All'}
              </Button>
              {selectedIds.size > 0 && (
                <>
                  <Badge variant="outline" className="bg-orange-50 border-orange-300 text-orange-800">{selectedIds.size} selected</Badge>
                  <Button size="sm" variant="outline" className="h-9" onClick={() => setBulkDialog('unavailable')}>Mark Unavailable</Button>
                  <Button size="sm" variant="outline" className="h-9" onClick={() => setBulkDialog('price')}>Apply % Price</Button>
                  <Button size="sm" variant="outline" className="h-9" onClick={() => setBulkDialog('category')}>Move to Category</Button>
                </>
              )}
            </div>
            <Button onClick={() => openItemDialog(null)} className="bg-orange-600 hover:bg-orange-700 text-white h-11">
              <Plus className="w-4 h-4 mr-1" /> Add Item
            </Button>
          </div>

          {items.length === 0 ? (
            <EmptyState emoji="🍽️" title="No menu items yet" body="Add your first dish to start taking orders." actionLabel="Add Item" onAction={() => openItemDialog(null)} />
          ) : (
            <div className="space-y-2">
              {items.map((item) => {
                const margin = item.price > 0 ? Math.round(((item.price - item.cost) / item.price) * 100) : 0
                const allergenList = item.allergens ? JSON.parse(item.allergens) : []
                const selected = selectedIds.has(item.id)
                return (
                  <Card key={item.id} className={selected ? 'border-orange-400 bg-orange-50' : ''}>
                    <CardContent className="p-3 flex items-center gap-3 flex-wrap">
                      <Checkbox checked={selected} onCheckedChange={() => toggleSelect(item.id)} aria-label={`Select ${item.name}`} />
                      <div className="text-2xl">{item?.emoji ?? "🍽️"}</div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-slate-900 truncate">{item.name}</span>
                          {(item?.isVegetarian ?? false) && <Badge variant="outline" className="bg-green-50 border-green-300 text-green-800 text-xs">🌱 Veg</Badge>}
                          {(item?.isVegan ?? false) && <Badge variant="outline" className="bg-emerald-50 border-emerald-300 text-emerald-800 text-xs">🌿 Vegan</Badge>}
                          {(item?.spiceLevel ?? 0) > 0 && <Badge variant="outline" className="bg-amber-50 border-amber-300 text-amber-800 text-xs">{spiceEmoji(item?.spiceLevel ?? 0)} Spice {item?.spiceLevel ?? 0}</Badge>}
                          {allergenList.length > 0 && (
                            <span className="text-xs text-slate-500" title={`Contains: ${allergenList.join(', ')}`}>
                              {allergenList.slice(0, 4).map((a: string) => ALL_ALLERGENS.find((al) => al.id === a)?.label.split(' ')[0] ?? a).join(' ')}
                              {allergenList.length > 4 && ` +${allergenList.length - 4}`}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5 flex-wrap">
                          <span>{item.category.name}</span>
                          {(item?.station ?? "General") && (item?.station ?? "General") !== "General" && <Badge variant="outline" className="text-[10px] h-4 px-1">{item?.station ?? "General"}</Badge>}
                          {(item?.preparationTime != null) && <span>· ⏱️ {item?.preparationTime ?? null}m</span>}
                          {(item?.calories != null) && <span>· 🔥 {item?.calories ?? null} kcal</span>}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-slate-900">{formatCurrency(item.price)}</div>
                        <div className="text-xs text-slate-500">
                          cost {formatCurrency(item.cost)} · {margin >= 60 ? <span className="text-green-700">{margin}%</span> : margin >= 30 ? <span className="text-amber-700">{margin}%</span> : <span className="text-red-700">{margin}%</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Label className="text-xs text-slate-500 hidden sm:block">Available</Label>
                        <Switch checked={item?.isAvailable ?? true} onCheckedChange={() => toggleAvailability(item)} />
                      </div>
                      <Button size="sm" variant="outline" onClick={() => openModifierDialog(item)} title="Manage Modifiers">
                        <Sliders className="w-4 h-4 mr-1" /> Modifiers
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => openItemDialog(item)} title="Edit">
                        <Pencil className="w-4 h-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(item)} className="text-red-600 hover:text-red-700" title="Delete">
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="categories" className="space-y-3">
          <div className="flex justify-end">
            <Dialog open={catDialog} onOpenChange={setCatDialog}>
              <DialogTrigger asChild>
                <Button className="bg-orange-600 hover:bg-orange-700 text-white h-11">
                  <Plus className="w-4 h-4 mr-1" /> Add Category
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add a new category</DialogTitle>
                </DialogHeader>
                <div className="space-y-3">
                  <div>
                    <Label htmlFor="cname">Category name</Label>
                    <Input id="cname" value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="e.g., Beverages" className="h-11" />
                  </div>
                  <div>
                    <Label htmlFor="cemoji">Emoji</Label>
                    <Input id="cemoji" value={catEmoji} onChange={(e) => setCatEmoji(e.target.value)} placeholder="🍽️" className="h-11" />
                  </div>
                  <Button onClick={saveCategory} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">Add Category</Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          {categories.length === 0 ? (
            <EmptyState emoji="🏷️" title="No categories yet" body="Add a category to group your menu items." actionLabel="Add Category" onAction={() => setCatDialog(true)} />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {categories.map((c) => (
                <Card key={c.id}>
                  <CardContent className="p-4 text-center">
                    <div className="text-3xl mb-1">{c.emoji ?? '🍽️'}</div>
                    <div className="font-semibold text-slate-900">{c.name}</div>
                    <Badge variant="outline" className="mt-2 text-xs">
                      {items.filter((i) => i.category.id === c.id).length} items
                    </Badge>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="recipes" className="space-y-3">
          <div className="flex justify-end">
            <Button onClick={() => openRecipeDialog(null)} className="bg-orange-600 hover:bg-orange-700 text-white h-11">
              <ChefHat className="w-4 h-4 mr-1" /> Add Recipe
            </Button>
          </div>

          {recipes.length === 0 ? (
            <EmptyState emoji="👨‍🍳" title="No recipes yet" body="Add ingredient costs to see profit margins per dish." actionLabel="Add Recipe" onAction={() => openRecipeDialog(null)} />
          ) : (
            <div className="space-y-3">
              {recipes.map((r) => (
                <Card key={r.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <div className="font-semibold text-slate-900 text-lg">{r.menuItemName}</div>
                        <div className="text-xs text-slate-500">Sells for {formatCurrency(r.menuItemPrice)} · Yield: {r.yield} portions/batch</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="text-right">
                          <div className="text-xs text-slate-500">Cost/portion · Profit · Margin</div>
                          <div className="text-sm font-bold">
                            <span className="text-red-700">{formatCurrency(r.costPerPortion)}</span>
                            <span className="text-slate-400 mx-1">·</span>
                            <span className="text-green-700">{formatCurrency(r.profit)}</span>
                            <span className="text-slate-400 mx-1">·</span>
                            <span className={r.margin >= 60 ? 'text-green-700' : r.margin >= 30 ? 'text-amber-700' : 'text-red-700'}>{r.margin}%</span>
                          </div>
                        </div>
                        <Button size="sm" variant="ghost" onClick={() => openRecipeDialog(r)}><Pencil className="w-4 h-4" /></Button>
                        <Button size="sm" variant="ghost" onClick={() => deleteRecipe(r.id)} className="text-red-600 hover:text-red-700"><Trash2 className="w-4 h-4" /></Button>
                      </div>
                    </div>
                    <div className="border-t border-slate-100 pt-2">
                      <div className="text-xs text-slate-500 mb-1">
                        Ingredients ({r.ingredients.length}) · Batch Cost: {r.batchCostFormatted} → {r.costPerPortionFormatted}/portion
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                        {r.ingredients.map((ing) => (
                          <div key={ing.id} className="flex justify-between text-sm p-1.5 bg-slate-50 rounded">
                            <span>{ing.quantity} {ing.unit} {ing.itemName}</span>
                            <span className="text-slate-600">{formatCurrency(ing.totalCost)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="analysis" className="space-y-4">
          <MenuAnalysisTab />
        </TabsContent>
      </Tabs>

      {/* Recipe dialog */}
      <Dialog open={recipeDialog} onOpenChange={setRecipeDialog}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add / Edit Recipe</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Menu Item</Label>
              <Select value={recipeMenuItemId} onValueChange={setRecipeMenuItemId}>
                <SelectTrigger className="h-11"><SelectValue placeholder="Pick a menu item" /></SelectTrigger>
                <SelectContent>
                  {items.map((i) => (
                    <SelectItem key={i.id} value={i.id}>{i.name} — {formatCurrency(i.price)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Yield (portions)</Label>
              <Input type="number" min={1} value={recipeYield} onChange={(e) => setRecipeYield(Number(e.target.value))} className="h-11" />
            </div>

            <div className="border-t pt-3">
              <div className="text-sm font-semibold text-slate-900 mb-2">Ingredients</div>
              <div className="grid grid-cols-3 gap-2 mb-2">
                <div className="col-span-2">
                  <Select value={lineItemId} onValueChange={setLineItemId}>
                    <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {inventoryItems.map((i) => (
                        <SelectItem key={i.id} value={i.id}>{i.name} ({i.unit}) — {formatCurrency(i.costPerUnit)}/{i.unit}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex gap-1">
                  <Input type="number" min={0.01} step={0.01} value={lineQty} onChange={(e) => setLineQty(Number(e.target.value))} className="h-11" />
                  <Button type="button" onClick={addRecipeLine} size="icon" className="h-11 bg-orange-600 hover:bg-orange-700 text-white"><Plus className="w-4 h-4" /></Button>
                </div>
              </div>

              {recipeLines.length > 0 && (
                <div className="space-y-1 max-h-48 overflow-y-auto border rounded p-2">
                  {recipeLines.map((l, idx) => (
                    <div key={idx} className="flex items-center justify-between text-sm p-1.5 bg-slate-50 rounded">
                      <span>{l.quantity} {l.unit} {l.itemName}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-600">{formatCurrency(l.quantity * l.costPerUnit)}</span>
                        <button onClick={() => removeRecipeLine(idx)} className="text-red-600 hover:text-red-700"><Trash2 className="w-3 h-3" /></button>
                      </div>
                    </div>
                  ))}
                  <div className="border-t pt-1 flex justify-between font-bold">
                    <span>Total Cost</span>
                    <span className="text-red-700">{formatCurrency(recipeLineTotal)}</span>
                  </div>
                </div>
              )}

              {recipeMenuItem && (
                <div className="mt-2 p-2 bg-orange-50 rounded text-sm space-y-1">
                  <div className="flex justify-between"><span>Selling Price (per portion)</span><span className="font-semibold">{formatCurrency(recipeMenuItem.price)}</span></div>
                  <div className="flex justify-between"><span>Batch Cost (all ingredients)</span><span className="text-slate-700">{formatCurrency(recipeLineTotal)}</span></div>
                  <div className="flex justify-between"><span>Yield (portions per batch)</span><span className="font-semibold">{recipeYield}</span></div>
                  <div className="flex justify-between border-t border-orange-200 pt-1"><span>Cost per Portion</span><span className="text-red-700 font-semibold">{formatCurrency(recipeYield > 0 ? recipeLineTotal / recipeYield : recipeLineTotal)}</span></div>
                  <div className="flex justify-between"><span>Profit per Portion</span><span className="text-green-700 font-semibold">{formatCurrency(recipeMenuItem.price - (recipeYield > 0 ? recipeLineTotal / recipeYield : recipeLineTotal))}</span></div>
                  <div className="flex justify-between"><span>Margin</span><span className="font-semibold">{recipeMenuItem.price > 0 ? Math.round(((recipeMenuItem.price - (recipeYield > 0 ? recipeLineTotal / recipeYield : recipeLineTotal)) / recipeMenuItem.price) * 100) : 0}%</span></div>
                </div>
              )}
            </div>

            <Button onClick={saveRecipe} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">Save Recipe</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Item dialog */}
      <Dialog open={itemDialog.open} onOpenChange={(open) => setItemDialog({ open, item: null })}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{itemDialog.item ? 'Edit Item' : 'Add New Item'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="iname">Item name</Label>
              <Input id="iname" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g., Chicken Tikka" className="h-11" />
            </div>
            <div>
              <Label htmlFor="idesc">Description</Label>
              <Textarea id="idesc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="A short, enticing description..." rows={2} />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <Label htmlFor="iprice">Price (₨)</Label>
                <Input id="iprice" type="number" min={0} value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} className="h-11" />
              </div>
              <div>
                <Label htmlFor="icost">Cost (₨)</Label>
                <Input id="icost" type="number" min={0} value={form.cost} onChange={(e) => setForm({ ...form, cost: Number(e.target.value) })} className="h-11" />
              </div>
              <div>
                <Label htmlFor="iemoji">Emoji</Label>
                <Input id="iemoji" value={form.emoji} onChange={(e) => setForm({ ...form, emoji: e.target.value })} className="h-11" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>Category</Label>
                <Select value={form.categoryId} onValueChange={(v) => setForm({ ...form, categoryId: v })}>
                  <SelectTrigger className="h-11"><SelectValue placeholder="Pick a category" /></SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.emoji} {c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Kitchen Station</Label>
                <Select value={form.station} onValueChange={(v) => setForm({ ...form, station: v })}>
                  <SelectTrigger className="h-11"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {KITCHEN_STATIONS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Dietary */}
            <div className="border-t pt-3 space-y-2">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wide">Dietary</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <Switch checked={form.isVegetarian} onCheckedChange={(v) => setForm({ ...form, isVegetarian: v })} />
                  <span className="text-sm">🌱 Veg</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <Switch checked={form.isVegan} onCheckedChange={(v) => setForm({ ...form, isVegan: v })} />
                  <span className="text-sm">🌿 Vegan</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <Switch checked={form.isAvailable} onCheckedChange={(v) => setForm({ ...form, isAvailable: v })} />
                  <span className="text-sm">Available</span>
                </label>
                <div>
                  <Label className="text-xs">Spice Level</Label>
                  <Select value={String(form.spiceLevel)} onValueChange={(v) => setForm({ ...form, spiceLevel: Number(v) })}>
                    <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {SPICE_LEVELS.map((s) => <SelectItem key={s.value} value={String(s.value)}>{s.emoji} {s.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* Allergens */}
            <div className="border-t pt-3 space-y-2">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wide">Allergens</div>
              <div className="flex flex-wrap gap-2">
                {ALL_ALLERGENS.map((a) => {
                  const checked = form.allergens.includes(a.id)
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, allergens: checked ? f.allergens.filter((x) => x !== a.id) : [...f.allergens, a.id] }))}
                      className={`px-2 py-1 rounded-full text-xs border transition ${checked ? 'bg-red-100 border-red-300 text-red-800' : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-400'}`}
                    >
                      {a.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Nutrition & prep */}
            <div className="border-t pt-3 space-y-2">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wide">Nutrition & Prep</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div><Label>Calories (kcal)</Label><Input type="number" min={0} value={form.calories} onChange={(e) => setForm({ ...form, calories: e.target.value })} className="h-11" /></div>
                <div><Label>Protein (g)</Label><Input type="number" min={0} step={0.1} value={form.protein} onChange={(e) => setForm({ ...form, protein: e.target.value })} className="h-11" /></div>
                <div><Label>Fat (g)</Label><Input type="number" min={0} step={0.1} value={form.fat} onChange={(e) => setForm({ ...form, fat: e.target.value })} className="h-11" /></div>
                <div><Label>Carbs (g)</Label><Input type="number" min={0} step={0.1} value={form.carbs} onChange={(e) => setForm({ ...form, carbs: e.target.value })} className="h-11" /></div>
                <div><Label>Prep time (min)</Label><Input type="number" min={0} value={form.preparationTime} onChange={(e) => setForm({ ...form, preparationTime: e.target.value })} className="h-11" /></div>
                <div><Label>Barcode</Label><Input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} className="h-11" placeholder="optional" /></div>
              </div>
            </div>

            <Button onClick={saveItem} className="w-full h-11 bg-orange-600 hover:bg-orange-700 text-white">
              {itemDialog.item ? 'Save Changes' : 'Add Item'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modifier editor */}
      <Dialog open={modDialog.open} onOpenChange={(open) => !open && setModDialog({ open: false, item: null })}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Manage Modifiers — {modDialog.item?.name}</DialogTitle>
          </DialogHeader>
          {modLoading ? (
            <div className="animate-pulse h-32 bg-slate-200 rounded" />
          ) : (
            <div className="space-y-4">
              {/* Add new group */}
              <div className="border border-slate-200 rounded p-3 space-y-2 bg-slate-50">
                <div className="text-sm font-semibold text-slate-900">Add new modifier group</div>
                <Input value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} placeholder="e.g., Size, Extras, Spice Level" className="h-11" />
                <div className="flex items-center gap-4 flex-wrap">
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <Switch checked={newGroupRequired} onCheckedChange={setNewGroupRequired} /> Required
                  </label>
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <Switch checked={newGroupMultiple} onCheckedChange={setNewGroupMultiple} /> Allow multiple
                  </label>
                  <Button size="sm" onClick={addModifierGroup} className="bg-orange-600 hover:bg-orange-700 text-white ml-auto"><Plus className="w-4 h-4 mr-1" /> Add Group</Button>
                </div>
              </div>

              {/* Existing groups */}
              {modGroups.length === 0 ? (
                <EmptyState emoji="🎚️" title="No modifier groups yet" body="Add groups like Size, Extras, or Toppings to let customers customize this item." />
              ) : (
                <div className="space-y-3">
                  {modGroups.map((g) => (
                    <ModifierGroupEditor
                      key={g.id}
                      group={g}
                      onUpdate={(patch) => updateGroup(g, patch)}
                      onDelete={() => deleteGroup(g)}
                      onAddOption={(name, price, isDefault) => addOption(g, name, price, isDefault)}
                      onDeleteOption={(opt) => deleteOption(g, opt)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Bulk dialog */}
      <Dialog open={bulkDialog !== null} onOpenChange={(open) => !open && setBulkDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {bulkDialog === 'unavailable' && 'Mark Unavailable'}
              {bulkDialog === 'price' && 'Apply Price Change'}
              {bulkDialog === 'category' && 'Move to Category'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="text-sm text-slate-600">Applies to {selectedIds.size} selected item(s).</div>
            {bulkDialog === 'price' && (
              <div>
                <Label>Price change (%)</Label>
                <div className="flex items-center gap-2">
                  <Input type="number" value={bulkPricePct} onChange={(e) => setBulkPricePct(Number(e.target.value))} className="h-11" />
                  <Button size="sm" variant="outline" onClick={() => setBulkPricePct(5)} className="h-9">+5%</Button>
                  <Button size="sm" variant="outline" onClick={() => setBulkPricePct(10)} className="h-9">+10%</Button>
                  <Button size="sm" variant="outline" onClick={() => setBulkPricePct(-5)} className="h-9">-5%</Button>
                </div>
                <div className="text-xs text-slate-500 mt-1">Use negative for a discount.</div>
              </div>
            )}
            {bulkDialog === 'category' && (
              <div>
                <Label>Move to category</Label>
                <Select value={bulkCategoryId} onValueChange={setBulkCategoryId}>
                  <SelectTrigger className="h-11"><SelectValue placeholder="Pick a category" /></SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.emoji} {c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1 h-11" onClick={() => setBulkDialog(null)}>Cancel</Button>
              <Button className="flex-1 h-11 bg-orange-600 hover:bg-orange-700 text-white" onClick={runBulk}>Apply</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.name ?? ''}"?`}
        description="This will soft-delete the item. Past orders keep their references. This cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={confirmDelete}
      />
    </div>
  )
}

// ============ MODIFIER GROUP EDITOR ============
function ModifierGroupEditor({
  group, onUpdate, onDelete, onAddOption, onDeleteOption,
}: {
  group: ModifierGroup
  onUpdate: (patch: Partial<ModifierGroup>) => void
  onDelete: () => void
  onAddOption: (name: string, priceDelta: number, isDefault: boolean) => void
  onDeleteOption: (opt: ModifierOption) => void
}) {
  const [optName, setOptName] = useState('')
  const [optPrice, setOptPrice] = useState(0)
  const [optDefault, setOptDefault] = useState(false)

  return (
    <Card>
      <CardContent className="p-3 space-y-2">
        <div className="flex items-center gap-2">
          <Input value={group.name} onChange={(e) => onUpdate({ name: e.target.value })} className="h-9 font-semibold" />
          <label className="flex items-center gap-1 text-xs cursor-pointer whitespace-nowrap">
            <Switch checked={group.required} onCheckedChange={(v) => onUpdate({ required: v })} /> Required
          </label>
          <label className="flex items-center gap-1 text-xs cursor-pointer whitespace-nowrap">
            <Switch checked={group.multiple} onCheckedChange={(v) => onUpdate({ multiple: v })} /> Multiple
          </label>
          <Button size="sm" variant="ghost" onClick={onDelete} className="text-red-600 hover:text-red-700"><Trash2 className="w-4 h-4" /></Button>
        </div>

        {group.options.length > 0 && (
          <div className="space-y-1">
            {group.options.map((opt) => (
              <div key={opt.id} className="flex items-center justify-between text-sm p-1.5 bg-slate-50 rounded">
                <span className="flex items-center gap-2">
                  {opt.isDefault && <Badge variant="outline" className="text-[10px] h-4 px-1 bg-orange-50 border-orange-300 text-orange-800">Default</Badge>}
                  {opt.name}
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-slate-600">{opt.priceDelta !== 0 ? `+${formatCurrency(opt.priceDelta)}` : '—'}</span>
                  <button onClick={() => onDeleteOption(opt)} className="text-red-600 hover:text-red-700"><Trash2 className="w-3 h-3" /></button>
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-12 gap-1 items-center pt-1 border-t border-slate-100">
          <Input value={optName} onChange={(e) => setOptName(e.target.value)} placeholder="Option name" className="col-span-5 h-9" />
          <Input type="number" value={optPrice} onChange={(e) => setOptPrice(Number(e.target.value))} placeholder="₨" className="col-span-3 h-9" />
          <label className="col-span-2 flex items-center gap-1 text-xs cursor-pointer justify-center">
            <Switch checked={optDefault} onCheckedChange={setOptDefault} /> Default
          </label>
          <Button size="sm" className="col-span-2 h-9 bg-orange-600 hover:bg-orange-700 text-white" onClick={() => { onAddOption(optName, optPrice, optDefault); setOptName(''); setOptPrice(0); setOptDefault(false) }}>
            <Plus className="w-3 h-3" />
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

// ============ MENU ANALYSIS TAB ============
type AnalysisData = {
  summary: {
    totalItems: number
    totalCategories: number
    itemsWithRecipes: number
    itemsSold: number
    totalRevenue: number
    avgMargin: number
    topItem: string
    mostProfitable: string
    leastProfitable: string
  }
  bcgMatrix: {
    avgSales: number
    avgMargin: number
    stars: Array<{ id: string; name: string; price: number; cost: number; profit: number; margin: number; salesCount: number; revenue: number; category: string }>
    workhorses: Array<{ id: string; name: string; price: number; cost: number; profit: number; margin: number; salesCount: number; revenue: number; category: string }>
    puzzles: Array<{ id: string; name: string; price: number; cost: number; profit: number; margin: number; salesCount: number; revenue: number; category: string }>
    dogs: Array<{ id: string; name: string; price: number; cost: number; profit: number; margin: number; salesCount: number; revenue: number; category: string }>
    noRecipe: Array<{ id: string; name: string; price: number; cost: number; profit: number; margin: number; salesCount: number; revenue: number; category: string }>
    recommendations: string[]
  }
  pricingPsychology: {
    maxPrice: number
    minPrice: number
    avgPrice: number
    priceRange: string
    anchorItems: Array<{ name: string; price: number }>
    charmPriced: Array<{ name: string; price: number }>
    roundPriced: Array<{ name: string; price: number }>
    clusters: Array<{ range: string; count: number }>
    bigJumps: Array<{ from: string; to: string; fromPrice: number; toPrice: number; jump: number }>
    recommendations: string[]
  }
  menuStructure: {
    totalItems: number
    totalCategories: number
    avgItemsPerCategory: number
    categoryBalance: Array<{ name: string; emoji: string | null; itemCount: number; availableCount: number; percentage: number }>
    overloadedCategories: Array<{ name: string; itemCount: number }>
    itemsWithDescription: number
    itemsWithoutDescription: number
    avgDescLength: number
    recommendations: string[]
  }
  kitchenEfficiency: {
    recipesCount: number
    itemsWithoutRecipes: Array<{ name: string; category: string }>
    crossUtilization: Array<{ name: string; unit: string; usedInCount: number; dishes: string[] }>
    highCrossUseIngredients: Array<{ name: string; count: number }>
    recommendations: string[]
  }
  dietaryTrends: {
    totalItems: number
    vegCount: number
    nonVegCount: number
    vegPercentage: number
    veganCount?: number
    spicyCount: number
    topAllergens?: Array<{ id: string; count: number }>
    vegItems: Array<{ name: string; price: number }>
    nonVegItems: Array<{ name: string; price: number }>
    recommendations: string[]
  }
}

function MenuAnalysisTab() {
  const [data, setData] = useState<AnalysisData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/menu/analysis', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { setData(d); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-8 bg-slate-200 rounded w-1/3"></div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-40 bg-slate-200 rounded-lg"></div>)}
        </div>
      </div>
    )
  }

  if (!data) {
    return <EmptyState emoji="📊" title="Could not load analysis" body="Try again later." />
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <BarChart3 className="w-6 h-6 text-orange-600" />
        <div>
          <h2 className="text-xl font-bold text-slate-900">Menu Analysis</h2>
          <p className="text-sm text-slate-600">See how your menu is doing — what to keep, cut, or promote</p>
        </div>
      </div>

      {/* Quick summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border-l-4 border-l-orange-500">
          <CardContent className="p-3">
            <div className="text-xs text-slate-600">Total Items</div>
            <div className="text-xl font-bold text-slate-900">{data.summary.totalItems}</div>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-green-500">
          <CardContent className="p-3">
            <div className="text-xs text-slate-600">Items Sold</div>
            <div className="text-xl font-bold text-slate-900">{data.summary.itemsSold}</div>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-amber-500">
          <CardContent className="p-3">
            <div className="text-xs text-slate-600">Top Seller</div>
            <div className="text-sm font-bold text-slate-900 truncate">{data.summary.topItem}</div>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-emerald-500">
          <CardContent className="p-3">
            <div className="text-xs text-slate-600">Avg Profit Margin</div>
            <div className="text-xl font-bold text-slate-900">{data.summary.avgMargin}%</div>
          </CardContent>
        </Card>
      </div>

      <Accordion type="single" collapsible defaultValue="profit" className="space-y-2">

        {/* 1. PROFIT & PERFORMANCE */}
        <AccordionItem value="profit" className="border rounded-lg px-4">
          <AccordionTrigger className="text-base font-bold text-slate-900 hover:no-underline">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-green-600" />
              <span>1. Profit & Performance</span>
            </div>
          </AccordionTrigger>
          <AccordionContent className="space-y-3">
            <p className="text-sm text-slate-600">Every dish falls into one of 4 groups based on how much it sells and how much profit it makes.</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Card className="border-green-300 bg-green-50">
                <CardContent className="p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-2xl">🏆</span>
                    <div>
                      <div className="font-bold text-green-900">Winners</div>
                      <div className="text-xs text-green-700">Sell well + good profit</div>
                    </div>
                  </div>
                  {data.bcgMatrix.stars.length === 0 ? (
                    <p className="text-xs text-slate-500">None yet — aim for items that sell well AND make good profit.</p>
                  ) : (
                    data.bcgMatrix.stars.map((i) => (
                      <div key={i.id} className="text-sm flex justify-between py-1 border-b border-green-200 last:border-0">
                        <span>{i.name}</span>
                        <span className="font-semibold">{i.salesCount} sold · {i.margin}%</span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card className="border-blue-300 bg-blue-50">
                <CardContent className="p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-2xl">🐎</span>
                    <div>
                      <div className="font-bold text-blue-900">Workhorses</div>
                      <div className="text-xs text-blue-700">Sell well + low profit</div>
                    </div>
                  </div>
                  {data.bcgMatrix.workhorses.length === 0 ? (
                    <p className="text-xs text-slate-500">None right now.</p>
                  ) : (
                    data.bcgMatrix.workhorses.map((i) => (
                      <div key={i.id} className="text-sm flex justify-between py-1 border-b border-blue-200 last:border-0">
                        <span>{i.name}</span>
                        <span className="font-semibold">{i.salesCount} sold · {i.margin}%</span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card className="border-amber-300 bg-amber-50">
                <CardContent className="p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-2xl">🤔</span>
                    <div>
                      <div className="font-bold text-amber-900">Puzzles</div>
                      <div className="text-xs text-amber-700">Good profit + not selling</div>
                    </div>
                  </div>
                  {data.bcgMatrix.puzzles.length === 0 ? (
                    <p className="text-xs text-slate-500">None right now.</p>
                  ) : (
                    data.bcgMatrix.puzzles.map((i) => (
                      <div key={i.id} className="text-sm flex justify-between py-1 border-b border-amber-200 last:border-0">
                        <span>{i.name}</span>
                        <span className="font-semibold">{i.salesCount} sold · {i.margin}%</span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card className="border-red-300 bg-red-50">
                <CardContent className="p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-2xl">🐶</span>
                    <div>
                      <div className="font-bold text-red-900">Slow Movers</div>
                      <div className="text-xs text-red-700">Not selling + low profit</div>
                    </div>
                  </div>
                  {data.bcgMatrix.dogs.length === 0 ? (
                    <p className="text-xs text-slate-500">None right now.</p>
                  ) : (
                    data.bcgMatrix.dogs.map((i) => (
                      <div key={i.id} className="text-sm flex justify-between py-1 border-b border-red-200 last:border-0">
                        <span>{i.name}</span>
                        <span className="font-semibold">{i.salesCount} sold · {i.margin}%</span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>

            {data.bcgMatrix.noRecipe.length > 0 && (
              <div className="p-2 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600">
                <strong>⚠️ {data.bcgMatrix.noRecipe.length} items have no recipe</strong> — their profit can't be calculated. Add recipes in the "Recipes & Costing" tab to see full analysis.
              </div>
            )}

            <RecommendationsBox recommendations={data.bcgMatrix.recommendations} />
          </AccordionContent>
        </AccordionItem>

        {/* 2. PRICING PSYCHOLOGY */}
        <AccordionItem value="pricing" className="border rounded-lg px-4">
          <AccordionTrigger className="text-base font-bold text-slate-900 hover:no-underline">
            <div className="flex items-center gap-2">
              <span className="text-xl">💰</span>
              <span>2. Pricing Psychology</span>
            </div>
          </AccordionTrigger>
          <AccordionContent className="space-y-3">
            <p className="text-sm text-slate-600">How customers see your prices — and what makes them buy.</p>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <div className="p-2 bg-slate-50 rounded text-center">
                <div className="text-xs text-slate-500">Cheapest</div>
                <div className="font-bold text-slate-900">{formatCurrency(data.pricingPsychology.minPrice)}</div>
              </div>
              <div className="p-2 bg-slate-50 rounded text-center">
                <div className="text-xs text-slate-500">Average</div>
                <div className="font-bold text-slate-900">{formatCurrency(data.pricingPsychology.avgPrice)}</div>
              </div>
              <div className="p-2 bg-slate-50 rounded text-center">
                <div className="text-xs text-slate-500">Most Expensive</div>
                <div className="font-bold text-slate-900">{formatCurrency(data.pricingPsychology.maxPrice)}</div>
              </div>
              <div className="p-2 bg-slate-50 rounded text-center">
                <div className="text-xs text-slate-500">Price Range</div>
                <div className="font-bold text-slate-900 text-xs">{data.pricingPsychology.priceRange}</div>
              </div>
            </div>

            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Price Groups (where items cluster)</CardTitle></CardHeader>
              <CardContent className="space-y-1">
                {data.pricingPsychology.clusters.map((c, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <div className="text-xs text-slate-600 w-40">{c.range}</div>
                    <div className="flex-1 bg-slate-100 rounded h-5 overflow-hidden">
                      <div className="bg-orange-500 h-full flex items-center justify-end pr-2 text-xs text-white" style={{ width: `${Math.max(10, (c.count / data.summary.totalItems) * 100)}%` }}>
                        {c.count}
                      </div>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Card>
                <CardContent className="p-3">
                  <div className="text-sm font-semibold text-slate-900 mb-1">✨ Charm Priced ({data.pricingPsychology.charmPriced.length})</div>
                  <div className="text-xs text-slate-500 mb-2">Prices ending in 9 (e.g., ₨99, ₨499) feel much cheaper to customers</div>
                  {data.pricingPsychology.charmPriced.length === 0 ? (
                    <p className="text-xs text-slate-500">No items use charm pricing yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {data.pricingPsychology.charmPriced.map((i, idx) => (
                        <Badge key={idx} variant="outline" className="text-xs">{i.name} ({formatCurrency(i.price)})</Badge>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3">
                  <div className="text-sm font-semibold text-slate-900 mb-1">⚓ Anchor Items ({data.pricingPsychology.anchorItems.length})</div>
                  <div className="text-xs text-slate-500 mb-2">Highest priced items make others look like good value</div>
                  {data.pricingPsychology.anchorItems.map((i, idx) => (
                    <Badge key={idx} variant="outline" className="text-xs mr-1">{i.name} ({formatCurrency(i.price)})</Badge>
                  ))}
                </CardContent>
              </Card>
            </div>

            {data.pricingPsychology.bigJumps.length > 0 && (
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm">⚠️ Big Price Jumps ({data.pricingPsychology.bigJumps.length})</CardTitle></CardHeader>
                <CardContent className="space-y-1">
                  <p className="text-xs text-slate-500 mb-2">Large gaps between items can make customers hesitate. Try to fill gaps with mid-range options.</p>
                  {data.pricingPsychology.bigJumps.map((j, i) => (
                    <div key={i} className="text-xs flex justify-between p-1.5 bg-amber-50 rounded">
                      <span>{j.from} ({formatCurrency(j.fromPrice)}) → {j.to} ({formatCurrency(j.toPrice)})</span>
                      <span className="font-bold text-amber-700">+{j.jump}%</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            <RecommendationsBox recommendations={data.pricingPsychology.recommendations} />
          </AccordionContent>
        </AccordionItem>

        {/* 3. MENU STRUCTURE */}
        <AccordionItem value="structure" className="border rounded-lg px-4">
          <AccordionTrigger className="text-base font-bold text-slate-900 hover:no-underline">
            <div className="flex items-center gap-2">
              <span className="text-xl">📋</span>
              <span>3. Menu Structure & Design</span>
            </div>
          </AccordionTrigger>
          <AccordionContent className="space-y-3">
            <p className="text-sm text-slate-600">How your menu is organized — too many choices can overwhelm customers.</p>

            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Category Balance</CardTitle></CardHeader>
              <CardContent className="space-y-1">
                {data.menuStructure.categoryBalance.map((c, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="text-base">{c.emoji ?? '🍽️'}</span>
                    <div className="text-sm w-32">{c.name}</div>
                    <div className="flex-1 bg-slate-100 rounded h-5 overflow-hidden">
                      <div className={`h-full flex items-center justify-end pr-2 text-xs text-white ${c.itemCount > 8 ? 'bg-red-500' : 'bg-green-500'}`} style={{ width: `${Math.max(10, c.percentage)}%` }}>
                        {c.itemCount}
                      </div>
                    </div>
                    <div className="text-xs text-slate-500 w-10 text-right">{c.percentage}%</div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <div className="grid grid-cols-3 gap-2">
              <div className="p-2 bg-slate-50 rounded text-center">
                <div className="text-xs text-slate-500">Total Items</div>
                <div className="font-bold text-slate-900">{data.menuStructure.totalItems}</div>
              </div>
              <div className="p-2 bg-slate-50 rounded text-center">
                <div className="text-xs text-slate-500">With Description</div>
                <div className="font-bold text-slate-900">{data.menuStructure.itemsWithDescription}</div>
              </div>
              <div className="p-2 bg-slate-50 rounded text-center">
                <div className="text-xs text-slate-500">No Description</div>
                <div className="font-bold text-red-700">{data.menuStructure.itemsWithoutDescription}</div>
              </div>
            </div>

            <RecommendationsBox recommendations={data.menuStructure.recommendations} />
          </AccordionContent>
        </AccordionItem>

        {/* 4. KITCHEN EFFICIENCY */}
        <AccordionItem value="kitchen" className="border rounded-lg px-4">
          <AccordionTrigger className="text-base font-bold text-slate-900 hover:no-underline">
            <div className="flex items-center gap-2">
              <span className="text-xl">👨‍🍳</span>
              <span>4. Kitchen Efficiency</span>
            </div>
          </AccordionTrigger>
          <AccordionContent className="space-y-3">
            <p className="text-sm text-slate-600">How easy your menu is to cook — shared ingredients mean less waste and faster prep.</p>

            <div className="grid grid-cols-2 gap-2">
              <div className="p-2 bg-green-50 rounded text-center">
                <div className="text-xs text-slate-500">Items With Recipes</div>
                <div className="font-bold text-green-700">{data.kitchenEfficiency.recipesCount}</div>
              </div>
              <div className="p-2 bg-amber-50 rounded text-center">
                <div className="text-xs text-slate-500">Missing Recipes</div>
                <div className="font-bold text-amber-700">{data.kitchenEfficiency.itemsWithoutRecipes.length}</div>
              </div>
            </div>

            {data.kitchenEfficiency.crossUtilization.length > 0 && (
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm">Ingredient Sharing (Cross-Use)</CardTitle></CardHeader>
                <CardContent className="space-y-1">
                  <p className="text-xs text-slate-500 mb-2">Ingredients used in multiple dishes = less waste, simpler shopping</p>
                  {data.kitchenEfficiency.crossUtilization.slice(0, 8).map((ing, i) => (
                    <div key={i} className="flex items-center gap-2 text-sm">
                      <span className="flex-1">{ing.name}</span>
                      <Badge variant="outline" className={ing.usedInCount >= 3 ? 'bg-green-100 text-green-800' : 'bg-slate-100'}>
                        {ing.usedInCount} dish{ing.usedInCount > 1 ? 'es' : ''}
                      </Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            <RecommendationsBox recommendations={data.kitchenEfficiency.recommendations} />
          </AccordionContent>
        </AccordionItem>

        {/* 5. DIETARY & INCLUSIVITY */}
        <AccordionItem value="dietary" className="border rounded-lg px-4">
          <AccordionTrigger className="text-base font-bold text-slate-900 hover:no-underline">
            <div className="flex items-center gap-2">
              <span className="text-xl">🥗</span>
              <span>5. Dietary Options & Variety</span>
            </div>
          </AccordionTrigger>
          <AccordionContent className="space-y-3">
            <p className="text-sm text-slate-600">Make sure all customers can find something to eat — vegetarians, meat lovers, everyone. Uses real dietary fields (🌱 isVegetarian, spice level, allergens).</p>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <div className="p-2 bg-green-50 rounded text-center">
                <div className="text-xs text-slate-500">Vegetarian</div>
                <div className="font-bold text-green-700">{data.dietaryTrends.vegCount}</div>
                <div className="text-xs text-slate-500">{data.dietaryTrends.vegPercentage}%</div>
              </div>
              <div className="p-2 bg-emerald-50 rounded text-center">
                <div className="text-xs text-slate-500">Vegan</div>
                <div className="font-bold text-emerald-700">{data.dietaryTrends.veganCount ?? 0}</div>
              </div>
              <div className="p-2 bg-red-50 rounded text-center">
                <div className="text-xs text-slate-500">Meat</div>
                <div className="font-bold text-red-700">{data.dietaryTrends.nonVegCount}</div>
              </div>
              <div className="p-2 bg-amber-50 rounded text-center">
                <div className="text-xs text-slate-500">Spicy 🌶️</div>
                <div className="font-bold text-amber-700">{data.dietaryTrends.spicyCount}</div>
              </div>
            </div>

            {/* Veg vs non-veg visual */}
            <Card>
              <CardContent className="p-3">
                <div className="text-xs text-slate-500 mb-1">Menu Split</div>
                <div className="flex h-8 rounded overflow-hidden">
                  <div className="bg-green-500 flex items-center justify-center text-xs text-white" style={{ width: `${data.dietaryTrends.vegPercentage}%` }}>
                    {data.dietaryTrends.vegPercentage > 10 ? `Veg ${data.dietaryTrends.vegPercentage}%` : ''}
                  </div>
                  <div className="bg-red-500 flex items-center justify-center text-xs text-white" style={{ width: `${100 - data.dietaryTrends.vegPercentage}%` }}>
                    {100 - data.dietaryTrends.vegPercentage > 10 ? `Meat ${100 - data.dietaryTrends.vegPercentage}%` : ''}
                  </div>
                </div>
              </CardContent>
            </Card>

            {data.dietaryTrends.topAllergens && data.dietaryTrends.topAllergens.length > 0 && (
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm">Top Allergens Across Menu</CardTitle></CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {data.dietaryTrends.topAllergens.map((a) => {
                      const label = ALL_ALLERGENS.find((al) => al.id === a.id)?.label ?? a.id
                      return <Badge key={a.id} variant="outline" className="bg-red-50 border-red-300 text-red-800">{label} ({a.count})</Badge>
                    })}
                  </div>
                </CardContent>
              </Card>
            )}

            <RecommendationsBox recommendations={data.dietaryTrends.recommendations} />
          </AccordionContent>
        </AccordionItem>

      </Accordion>
    </div>
  )
}

function RecommendationsBox({ recommendations }: { recommendations: string[] }) {
  if (recommendations.length === 0) return null
  return (
    <Card className="bg-orange-50 border-orange-200">
      <CardContent className="p-3">
        <div className="flex items-center gap-2 mb-2">
          <Lightbulb className="w-4 h-4 text-orange-600" />
          <span className="text-sm font-bold text-orange-900">What You Should Do</span>
        </div>
        <ul className="space-y-1">
          {recommendations.map((r, i) => (
            <li key={i} className="text-xs text-slate-700 flex gap-2">
              <span className="text-orange-600">→</span>
              <span>{r}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
