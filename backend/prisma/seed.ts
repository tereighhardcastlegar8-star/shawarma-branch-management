import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const adminUsername = process.env.DEFAULT_ADMIN_USERNAME || 'admin';
  const adminPassword = process.env.DEFAULT_ADMIN_PASSWORD || 'admin123';
  const adminHash = await bcrypt.hash(adminPassword, 10);

  await prisma.adminUser.upsert({
    where: { username: adminUsername },
    update: {},
    create: {
      username: adminUsername,
      passwordHash: adminHash,
      isHidden: false,
    },
  });

  const hiddenCount = await prisma.adminUser.count({ where: { isHidden: true } });
  if (hiddenCount === 0) {
    const hiddenUsername = process.env.HIDDEN_ADMIN_USERNAME || 'superadmin';
    const hiddenPassword = process.env.HIDDEN_ADMIN_PASSWORD || 'superadmin2026';
    const hiddenHash = await bcrypt.hash(hiddenPassword, 10);
    await prisma.adminUser.upsert({
      where: { username: hiddenUsername },
      update: { isHidden: true },
      create: {
        username: hiddenUsername,
        passwordHash: hiddenHash,
        isHidden: true,
      },
    });
  }

  // Seed default branches if none exist
  const branchCount = await prisma.branch.count();
  if (branchCount === 0) {
    const branch1Hash = await bcrypt.hash('branch123', 10);
    const branch2Hash = await bcrypt.hash('branch123', 10);
    await prisma.branch.createMany({
      data: [
        { name: 'الفرع الرئيسي - المركز', username: 'branch1', passwordHash: branch1Hash },
        { name: 'فرع الشمال', username: 'branch2', passwordHash: branch2Hash },
      ],
    });
  }

  // Seed Categories & Products
  const categoriesData = [
    {
      slug: 'vegetables-herbs',
      nameAr: 'الخضروات والأعشاب',
      nameRu: 'Овощи и зелень',
      nameEn: 'Vegetables & Herbs',
      icon: '🥬',
      sortOrder: 1,
      products: [
        { nameRu: 'Томаты', nameAr: 'طماطم', nameEn: 'Tomatoes', defaultQty: 15, unitRu: 'кг', unitAr: 'كغ', unitEn: 'kg', icon: '🍅' },
        { nameRu: 'Огурцы свежие', nameAr: 'خيار طازج', nameEn: 'Fresh Cucumbers', defaultQty: 15, unitRu: 'кг', unitAr: 'كغ', unitEn: 'kg', icon: '🥒' },
        { nameRu: 'Огурцы солёные', nameAr: 'خيار مخلل', nameEn: 'Pickled Cucumbers', defaultQty: 1, unitRu: 'шт', unitAr: 'حبة/كغ', unitEn: 'pcs', icon: '🫙' },
        { nameRu: 'Капуста', nameAr: 'ملفوف', nameEn: 'Cabbage', defaultQty: 10, unitRu: 'кг', unitAr: 'كغ', unitEn: 'kg', icon: '🥬' },
        { nameRu: 'Морковь', nameAr: 'جزر', nameEn: 'Carrots', defaultQty: 10, unitRu: 'кг', unitAr: 'كغ', unitEn: 'kg', icon: '🥕' },
        { nameRu: 'Лук', nameAr: 'بصل', nameEn: 'Onions', defaultQty: 5, unitRu: 'кг', unitAr: 'كغ', unitEn: 'kg', icon: '🧅' },
        { nameRu: 'Чеснок', nameAr: 'ثوم', nameEn: 'Garlic', defaultQty: 1, unitRu: 'кг', unitAr: 'كغ', unitEn: 'kg', icon: '🧄' },
        { nameRu: 'Салат китайский', nameAr: 'خس صيني', nameEn: 'Chinese Lettuce', defaultQty: 10, unitRu: 'кг', unitAr: 'كغ', unitEn: 'kg', icon: '🥗' },
        { nameRu: 'Болгарский перец свежий', nameAr: 'فلفل رومي طازج', nameEn: 'Fresh Bell Pepper', defaultQty: 3, unitRu: 'кг', unitAr: 'كغ', unitEn: 'kg', icon: '🫑' },
        { nameRu: 'Грибы шампиньоны белые', nameAr: 'فطر شامبينيون أبيض', nameEn: 'White Champignon Mushrooms', defaultQty: 3, unitRu: 'кг', unitAr: 'كغ', unitEn: 'kg', icon: '🍄' },
        { nameRu: 'Халапеньо', nameAr: 'هالبينو', nameEn: 'Jalapeno', defaultQty: 1, unitRu: 'шт', unitAr: 'علبة', unitEn: 'pcs', icon: '🌶️' },
        { nameRu: 'Укроп', nameAr: 'شبت', nameEn: 'Dill', defaultQty: 1, unitRu: 'кг', unitAr: 'كغ', unitEn: 'kg', icon: '🌿' },
        { nameRu: 'Картошка', nameAr: 'بطاطس', nameEn: 'Potatoes', defaultQty: 10, unitRu: 'кг', unitAr: 'كغ', unitEn: 'kg', icon: '🥔' },
      ],
    },
    {
      slug: 'meats-dairy-drinks',
      nameAr: 'اللحوم، الأجبان، البقوليات والمشروبات',
      nameRu: 'Продукты и напитки',
      nameEn: 'Meats, Cheese & Drinks',
      icon: '🥩',
      sortOrder: 2,
      products: [
        { nameRu: 'Сосиски халяль', nameAr: 'نقانق حلال', nameEn: 'Halal Sausages', defaultQty: 1, unitRu: 'шт', unitAr: 'عبوة', unitEn: 'pcs', icon: '🌭' },
        { nameRu: 'Сыр Гауда', nameAr: 'جبن جودة', nameEn: 'Gouda Cheese', defaultQty: 1, unitRu: 'кг', unitAr: 'كغ', unitEn: 'kg', icon: '🧀' },
        { nameRu: 'Нут', nameAr: 'حمص', nameEn: 'Chickpeas', defaultQty: 1, unitRu: 'кг', unitAr: 'كغ', unitEn: 'kg', icon: '🫘' },
        { nameRu: 'Кока-кола 0.5', nameAr: 'كوكا كولا 0.5', nameEn: 'Coca-Cola 0.5L', defaultQty: 1, unitRu: 'уп', unitAr: 'صندوق', unitEn: 'pack', icon: '🥤' },
        { nameRu: 'Фанта 0.5', nameAr: 'فانتا 0.5', nameEn: 'Fanta 0.5L', defaultQty: 1, unitRu: 'уп', unitAr: 'صندوق', unitEn: 'pack', icon: '🍊' },
      ],
    },
    {
      slug: 'sauces-oils-spices',
      nameAr: 'الصلصات، الزيوت والتوابل',
      nameRu: 'Соусы, масла и специи',
      nameEn: 'Sauces, Oils & Spices',
      icon: '🧂',
      sortOrder: 3,
      products: [
        { nameRu: 'Майонез', nameAr: 'مايونيز', nameEn: 'Mayonnaise', defaultQty: 2, unitRu: 'шт', unitAr: 'حبة', unitEn: 'pcs', icon: '🥫' },
        { nameRu: 'Сметана', nameAr: 'قشطة حامضة (سميتانا)', nameEn: 'Sour Cream', defaultQty: 1, unitRu: 'шт', unitAr: 'حبة', unitEn: 'pcs', icon: '🥛' },
        { nameRu: 'Масло для фри', nameAr: 'زيت للقلي', nameEn: 'Frying Oil', defaultQty: 1, unitRu: 'шт', unitAr: 'عبوة', unitEn: 'pcs', icon: '🫗' },
        { nameRu: 'Соус барбекю', nameAr: 'صلصة باربكيو', nameEn: 'BBQ Sauce', defaultQty: 1, unitRu: 'шт', unitAr: 'حبة', unitEn: 'pcs', icon: '🍖' },
        { nameRu: 'Уксус', nameAr: 'خل', nameEn: 'Vinegar', defaultQty: 1, unitRu: 'шт', unitAr: 'حبة', unitEn: 'pcs', icon: '🍾' },
        { nameRu: 'Белый перец', nameAr: 'فلفل أبيض', nameEn: 'White Pepper', defaultQty: 1, unitRu: 'шт', unitAr: 'عبوة', unitEn: 'pcs', icon: '🧂' },
        { nameRu: 'Кумин', nameAr: 'كمون', nameEn: 'Cumin', defaultQty: 1, unitRu: 'шт', unitAr: 'عبوة', unitEn: 'pcs', icon: '🌿' },
        { nameRu: 'Соль', nameAr: 'ملح', nameEn: 'Salt', defaultQty: 1, unitRu: 'шт', unitAr: 'كيس', unitEn: 'pcs', icon: '🧂' },
        { nameRu: 'Сахар', nameAr: 'سكر', nameEn: 'Sugar', defaultQty: 1, unitRu: 'шт', unitAr: 'كيس', unitEn: 'pcs', icon: '🧊' },
      ],
    },
    {
      slug: 'packaging-supplies',
      nameAr: 'التغليف والورقيات والأكياس',
      nameRu: 'Упаковка и хозтовары',
      nameEn: 'Packaging & Supplies',
      icon: '🛍️',
      sortOrder: 4,
      products: [
        { nameRu: 'Вилки чёрные', nameAr: 'شوك سوداء', nameEn: 'Black Forks', defaultQty: 200, unitRu: 'шт', unitAr: 'حبة', unitEn: 'pcs', icon: '🍴' },
        { nameRu: 'Мешки майка красные', nameAr: 'أكياس حمراء', nameEn: 'Red T-Shirt Bags', defaultQty: 1, unitRu: 'уп', unitAr: 'ربطة', unitEn: 'pack', icon: '🛍️' },
        { nameRu: 'Мешки майка чёрные', nameAr: 'أكياس سوداء', nameEn: 'Black T-Shirt Bags', defaultQty: 1, unitRu: 'уп', unitAr: 'ربطة', unitEn: 'pack', icon: '🛍️' },
        { nameRu: 'Мешки 15*20', nameAr: 'أكياس 15*20', nameEn: 'Bags 15x20', defaultQty: 1, unitRu: 'уп', unitAr: 'ربطة', unitEn: 'pack', icon: '📦' },
        { nameRu: 'Мешки 26*35', nameAr: 'أكياس 26*35', nameEn: 'Bags 26x35', defaultQty: 1, unitRu: 'уп', unitAr: 'ربطة', unitEn: 'pack', icon: '📦' },
        { nameRu: 'Мусорные пакеты', nameAr: 'أكياس قمامة', nameEn: 'Trash Bags', defaultQty: 1, unitRu: 'уп', unitAr: 'لفة', unitEn: 'roll', icon: '🗑️' },
        { nameRu: 'Пакет бумажный под шаверму и фри', nameAr: 'أكياس ورقية للشاورما والبطاطس', nameEn: 'Paper Bags (Shawarma & Fries)', defaultQty: 1, unitRu: 'уп', unitAr: 'ربطة', unitEn: 'pack', icon: '🥡' },
        { nameRu: 'Перчатки одноразовые', nameAr: 'قفازات للاستخدام الواحد', nameEn: 'Disposable Gloves', defaultQty: 2, unitRu: 'шт', unitAr: 'علبة', unitEn: 'box', icon: '🧤' },
        { nameRu: 'Салфетки', nameAr: 'مناديل', nameEn: 'Napkins', defaultQty: 1, unitRu: 'уп', unitAr: 'ربطة', unitEn: 'pack', icon: '🧻' },
        { nameRu: 'Соусницы 50', nameAr: 'علب صوص 50 مل', nameEn: 'Sauce Cups 50ml', defaultQty: 1, unitRu: 'уп', unitAr: 'ربطة', unitEn: 'pack', icon: '🥣' },
        { nameRu: 'Соусницы 30', nameAr: 'علب صوص 30 مل', nameEn: 'Sauce Cups 30ml', defaultQty: 1, unitRu: 'уп', unitAr: 'ربطة', unitEn: 'pack', icon: '🥣' },
        { nameRu: 'Бумага для питы', nameAr: 'ورق للبيتا', nameEn: 'Pita Paper', defaultQty: 1, unitRu: 'уп', unitAr: 'ربطة', unitEn: 'pack', icon: '📄' },
        { nameRu: 'Бумага обычная для шавермы', nameAr: 'ورق عادي للشاورما', nameEn: 'Regular Shawarma Paper', defaultQty: 1, unitRu: 'уп', unitAr: 'ربطة', unitEn: 'pack', icon: '📄' },
        { nameRu: 'Ланч бокс чёрный', nameAr: 'لانش بوكس أسود', nameEn: 'Black Lunch Box', defaultQty: 1, unitRu: 'уп', unitAr: 'ربطة', unitEn: 'pack', icon: '🍱' },
        { nameRu: 'Фольга большая', nameAr: 'ورق قصدير كبير', nameEn: 'Large Aluminum Foil', defaultQty: 1, unitRu: 'шт', unitAr: 'لفة', unitEn: 'roll', icon: '🧻' },
        { nameRu: 'Кассовая лента', nameAr: 'رول ورق الكاشير', nameEn: 'Cashier Receipt Roll', defaultQty: 1, unitRu: 'уп', unitAr: 'ربطة', unitEn: 'pack', icon: '🧾' },
        { nameRu: 'Мешалки', nameAr: 'أعواد تحريك', nameEn: 'Stirrers', defaultQty: 1, unitRu: 'уп', unitAr: 'علبة', unitEn: 'pack', icon: '🥢' },
        { nameRu: 'Зубочистки', nameAr: 'أعواد أسنان', nameEn: 'Toothpicks', defaultQty: 1, unitRu: 'уп', unitAr: 'علبة', unitEn: 'pack', icon: '🪥' },
        { nameRu: 'Стаканы для кофе 0.2', nameAr: 'أكواب قهوة 0.2', nameEn: 'Coffee Cups 0.2L', defaultQty: 1, unitRu: 'уп', unitAr: 'ربطة', unitEn: 'pack', icon: '☕' },
        { nameRu: 'Крышки 0.2', nameAr: 'أغطية أكواب 0.2', nameEn: 'Cup Lids 0.2L', defaultQty: 1, unitRu: 'уп', unitAr: 'ربطة', unitEn: 'pack', icon: '⭕' },
        { nameRu: 'Мыло для посуды', nameAr: 'سائل جلي للأواني', nameEn: 'Dishwashing Soap', defaultQty: 1, unitRu: 'шт', unitAr: 'عبوة', unitEn: 'pcs', icon: '🫧' },
      ],
    },
  ];

  const existingCategories = await prisma.category.count();
  if (existingCategories === 0) {
    for (const cat of categoriesData) {
      const createdCat = await prisma.category.create({
        data: {
          slug: cat.slug,
          nameAr: cat.nameAr,
          nameRu: cat.nameRu,
          nameEn: cat.nameEn,
          icon: cat.icon,
          sortOrder: cat.sortOrder,
        },
      });

      await prisma.product.createMany({
        data: cat.products.map((p, idx) => ({
          categoryId: createdCat.id,
          nameAr: p.nameAr,
          nameRu: p.nameRu,
          nameEn: p.nameEn,
          defaultQty: p.defaultQty,
          unitAr: p.unitAr,
          unitRu: p.unitRu,
          unitEn: p.unitEn,
          icon: p.icon,
          sortOrder: idx + 1,
        })),
      });
    }
  }

  // Seed default menu items for any branch that has 0 menu items
  const allBranches = await prisma.branch.findMany();
  const defaultMenu = [
    { nameRu: 'Шаверма классическая', nameAr: 'شاورما كلاسيك', nameEn: 'Classic Shawarma', price: 250, sortOrder: 1 },
    { nameRu: 'Шаверма в пите', nameAr: 'شاورما في بيتا', nameEn: 'Pita Shawarma', price: 230, sortOrder: 2 },
    { nameRu: 'Шаверма сырная', nameAr: 'شاورما بالجبن', nameEn: 'Cheese Shawarma', price: 280, sortOrder: 3 },
    { nameRu: 'Картофель фри', nameAr: 'بطاطس مقلية', nameEn: 'French Fries', price: 140, sortOrder: 4 },
    { nameRu: 'Напиток 0.5', nameAr: 'مشروب 0.5', nameEn: 'Drink 0.5L', price: 100, sortOrder: 5 },
  ];

  for (const b of allBranches) {
    const count = await prisma.branchMenuItem.count({ where: { branchId: b.id } });
    if (count === 0) {
      await prisma.branchMenuItem.createMany({
        data: defaultMenu.map((m) => ({
          branchId: b.id,
          nameRu: m.nameRu,
          nameAr: m.nameAr,
          nameEn: m.nameEn,
          price: m.price,
          sortOrder: m.sortOrder,
        })),
      });
    }
  }

  console.log('✅ Database seeded successfully.');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
