import type { Category } from '../../../../shared/core/schema';

/**
 * Starter lists for "Make my stock list": products a shop of each type
 * usually stocks, with unit and category set. Names only; the owner enters
 * every price, so nothing here claims to be a current rate.
 */
export type ShopType = 'kirana' | 'bakery' | 'medical' | 'dairy' | 'fruitveg';

export interface StarterItem {
  name: string;
  unit: string;
  category: Category;
  /** Typical shelf life in days; undefined means no expiry to track. */
  shelfDays?: number;
}

const g = (name: string, unit = 'pkt', shelfDays?: number): StarterItem => ({
  name,
  unit,
  category: 'grocery',
  shelfDays,
});

export const SHOP_TYPES: { id: ShopType; en: string; hi: string }[] = [
  { id: 'kirana', en: 'Kirana / general store', hi: 'किराना / जनरल स्टोर' },
  { id: 'bakery', en: 'Bakery', hi: 'बेकरी' },
  { id: 'medical', en: 'Medical store', hi: 'मेडिकल स्टोर' },
  { id: 'dairy', en: 'Dairy', hi: 'डेयरी' },
  { id: 'fruitveg', en: 'Fruit and vegetables', hi: 'फल और सब्ज़ी' },
];

export const CATALOGUE: Record<ShopType, StarterItem[]> = {
  kirana: [
    g('Atta 5kg', 'bag', 120),
    g('Basmati rice 1kg', 'pkt', 365),
    g('Toor dal 1kg', 'pkt', 180),
    g('Moong dal 500g', 'pkt', 180),
    g('Sugar 1kg', 'pkt', 365),
    g('Salt 1kg', 'pkt', 365),
    g('Sunflower oil 1L', 'pouch', 180),
    g('Mustard oil 1L', 'bottle', 180),
    g('Tea 250g', 'pkt', 365),
    g('Turmeric powder 100g', 'pkt', 365),
    g('Red chilli powder 100g', 'pkt', 365),
    g('Glucose biscuits', 'pkt', 120),
    g('Cream biscuits', 'pkt', 120),
    g('Instant noodles', 'pkt', 270),
    g('Potato chips', 'pkt', 90),
    g('Namkeen 200g', 'pkt', 90),
    g('Soft drink 750ml', 'bottle', 180),
    { name: 'Bread 400g', unit: 'pkt', category: 'bakery', shelfDays: 4 },
    { name: 'Eggs', unit: 'pc', category: 'dairy', shelfDays: 14 },
    { name: 'Milk 500ml', unit: 'pouch', category: 'dairy', shelfDays: 2 },
    { name: 'Bath soap', unit: 'pc', category: 'personal_care', shelfDays: 730 },
    { name: 'Shampoo sachet', unit: 'pc', category: 'personal_care', shelfDays: 730 },
    { name: 'Toothpaste 100g', unit: 'pc', category: 'personal_care', shelfDays: 730 },
    { name: 'Detergent powder 1kg', unit: 'pkt', category: 'other' },
    { name: 'Matchbox', unit: 'pc', category: 'other' },
  ],
  bakery: [
    { name: 'White bread 400g', unit: 'pkt', category: 'bakery', shelfDays: 4 },
    { name: 'Brown bread 400g', unit: 'pkt', category: 'bakery', shelfDays: 4 },
    { name: 'Pav (6 pc)', unit: 'pkt', category: 'bakery', shelfDays: 2 },
    { name: 'Bun', unit: 'pc', category: 'bakery', shelfDays: 2 },
    { name: 'Veg puff', unit: 'pc', category: 'bakery', shelfDays: 1 },
    { name: 'Pastry', unit: 'pc', category: 'bakery', shelfDays: 2 },
    { name: 'Cake 500g', unit: 'pc', category: 'bakery', shelfDays: 3 },
    { name: 'Plum cake 400g', unit: 'pc', category: 'bakery', shelfDays: 60 },
    { name: 'Rusk 300g', unit: 'pkt', category: 'bakery', shelfDays: 90 },
    { name: 'Cookies 200g', unit: 'pkt', category: 'bakery', shelfDays: 60 },
    { name: 'Khari 200g', unit: 'pkt', category: 'bakery', shelfDays: 30 },
    { name: 'Butter 100g', unit: 'pc', category: 'dairy', shelfDays: 60 },
    { name: 'Cold coffee 200ml', unit: 'bottle', category: 'dairy', shelfDays: 30 },
  ],
  medical: [
    { name: 'Paracetamol 500mg (strip)', unit: 'strip', category: 'pharmacy_otc', shelfDays: 720 },
    { name: 'ORS sachet', unit: 'pc', category: 'pharmacy_otc', shelfDays: 540 },
    { name: 'Antacid tablets (strip)', unit: 'strip', category: 'pharmacy_otc', shelfDays: 720 },
    { name: 'Cough syrup 100ml', unit: 'bottle', category: 'pharmacy_otc', shelfDays: 540 },
    { name: 'Pain relief balm', unit: 'pc', category: 'pharmacy_otc', shelfDays: 900 },
    { name: 'Antiseptic liquid 100ml', unit: 'bottle', category: 'pharmacy_otc', shelfDays: 900 },
    { name: 'Bandage roll', unit: 'pc', category: 'pharmacy_otc' },
    { name: 'Adhesive bandages (box)', unit: 'box', category: 'pharmacy_otc' },
    { name: 'Vitamin C tablets', unit: 'strip', category: 'pharmacy_otc', shelfDays: 540 },
    { name: 'Hand sanitiser 100ml', unit: 'bottle', category: 'personal_care', shelfDays: 720 },
    { name: 'Face mask', unit: 'pc', category: 'other' },
    { name: 'Thermometer', unit: 'pc', category: 'other' },
  ],
  dairy: [
    { name: 'Toned milk 500ml', unit: 'pouch', category: 'dairy', shelfDays: 2 },
    { name: 'Full cream milk 500ml', unit: 'pouch', category: 'dairy', shelfDays: 2 },
    { name: 'Curd 400g', unit: 'cup', category: 'dairy', shelfDays: 5 },
    { name: 'Paneer 200g', unit: 'pkt', category: 'dairy', shelfDays: 4 },
    { name: 'Butter 100g', unit: 'pc', category: 'dairy', shelfDays: 60 },
    { name: 'Ghee 500ml', unit: 'jar', category: 'dairy', shelfDays: 270 },
    { name: 'Buttermilk 200ml', unit: 'pouch', category: 'dairy', shelfDays: 3 },
    { name: 'Lassi 200ml', unit: 'cup', category: 'dairy', shelfDays: 5 },
    { name: 'Cheese slices', unit: 'pkt', category: 'dairy', shelfDays: 90 },
    { name: 'Eggs', unit: 'pc', category: 'dairy', shelfDays: 14 },
  ],
  fruitveg: [
    { name: 'Onion', unit: 'kg', category: 'produce', shelfDays: 20 },
    { name: 'Potato', unit: 'kg', category: 'produce', shelfDays: 20 },
    { name: 'Tomato', unit: 'kg', category: 'produce', shelfDays: 5 },
    { name: 'Green chilli', unit: 'kg', category: 'produce', shelfDays: 5 },
    { name: 'Coriander', unit: 'bunch', category: 'produce', shelfDays: 2 },
    { name: 'Spinach', unit: 'bunch', category: 'produce', shelfDays: 2 },
    { name: 'Cauliflower', unit: 'pc', category: 'produce', shelfDays: 4 },
    { name: 'Ginger', unit: 'kg', category: 'produce', shelfDays: 14 },
    { name: 'Garlic', unit: 'kg', category: 'produce', shelfDays: 30 },
    { name: 'Banana', unit: 'dozen', category: 'produce', shelfDays: 4 },
    { name: 'Apple', unit: 'kg', category: 'produce', shelfDays: 14 },
    { name: 'Papaya', unit: 'pc', category: 'produce', shelfDays: 4 },
    { name: 'Lemon', unit: 'pc', category: 'produce', shelfDays: 10 },
  ],
};
