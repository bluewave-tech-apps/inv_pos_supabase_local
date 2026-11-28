import { CreateBrandInputSchema } from '../../src/modules/products/schemas/brand.schema.ts'
import { CreateCategoryInputSchema } from '../../src/modules/products/schemas/category.schema.ts'

export interface CatalogCategoryLeafDef {
  code: string
  name: string
  nameAr: string
  description: string
  sortOrder: number
}

export interface CatalogCategoryParentDef {
  code: string
  name: string
  nameAr: string
  description: string
  sortOrder: number
  subcategories: readonly CatalogCategoryLeafDef[]
}

export interface CatalogBrandDef {
  code: string
  name: string
  nameAr: string
  description: string
  website?: string
}

export interface CatalogValidationSummary {
  parentCategoryCount: number
  leafCategoryCount: number
  totalCategoryCount: number
  brandCount: number
}

/**
 * Curated 20 parent departments x 4 leaf subcategories = 100 bilingual (EN/AR) categories.
 */
export const CATALOG_100_CATEGORIES: readonly CatalogCategoryParentDef[] = [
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
        code: 'CAT-MEAT-DELI',
        name: 'Processed & Cold Cut Meats',
        nameAr: 'مصنعات اللحوم واللانشون واللحوم الباردة',
        description: 'Egyptian beef luncheon, smoked beef pastrami (basterma), turkey breast, and sausages',
        sortOrder: 3,
      },
      {
        code: 'CAT-MEAT-SEAF',
        name: 'Frozen & Fresh Seafood',
        nameAr: 'الأسماك والمأكولات البحرية',
        description: 'Nile tilapia (Bolty), Mediterranean sea bass (Qarous), sea bream (Denis), and shrimp',
        sortOrder: 4,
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
        code: 'CAT-BAKE-BISC',
        name: 'Biscuits, Wafers & Crackers',
        nameAr: 'البسكويت والويفر والمقرمشات',
        description: 'Tea biscuits, chocolate wafers, salted pretzel sticks, and savory snack crackers',
        sortOrder: 3,
      },
      {
        code: 'CAT-BAKE-CHOC',
        name: 'Chocolates & Candies',
        nameAr: 'الشوكولاتة والسكاكر والحلويات',
        description: 'Milk chocolate bars, dark chocolate, hazelnut pralines, gummy bears, and mint drops',
        sortOrder: 4,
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
        code: 'CAT-MOBI-HEAD',
        name: 'Wireless Earbuds & Headphones',
        nameAr: 'سماعات البلوتوث وسماعات الرأس',
        description: 'True Wireless (TWS) noise-cancelling earbuds, over-ear studio headphones, and sports earphones',
        sortOrder: 4,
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
        code: 'CAT-APPA-SHOE',
        name: 'Footwear, Sneakers & Formal Shoes',
        nameAr: 'الأحذية الرياضية والكلاسيكية',
        description: 'Cushioned running shoes, classic leather formal shoes, sandals, slippers, and loafers',
        sortOrder: 4,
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
] as const

/**
 * Curated 100 local Egyptian retail brands aligned with the category taxonomy.
 */
export const CATALOG_100_BRANDS: readonly CatalogBrandDef[] = [
  // DAIRY, CHEESE & JUICES (1-15)
  {
    code: 'BRD-JUHAYNA',
    name: 'Juhayna',
    nameAr: 'جهينة',
    description: 'Leading Egyptian dairy, yogurt, rayeb, and pure fruit juice manufacturer established in 1983.',
    website: 'https://www.juhayna.com',
  },
  {
    code: 'BRD-LAMAR',
    name: 'Lamar Egypt',
    nameAr: 'لمار مصر',
    description: 'Premium Egyptian 100% pure milk and juice brand produced directly from Alexandria Agriculture farm.',
    website: 'https://www.lamaregypt.com',
  },
  {
    code: 'BRD-DOMTY',
    name: 'Domty',
    nameAr: 'دومتي',
    description: 'Premier Egyptian white cheese, mozzarella, baked snacks, and juice producer (Arabian Food Industries).',
    website: 'https://www.domty.org',
  },
  {
    code: 'BRD-OBOURLAND',
    name: 'Obour Land',
    nameAr: 'عبور لاند',
    description: 'Renowned Egyptian tetra-pak white cheese, processed cheese, and dairy beverage producer.',
    website: 'https://www.obourland.com',
  },
  {
    code: 'BRD-KATILO',
    name: 'Katilo Cheese',
    nameAr: 'جبنة قتيلو',
    description: 'Historic Damietta traditional cheese maker specializing in Roumi, Barameeli, and aged Mish cheese since 1910.',
    website: 'https://www.katilo.com',
  },
  {
    code: 'BRD-DINAFARMS',
    name: 'Dina Farms',
    nameAr: 'مزارع دينا',
    description: 'Egypt’s largest private fresh dairy producer, pasteurized fresh milk, yogurt, and artisanal cheeses.',
    website: 'https://www.dinafarms.com',
  },
  {
    code: 'BRD-FARAGALLA',
    name: 'Faragalla',
    nameAr: 'فرج الله',
    description: 'Major Alexandrian FMCG conglomerate producing juices, processed meats, tomato paste, and canned foods.',
    website: 'https://www.faragalla.com',
  },
  {
    code: 'BRD-GREENLAND',
    name: 'Green Land',
    nameAr: 'جرين لاند',
    description: 'Egyptian dairy producer renowned for feta cheese, processed cheese spreads, and cooking cream.',
    website: 'https://www.greenlandegypt.com',
  },
  {
    code: 'BRD-PANDA',
    name: 'Panda Cheese',
    nameAr: 'جبنة باندا',
    description: 'Arab Dairy brand celebrated for cheddar, mozzarella blocks, processed spreads, and triangle cheeses.',
    website: 'https://www.arabdairy.com',
  },
  {
    code: 'BRD-BEYTI',
    name: 'Beyti',
    nameAr: 'بيتي',
    description: 'Major joint venture Egyptian dairy producer of Beyti milk, Greek yogurt, and Beyti Tropicana juices.',
    website: 'https://www.beytiegypt.com',
  },
  {
    code: 'BRD-BARAKA',
    name: 'Baraka Water',
    nameAr: 'مياه بركة',
    description: 'Egyptian natural mineral water sourced from deep natural artesian wells in the Nile Delta.',
    website: 'https://www.barakawater.com',
  },
  {
    code: 'BRD-SIWA',
    name: 'Siwa Water',
    nameAr: 'مياه سيوة',
    description: 'Pure natural oasis mineral water bottled directly from the Siwa natural spring reserves.',
    website: 'https://www.siwawater.com',
  },
  {
    code: 'BRD-HAYAT',
    name: 'Hayat Water',
    nameAr: 'مياه حياة',
    description: 'Natural mineral spring water originating from the pristine underground aquifers of Siwa Oasis.',
    website: 'https://www.hayatwater.com',
  },
  {
    code: 'BRD-SAFI',
    name: 'Safi Water',
    nameAr: 'مياه صافي',
    description: 'Pure natural table mineral water sourced from pristine natural springs in Egypt.',
    website: 'https://www.safiwater.com',
  },
  {
    code: 'BRD-FLOWATER',
    name: 'Flo Natural Water',
    nameAr: 'مياه فلو الطبيعية',
    description: 'Contemporary Egyptian bottled natural mineral water brand with micro-filtration purity.',
    website: 'https://www.flowater-eg.com',
  },

  // FOOD STAPLES, OILS, RICE & PASTA (16-32)
  {
    code: 'BRD-HALWANI',
    name: 'Halwani Bros',
    nameAr: 'حلواني إخوان',
    description: 'Authoritative food manufacturer of Halawa, tahina, fruit jams, maamoul, and processed meats.',
    website: 'https://www.halwani.com.eg',
  },
  {
    code: 'BRD-CRYSTAL',
    name: 'Crystal Oils & Ghee',
    nameAr: 'زيوت وسمن كريستال',
    description: 'Egypt’s #1 premium cooking corn oil, sunflower oil, and golden plant butter ghee brand.',
    website: 'https://www.crystaloils.com',
  },
  {
    code: 'BRD-ALASEEL',
    name: 'Al-Aseel Oil',
    nameAr: 'زيت الأصيل',
    description: 'High-purity Egyptian corn and sunflower cooking oil brand by Arma Group.',
    website: 'https://www.armagroup.com',
  },
  {
    code: 'BRD-ALSULTAN',
    name: 'Al-Sultan Ghee',
    nameAr: 'سمن السلطان',
    description: 'Traditional Egyptian aromatic natural butter and premium vegetable ghee.',
    website: 'https://www.alsultan-eg.com',
  },
  {
    code: 'BRD-ELMALEKA',
    name: 'El-Maleka Pasta',
    nameAr: 'مكرونة الملكة',
    description: 'Egypt’s most widely consumed durum wheat pasta brand, crafted by Savola Foods Egypt.',
    website: 'https://www.savola.com',
  },
  {
    code: 'BRD-REGINA',
    name: 'Regina Pasta',
    nameAr: 'مكرونة ريجينا',
    description: 'Premium 100% durum wheat semolina pasta and flour producer in Egypt since 1988.',
    website: 'https://www.reginapasta.com',
  },
  {
    code: 'BRD-ITALIANO',
    name: 'Italiano Pasta',
    nameAr: 'مكرونة إيطاليانو',
    description: 'Gourmet high-protein Egyptian semolina pasta with authentic bronze-cut shapes.',
    website: 'https://www.savolafoods.com',
  },
  {
    code: 'BRD-ALSAAHA-PASTA',
    name: 'Al-Saaha Pasta',
    nameAr: 'مكرونة الساعة',
    description: 'Popular everyday Egyptian pasta line known for quick boiling consistency and value.',
    website: 'https://www.alsaa-food.com',
  },
  {
    code: 'BRD-ALDOHA',
    name: 'Al-Doha',
    nameAr: 'الضحى',
    description: 'Top-tier brand for Egyptian camolino rice, sorted lentils, beans, fava, sugar, and flour.',
    website: 'https://www.aldohafood.com',
  },
  {
    code: 'BRD-ALSAAHA-RICE',
    name: 'Al-Saaha Rice',
    nameAr: 'أرز الساعة',
    description: 'Pre-washed extra-clean premium Egyptian round grain white rice.',
    website: 'https://www.alsaa-rice.com',
  },
  {
    code: 'BRD-HARVEST',
    name: 'Harvest Foods',
    nameAr: 'هارفست للأغذية',
    description: 'Pioneer of ready-to-eat Egyptian fava beans (Foul), tomato pastes, and canned vegetables.',
    website: 'https://www.harvest-foods.com',
  },
  {
    code: 'BRD-BAWADI',
    name: 'Bawadi',
    nameAr: 'البوادي',
    description: 'Beloved Egyptian producer of sesame tahini, halawa bars, black honey molasses, and fruit jams.',
    website: 'https://www.bawadifoods.com',
  },
  {
    code: 'BRD-ELRASHIDI',
    name: 'El-Rashidi El-Mizan',
    nameAr: 'الرشيدي الميزان',
    description: 'Iconic Egyptian sweet sesame halawa and pure tahini manufacturer established in 1889.',
    website: 'https://www.elrashidi.com',
  },
  {
    code: 'BRD-ISIS-ORGANIC',
    name: 'ISIS Organic',
    nameAr: 'إيزيس للمنتجات العضوية',
    description: 'Sekem Group pioneer in certified organic herbal infusions, honey, oils, and bio-cereals.',
    website: 'https://www.sekem.com',
  },
  {
    code: 'BRD-GIARDINO',
    name: 'Giardino',
    nameAr: 'جياردينو',
    description: 'High-quality Egyptian tomato paste, gourmet pasta sauces, ketchup, and condiments.',
    website: 'https://www.giardino-eg.com',
  },
  {
    code: 'BRD-ALWATANIA',
    name: 'Al-Watania Poultry',
    nameAr: 'دواجن الوطنية',
    description: 'Large-scale poultry production company offering fresh, chilled, and processed halal chickens.',
    website: 'https://www.alwatania-egypt.com',
  },
  {
    code: 'BRD-MONTANA',
    name: 'Montana Frozen Foods',
    nameAr: 'خضروات مونتانا',
    description: 'Famous Egyptian frozen molokhia, okra, green peas, and peeled fava beans producer.',
    website: 'https://www.montana-eg.com',
  },

  // CONFECTIONERY, BISCUITS & SNACKS (33-52)
  {
    code: 'BRD-CORONA',
    name: 'Corona Chocolate',
    nameAr: 'شوكولاتة كورونا',
    description: 'Historic Egyptian chocolate and confectionery company founded in Ismailia in 1919.',
    website: 'https://www.corona-egypt.com',
  },
  {
    code: 'BRD-COVERTINA',
    name: 'Covertina',
    nameAr: 'كوفرتينا',
    description: 'Egyptian chocolate bars, hazelnut pralines, cocoa products, and dragee candies.',
    website: 'https://www.covertina.com',
  },
  {
    code: 'BRD-BISCOMISR',
    name: 'Bisco Misr',
    nameAr: 'بسكو مصر',
    description: 'Classic Egyptian bakery brand known for Luxor biscuits, tea cookies, date rolls, and wafers.',
    website: 'https://www.biscomisr.com',
  },
  {
    code: 'BRD-ELSHAMADAN',
    name: 'El-Shamadan',
    nameAr: 'الشمعدان',
    description: 'Celebrated Egyptian manufacturer of chocolate wafers, tea biscuits, and sandwich cookies.',
    website: 'https://www.elshamadan.com',
  },
  {
    code: 'BRD-BIMBO',
    name: 'Bimbo Egypt',
    nameAr: 'بيمبو مصر',
    description: 'Traditional chocolate-coated layered biscuit beloved across generations in Egypt.',
    website: 'https://www.corona-egypt.com/bimbo',
  },
  {
    code: 'BRD-EDITA',
    name: 'Edita Food Industries',
    nameAr: 'إيديتا للصناعات الغذائية',
    description: 'Market leader in packaged snack foods including croissants, cakes, wafers, and rusks.',
    website: 'https://www.edita.com.eg',
  },
  {
    code: 'BRD-MOLTO',
    name: 'Molto',
    nameAr: 'مولتو',
    description: 'The premier Egyptian packaged croissant brand with sweet chocolate, hazelnut, and cheese fillings.',
    website: 'https://www.edita.com.eg/brands/molto',
  },
  {
    code: 'BRD-BAKEROLZ',
    name: 'Bake Rolz',
    nameAr: 'بيك رولز',
    description: 'Egypt’s top-selling baked crispy wheat snack seasoned with salt, cheese, ketchup, and spices.',
    website: 'https://www.edita.com.eg/brands/bake-rolz',
  },
  {
    code: 'BRD-FRESKA',
    name: 'Freska',
    nameAr: 'فريكا',
    description: 'Crunchy wafer snack bars with chocolate, vanilla, and hazelnut cream coatings.',
    website: 'https://www.edita.com.eg/brands/freska',
  },
  {
    code: 'BRD-TODO',
    name: 'Todo Cakes',
    nameAr: 'تودو كيك',
    description: 'Fluffy sponge cake snacks, chocolate-covered brownies, and creamy layered mini-cakes.',
    website: 'https://www.edita.com.eg/brands/todo',
  },
  {
    code: 'BRD-TIGER-CHIPSY',
    name: 'Tiger Chips (Egypt Foods)',
    nameAr: 'شيبس تايجر',
    description: 'Flagship natural potato chips brand with rich Egyptian flavors (chili & lemon, kebab, cheese).',
    website: 'https://www.egyptfoodsgroup.com',
  },
  {
    code: 'BRD-FOX',
    name: 'Fox Chips',
    nameAr: 'فوكس شيبس',
    description: 'Crispy kettle-style and corrugated potato chips produced with natural sunflower oil in Egypt.',
    website: 'https://www.foxchips.com',
  },
  {
    code: 'BRD-SPUDS',
    name: 'Spuds Chips',
    nameAr: 'سبادز شيبس',
    description: 'Modern Egyptian artisan thick-cut gourmet potato crisps in contemporary urban flavors.',
    website: 'https://www.spudsegypt.com',
  },
  {
    code: 'BRD-ABUAUF',
    name: 'Abu Auf',
    nameAr: 'أبو عوف',
    description: 'Premium Egyptian lifestyle gourmet retail brand for roasted nuts, specialty coffee, and healthy snacks.',
    website: 'https://www.abuauf.com',
  },
  {
    code: 'BRD-ELABD',
    name: 'El-Abd Bakery',
    nameAr: 'حلواني العبد',
    description: 'Celebrated historic downtown Cairo oriental pastry, kahk, ice cream, and bakery house founded in 1950.',
    website: 'https://www.elabdbakery.com',
  },
  {
    code: 'BRD-TSEPPAS',
    name: 'Tseppas',
    nameAr: 'تسيباس',
    description: 'High-end Egyptian-Greek pastry house established in 1912 crafting oriental and western desserts.',
    website: 'https://www.tseppas.com',
  },
  {
    code: 'BRD-SALESUCRE',
    name: 'Sale Sucre',
    nameAr: 'سالي سوكريه',
    description: 'French and oriental dessert patisserie chain crafting birthday cakes, tarts, and gateaux in Egypt.',
    website: 'https://www.salesucre.com',
  },
  {
    code: 'BRD-MONGINIS',
    name: 'Monginis Egypt',
    nameAr: 'مونجيني مصر',
    description: 'Ubiquitous bakery chain specializing in customized celebration cakes, savories, and chocolates.',
    website: 'https://www.monginisbakery.com',
  },
  {
    code: 'BRD-MANDARINE-KOUEIDER',
    name: 'Mandarine Koueider',
    nameAr: 'ماندرين قويدر',
    description: 'Famous oriental confectionery maker known for authentic Damascus Kunafa, Basbousa, and ice creams.',
    website: 'https://www.mandarinekoueider.com',
  },
  {
    code: 'BRD-TBS',
    name: 'The Bakery Shop (TBS)',
    nameAr: 'تي بي إس',
    description: 'Artisanal modern bakery chain offering freshly baked European sourdough, croissants, and coffees.',
    website: 'https://www.tbsegypt.com',
  },

  // TEA, COFFEE & BEVERAGES (53-65)
  {
    code: 'BRD-ELAROSA-TEA',
    name: 'El-Arosa Tea',
    nameAr: 'شاي العروسة',
    description: 'The indisputable #1 black tea brand across Egypt, renowned for robust taste and distinctive red packaging.',
    website: 'https://www.elarosateagroup.com',
  },
  {
    code: 'BRD-ALJAWHARA',
    name: 'Al-Jawhara Tea',
    nameAr: 'شاي الجوهرة',
    description: 'Heritage Egyptian blended black tea brand favored for pure leaf aroma and value.',
    website: 'https://www.aljawharatea.com',
  },
  {
    code: 'BRD-ROYAL-TEA',
    name: 'Royal Tea & Herbs',
    nameAr: 'أعشاب شاي رويال',
    description: 'Egypt’s premier natural medicinal herbs, chamomile, peppermint, anise, and diet regime teas.',
    website: 'https://www.royalherbs.com.eg',
  },
  {
    code: 'BRD-SHAHEEN-COFFEE',
    name: 'Shaheen Coffee',
    nameAr: 'بن شاهين',
    description: 'Leading Egyptian roaster producing authentic Turkish coffee blends with green cardamom since 1937.',
    website: 'https://www.shaheencoffee.com',
  },
  {
    code: 'BRD-ABDELMAABOUD',
    name: 'Abdel Maaboud Coffee',
    nameAr: 'بن عبد المعبود',
    description: 'Legendary Bab El-Louq roaster crafting dark and medium roast spiced Turkish coffee in Egypt.',
    website: 'https://www.abdelmaaboud.com',
  },
  {
    code: 'BRD-ELOROUBA',
    name: 'El-Orouba Coffee',
    nameAr: 'بن العروبة',
    description: 'Renowned Alexandria master coffee grinder offering classic Turkish, French, and espresso blends.',
    website: 'https://www.eloroubacoffee.com',
  },
  {
    code: 'BRD-BRAZILIAN-COFFEE',
    name: 'Brazilian Coffee Stores',
    nameAr: 'البن البرازيلي',
    description: 'Historical Cairo and Alexandria coffee retailer established in 1929 serving fresh roasted beans.',
    website: 'https://www.braziliancoffee.com.eg',
  },
  {
    code: 'BRD-SPIRO-SPATHIS',
    name: 'Spiro Spathis',
    nameAr: 'سبيرو سباتس',
    description: 'Historical Egyptian carbonated soft drink icon founded in 1920, celebrated for lemon and apple sodas.',
    website: 'https://www.spirospathis.com',
  },
  {
    code: 'BRD-V7',
    name: 'V7 Drinks',
    nameAr: 'مشروبات في سفن',
    description: 'Modern Egyptian sparkling carbonated beverage in sleek aluminum cans with fruit essence.',
    website: 'https://www.v7drinks.com',
  },
  {
    code: 'BRD-SINACOLA',
    name: 'Sina Cola',
    nameAr: 'سينا كولا',
    description: 'Domestic Egyptian carbonated soda brand popular for classic cola, orange, and apple flavors.',
    website: 'https://www.sinacola.com',
  },
  {
    code: 'BRD-KAZOUZA',
    name: 'Kazouza',
    nameAr: 'كازوزة للمشروبات',
    description: 'Retro Egyptian bottled cider, sodas, and carbonated beverages reviving traditional flavors.',
    website: 'https://www.kazouza.com',
  },
  {
    code: 'BRD-DOUBLEDARE',
    name: 'Double Dare Drinks',
    nameAr: 'مشروبات دبل دير',
    description: 'Egyptian carbonated energy, malt, and flavored refreshers line.',
    website: 'https://www.doubledare.com.eg',
  },
  {
    code: 'BRD-FRUTO-JUICE',
    name: 'Frutoz',
    nameAr: 'عصائر فروتوز',
    description: 'Egyptian natural juice nectar brand offering mango, guava, and cocktail blends.',
    website: 'https://www.frutoz.com.eg',
  },

  // MEAT, BUTCHERY & FROZEN (66-72)
  {
    code: 'BRD-ATYAB',
    name: 'Atyab Meat',
    nameAr: 'لحوم أطياب',
    description: 'Market leader in processed beef burger patties, luncheon rolls, hotdogs, and chicken strips.',
    website: 'https://www.atyabfoods.com',
  },
  {
    code: 'BRD-KOKI',
    name: 'Koki (Americana Egypt)',
    nameAr: 'كوكي للدواجن',
    description: 'Authoritative Egyptian poultry processor offering frozen crunchy chicken fillets, nuggets, and tenders.',
    website: 'https://www.koki.com.eg',
  },
  {
    code: 'BRD-ELLHEEMY',
    name: 'El-Lheemy',
    nameAr: 'اللحيمي',
    description: 'Premium Egyptian beef charcuterie, pastrami, frankfurters, and gourmet cold luncheon cuts.',
    website: 'https://www.ellheemy.com',
  },
  {
    code: 'BRD-MEATLAND',
    name: 'Meatland',
    nameAr: 'ميت لاند',
    description: 'Established producer of frozen beef burger patties, kofta skewers, and beef sausages in Egypt.',
    website: 'https://www.meatland.com.eg',
  },
  {
    code: 'BRD-BASMA',
    name: 'Basma Frozen Foods',
    nameAr: 'خضروات بسمة',
    description: 'Egypt’s top exporter and domestic supplier of flash-frozen green vegetables and molokhia leaves.',
    website: 'https://www.basma.com.eg',
  },
  {
    code: 'BRD-SHAHIA',
    name: 'Shahia',
    nameAr: 'شهية للأغذية',
    description: 'Egyptian manufacturer of frozen samosa pastries, spring rolls, and minced beef delicacies.',
    website: 'https://www.shahia.com.eg',
  },
  {
    code: 'BRD-BOODY-FOODS',
    name: 'Boody Foods',
    nameAr: 'لحوم بودي',
    description: 'Egyptian meat and poultry processing brand serving retail and restaurant chains nationwide.',
    website: 'https://www.boodyfoods.com',
  },

  // CONSUMER ELECTRONICS & APPLIANCES (73-84)
  {
    code: 'BRD-ELARABY',
    name: 'El-Araby Group',
    nameAr: 'مجموعة العربي',
    description: 'Egypt’s industrial titan manufacturing home appliances, electronics, and LED solutions since 1964.',
    website: 'https://www.elarabygroup.com',
  },
  {
    code: 'BRD-TORNADO',
    name: 'Tornado Appliances',
    nameAr: 'تورنيدو للأجهزة',
    description: 'Flagship brand of El-Araby Group producing smart TVs, kitchen appliances, fans, and vacuum cleaners.',
    website: 'https://www.elarabygroup.com/tornado',
  },
  {
    code: 'BRD-FRESH',
    name: 'Fresh Electric',
    nameAr: 'فريش إليكتريك',
    description: 'Leading Egyptian home appliances maker producing gas cookers, refrigerators, deep freezers, and air conditioners.',
    website: 'https://www.fresh.com.eg',
  },
  {
    code: 'BRD-KIRIAZI',
    name: 'Kiriazi',
    nameAr: 'كريازي للصناعات الهندسية',
    description: 'Household name in Egyptian cooling appliances, heavy-duty no-frost refrigerators, and washing machines.',
    website: 'https://www.kiriazi.com',
  },
  {
    code: 'BRD-UNIONAIRE',
    name: 'Unionaire',
    nameAr: 'يونيون إير للتكييفات',
    description: 'Major Egyptian manufacturer of split air conditioning units, smart TVs, and kitchen gas stoves.',
    website: 'https://www.unionaire.com',
  },
  {
    code: 'BRD-OLYMPIC',
    name: 'Olympic Electric',
    nameAr: 'أوليمبيك إليكتريك',
    description: 'Egypt’s top historical electric water heaters and gas boiler appliances manufacturer.',
    website: 'https://www.olympicelectric.com',
  },
  {
    code: 'BRD-ELSEWEDY',
    name: 'Elsewedy Electric',
    nameAr: 'السويدي إليكتريك',
    description: 'Global Egyptian engineering giant producing energy-efficient LED lighting, cables, and electrical switches.',
    website: 'https://www.elsewedyelectric.com',
  },
  {
    code: 'BRD-VENUS',
    name: 'Venus Electric',
    nameAr: 'فينوس للإضاءة والليد',
    description: 'Egypt’s most widespread household LED lamps, emergency lights, and smart power sockets manufacturer.',
    website: 'https://www.venuselectric.com',
  },
  {
    code: 'BRD-JAC',
    name: 'Jac Electronics',
    nameAr: 'جاك للإلكترونيات والشاشات',
    description: 'Egyptian manufacturer of accessible LED smart televisions, blenders, and home audio systems.',
    website: 'https://www.jacegypt.com',
  },
  {
    code: 'BRD-ATA',
    name: 'ATA Electronics',
    nameAr: 'إيه تي إيه للإلكترونيات',
    description: 'Egyptian electronic manufacturer of value-oriented smart LED screens and household kitchen appliances.',
    website: 'https://www.ataelectronics.com',
  },
  {
    code: 'BRD-ULTRA',
    name: 'Ultra Electronics Egypt',
    nameAr: 'شاشات وأجهزة ألترا',
    description: 'Egyptian consumer electronics brand producing smart 4K displays and domestic appliances.',
    website: 'https://www.ultra-eg.com',
  },
  {
    code: 'BRD-EGYLUX',
    name: 'Egylux Lighting',
    nameAr: 'إيجي لوكس للإنارة',
    description: 'Egyptian commercial and architectural LED fixtures, spotlights, and industrial lamps.',
    website: 'https://www.egylux.com',
  },

  // PERSONAL CARE, HYGIENE & CHEMICALS (85-93)
  {
    code: 'BRD-EVA',
    name: 'Eva Cosmetics',
    nameAr: 'إيفا كوزماتكس',
    description: 'Pioneering Egyptian pharmaceutical cosmetics brand (Eva Collagen, Eva Skin Clinic, Eva Glycerin).',
    website: 'https://www.eva-cosmetics.com',
  },
  {
    code: 'BRD-OXI',
    name: 'Oxi Detergent (Arma)',
    nameAr: 'مسحوق أوكسي',
    description: 'Egypt’s leading automatic laundry detergent powder and gel brand with German formulation.',
    website: 'https://www.armagroup.com/oxi',
  },
  {
    code: 'BRD-FIBA',
    name: 'Fiba Dishwashing',
    nameAr: 'فيبا لغسيل الأطباق',
    description: 'Top Egyptian concentrated lemon dishwashing liquid with intense grease-cutting power.',
    website: 'https://www.fibaclean.com',
  },
  {
    code: 'BRD-ZEINA',
    name: 'Zeina Tissues',
    nameAr: 'مناديل زينة',
    description: 'Egypt’s household name in 100% virgin pulp facial tissues, kitchen paper towels, and toilet rolls.',
    website: 'https://www.zeinagroup.com',
  },
  {
    code: 'BRD-LUNA',
    name: 'Luna PAC',
    nameAr: 'لونا لمستحضرات التجميل',
    description: 'Celebrated Egyptian cosmetics and skincare producer known for Emami hair products and Luna creams.',
    website: 'https://www.luna-pac.com',
  },
  {
    code: 'BRD-FIVEFIVES',
    name: 'Five Fives',
    nameAr: 'خمس خمسات',
    description: 'Historic Egyptian baby powder, talcum, petroleum jelly, and family hygienic care brand.',
    website: 'https://www.fivefives.com.eg',
  },
  {
    code: 'BRD-SMOKERS',
    name: 'Smokers Toothpaste',
    nameAr: 'معجون أسنان سموكرز',
    description: 'Specialty stain-removing dental tooth powder and toothpastes developed by Eva Pharma.',
    website: 'https://www.eva-cosmetics.com/oral-care',
  },
  {
    code: 'BRD-NEFERTARI',
    name: 'Nefertari Body Care',
    nameAr: 'نفرتاري للمنتجات الطبيعية',
    description: 'Authentic 100% organic Egyptian olive oil soaps, camel milk creams, and raw botanical cosmetics.',
    website: 'https://www.nefertaribodycare.com',
  },
  {
    code: 'BRD-BUBBLZZ',
    name: 'Bubblzz Organic',
    nameAr: 'بابلز للعناية الطبيعية',
    description: 'Contemporary artisanal Egyptian handmade bath bombs, chemical-free body scrubs, and shampoos.',
    website: 'https://www.bubblzzeg.com',
  },

  // APPAREL, TEXTILES & FOOTWEAR (94-100)
  {
    code: 'BRD-COTTONIL',
    name: 'Cottonil',
    nameAr: 'قطونيل مصر',
    description: 'Giant Egyptian underwear, loungewear, and socks manufacturer made from pure Egyptian cotton.',
    website: 'https://www.cottonil.com',
  },
  {
    code: 'BRD-DICE',
    name: 'Dice Underwear',
    nameAr: 'دايس للملابس القطنية',
    description: 'Major Egyptian publicly traded manufacturer of premium casual knitwear and cotton undershirts.',
    website: 'https://www.diceunderwear.com',
  },
  {
    code: 'BRD-JIL',
    name: 'Jil Casuals',
    nameAr: 'جيل للملابس القطنية',
    description: 'Popular everyday Egyptian knitwear, t-shirts, innerwear, and sleepwear line.',
    website: 'https://www.jilwear.com',
  },
  {
    code: 'BRD-MOBACO',
    name: 'Mobaco Cottons',
    nameAr: 'موباكو للأقطان',
    description: 'High-end Egyptian cotton polo shirts, linen shirts, chinos, and winter knitwear maker since 1974.',
    website: 'https://www.mobaco.com',
  },
  {
    code: 'BRD-CONCRETE',
    name: 'Concrete Fashion',
    nameAr: 'كونكريت للأزياء الراقية',
    description: 'Prestigious Egyptian tailored formal suits, Italian fabrics, and luxury smart casual wear for men.',
    website: 'https://www.concrete.com.eg',
  },
  {
    code: 'BRD-TOWNTEAM',
    name: 'Town Team',
    nameAr: 'تاون تيم للملابس الرجالية',
    description: 'Widespread Egyptian retail fashion chain providing trendy streetwear, denim, and jackets for youth.',
    website: 'https://www.townteam.com',
  },
  {
    code: 'BRD-MISR-MEHALLA',
    name: 'Misr Spinning & Weaving (El-Mahalla)',
    nameAr: 'مصر للغزل والنسيج - المحلة الكبرى',
    description: 'The historic bedrock of Egyptian long-staple cotton bed linen, plush towels, and woven fabrics since 1927.',
    website: 'https://www.egypttextile.com',
  },
] as const

function assertUniqueUppercaseCode(
  code: string,
  seen: Set<string>,
  entityLabel: string,
): void {
  const normalized = code.trim().toUpperCase()
  if (code !== normalized) {
    throw new Error(`${entityLabel} code "${code}" must be trimmed and uppercase ("${normalized}").`)
  }
  if (seen.has(normalized)) {
    throw new Error(`Duplicate ${entityLabel} code detected: "${normalized}".`)
  }
  seen.add(normalized)
}

function assertBilingual(name: string, nameAr: string, code: string, entityLabel: string): void {
  if (!name.trim()) {
    throw new Error(`${entityLabel} "${code}" is missing English name.`)
  }
  if (!nameAr.trim()) {
    throw new Error(`${entityLabel} "${code}" is missing Arabic nameAr.`)
  }
}

/**
 * Validates exact counts, code uniqueness, bilingual coverage, and Zod schema parity.
 */
export function validateCatalog100Datasets(): CatalogValidationSummary {
  if (CATALOG_100_CATEGORIES.length !== 20) {
    throw new Error(`Expected 20 parent categories, found ${CATALOG_100_CATEGORIES.length}.`)
  }

  const categoryCodes = new Set<string>()
  let leafCategoryCount = 0

  for (const parent of CATALOG_100_CATEGORIES) {
    assertUniqueUppercaseCode(parent.code, categoryCodes, 'category')
    assertBilingual(parent.name, parent.nameAr, parent.code, 'category')
    CreateCategoryInputSchema.parse({
      code: parent.code,
      name: parent.name,
      nameAr: parent.nameAr,
      description: parent.description,
      imageUrl: null,
      sortOrder: parent.sortOrder,
      isActive: true,
    })

    if (parent.subcategories.length !== 4) {
      throw new Error(
        `Parent category "${parent.code}" must have exactly 4 subcategories, found ${parent.subcategories.length}.`,
      )
    }

    for (const leaf of parent.subcategories) {
      assertUniqueUppercaseCode(leaf.code, categoryCodes, 'category')
      assertBilingual(leaf.name, leaf.nameAr, leaf.code, 'category')
      CreateCategoryInputSchema.parse({
        code: leaf.code,
        name: leaf.name,
        nameAr: leaf.nameAr,
        description: leaf.description,
        imageUrl: null,
        sortOrder: leaf.sortOrder,
        isActive: true,
      })
      leafCategoryCount++
    }
  }

  const totalCategoryCount = CATALOG_100_CATEGORIES.length + leafCategoryCount
  if (totalCategoryCount !== 100) {
    throw new Error(`Expected 100 total categories, found ${totalCategoryCount}.`)
  }

  if (CATALOG_100_BRANDS.length !== 100) {
    throw new Error(`Expected 100 brands, found ${CATALOG_100_BRANDS.length}.`)
  }

  const brandCodes = new Set<string>()
  for (const brand of CATALOG_100_BRANDS) {
    assertUniqueUppercaseCode(brand.code, brandCodes, 'brand')
    assertBilingual(brand.name, brand.nameAr, brand.code, 'brand')
    CreateBrandInputSchema.parse({
      code: brand.code,
      name: brand.name,
      nameAr: brand.nameAr,
      description: brand.description,
      logoUrl: null,
      website: brand.website ?? null,
      isActive: true,
    })
  }

  return {
    parentCategoryCount: CATALOG_100_CATEGORIES.length,
    leafCategoryCount,
    totalCategoryCount,
    brandCount: CATALOG_100_BRANDS.length,
  }
}
