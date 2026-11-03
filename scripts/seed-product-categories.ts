import 'dotenv/config'
import { prisma } from '../src/lib/db/prisma.ts'

export interface CategorySeedDef {
  code: string
  name: string
  nameAr: string
  description: string
  sortOrder: number
  subcategories?: {
    code: string
    name: string
    nameAr: string
    description: string
    sortOrder: number
  }[]
}

export const CATEGORIES_SEED_DATA: CategorySeedDef[] = [
  {
    code: 'CAT-FOOD-GROC',
    name: 'Food & Packaged Groceries',
    nameAr: 'المواد الغذائية والتموينية',
    description: 'Staple pantry groceries, dry food, cooking essentials, and packaged goods',
    sortOrder: 10,
    subcategories: [
      {
        code: 'CAT-GROC-RICE',
        name: 'Rice, Pasta & Grains',
        nameAr: 'الأرز والمكرونة والحبوب',
        description: 'Egyptian & imported rice, pasta shapes, lentils, bulgur, and dry legumes',
        sortOrder: 1,
      },
      {
        code: 'CAT-GROC-OIL',
        name: 'Cooking Oils & Ghee',
        nameAr: 'زيوت الطهي والسمن',
        description: 'Corn oil, sunflower oil, pure olive oil, natural & vegetable ghee',
        sortOrder: 2,
      },
      {
        code: 'CAT-GROC-CANN',
        name: 'Canned & Preserved Foods',
        nameAr: 'الأغذية المعلبة والمحفوظة',
        description: 'Fava beans (Foul), tuna, canned sweetcorn, tomato paste, and mushrooms',
        sortOrder: 3,
      },
      {
        code: 'CAT-GROC-SPIC',
        name: 'Sauces, Condiments & Spices',
        nameAr: 'الصلصات والتوابل والبهارات',
        description: 'Table salt, black pepper, Egyptian spice mixes, mayonnaise, and hot sauces',
        sortOrder: 4,
      },
      {
        code: 'CAT-GROC-BAKE',
        name: 'Sugar, Flour & Baking Supplies',
        nameAr: 'السكر والدقيق ومستلزمات الخبز',
        description: 'Refined cane sugar, all-purpose flour, yeast, baking powder, and vanilla',
        sortOrder: 5,
      },
      {
        code: 'CAT-GROC-CERE',
        name: 'Breakfast Cereals & Spreads',
        nameAr: 'حبوب الإفطار ومربيات ودهانات الطعام',
        description: 'Corn flakes, oats, chocolate spreads, fruit jams, and halawa tahinia',
        sortOrder: 6,
      },
    ],
  },
  {
    code: 'CAT-FRESH-PROD',
    name: 'Fresh Produce & Organics',
    nameAr: 'الخضروات والفواكه الطازجة',
    description: 'Farm-fresh vegetables, seasonal Egyptian fruits, herbs, and organic produce',
    sortOrder: 20,
    subcategories: [
      {
        code: 'CAT-PROD-VEG',
        name: 'Fresh Vegetables',
        nameAr: 'خضروات طازجة',
        description: 'Potatoes, tomatoes, onions, garlic, cucumbers, zucchini, and peppers',
        sortOrder: 1,
      },
      {
        code: 'CAT-PROD-FRUIT',
        name: 'Fresh Fruits',
        nameAr: 'فواكه طازجة',
        description: 'Egyptian oranges, mangoes, bananas, apples, grapes, strawberries, and dates',
        sortOrder: 2,
      },
      {
        code: 'CAT-PROD-HERB',
        name: 'Fresh Herbs & Leafy Greens',
        nameAr: 'أعشاب وخضروات ورقية',
        description: 'Parsley, coriander, mint, dill, molokhia leaves, spinach, and lettuce',
        sortOrder: 3,
      },
      {
        code: 'CAT-PROD-ORGA',
        name: 'Organic & Hydroponic Produce',
        nameAr: 'منتجات عضوية وزراعة مائية',
        description: 'Certified organic vegetables, microgreens, and pesticide-free greenhouse fruits',
        sortOrder: 4,
      },
    ],
  },
  {
    code: 'CAT-MEAT-POULT',
    name: 'Butchery, Meat & Poultry',
    nameAr: 'اللحوم والدواجن والأسماك',
    description: 'Fresh Egyptian meat cuts, poultry, processed deli charcuterie, and seafood',
    sortOrder: 30,
    subcategories: [
      {
        code: 'CAT-MEAT-BEEF',
        name: 'Fresh Beef & Veal',
        nameAr: 'لحم بقري وعجالي طازج',
        description: 'Egyptian baladi beef cuts, minced beef, steaks, cubes, and marrow bones',
        sortOrder: 1,
      },
      {
        code: 'CAT-MEAT-CHICK',
        name: 'Fresh Poultry & Chicken',
        nameAr: 'دواجن ودجاج طازج',
        description: 'Whole chicken, breast fillets (shish tawook/panee), thighs, and chicken wings',
        sortOrder: 2,
      },
      {
        code: 'CAT-MEAT-LAMB',
        name: 'Fresh Lamb & Mutton',
        nameAr: 'لحوم ضأن وماعز',
        description: 'Fresh baladi lamb ribs, shoulder, leg chops, and kebab cuts',
        sortOrder: 3,
      },
      {
        code: 'CAT-MEAT-DELI',
        name: 'Processed & Cold Cut Meats',
        nameAr: 'مصنعات اللحوم واللانشون واللحوم الباردة',
        description: 'Egyptian beef luncheon, smoked beef pastrami (basterma), turkey breast, and sausages',
        sortOrder: 4,
      },
      {
        code: 'CAT-MEAT-SEAF',
        name: 'Frozen & Fresh Seafood',
        nameAr: 'الأسماك والمأكولات البحرية',
        description: 'Nile tilapia (Bolty), Mediterranean sea bass (Qarous), sea bream (Denis), and shrimp',
        sortOrder: 5,
      },
    ],
  },
  {
    code: 'CAT-DAIR-EGGS',
    name: 'Dairy, Eggs & Chilled',
    nameAr: 'منتجات الألبان والبيض والمبردات',
    description: 'Pasteurized milk, artisan cheeses, yogurt, butter, and farm eggs',
    sortOrder: 40,
    subcategories: [
      {
        code: 'CAT-DAIR-MILK',
        name: 'Fresh & UHT Milk',
        nameAr: 'الحليب الطازج والمعقم',
        description: 'Whole milk, skimmed milk, lactose-free milk, and chocolate/strawberry milk',
        sortOrder: 1,
      },
      {
        code: 'CAT-DAIR-WCHE',
        name: 'White & Traditional Cheeses',
        nameAr: 'الجبن الأبيض والفيتا والقريش',
        description: 'Egyptian feta, Istanbul cheese, Barameeli, cottage cheese (Quraish), and Mish',
        sortOrder: 2,
      },
      {
        code: 'CAT-DAIR-YCHE',
        name: 'Hard & Yellow Cheeses',
        nameAr: 'الأجبان الصفراء والرومي والشيدر',
        description: 'Egyptian Roumi cheese, imported Dutch Gouda, cheddar blocks, and mozzarella',
        sortOrder: 3,
      },
      {
        code: 'CAT-DAIR-YOGU',
        name: 'Yogurt & Labneh',
        nameAr: 'الزبادي واللبنة والرايب',
        description: 'Plain yogurt, Greek yogurt, fruit yogurt cups, Rayeb fermented milk, and labneh',
        sortOrder: 4,
      },
      {
        code: 'CAT-DAIR-EGGB',
        name: 'Fresh Eggs & Pure Butter',
        nameAr: 'البيض الطازج والزبدة الطبيعية',
        description: 'White & brown table eggs, baladi free-range eggs, natural cow & buffalo butter',
        sortOrder: 5,
      },
    ],
  },
  {
    code: 'CAT-BEV-DRINK',
    name: 'Beverages & Hot Drinks',
    nameAr: 'المشروبات والمشروبات الساخنة',
    description: 'Egyptian tea, specialty coffee, bottled mineral water, juices, and sodas',
    sortOrder: 50,
    subcategories: [
      {
        code: 'CAT-BEV-TEA',
        name: 'Egyptian Tea & Herbal Infusions',
        nameAr: 'الشاي المصري والأعشاب الساخنة',
        description: 'Black tea dust & leaf, Earl Grey, anise, hibiscus (Karkadeh), and peppermint',
        sortOrder: 1,
      },
      {
        code: 'CAT-BEV-COFF',
        name: 'Specialty Coffee & Beans',
        nameAr: 'القهوة المختصة والبن والنسكافيه',
        description: 'Egyptian Turkish coffee with cardamom, espresso beans, and instant coffee jars',
        sortOrder: 2,
      },
      {
        code: 'CAT-BEV-WATR',
        name: 'Bottled Mineral & Spring Water',
        nameAr: 'المياه المعدنية والمياه الغازية',
        description: 'Still natural water bottles (600ml, 1.5L, 19L carboys), and sparkling water',
        sortOrder: 3,
      },
      {
        code: 'CAT-BEV-JUIC',
        name: 'Fresh & Packaged Juices',
        nameAr: 'العصائر الطازجة والمعلبة',
        description: 'Mango nectar, guava, orange juice, apple, cocktail, and unsweetened fresh juices',
        sortOrder: 4,
      },
      {
        code: 'CAT-BEV-SOFT',
        name: 'Carbonated Soft Drinks',
        nameAr: 'المياه الغازية والمشروبات المنعشة',
        description: 'Cola, lemon-lime sodas, orange sodas, tonic, and zero-sugar carbonated drinks',
        sortOrder: 5,
      },
      {
        code: 'CAT-BEV-ENER',
        name: 'Energy & Sports Drinks',
        nameAr: 'مشروبات الطاقة والرياضة',
        description: 'Electrolyte hydration sports drinks, vitamin-infused energy cans, and malt beverages',
        sortOrder: 6,
      },
    ],
  },
  {
    code: 'CAT-BAKE-CONF',
    name: 'Bakery & Confectionery',
    nameAr: 'المخبوزات والحلويات',
    description: 'Fresh breads, oriental pastries, cakes, biscuits, wafers, and chocolates',
    sortOrder: 60,
    subcategories: [
      {
        code: 'CAT-BAKE-BRED',
        name: 'Fresh Breads & Flatbreads',
        nameAr: 'الخبز البلدي والفينو والمخبوزات الطازجة',
        description: 'Baladi flatbread, fino rolls, toast bread, pita, burger buns, and baguettes',
        sortOrder: 1,
      },
      {
        code: 'CAT-BAKE-EAST',
        name: 'Oriental Pastries & Sweets',
        nameAr: 'الحلويات الشرقية والكنافة والبسبوسة',
        description: 'Kunafa, Basbousa with almonds, Baklava, Ghorayeba, Kahk, and Zalabia',
        sortOrder: 2,
      },
      {
        code: 'CAT-BAKE-WEST',
        name: 'Western Cakes & Tarts',
        nameAr: 'الكيك والتورتات والمعجنات الغربية',
        description: 'Gateaux slices, birthday celebration cakes, croissants, pate, and Danish pastries',
        sortOrder: 3,
      },
      {
        code: 'CAT-BAKE-BISC',
        name: 'Biscuits, Wafers & Crackers',
        nameAr: 'البسكويت والويفر والمقرمشات',
        description: 'Tea biscuits, chocolate wafers, salted pretzel sticks, and savory snack crackers',
        sortOrder: 4,
      },
      {
        code: 'CAT-BAKE-CHOC',
        name: 'Chocolates & Candies',
        nameAr: 'الشوكولاتة والسكاكر والحلويات',
        description: 'Milk chocolate bars, dark chocolate, hazelnut pralines, gummy bears, and mint drops',
        sortOrder: 5,
      },
    ],
  },
  {
    code: 'CAT-PERS-CARE',
    name: 'Personal Care & Hygiene',
    nameAr: 'العناية الشخصية والنظافة',
    description: 'Hair care, skin health, oral hygiene, soaps, body sprays, and men’s grooming',
    sortOrder: 70,
    subcategories: [
      {
        code: 'CAT-PERS-HAIR',
        name: 'Hair Care & Shampoos',
        nameAr: 'العناية بالشعر والشامبو والبلسم',
        description: 'Anti-dandruff shampoo, conditioners, hair oil baths, serums, and styling gels',
        sortOrder: 1,
      },
      {
        code: 'CAT-PERS-SKIN',
        name: 'Skin Care & Moisturizers',
        nameAr: 'العناية بالبشرة والكريمات المرطبة',
        description: 'Hydrating body lotions, face creams, sunscreens SPF 50+, and lip care balms',
        sortOrder: 2,
      },
      {
        code: 'CAT-PERS-ORAL',
        name: 'Oral Care & Toothpastes',
        nameAr: 'العناية بالفم والأسنان',
        description: 'Fluoride toothpastes, soft/medium toothbrushes, dental floss, and antiseptic mouthwashes',
        sortOrder: 3,
      },
      {
        code: 'CAT-PERS-BATH',
        name: 'Bath Soaps & Body Washes',
        nameAr: 'صابون الاستحمام وغسول الجسم',
        description: 'Bar soaps, liquid hand washes, refreshing shower gels, and bath loofahs',
        sortOrder: 4,
      },
      {
        code: 'CAT-PERS-DEOD',
        name: 'Deodorants & Body Sprays',
        nameAr: 'مزيلات العرق ومعطرات الجسم',
        description: 'Roll-on 48h antiperspirants, deodorant body sprays, and fine fragrance mists',
        sortOrder: 5,
      },
      {
        code: 'CAT-PERS-MEN',
        name: 'Men’s Shaving & Grooming',
        nameAr: 'مستلزمات الحلاقة والعناية بالرجال',
        description: 'Disposable razor cartridges, shaving foams, after-shave balms, and beard oils',
        sortOrder: 6,
      },
    ],
  },
  {
    code: 'CAT-BABY-CARE',
    name: 'Baby & Child Care',
    nameAr: 'مستلزمات الرضع والأطفال',
    description: 'Baby diapers, wipes, infant nutrition formula, gentle bath items, and accessories',
    sortOrder: 80,
    subcategories: [
      {
        code: 'CAT-BABY-DIAP',
        name: 'Diapers & Wet Wipes',
        nameAr: 'حفاضات الأطفال والمناديل المبللة',
        description: 'Newborn to junior size diapers, training pants, and hypoallergenic pure water wipes',
        sortOrder: 1,
      },
      {
        code: 'CAT-BABY-FOOD',
        name: 'Baby Food & Formula Milk',
        nameAr: 'أغذية وحليب الأطفال الرضع',
        description: 'Infant formula stages 1-3, organic cereal purees, teething biscuits, and fruit jars',
        sortOrder: 2,
      },
      {
        code: 'CAT-BABY-BATH',
        name: 'Baby Bath & Gentle Lotions',
        nameAr: 'شامبو ومستحضرات استحمام الأطفال',
        description: 'Tear-free baby shampoo, baby moisturizing oil, diaper rash barrier creams, and powder',
        sortOrder: 3,
      },
      {
        code: 'CAT-BABY-FEED',
        name: 'Bottles, Pacifiers & Nursing',
        nameAr: 'ببرونات ولهايات وأدوات إطعام الأطفال',
        description: 'BPA-free feeding bottles, silicone pacifiers, sterilizers, breast pumps, and training cups',
        sortOrder: 4,
      },
    ],
  },
  {
    code: 'CAT-HOUS-CLEA',
    name: 'Household & Cleaning Supplies',
    nameAr: 'المنظفات المنزلية وأدوات العناية',
    description: 'Laundry detergents, surface cleaners, dishwashers, paper products, and fresheners',
    sortOrder: 90,
    subcategories: [
      {
        code: 'CAT-CLEA-LAUN',
        name: 'Laundry Detergents & Conditioners',
        nameAr: 'مساحيق ومنعمات الملابس',
        description: 'Automatic washing machine powder, liquid detergent gel, fabric softeners, and stain removers',
        sortOrder: 1,
      },
      {
        code: 'CAT-CLEA-DISH',
        name: 'Dishwashing Liquids & Tablets',
        nameAr: 'سوائل وأقراص غسيل الأطباق',
        description: 'Lemon hand dishwashing liquid, dishwasher all-in-1 tablets, rinse aids, and scrub sponges',
        sortOrder: 2,
      },
      {
        code: 'CAT-CLEA-SURF',
        name: 'Floor & Surface Disinfectants',
        nameAr: 'منظفات ومطهرات الأرضيات والأسطح',
        description: 'Chlorine bleach, pine disinfectant liquids, glass cleaners, and degreaser spray',
        sortOrder: 3,
      },
      {
        code: 'CAT-CLEA-PAPE',
        name: 'Paper Towels, Napkins & Tissues',
        nameAr: 'المناديل الورقية والمحارم ومناشف المطبخ',
        description: 'Facial tissue boxes, kitchen paper rolls, multi-ply toilet rolls, and table napkins',
        sortOrder: 4,
      },
      {
        code: 'CAT-CLEA-AIRF',
        name: 'Air Fresheners & Scent Diffusers',
        nameAr: 'معطرات الجو وفواحات الروائح',
        description: 'Aerosol room air sprays, electric plugin fragrance units, reed diffusers, and incense (Bakhoor)',
        sortOrder: 5,
      },
      {
        code: 'CAT-CLEA-TOOL',
        name: 'Brooms, Mops & Garbage Bags',
        nameAr: 'المكانس والمساحات وأكياس القمامة',
        description: 'Heavy-duty garbage bags (30L/70L), microfibre floor mops, buckets, and dusting brushes',
        sortOrder: 6,
      },
    ],
  },
  {
    code: 'CAT-ELEC-APPL',
    name: 'Consumer Electronics & Appliances',
    nameAr: 'الأجهزة الإلكترونية والمنزلية',
    description: 'Kitchen appliances, refrigerators, laundry machines, televisions, and climate units',
    sortOrder: 100,
    subcategories: [
      {
        code: 'CAT-ELEC-KITC',
        name: 'Small Kitchen Appliances',
        nameAr: 'أجهزة المطبخ الكهربائية الصغيرة',
        description: 'Air fryers, electric kettles, blenders, food processors, microwaves, and toasters',
        sortOrder: 1,
      },
      {
        code: 'CAT-ELEC-FRIG',
        name: 'Refrigerators & Deep Freezers',
        nameAr: 'الثلاجات وأجهزة الديب فريزر',
        description: 'No-frost refrigerators (14-24 cu. ft), inverter cooling, chest freezers, and upright units',
        sortOrder: 2,
      },
      {
        code: 'CAT-ELEC-WASH',
        name: 'Washing Machines & Dryers',
        nameAr: 'الغسالات والمجففات',
        description: 'Front-load washing machines (7-10kg), top-load washers, and condenser tumble dryers',
        sortOrder: 3,
      },
      {
        code: 'CAT-ELEC-TVAD',
        name: 'Smart TVs & Sound Systems',
        nameAr: 'الشاشات الذكية وأنظمة الصوت والمسرح المنزلي',
        description: '4K UHD Smart TVs (43" to 75"), OLED screens, soundbars with subwoofers, and home audio',
        sortOrder: 4,
      },
      {
        code: 'CAT-ELEC-CLIM',
        name: 'Air Conditioners & Electric Fans',
        nameAr: 'التكييفات والمراوح وأجهزة التدفئة',
        description: 'Split air conditioning units (1.5HP to 3HP), inverter energy savers, and pedestal fans',
        sortOrder: 5,
      },
      {
        code: 'CAT-ELEC-VACU',
        name: 'Vacuum Cleaners & Garment Steamers',
        nameAr: 'المكانس الكهربائية ومكاوي البخار',
        description: 'Bagged & bagless canister vacuums, robotic vacuums, cordless sticks, and vertical steamers',
        sortOrder: 6,
      },
    ],
  },
  {
    code: 'CAT-MOBI-TECH',
    name: 'Mobiles, Tablets & IT Gear',
    nameAr: 'الهواتف المحمولة وتكنولوجيا المعلومات',
    description: 'Smartphones, portable tablets, fast chargers, protective accessories, and audio gear',
    sortOrder: 110,
    subcategories: [
      {
        code: 'CAT-MOBI-SMAR',
        name: 'Smart Phones',
        nameAr: 'الهواتف الذكية الحديثة',
        description: 'Flagship and mid-range 5G Android & iOS smartphones with dual SIM capability',
        sortOrder: 1,
      },
      {
        code: 'CAT-MOBI-TABL',
        name: 'Tablets & iPads',
        nameAr: 'الأجهزة اللوحية والآيباد',
        description: 'Touchscreen graphic tablets, iPads, Android tablets, and kids educational tablets',
        sortOrder: 2,
      },
      {
        code: 'CAT-MOBI-CHRG',
        name: 'Fast Chargers & Power Banks',
        nameAr: 'الشواحن السريعة وبطاريات الشحن المتنقلة',
        description: 'GaN 65W wall chargers, magnetic wireless docks, and high-capacity 20,000mAh power banks',
        sortOrder: 3,
      },
      {
        code: 'CAT-MOBI-CASE',
        name: 'Screen Protectors & Phone Cases',
        nameAr: 'جرابات الحماية ولاصقات الشاشات',
        description: 'Tempered glass privacy screen guards, shockproof silicone cases, and leather wallet folios',
        sortOrder: 4,
      },
      {
        code: 'CAT-MOBI-HEAD',
        name: 'Wireless Earbuds & Headphones',
        nameAr: 'سماعات البلوتوث وسماعات الرأس',
        description: 'True Wireless (TWS) noise-cancelling earbuds, over-ear studio headphones, and sports earphones',
        sortOrder: 5,
      },
      {
        code: 'CAT-MOBI-CABL',
        name: 'PC Accessories, Mice & Cables',
        nameAr: 'كابلات التوصيل وملحقات الحواسيب',
        description: 'USB-C to Lightning cords, HDMI 2.1 cables, wireless optical mice, and mechanical keyboards',
        sortOrder: 6,
      },
    ],
  },
  {
    code: 'CAT-APPA-FASH',
    name: 'Apparel, Fashion & Footwear',
    nameAr: 'الملابس والأزياء والأحذية',
    description: 'Men’s clothing, women’s modest fashion, children’s wear, sportswear, and footwear',
    sortOrder: 120,
    subcategories: [
      {
        code: 'CAT-APPA-MENS',
        name: 'Men’s Apparel & Casual Wear',
        nameAr: 'الملابس الرجالية والكاجوال',
        description: 'Cotton t-shirts, polo shirts, denim jeans, chinos, formal dress shirts, and jackets',
        sortOrder: 1,
      },
      {
        code: 'CAT-APPA-WOMS',
        name: 'Women’s Fashion & Modest Attire',
        nameAr: 'الأزياء النسائية والملابس المحتشمة',
        description: 'Abayas, casual tunics, dresses, hijabs, scarves, blouses, and trousers',
        sortOrder: 2,
      },
      {
        code: 'CAT-APPA-KIDS',
        name: 'Children’s & Toddlers Clothing',
        nameAr: 'ملابس الأطفال والمواليد',
        description: 'Baby onesies, toddler sets, boys graphic tees, girls party dresses, and sleepwear',
        sortOrder: 3,
      },
      {
        code: 'CAT-APPA-SPRT',
        name: 'Sportswear & Training Kits',
        nameAr: 'الملابس والأطقم الرياضية',
        description: 'Breathable dry-fit gym tops, running leggings, tracksuits, football jerseys, and shorts',
        sortOrder: 4,
      },
      {
        code: 'CAT-APPA-SHOE',
        name: 'Footwear, Sneakers & Formal Shoes',
        nameAr: 'الأحذية الرياضية والكلاسيكية',
        description: 'Cushioned running shoes, classic leather formal shoes, sandals, slippers, and loafers',
        sortOrder: 5,
      },
      {
        code: 'CAT-APPA-BAGS',
        name: 'Bags, Backpacks & Leather Wallets',
        nameAr: 'الحقائب وحقائب الظهر والمحافظ الجلدية',
        description: 'Waterproof laptop backpacks, women’s leather handbags, crossbody bags, and genuine leather wallets',
        sortOrder: 6,
      },
    ],
  },
  {
    code: 'CAT-HOME-KITC',
    name: 'Home, Kitchenware & Dining',
    nameAr: 'الأدوات المنزلية ومستلزمات المطبخ',
    description: 'Cookware, dinnerware, food storage, Egyptian cotton linens, and home styling',
    sortOrder: 130,
    subcategories: [
      {
        code: 'CAT-HOME-COOK',
        name: 'Cookware Sets & Frying Pans',
        nameAr: 'أواني وقدور الطهي والحلل الجرانيت',
        description: 'Non-stick granite cookware sets, stainless steel pots, pressure cookers, and woks',
        sortOrder: 1,
      },
      {
        code: 'CAT-HOME-TABL',
        name: 'Dinnerware, Glasses & Cutlery',
        nameAr: 'أطقم المائدة والزجاجيات والملاعق',
        description: 'Porcelain dinner plate sets, crystal water tumblers, tea glasses, and stainless steel flatware',
        sortOrder: 2,
      },
      {
        code: 'CAT-HOME-STOR',
        name: 'Food Storage & Lunch Boxes',
        nameAr: 'علب حفظ الطعام واللانش بوكس',
        description: 'Airtight glass containers, thermal food flasks, meal prep plastic sets, and water bottles',
        sortOrder: 3,
      },
      {
        code: 'CAT-HOME-LNN',
        name: 'Egyptian Cotton Linens & Towels',
        nameAr: 'المفروشات والمناشف من القطن المصري',
        description: '100% Egyptian long-staple cotton bed sheets, duvet covers, bathrobes, and plush towels',
        sortOrder: 4,
      },
      {
        code: 'CAT-HOME-DECO',
        name: 'Home Decoration & Wall Lighting',
        nameAr: 'ديكورات المنزل والتابلوهات والإضاءة',
        description: 'Decorative wall clocks, framed art canvas prints, aroma candles, vases, and accent rugs',
        sortOrder: 5,
      },
    ],
  },
  {
    code: 'CAT-TOOL-HARD',
    name: 'Hardware, Power Tools & Electrical',
    nameAr: 'العدد والأدوات والمستلزمات الصناعية',
    description: 'Power tools, hand toolsets, cables, LED fixtures, plumbing hardware, and adhesives',
    sortOrder: 140,
    subcategories: [
      {
        code: 'CAT-TOOL-POWR',
        name: 'Power Tools, Drills & Grinders',
        nameAr: 'المعدات الكهربائية والشنيورات والصواريخ',
        description: 'Impact hammer drills, cordless screwdrivers, angle grinders, jigsaw cutters, and heat guns',
        sortOrder: 1,
      },
      {
        code: 'CAT-TOOL-HAND',
        name: 'Hand Tools, Screwdrivers & Wrenches',
        nameAr: 'العدد اليدوية والمفكات والمفاتيح',
        description: 'Adjustable spanners, claw hammers, precision screwdriver sets, pliers, and tape measures',
        sortOrder: 2,
      },
      {
        code: 'CAT-TOOL-ELEC',
        name: 'Electrical Wires, Plugs & Switches',
        nameAr: 'الأسلاك والمقابس والمفاتيح الكهربائية',
        description: 'Single/multicore copper wires, gang electrical wall outlets, safety breakers, and extensions',
        sortOrder: 3,
      },
      {
        code: 'CAT-TOOL-LEDL',
        name: 'LED Bulbs & Lighting Fixtures',
        nameAr: 'لمبات وكشافات الليد الموفرة',
        description: 'Energy-efficient LED bulbs (E27, GU10), spotlight ceiling fixtures, and floodlights',
        sortOrder: 4,
      },
      {
        code: 'CAT-TOOL-PLUM',
        name: 'Plumbing Fixtures & Faucets',
        nameAr: 'مستلزمات السباكة والخلاطات والمحابس',
        description: 'Mixer water taps, flexible hose pipes, valves, PVC fittings, and water filter cartridges',
        sortOrder: 5,
      },
      {
        code: 'CAT-TOOL-PAIN',
        name: 'Adhesives, Sealants & Paint Supplies',
        nameAr: 'الدهانات واللواصق ومعجون السليكون',
        description: 'Silicone sealants, epoxy glue, masking tapes, acrylic wall emulsion, and paint rollers',
        sortOrder: 6,
      },
    ],
  },
  {
    code: 'CAT-STAT-OFFI',
    name: 'Stationery & Office Supplies',
    nameAr: 'الأدوات المكتبية والمدرسية',
    description: 'Copier paper, notebooks, pens, filing folders, school bags, and fine art materials',
    sortOrder: 150,
    subcategories: [
      {
        code: 'CAT-STAT-PAPR',
        name: 'Copy Paper & Printing Cartridges',
        nameAr: 'ورق الطباعة والتصوير وأحبار الطابعات',
        description: 'A4 white copier paper (80gsm reams), thermal POS receipt rolls, and printer ink bottles',
        sortOrder: 1,
      },
      {
        code: 'CAT-STAT-NOTE',
        name: 'Notebooks, Agendas & Planners',
        nameAr: 'الكشاكيل والأجندات ومفكرات التخطيط',
        description: 'Hardcover executive agendas, spiral wire notebooks, sticky notes, and school copybooks',
        sortOrder: 2,
      },
      {
        code: 'CAT-STAT-PENS',
        name: 'Writing Pens, Highlighters & Markers',
        nameAr: 'أقلام الحبر والرصاص وأقلام التظليل',
        description: 'Gel ink pens, ballpoint blue/black pens, fluorescent highlighters, and whiteboard markers',
        sortOrder: 3,
      },
      {
        code: 'CAT-STAT-FILE',
        name: 'Desk Organizers & Archiving Folders',
        nameAr: 'ملفات الأرشفة وحوافظ المستندات ومنظمات المكاتب',
        description: 'Lever arch box files, plastic envelope folders, staplers, paperclips, and desk pen stands',
        sortOrder: 4,
      },
      {
        code: 'CAT-STAT-ARTS',
        name: 'School Bags & Fine Art Supplies',
        nameAr: 'الحقائب المدرسية وأدوات الرسم والفنون',
        description: 'Ergonomic school trolley bags, pencil cases, watercolor sets, sketchbooks, and oil pastels',
        sortOrder: 5,
      },
    ],
  },
  {
    code: 'CAT-HEAL-WELL',
    name: 'Health, Wellness & First Aid',
    nameAr: 'الصحة والعافية والإسعافات',
    description: 'First aid kits, antiseptic dressings, vitamins, and clinical diagnostic monitors',
    sortOrder: 160,
    subcategories: [
      {
        code: 'CAT-HEAL-FAID',
        name: 'First Aid Kits & Medical Bandages',
        nameAr: 'حقائب الإسعافات الأولية والشاش الطبي',
        description: 'Emergency travel medical kits, sterile gauze pads, adhesive plaster strips, and burn creams',
        sortOrder: 1,
      },
      {
        code: 'CAT-HEAL-ANTI',
        name: 'Antiseptics & Medical Face Masks',
        nameAr: 'المطهرات الطبية والكمامات الصحية',
        description: '70% ethyl alcohol sanitizing sprays, povidone iodine, medical face masks, and surgical gloves',
        sortOrder: 2,
      },
      {
        code: 'CAT-HEAL-VITA',
        name: 'Nutritional Supplements & Vitamins',
        nameAr: 'الفيتامينات والمكملات الغذائية',
        description: 'Vitamin C effervescent tablets, Vitamin D3, Omega-3 fish oils, Zinc, and multivitamins',
        sortOrder: 3,
      },
      {
        code: 'CAT-HEAL-DEVI',
        name: 'Blood Pressure & Glucose Meters',
        nameAr: 'أجهزة قياس الضغط ونسبة السكر والحرارة',
        description: 'Digital upper-arm blood pressure monitors, blood glucose test kits, strips, and infrared thermometers',
        sortOrder: 4,
      },
    ],
  },
  {
    code: 'CAT-AUTO-CARE',
    name: 'Automotive Accessories & Maintenance',
    nameAr: 'مستلزمات وصيانة السيارات',
    description: 'Engine oils, brake fluids, car washes, interior electronics mounts, and tire tools',
    sortOrder: 170,
    subcategories: [
      {
        code: 'CAT-AUTO-OILS',
        name: 'Engine Motor Oils & Brake Fluids',
        nameAr: 'زيوت المحركات وسوائل الفرامل',
        description: 'Fully synthetic motor oils (5W-30, 5W-40), radiator coolant fluids, and transmission oil',
        sortOrder: 1,
      },
      {
        code: 'CAT-AUTO-WASH',
        name: 'Car Shampoos & Polishing Waxes',
        nameAr: 'سوائل غسيل وتلميع السيارات',
        description: 'Concentrated car wash shampoo, dashboard shine sprays, tire gloss foam, and microfiber towels',
        sortOrder: 2,
      },
      {
        code: 'CAT-AUTO-ACCS',
        name: 'Mobile Mounts & Interior Accessories',
        nameAr: 'حوامل الهواتف والإكسسوارات الداخلية للسيارات',
        description: 'Magnetic dashboard phone holders, fast car cigarette-lighter chargers, sunshades, and floor mats',
        sortOrder: 3,
      },
      {
        code: 'CAT-AUTO-TIRE',
        name: 'Tire Care Kits & Portable Compressors',
        nameAr: 'مستلزمات الإطارات ومنافخ الهواء الرقمية',
        description: '12V mini electric air compressors, digital pressure gauges, puncture repair kits, and booster cables',
        sortOrder: 4,
      },
    ],
  },
  {
    code: 'CAT-PETS-SUPP',
    name: 'Pet Food & Pet Care Supplies',
    nameAr: 'أطعمة ومستلزمات الحيوانات الأليفة',
    description: 'Cat food, dog food, clumping litter, grooming brushes, and pet accessories',
    sortOrder: 180,
    subcategories: [
      {
        code: 'CAT-PETS-CFOD',
        name: 'Dry & Canned Cat Food',
        nameAr: 'أطعمة القطط الجافة والمعلبة',
        description: 'Premium salmon/chicken dry kibble, gravy pouches, tuna chunks, and dental cat treats',
        sortOrder: 1,
      },
      {
        code: 'CAT-PETS-DFOD',
        name: 'Dry & Wet Dog Food',
        nameAr: 'أطعمة الكلاب الجافة والرطبة',
        description: 'Adult & puppy dry food formula, beef pâté cans, chewable bone treats, and rawhide sticks',
        sortOrder: 2,
      },
      {
        code: 'CAT-PETS-LITT',
        name: 'Cat Litter & Pet Sanitizers',
        nameAr: 'رمال وفضلات القطط ومستحضرات التعقيم',
        description: 'Scented bentonite clumping litter, silica gel crystals, litter trays, scoops, and odor neutralizers',
        sortOrder: 3,
      },
      {
        code: 'CAT-PETS-TOYS',
        name: 'Pet Toys, Leashes & Collars',
        nameAr: 'ألعاب وإكسسوارات وأطواق الحيوانات',
        description: 'Interactive cat teaser wands, scratch posts, durable dog tug ropes, leashes, and feeding bowls',
        sortOrder: 4,
      },
    ],
  },
  {
    code: 'CAT-TOYS-GAME',
    name: 'Toys, Puzzles & Hobbies',
    nameAr: 'ألعاب الأطفال والهوايات',
    description: 'STEM learning toys, family board games, action figures, dolls, and ride-ons',
    sortOrder: 190,
    subcategories: [
      {
        code: 'CAT-TOYS-STEM',
        name: 'Educational & Brain Puzzle Toys',
        nameAr: 'الألعاب التعليمية وتنمية الذكاء للأطفال',
        description: 'Building blocks, robotic science kits, magnetic construction tiles, and alphabet flashcards',
        sortOrder: 1,
      },
      {
        code: 'CAT-TOYS-BORD',
        name: 'Family Board Games & Dominoes',
        nameAr: 'ألعاب الطاولة العائلية والدومينو والشطرنج',
        description: 'Monopoly, Egyptian Tawla (backgammon), chess sets, wooden dominoes, and card games',
        sortOrder: 2,
      },
      {
        code: 'CAT-TOYS-FIGU',
        name: 'Action Figures & Play Dolls',
        nameAr: 'العرائس ومجسمات الشخصيات الكرتونية',
        description: 'Superheroes figures, fashion dolls with accessories, die-cast toy cars, and stuffed plush animals',
        sortOrder: 3,
      },
      {
        code: 'CAT-TOYS-RIDE',
        name: 'Ride-on Cars, Scooters & Bicycles',
        nameAr: 'دراجات الأطفال والسكوتر وسيارات الركوب',
        description: 'Kids 3-wheel kick scooters, pedal tricycles, balance bikes, and rechargeable 12V battery cars',
        sortOrder: 4,
      },
    ],
  },
  {
    code: 'CAT-SPOR-FITN',
    name: 'Sports, Fitness & Outdoor',
    nameAr: 'الرياضة واللياقة البدنية',
    description: 'Dumbbells, gym mats, football gear, racket sports, and camping excursion items',
    sortOrder: 200,
    subcategories: [
      {
        code: 'CAT-SPOR-DUMB',
        name: 'Dumbbells & Strength Training Gear',
        nameAr: 'الدامبلز وأوزان وأجهزة تقوية العضلات',
        description: 'Rubber-coated hex dumbbells, adjustable weight plates, push-up bars, and gym wrist wraps',
        sortOrder: 1,
      },
      {
        code: 'CAT-SPOR-YOGA',
        name: 'Yoga Mats & Stretching Bands',
        nameAr: 'سجادات اليوجا وأحزمة المقاومة الرياضية',
        description: 'Non-slip 6mm TPE yoga mats, resistance loop bands, foam rollers, and gym exercise balls',
        sortOrder: 2,
      },
      {
        code: 'CAT-SPOR-BALL',
        name: 'Footballs & Racket Sports Gear',
        nameAr: 'كرات القدم ومضارب وأدوات التنس والبادل',
        description: 'Size 5 match footballs, padel rackets, carbon tennis racquets, and table tennis bats with balls',
        sortOrder: 3,
      },
      {
        code: 'CAT-SPOR-CAMP',
        name: 'Camping Tents, Coolers & Hiking Gear',
        nameAr: 'خيام التخييم وحافظات التبريد ومستلزمات الرحلات',
        description: 'Waterproof 4-person camping tents, insulated ice boxes, portable camping chairs, and thermos flasks',
        sortOrder: 4,
      },
    ],
  },
]

export async function seedProductCategories() {
  console.log('\n--- Seeding 100+ Hierarchical Product Categories Taxonomy ---')

  const companies = await prisma.company.findMany({
    where: { isActive: true },
  })

  if (companies.length === 0) {
    throw new Error('No active companies found. Run seedFoundation first.')
  }

  let grandTotalParents = 0
  let grandTotalChildren = 0

  for (const company of companies) {
    let totalParents = 0
    let totalChildren = 0

    for (const parentDef of CATEGORIES_SEED_DATA) {
      // 1. Upsert Parent Category
      const parent = await prisma.productCategory.upsert({
        where: {
          companyId_code: {
            companyId: company.id,
            code: parentDef.code,
          },
        },
        update: {
          name: parentDef.name,
          nameAr: parentDef.nameAr,
          description: parentDef.description,
          sortOrder: parentDef.sortOrder,
          isActive: true,
          deletedAt: null,
        },
        create: {
          companyId: company.id,
          code: parentDef.code,
          name: parentDef.name,
          nameAr: parentDef.nameAr,
          description: parentDef.description,
          sortOrder: parentDef.sortOrder,
          isActive: true,
        },
      })
      totalParents++

      // 2. Upsert Subcategories linked to this parent
      if (parentDef.subcategories && parentDef.subcategories.length > 0) {
        for (const subDef of parentDef.subcategories) {
          await prisma.productCategory.upsert({
            where: {
              companyId_code: {
                companyId: company.id,
                code: subDef.code,
              },
            },
            update: {
              parentCategoryId: parent.id,
              name: subDef.name,
              nameAr: subDef.nameAr,
              description: subDef.description,
              sortOrder: subDef.sortOrder,
              isActive: true,
              deletedAt: null,
            },
            create: {
              companyId: company.id,
              parentCategoryId: parent.id,
              code: subDef.code,
              name: subDef.name,
              nameAr: subDef.nameAr,
              description: subDef.description,
              sortOrder: subDef.sortOrder,
              isActive: true,
            },
          })
          totalChildren++
        }
      }
    }
    console.log(`✓ Seeded ${totalParents} Primary & ${totalChildren} Leaf Categories for: ${company.legalName} (${company.code})`)
    grandTotalParents += totalParents
    grandTotalChildren += totalChildren
  }

  console.log(`🎉 Total Category Records Seeded across ${companies.length} Companies: ${grandTotalParents + grandTotalChildren}`)
}

if (process.argv[1]?.endsWith('seed-product-categories.ts')) {
  seedProductCategories()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Category seeding failed:', err)
      process.exit(1)
    })
}

