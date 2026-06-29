import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()
const p = (pkr: number) => Math.round(pkr * 100)

async function main() {
  console.log('Seeding Food Palace ROS...')
  const ph = (plain: string) => bcrypt.hashSync(plain, 10)

  // Users
  const users = [
    { username: 'owner', password: 'owner123', name: 'Restaurant Owner', role: 'owner', mustChangePassword: true },
    { username: 'manager', password: 'manager123', name: 'Floor Manager', role: 'manager', mustChangePassword: true },
    { username: 'cashier', password: 'cashier123', name: 'Front Cashier', role: 'cashier', mustChangePassword: true },
    { username: 'cook', password: 'cook123', name: 'Head Cook', role: 'cook', mustChangePassword: true },
    { username: 'waiter', password: 'waiter123', name: 'Waiter One', role: 'waiter', mustChangePassword: true },
    { username: 'cleaner', password: 'cleaner123', name: 'Cleaner', role: 'cleaner', mustChangePassword: true },
    { username: 'delivery', password: 'delivery123', name: 'Delivery Boy', role: 'delivery_boy', mustChangePassword: true },
  ]
  for (const u of users) {
    await prisma.user.upsert({
      where: { username: u.username },
      update: { passwordHash: ph(u.password), name: u.name, role: u.role, mustChangePassword: u.mustChangePassword },
      create: { username: u.username, passwordHash: ph(u.password), name: u.name, role: u.role, mustChangePassword: u.mustChangePassword },
    })
  }

  // Branch
  await prisma.branch.upsert({ where: { id: 'main-branch' }, update: {}, create: { id: 'main-branch', name: 'Food Palace Main', address: 'Main Boulevard, Lahore', phone: '042-1234567', currency: 'PKR', taxRate: 0.05 } })

  // Loyalty Tiers
  const tiers = [
    { id: 'bronze', name: 'Bronze', minPoints: 0, pointEarnRate: 1.0, redeemRate: 1.0, color: '#92400e' },
    { id: 'silver', name: 'Silver', minPoints: 500, pointEarnRate: 1.25, redeemRate: 1.25, color: '#64748b' },
    { id: 'gold', name: 'Gold', minPoints: 1500, pointEarnRate: 1.5, redeemRate: 1.5, color: '#ca8a04' },
    { id: 'platinum', name: 'Platinum', minPoints: 5000, pointEarnRate: 2.0, redeemRate: 2.0, color: '#7c3aed' },
  ]
  for (const t of tiers) await prisma.loyaltyTier.upsert({ where: { id: t.id }, update: {}, create: t })

  // Settings
  const settings = [
    { key: 'restaurantName', value: 'Food Palace' },
    { key: 'tagline', value: 'Authentic Pakistani Cuisine' },
    { key: 'currency', value: 'PKR' },
    { key: 'taxRate', value: '0.05' },
    { key: 'taxInclusive', value: 'false' },
    { key: 'orderNumberStart', value: '1001' },
    { key: 'contactPhone', value: '042-1234567' },
    { key: 'address', value: 'Main Boulevard, Lahore' },
    { key: 'logoUrl', value: '' },
    { key: 'brandColor', value: '#ea580c' },
    { key: 'theme', value: 'default' },
    { key: 'receiptHeader', value: 'Thank you for dining with us!' },
    { key: 'receiptFooter', value: 'Please come again' },
    { key: 'serviceChargePercent', value: '0' },
    { key: 'tipPoolEnabled', value: 'true' },
    { key: 'tipPoolWaiterShare', value: '0.7' },
    { key: 'tipPoolCookShare', value: '0.2' },
    { key: 'tipPoolBusShare', value: '0.1' },
  ]
  for (const s of settings) await prisma.systemSetting.upsert({ where: { key: s.key }, update: { value: s.value }, create: s })

  // Feature Flags
  const flags = [
    { key: 'dashboard', label: 'Dashboard', emoji: '🏠', sortOrder: 1 },
    { key: 'pos', label: 'Take Order', emoji: '🛒', sortOrder: 2 },
    { key: 'kitchen', label: 'Kitchen', emoji: '👨‍🍳', sortOrder: 3 },
    { key: 'tables', label: 'Tables', emoji: '🪑', sortOrder: 4 },
    { key: 'orders', label: 'Orders', emoji: '📋', sortOrder: 5 },
    { key: 'menu', label: 'Menu', emoji: '🍽️', sortOrder: 6 },
    { key: 'inventory', label: 'Stock', emoji: '📦', sortOrder: 7 },
    { key: 'finance', label: 'Finance', emoji: '💰', sortOrder: 8 },
    { key: 'hr', label: 'Staff', emoji: '👥', sortOrder: 9 },
    { key: 'tasks', label: 'Tasks', emoji: '✅', sortOrder: 10 },
    { key: 'customers', label: 'Customers', emoji: '🤝', sortOrder: 11 },
    { key: 'chat', label: 'Chat', emoji: '💬', sortOrder: 12 },
    { key: 'analytics', label: 'Analytics', emoji: '📊', sortOrder: 13 },
    { key: 'reports', label: 'Reports', emoji: '📈', sortOrder: 14 },
    { key: 'reservations', label: 'Reservations', emoji: '📅', sortOrder: 15 },
    { key: 'catering', label: 'Catering', emoji: '🍱', sortOrder: 16 },
    { key: 'delivery', label: 'Delivery', emoji: '🛵', sortOrder: 17 },
    { key: 'compliance', label: 'Compliance', emoji: '🛡️', sortOrder: 18 },
    { key: 'settings', label: 'Settings', emoji: '⚙️', sortOrder: 99 },
  ]
  for (const f of flags) await prisma.featureFlag.upsert({ where: { key: f.key }, update: {}, create: { ...f, enabled: true, roles: 'owner,manager' } })

  // Menu Categories
  const cats = [
    { name: 'Starters', emoji: '🥗', sortOrder: 1 },
    { name: 'Main Course', emoji: '🍛', sortOrder: 2 },
    { name: 'BBQ', emoji: '🍢', sortOrder: 3 },
    { name: 'Breads', emoji: '🫓', sortOrder: 4 },
    { name: 'Drinks', emoji: '🥤', sortOrder: 5 },
    { name: 'Desserts', emoji: '🍮', sortOrder: 6 },
  ]
  const catMap: Record<string, string> = {}
  for (const c of cats) { const r = await prisma.menuCategory.create({ data: c }); catMap[c.name] = r.id }

  // Menu Items
  const items = [
    { name: 'Samosa (2 pcs)', price: 100, emoji: '🥟', cat: 'Starters', station: 'General', isVegetarian: true, spiceLevel: 1, allergens: ['gluten'] },
    { name: 'Chicken Soup', price: 180, emoji: '🍲', cat: 'Starters', station: 'General', spiceLevel: 1, allergens: ['milk', 'gluten'] },
    { name: 'Paneer Tikka', price: 350, emoji: '🧀', cat: 'Starters', station: 'Grill', isVegetarian: true, spiceLevel: 2, allergens: ['milk'] },
    { name: 'Chicken Karahi (Full)', price: 1200, emoji: '🍛', cat: 'Main Course', station: 'Grill', spiceLevel: 3, allergens: ['milk'] },
    { name: 'Mutton Karahi (Full)', price: 1800, emoji: '🍖', cat: 'Main Course', station: 'Grill', spiceLevel: 3 },
    { name: 'Chicken Biryani', price: 380, emoji: '🍚', cat: 'Main Course', station: 'General', spiceLevel: 2 },
    { name: 'Beef Nihari', price: 480, emoji: '🍲', cat: 'Main Course', station: 'General', spiceLevel: 2, allergens: ['gluten'] },
    { name: 'Daal Makhani', price: 280, emoji: '🥣', cat: 'Main Course', station: 'General', isVegetarian: true, spiceLevel: 1, allergens: ['milk'] },
    { name: 'Palak Paneer', price: 320, emoji: '🥬', cat: 'Main Course', station: 'General', isVegetarian: true, spiceLevel: 1, allergens: ['milk'] },
    { name: 'Chicken Tikka (4 pcs)', price: 480, emoji: '🍢', cat: 'BBQ', station: 'Grill', spiceLevel: 3 },
    { name: 'Seekh Kebab (2 pcs)', price: 380, emoji: '🍖', cat: 'BBQ', station: 'Grill', spiceLevel: 2, allergens: ['gluten'] },
    { name: 'Malai Boti (Half)', price: 520, emoji: '🍢', cat: 'BBQ', station: 'Grill', spiceLevel: 1, allergens: ['milk'] },
    { name: 'Grilled Fish', price: 850, emoji: '🐟', cat: 'BBQ', station: 'Grill', spiceLevel: 1 },
    { name: 'Naan', price: 30, emoji: '🫓', cat: 'Breads', station: 'Tandoor', isVegetarian: true, spiceLevel: 0, allergens: ['gluten'] },
    { name: 'Garlic Naan', price: 60, emoji: '🫓', cat: 'Breads', station: 'Tandoor', isVegetarian: true, spiceLevel: 0, allergens: ['gluten', 'milk'] },
    { name: 'Roghni Naan', price: 50, emoji: '🫓', cat: 'Breads', station: 'Tandoor', isVegetarian: true, spiceLevel: 0, allergens: ['gluten', 'milk'] },
    { name: 'Tandoori Roti', price: 25, emoji: '🫓', cat: 'Breads', station: 'Tandoor', isVegetarian: true, spiceLevel: 0, allergens: ['gluten'] },
    { name: 'Mineral Water', price: 60, emoji: '💧', cat: 'Drinks', station: 'Drinks', isVegetarian: true, isVegan: true, spiceLevel: 0 },
    { name: 'Coca-Cola', price: 80, emoji: '🥤', cat: 'Drinks', station: 'Drinks', isVegetarian: true, isVegan: true, spiceLevel: 0 },
    { name: 'Fresh Lime Soda', price: 120, emoji: '🍋', cat: 'Drinks', station: 'Drinks', isVegetarian: true, isVegan: true, spiceLevel: 0 },
    { name: 'Lassi', price: 150, emoji: '🥛', cat: 'Drinks', station: 'Drinks', isVegetarian: true, spiceLevel: 0, allergens: ['milk'] },
    { name: 'Gulab Jamun (2 pcs)', price: 120, emoji: '🍡', cat: 'Desserts', station: 'Dessert', isVegetarian: true, spiceLevel: 0, allergens: ['milk', 'gluten'] },
    { name: 'Kheer', price: 140, emoji: '🍮', cat: 'Desserts', station: 'Dessert', isVegetarian: true, spiceLevel: 0, allergens: ['milk'] },
    { name: 'Ice Cream', price: 160, emoji: '🍨', cat: 'Desserts', station: 'Dessert', isVegetarian: true, spiceLevel: 0, allergens: ['milk'] },
  ]
  for (const it of items) {
    const item = await prisma.menuItem.create({
      data: {
        name: it.name, price: p(it.price), cost: p(Math.round(it.price * 0.4)), emoji: it.emoji,
        categoryId: catMap[it.cat], station: it.station,
        isVegetarian: it.isVegetarian ?? false, isVegan: it.isVegan ?? false,
        spiceLevel: it.spiceLevel ?? 0, allergens: it.allergens ? JSON.stringify(it.allergens) : null,
      },
    })
    // Add modifiers to Chicken Karahi
    if (it.name === 'Chicken Karahi (Full)') {
      const g1 = await prisma.modifierGroup.create({ data: { menuItemId: item.id, name: 'Spice Level', required: true, multiple: false } })
      for (const opt of [{ name: 'Mild', priceDelta: 0 }, { name: 'Medium', priceDelta: 0 }, { name: 'Hot', priceDelta: 0 }, { name: 'Extra Hot', priceDelta: 0 }]) {
        await prisma.modifierOption.create({ data: { groupId: g1.id, ...opt } })
      }
      const g2 = await prisma.modifierGroup.create({ data: { menuItemId: item.id, name: 'Extras', required: false, multiple: true } })
      for (const opt of [{ name: 'Extra Gravy', priceDelta: p(50) }, { name: 'Extra Green Chili', priceDelta: p(20) }, { name: 'Cheese Topping', priceDelta: p(100) }]) {
        await prisma.modifierOption.create({ data: { groupId: g2.id, ...opt } })
      }
    }
  }

  // Table Sections + Tables
  const s1 = await prisma.tableSection.create({ data: { name: 'Main Hall', color: '#3b82f6' } })
  const s2 = await prisma.tableSection.create({ data: { name: 'Patio', color: '#10b981' } })
  const tables = [
    { name: 'T1', seats: 2, x: 50, y: 50, sectionId: s1.id }, { name: 'T2', seats: 2, x: 220, y: 50, sectionId: s1.id },
    { name: 'T3', seats: 4, x: 50, y: 180, sectionId: s1.id }, { name: 'T4', seats: 4, x: 220, y: 180, sectionId: s1.id },
    { name: 'T5', seats: 6, x: 50, y: 310, sectionId: s1.id }, { name: 'T6', seats: 8, x: 220, y: 310, sectionId: s1.id },
    { name: 'P1', seats: 2, x: 50, y: 50, sectionId: s2.id }, { name: 'P2', seats: 4, x: 220, y: 50, sectionId: s2.id },
    { name: 'P3', seats: 4, x: 50, y: 180, sectionId: s2.id }, { name: 'P4', seats: 6, x: 220, y: 180, sectionId: s2.id },
  ]
  for (const t of tables) await prisma.diningTable.create({ data: t })

  // Inventory
  const invItems = [
    { name: 'Chicken (Boneless)', unit: 'kg', quantity: 25, minQuantity: 5, maxQuantity: 50, costPerUnit: p(550), category: 'Meat' },
    { name: 'Mutton', unit: 'kg', quantity: 15, minQuantity: 3, maxQuantity: 30, costPerUnit: p(1400), category: 'Meat' },
    { name: 'Beef', unit: 'kg', quantity: 12, minQuantity: 3, maxQuantity: 25, costPerUnit: p(900), category: 'Meat' },
    { name: 'Basmati Rice', unit: 'kg', quantity: 40, minQuantity: 10, maxQuantity: 80, costPerUnit: p(220), category: 'Dry Goods' },
    { name: 'Wheat Flour', unit: 'kg', quantity: 30, minQuantity: 5, maxQuantity: 60, costPerUnit: p(110), category: 'Dry Goods' },
    { name: 'Onions', unit: 'kg', quantity: 20, minQuantity: 5, maxQuantity: 40, costPerUnit: p(80), category: 'Vegetables' },
    { name: 'Tomatoes', unit: 'kg', quantity: 18, minQuantity: 5, maxQuantity: 30, costPerUnit: p(120), category: 'Vegetables' },
    { name: 'Yogurt', unit: 'kg', quantity: 8, minQuantity: 2, maxQuantity: 15, costPerUnit: p(180), category: 'Dairy' },
    { name: 'Ghee', unit: 'kg', quantity: 10, minQuantity: 2, maxQuantity: 20, costPerUnit: p(550), category: 'Oils' },
    { name: 'Cooking Oil', unit: 'L', quantity: 15, minQuantity: 5, maxQuantity: 30, costPerUnit: p(420), category: 'Oils' },
    { name: 'Garam Masala', unit: 'kg', quantity: 2, minQuantity: 1, maxQuantity: 5, costPerUnit: p(1200), category: 'Spices' },
    { name: 'Red Chili Powder', unit: 'kg', quantity: 1.5, minQuantity: 0.5, maxQuantity: 3, costPerUnit: p(800), category: 'Spices' },
    { name: 'Ginger Garlic Paste', unit: 'kg', quantity: 3, minQuantity: 1, maxQuantity: 6, costPerUnit: p(350), category: 'Spices' },
    { name: 'Coca-Cola Can', unit: 'piece', quantity: 48, minQuantity: 12, maxQuantity: 96, costPerUnit: p(50), category: 'Beverages' },
    { name: 'Mineral Water 1.5L', unit: 'piece', quantity: 24, minQuantity: 6, maxQuantity: 48, costPerUnit: p(40), category: 'Beverages' },
  ]
  for (const i of invItems) {
    const item = await prisma.inventoryItem.create({ data: i })
    if (i.quantity > 0) await prisma.stockMovement.create({ data: { itemId: item.id, type: 'in', quantity: i.quantity, reason: 'Initial stock', createdBy: 'system' } })
  }

  // Customers
  const customers = [
    { name: 'Ahmed Khan', phone: '0300-1234567', email: 'ahmed@example.com', type: 'dine_in', loyaltyPoints: 320, loyaltyTier: 'silver' },
    { name: 'Fatima Ali', phone: '0321-9876543', email: 'fatima@example.com', type: 'dine_in', loyaltyPoints: 1450, loyaltyTier: 'gold' },
    { name: 'Bilal Ahmed', phone: '0333-5555111', type: 'takeaway', loyaltyPoints: 80, loyaltyTier: 'bronze' },
    { name: 'Sana Malik', phone: '0345-7777888', email: 'sana@example.com', type: 'dine_in', loyaltyPoints: 5200, loyaltyTier: 'platinum' },
    { name: 'Usman Tariq', phone: '0301-2222333', type: 'takeaway', loyaltyPoints: 15, loyaltyTier: 'bronze' },
  ]
  for (const c of customers) await prisma.customer.create({ data: c })

  // Suppliers
  for (const s of [
    { name: 'Al-Madina Meat Supplier', phone: '0300-1112222', address: 'Liberty Market, Lahore' },
    { name: 'Pak Vegetables', phone: '0321-3334444', address: 'Model Town, Lahore' },
    { name: 'Spice Bazaar', phone: '0333-5556666', address: 'Anarkali, Lahore' },
  ]) await prisma.supplier.create({ data: s })

  // Employees
  const ownerUser = await prisma.user.findUnique({ where: { username: 'owner' } })
  const managerUser = await prisma.user.findUnique({ where: { username: 'manager' } })
  const cashierUser = await prisma.user.findUnique({ where: { username: 'cashier' } })
  const cookUser = await prisma.user.findUnique({ where: { username: 'cook' } })
  const waiterUser = await prisma.user.findUnique({ where: { username: 'waiter' } })
  const cleanerUser = await prisma.user.findUnique({ where: { username: 'cleaner' } })
  const deliveryUser = await prisma.user.findUnique({ where: { username: 'delivery' } })

  for (const e of [
    { name: 'Restaurant Owner', role: 'owner', salary: p(0), paymentType: 'monthly', userId: ownerUser?.id, hireDate: new Date('2024-01-01') },
    { name: 'Floor Manager', role: 'manager', salary: p(80000), paymentType: 'monthly', userId: managerUser?.id, hireDate: new Date('2024-02-01') },
    { name: 'Front Cashier', role: 'cashier', salary: p(45000), paymentType: 'monthly', userId: cashierUser?.id, hireDate: new Date('2024-03-01') },
    { name: 'Head Cook', role: 'cook', salary: p(55000), paymentType: 'monthly', userId: cookUser?.id, hireDate: new Date('2024-01-15') },
    { name: 'Waiter One', role: 'waiter', salary: p(0), dailyWage: p(1200), paymentType: 'daily', userId: waiterUser?.id, hireDate: new Date('2024-04-01') },
    { name: 'Cleaner', role: 'cleaner', salary: p(0), dailyWage: p(800), paymentType: 'daily', userId: cleanerUser?.id, hireDate: new Date('2024-05-01') },
    { name: 'Delivery Boy', role: 'delivery_boy', salary: p(0), dailyWage: p(900), paymentType: 'daily', userId: deliveryUser?.id, hireDate: new Date('2024-06-01') },
  ]) await prisma.employee.create({ data: e })

  // Trainings
  for (const t of [
    { title: 'Food Safety Level 1', description: 'Basic food hygiene', category: 'Safety', duration: 30, mandatory: true, content: 'Wash hands before handling food. Use separate cutting boards.' },
    { title: 'Customer Service Basics', description: 'Greeting, seating, orders', category: 'Service', duration: 45, mandatory: true, content: 'Greet within 30 seconds. Smile. Use polite language.' },
    { title: 'POS Training', description: 'Take orders and payments', category: 'Operations', duration: 60, mandatory: true },
    { title: 'Fire Safety', description: 'Kitchen fire prevention', category: 'Safety', duration: 20, mandatory: true },
    { title: 'Allergen Awareness', description: 'Identify and handle allergens', category: 'Safety', duration: 25, mandatory: true },
  ]) await prisma.trainingModule.create({ data: t })

  // Chat Channels
  for (const c of [
    { name: 'General Staff', type: 'staff', isGroup: true },
    { name: 'Kitchen Team', type: 'staff', isGroup: true },
    { name: 'Front of House', type: 'staff', isGroup: true },
    { name: 'Management', type: 'staff', isGroup: true },
  ]) await prisma.chatChannel.create({ data: c })

  // Assets
  for (const a of [
    { name: 'Cash in Hand', type: 'current', value: p(50000), currentValue: p(50000) },
    { name: 'Kitchen Equipment', type: 'fixed', value: p(500000), currentValue: p(450000), depreciationRate: 0.10, purchaseDate: new Date('2024-01-01') },
    { name: 'Dining Furniture', type: 'fixed', value: p(200000), currentValue: p(180000), depreciationRate: 0.10, purchaseDate: new Date('2024-01-01') },
    { name: 'POS System', type: 'fixed', value: p(80000), currentValue: p(72000), depreciationRate: 0.20, purchaseDate: new Date('2024-01-01') },
    { name: 'Inventory Stock', type: 'current', value: p(120000), currentValue: p(120000) },
  ]) await prisma.asset.create({ data: a })

  // Liabilities
  for (const l of [
    { name: 'Bank Loan', type: 'long_term', amount: p(500000), paid: p(100000) },
    { name: 'Utility Bill Pending', type: 'current', amount: p(25000), paid: p(0), dueDate: new Date(Date.now() + 7 * 86400 * 1000) },
    { name: 'Supplier Payment Due', type: 'current', amount: p(40000), paid: p(0), dueDate: new Date(Date.now() + 3 * 86400 * 1000) },
  ]) await prisma.liability.create({ data: l })

  // SOPs
  for (const s of [
    { title: 'Opening Kitchen Procedure', category: 'Opening', content: 'Follow every morning.', steps: JSON.stringify(['Turn on lights', 'Check gas valves', 'Sanitize surfaces', 'Check inventory', 'Prep sauces', 'Turn on grills']), priority: 'high' },
    { title: 'Closing Procedure', category: 'Closing', content: 'End-of-day checklist.', steps: JSON.stringify(['Clean equipment', 'Store leftovers', 'Take out trash', 'Turn off gas', 'Lock doors', 'Set alarm']), priority: 'high' },
    { title: 'Hand Washing', category: 'Hygiene', content: 'Proper technique.', steps: JSON.stringify(['Wet hands', 'Apply soap', 'Scrub 20s', 'Rinse', 'Dry with towel']), priority: 'normal' },
  ]) await prisma.sOP.create({ data: { ...s, createdBy: ownerUser?.id ?? 'system' } })

  // Vendor + Bill
  const vendor = await prisma.vendor.create({ data: { name: 'Pak Foods Pvt Ltd', phone: '042-1112223', address: 'Industrial Area, Lahore', taxId: 'GST-12345-67890', balance: p(65000) } })
  await prisma.vendorBill.create({ data: { number: 'INV-2024-001', vendorId: vendor.id, amount: p(35000), paid: p(0), status: 'unpaid', dueDate: new Date(Date.now() + 14 * 86400 * 1000) } })

  // Printer Stations
  await prisma.printerStation.create({ data: { name: 'Main Receipt Printer', ipAddress: '127.0.0.1', port: 9100, paperSize: '80mm', type: 'receipt', isActive: true } })
  await prisma.printerStation.create({ data: { name: 'Kitchen Printer', ipAddress: '127.0.0.1', port: 9101, paperSize: '80mm', type: 'kitchen', stations: JSON.stringify(['Grill', 'Tandoor', 'Fryer']), isActive: true } })
  await prisma.printerStation.create({ data: { name: 'Bar Printer', ipAddress: '127.0.0.1', port: 9102, paperSize: '80mm', type: 'kitchen', stations: JSON.stringify(['Drinks']), isActive: true } })

  // Promotions
  await prisma.promotion.create({ data: { name: 'Happy Hour 20% Off', type: 'happy_hour', status: 'active', discountType: 'percentage', discountValue: 20, startTime: '15:00', endTime: '17:00', dayOfWeek: null, branchId: null } })
  await prisma.promotion.create({ data: { name: 'Lunch Special 10% Off', type: 'time_based', status: 'active', discountType: 'percentage', discountValue: 10, startTime: '12:00', endTime: '14:00', branchId: null } })

  console.log('✓ Seed complete.')
}

main().catch((e) => { console.error(e); process.exit(1) }).finally(async () => { await prisma.$disconnect() })
