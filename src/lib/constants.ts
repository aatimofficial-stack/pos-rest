export const ORDER_STATUS = {
  NEW: 'new', SENT: 'sent', COOKING: 'cooking', READY: 'ready',
  SERVED: 'served', PAID: 'paid', CANCELLED: 'cancelled', REFUNDED: 'refunded',
} as const

export type OrderStatus = typeof ORDER_STATUS[keyof typeof ORDER_STATUS]

export const ORDER_STATUS_LABELS: Record<string, string> = {
  new: 'New', sent: 'Sent to Kitchen', cooking: 'Cooking', ready: 'Ready',
  served: 'Served', paid: 'Paid', cancelled: 'Cancelled', refunded: 'Refunded',
}

export const ORDER_STATUS_COLORS: Record<string, string> = {
  new: 'bg-amber-100 text-amber-900 border-amber-300',
  sent: 'bg-blue-100 text-blue-900 border-blue-300',
  cooking: 'bg-orange-100 text-orange-900 border-orange-300',
  ready: 'bg-green-100 text-green-900 border-green-300',
  served: 'bg-slate-100 text-slate-900 border-slate-300',
  paid: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  cancelled: 'bg-red-100 text-red-900 border-red-300',
  refunded: 'bg-purple-100 text-purple-900 border-purple-300',
}

export const TABLE_STATUS = { OPEN: 'open', OCCUPIED: 'occupied', RESERVED: 'reserved', CLEANING: 'cleaning' } as const
export const TABLE_STATUS_LABELS: Record<string, string> = { open: 'Open', occupied: 'Occupied', reserved: 'Reserved', cleaning: 'Cleaning' }
export const TABLE_STATUS_COLORS: Record<string, string> = {
  open: 'bg-green-50 border-green-400 text-green-900',
  occupied: 'bg-red-50 border-red-400 text-red-900',
  reserved: 'bg-amber-50 border-amber-400 text-amber-900',
  cleaning: 'bg-slate-100 border-slate-400 text-slate-700',
}

export const PAYMENT_METHODS = { CASH: 'cash', CARD: 'card', CREDIT: 'credit', GIFT_CARD: 'gift_card', WALLET: 'wallet' } as const
export const PAYMENT_METHOD_LABELS: Record<string, string> = { cash: 'Cash', card: 'Card', credit: 'Credit', gift_card: 'Gift Card', wallet: 'Wallet' }

export const ROLES = { OWNER: 'owner', MANAGER: 'manager', CASHIER: 'cashier', COOK: 'cook', WAITER: 'waiter', CLEANER: 'cleaner', DELIVERY_BOY: 'delivery_boy' } as const
export const ROLE_LABELS: Record<string, string> = { owner: 'Owner', manager: 'Manager', cashier: 'Cashier', cook: 'Cook', waiter: 'Waiter', cleaner: 'Cleaner', delivery_boy: 'Delivery Boy' }

export const ROLE_NAV: Record<string, string[]> = {
  owner: ['dashboard', 'pos', 'kitchen', 'tables', 'orders', 'menu', 'inventory', 'finance', 'hr', 'tasks', 'customers', 'chat', 'analytics', 'reports', 'reservations', 'catering', 'delivery', 'compliance', 'audit-log', 'settings'],
  manager: ['dashboard', 'pos', 'kitchen', 'tables', 'orders', 'menu', 'inventory', 'finance', 'hr', 'tasks', 'customers', 'chat', 'analytics', 'reports', 'reservations', 'catering', 'delivery', 'compliance', 'settings'],
  cashier: ['dashboard', 'pos', 'tables', 'orders', 'customers', 'chat', 'reservations'],
  cook: ['kitchen', 'orders', 'tasks', 'chat'],
  waiter: ['pos', 'tables', 'orders', 'customers', 'chat', 'tasks', 'reservations'],
  cleaner: ['tasks', 'chat'],
  delivery_boy: ['orders', 'chat', 'tasks', 'delivery'],
}

export type NavGroup = { id: string; label: string; items: NavItem[] }
export type NavItem = { id: string; label: string; emoji: string; flag: string }

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'front-of-house', label: 'Front of House',
    items: [
      { id: 'dashboard', label: 'Dashboard', emoji: '🏠', flag: 'dashboard' },
      { id: 'pos', label: 'Take Order', emoji: '🛒', flag: 'pos' },
      { id: 'tables', label: 'Tables', emoji: '🪑', flag: 'tables' },
      { id: 'orders', label: 'Orders', emoji: '📋', flag: 'orders' },
      { id: 'kitchen', label: 'Kitchen', emoji: '👨‍🍳', flag: 'kitchen' },
      { id: 'reservations', label: 'Reservations', emoji: '📅', flag: 'reservations' },
    ],
  },
  {
    id: 'back-of-house', label: 'Back of House',
    items: [
      { id: 'menu', label: 'Menu', emoji: '🍽️', flag: 'menu' },
      { id: 'inventory', label: 'Stock', emoji: '📦', flag: 'inventory' },
      { id: 'tasks', label: 'Tasks', emoji: '✅', flag: 'tasks' },
      { id: 'chat', label: 'Chat', emoji: '💬', flag: 'chat' },
      { id: 'compliance', label: 'Compliance', emoji: '🛡️', flag: 'compliance' },
    ],
  },
  {
    id: 'management', label: 'Management',
    items: [
      { id: 'finance', label: 'Finance', emoji: '💰', flag: 'finance' },
      { id: 'hr', label: 'Staff', emoji: '👥', flag: 'hr' },
      { id: 'customers', label: 'Customers', emoji: '🤝', flag: 'customers' },
      { id: 'analytics', label: 'Analytics', emoji: '📊', flag: 'analytics' },
      { id: 'reports', label: 'Reports', emoji: '📈', flag: 'reports' },
      { id: 'catering', label: 'Catering', emoji: '🍱', flag: 'catering' },
      { id: 'delivery', label: 'Delivery', emoji: '🛵', flag: 'delivery' },
      { id: 'audit-log', label: 'Audit Log', emoji: '📜', flag: 'audit-log' },
    ],
  },
  {
    id: 'system', label: 'System',
    items: [
      { id: 'settings', label: 'Settings', emoji: '⚙️', flag: 'settings' },
    ],
  },
]

export const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items)
export type NavId = typeof NAV_ITEMS[number]['id']

export const ALL_ALLERGENS = [
  { id: 'milk', label: '🥛 Milk' }, { id: 'eggs', label: '🥚 Eggs' }, { id: 'nuts', label: '🥜 Nuts' },
  { id: 'peanuts', label: '🥜 Peanuts' }, { id: 'gluten', label: '🌾 Gluten' }, { id: 'shellfish', label: '🦐 Shellfish' },
  { id: 'fish', label: '🐟 Fish' }, { id: 'soy', label: '🫘 Soy' }, { id: 'sesame', label: '🌰 Sesame' },
  { id: 'mustard', label: '🌭 Mustard' }, { id: 'celery', label: '🥬 Celery' }, { id: 'sulphites', label: '🍷 Sulphites' },
]

export const SPICE_LEVELS = [
  { value: 0, label: 'None', emoji: '⚪' }, { value: 1, label: 'Mild', emoji: '🟢' },
  { value: 2, label: 'Medium', emoji: '🟡' }, { value: 3, label: 'Hot', emoji: '🔴' },
]

export const KITCHEN_STATIONS = ['General', 'Grill', 'Tandoor', 'Fryer', 'Salad', 'Drinks', 'Dessert']

export const WASTE_REASONS = [
  { value: 'spoiled', label: 'Spoiled' }, { value: 'expired', label: 'Expired' },
  { value: 'burnt', label: 'Burnt' }, { value: 'dropped', label: 'Dropped' }, { value: 'other', label: 'Other' },
]

export const COMPLIANCE_TYPES = [
  { value: 'health_inspection', label: 'Health Inspection', emoji: '🩺' },
  { value: 'cleaning', label: 'Cleaning', emoji: '🧹' },
  { value: 'pest_control', label: 'Pest Control', emoji: '🐛' },
  { value: 'equipment_maintenance', label: 'Equipment Maintenance', emoji: '🔧' },
  { value: 'fire_safety', label: 'Fire Safety', emoji: '🧯' },
]

export const RESERVATION_STATUSES = { CONFIRMED: 'confirmed', SEATED: 'seated', CANCELLED: 'cancelled', NO_SHOW: 'no_show', COMPLETED: 'completed' } as const
export const RESERVATION_STATUS_LABELS: Record<string, string> = { confirmed: 'Confirmed', seated: 'Seated', cancelled: 'Cancelled', no_show: 'No Show', completed: 'Completed' }
export const RESERVATION_STATUS_COLORS: Record<string, string> = {
  confirmed: 'bg-blue-100 text-blue-900 border-blue-300', seated: 'bg-green-100 text-green-900 border-green-300',
  cancelled: 'bg-red-100 text-red-900 border-red-300', no_show: 'bg-amber-100 text-amber-900 border-amber-300',
  completed: 'bg-slate-100 text-slate-900 border-slate-300',
}

export const DELIVERY_STATUSES = { PENDING: 'pending', ASSIGNED: 'assigned', PICKED_UP: 'picked_up', DELIVERED: 'delivered', CANCELLED: 'cancelled' } as const
export const DELIVERY_STATUS_LABELS: Record<string, string> = { pending: 'Pending', assigned: 'Assigned', picked_up: 'Picked Up', delivered: 'Delivered', cancelled: 'Cancelled' }

export const CATERING_STATUSES = { QUOTED: 'quoted', CONFIRMED: 'confirmed', COMPLETED: 'completed', CANCELLED: 'cancelled' } as const
export const CATERING_STATUS_LABELS: Record<string, string> = { quoted: 'Quoted', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled' }
