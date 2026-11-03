import 'dotenv/config'
import { prisma } from '../src/lib/db/prisma.ts'

export interface BrandSeedDef {
  code: string
  name: string
  nameAr: string
  description: string
  website?: string
}

export const EGYPT_100_BRANDS_DATA: BrandSeedDef[] = [
  // ---------------------------------------------------------------------------
  // DAIRY, CHEESE & JUICES (1-15)
  // ---------------------------------------------------------------------------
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

  // ---------------------------------------------------------------------------
  // FOOD STAPLES, OILS, RICE & PASTA (16-32)
  // ---------------------------------------------------------------------------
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

  // ---------------------------------------------------------------------------
  // CONFECTIONERY, BISCUITS & SNACKS (33-52)
  // ---------------------------------------------------------------------------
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

  // ---------------------------------------------------------------------------
  // TEA, COFFEE & BEVERAGES (53-65)
  // ---------------------------------------------------------------------------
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

  // ---------------------------------------------------------------------------
  // MEAT, BUTCHERY & FROZEN (66-72)
  // ---------------------------------------------------------------------------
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

  // ---------------------------------------------------------------------------
  // CONSUMER ELECTRONICS & APPLIANCES (73-84)
  // ---------------------------------------------------------------------------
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

  // ---------------------------------------------------------------------------
  // PERSONAL CARE, HYGIENE & CHEMICALS (85-93)
  // ---------------------------------------------------------------------------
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

  // ---------------------------------------------------------------------------
  // APPAREL, TEXTILES & FOOTWEAR (94-100)
  // ---------------------------------------------------------------------------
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
]

export async function seedEgyptBrands() {
  console.log('\n--- Seeding 100 Most Known Local Brands in Egypt ---')

  // Find all active companies to ensure brands exist regardless of company context
  const companies = await prisma.company.findMany({
    where: { isActive: true },
  })

  if (companies.length === 0) {
    throw new Error('No active companies found. Run seedFoundation first.')
  }

  let totalSeeded = 0

  for (const company of companies) {
    let companyBrandCount = 0
    for (const b of EGYPT_100_BRANDS_DATA) {
      await prisma.brand.upsert({
        where: {
          companyId_code: {
            companyId: company.id,
            code: b.code,
          },
        },
        update: {
          name: b.name,
          nameAr: b.nameAr,
          description: b.description,
          website: b.website || null,
          isActive: true,
          deletedAt: null,
        },
        create: {
          companyId: company.id,
          code: b.code,
          name: b.name,
          nameAr: b.nameAr,
          description: b.description,
          website: b.website || null,
          isActive: true,
        },
      })
      companyBrandCount++
    }
    console.log(`✓ Seeded ${companyBrandCount} Local Brands for Company: ${company.legalName} (${company.code})`)
    totalSeeded += companyBrandCount
  }

  console.log(`🎉 Total Brands Seeded across ${companies.length} Companies: ${totalSeeded}`)
}

if (process.argv[1]?.endsWith('seed-egypt-brands.ts')) {
  seedEgyptBrands()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Brand seeding failed:', err)
      process.exit(1)
    })
}

