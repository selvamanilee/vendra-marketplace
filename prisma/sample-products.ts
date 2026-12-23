import type { SampleArtName } from "./demo-art";

type Attributes = Record<string, string | number>;
/** One line per product: title; price in rupees; details for the category; drawing, if not the section's own. */
type Section = { category: string; art: SampleArtName; details?: (d: string, title: string) => Attributes; lines: string };

const brand = (title: string, known: string[]) => ({ iPhone: "Apple", iPad: "Apple", MacBook: "Apple", Redmi: "Xiaomi" })[title.split(" ")[0]!] ?? known.find((b) => title.startsWith(b)) ?? "Other";
const size = (d: string) => ({ size: d });

const SECTIONS: Record<string, Section[]> = {
  phones: [
    { category: "smartphones", art: "phone", details: (d, t) => ({ brand: brand(t, ["Samsung", "OnePlus", "Realme", "Vivo", "Oppo", "Google", "Motorola", "Nothing"]), storage: d }), lines: `
iPhone 15, blue;56900;128 GB
iPhone 14, midnight;45500;128 GB
iPhone 13, starlight;36900;128 GB
iPhone 12, white;26500;64 GB
iPhone 11, black;19900;64 GB
iPhone SE, third generation;21500;64 GB
Samsung Galaxy S23, cream;34900;256 GB
Samsung Galaxy S22, green;27900;128 GB
Samsung Galaxy A54, violet;19500;128 GB
Samsung Galaxy M34, blue;11900;128 GB
Samsung Galaxy Z Flip 5, mint;47900;256 GB
OnePlus 12, silky black;47500;256 GB
OnePlus 11R, silver;27500;128 GB
OnePlus Nord CE 3, aqua;16900;128 GB
Redmi Note 13 Pro, black;18900;256 GB
Redmi 12, moonstone silver;8200;128 GB
Realme 12 Pro, blue;17900;128 GB
Realme Narzo 60, orange;11500;128 GB
Vivo V29, red;22900;256 GB
Vivo T2x, gold;9400;128 GB
Oppo Reno 11, green;21900;256 GB
Oppo A78, black;11200;128 GB
Google Pixel 8, hazel;42900;128 GB
Google Pixel 7a, charcoal;25900;128 GB
Motorola Edge 50 Fusion, pink;18500;256 GB
Motorola G54, mint;10900;128 GB
Nothing Phone 2, dark grey;28900;256 GB` },
    { category: "tablets", art: "tablet", details: (_, t) => ({ brand: brand(t, ["Samsung", "Lenovo", "Xiaomi"]) }), lines: `
iPad tenth generation, 64 GB, blue;27500
iPad Air with M1 chip, 64 GB;39900
iPad ninth generation, 64 GB, silver;19900
Samsung Galaxy Tab S9 FE with pen;25900
Samsung Galaxy Tab A9, 64 GB;9900
Lenovo Tab M10 Plus, 128 GB;11500
Xiaomi Pad 6, 256 GB, grey;21900
OnePlus Pad Go, 128 GB;13900` },
    { category: "wearables", art: "watch", lines: `
Apple Watch Series 9, 45 mm;28900
Apple Watch SE, 40 mm, starlight;15900
Samsung Galaxy Watch 6, 44 mm;14500
Garmin Forerunner 55 running watch;11900
Amazfit GTS 4 smartwatch, black;8400
Noise ColorFit Pro 4, blue;1600
boAt Wave smartwatch, grey;1200
Fitbit Charge 5 fitness band;6900` },
    { category: "phone-accessories", art: "charger", lines: `
Fast charger, 65 watt, USB-C;1100
Wireless charging pad, 15 watt;900
Power bank, 20000 mAh, black;1250
Braided USB-C cables, pack of three;350
Car phone holder with charger;650
Bluetooth selfie stick with tripod;550
MagSafe charger for iPhone;2400
Travel adapter with four USB ports;800
OTG pen drive, 128 GB;750` },
  ],
  electronics: [
    { category: "laptops", art: "laptop", details: (d, t) => ({ brand: brand(t, ["Dell", "HP", "Lenovo", "Asus", "Acer", "MSI"]), ram: Number(d.split("/")[0]), storageGb: Number(d.split("/")[1]) }), lines: `
MacBook Air with M1 chip, space grey;52900;8/256
MacBook Air with M2 chip, midnight;74900;8/256
MacBook Pro 14 inch with M1 Pro chip;109000;16/512
Dell Latitude 7420 office laptop;38500;16/512
Dell Inspiron 15, silver;29900;8/512
HP Pavilion 14, natural silver;34500;16/512
HP Victus 15 gaming laptop;54900;16/512
Lenovo ThinkPad T14, black;36900;16/512
Lenovo IdeaPad Slim 3;26500;8/512
Asus VivoBook 15 OLED;39900;16/512
Asus ROG Strix G15 gaming laptop;72500;16/1024
Acer Aspire 5, steel grey;27900;8/512
Acer Nitro 5 gaming laptop;48900;16/512
MSI Modern 14, urban silver;31900;8/512` },
    { category: "cameras", art: "camera", details: (_, t) => ({ brand: brand(t, ["Canon", "Nikon", "Sony", "Fujifilm", "Panasonic", "GoPro"]) }), lines: `
Canon EOS 200D II with 18-55 mm lens;42500
Canon EOS R50 mirrorless camera;58900
Canon 50 mm f/1.8 prime lens;6900
Nikon D5600 with two lenses;41900
Nikon Z30 vlogging kit;49500
Sony Alpha a6400 with kit lens;67900
Sony ZV-E10 camera body;46900
Fujifilm X-T30 II, silver;71500
Fujifilm Instax Mini 11, pink;4200
Panasonic Lumix G85 with lens;38900
GoPro Hero 11 with three batteries;24900` },
    { category: "audio", art: "headphones", lines: `
Sony WH-1000XM4 headphones, black;14900
Bose QuietComfort 45 headphones;17900
JBL Tune 760 wireless headphones;3900
Sennheiser HD 450BT headphones;5900
AirPods Pro, second generation;14500
Sony WF-C500 earbuds, green;2900
JBL Flip 6 portable speaker, red;7400
Marshall Emberton speaker, cream;10900
Bluetooth soundbar, 120 watt;5600
Audio-Technica monitoring headphones;4200` },
    { category: "tvs", art: "tv", details: (d) => ({ screen: Number(d) }), lines: `
Samsung Crystal 4K TV, 43 inch;22900;43
LG OLED C2 TV, 55 inch;78900;55
Sony Bravia 4K TV, 50 inch;42900;50
Mi smart TV, 32 inch;8900;32
OnePlus Y1S TV, 40 inch;13900;40
TCL QLED TV, 55 inch;31900;55
Vu GloLED TV, 50 inch;24500;50
Hisense 4K TV, 65 inch;44900;65` },
    { category: "gaming", art: "gamepad", lines: `
PlayStation 5 disc edition with controller;37900
PlayStation 4 Slim, 1 TB, with two games;17900
Xbox Series S, 512 GB;23900
Xbox wireless controller, white;3900
Nintendo Switch OLED, white;24900
Nintendo Switch Lite, turquoise;13500
Logitech G29 racing wheel with pedals;18900
Mechanical gaming keyboard, blue switches;2800
Gaming mouse, 16000 DPI;1400` },
  ],
  vehicles: [
    { category: "cars", art: "car", details: (d) => { const [year, km, fuel, transmission] = d.split("/"); return { year: Number(year), km: Number(km), fuel: fuel!, transmission: transmission! }; }, lines: `
Maruti Suzuki Swift VXi, red;545000;2019/42000/Petrol/Manual
Maruti Suzuki Baleno Zeta, blue;685000;2020/35500/Petrol/Automatic
Maruti Suzuki WagonR, CNG;475000;2019/61000/CNG/Manual
Maruti Suzuki Ertiga, seven seats;865000;2020/54000/Petrol/Manual
Hyundai i20 Sportz, white;715000;2021/28000/Petrol/Manual
Hyundai Creta SX, grey;1290000;2021/39500/Diesel/Automatic
Hyundai Grand i10 Nios;525000;2020/33000/Petrol/Manual
Hyundai Venue S, blue;785000;2020/41000/Petrol/Manual
Tata Nexon XZ Plus;845000;2021/36000/Petrol/Manual
Tata Nexon EV Max;1290000;2022/24500/Electric/Automatic
Tata Punch Adventure;635000;2022/18900/Petrol/Manual
Tata Tiago XZ, orange;445000;2019/47000/Petrol/Manual
Mahindra Thar LX, hard top;1390000;2021/26000/Diesel/Automatic
Mahindra XUV300 W8;815000;2020/44500/Diesel/Manual
Mahindra Scorpio S11;1175000;2019/72000/Diesel/Manual
Honda City ZX, silver;925000;2020/38000/Petrol/Automatic
Honda Amaze VX;595000;2019/51000/Petrol/Manual
Toyota Innova Crysta, eight seats;1690000;2019/83000/Diesel/Manual
Toyota Urban Cruiser Hyryder;1590000;2023/14500/Hybrid/Automatic
Kia Seltos HTX, white;1185000;2021/34000/Petrol/Manual
Kia Sonet HTK Plus;825000;2021/29500/Petrol/Manual
Volkswagen Polo Highline;565000;2018/56000/Petrol/Manual
Skoda Kushaq Style;1215000;2022/21000/Petrol/Automatic
Renault Kwid RXT;325000;2019/39000/Petrol/Manual` },
    { category: "motorcycles", art: "motorcycle", details: (d) => ({ year: Number(d.split("/")[0]), km: Number(d.split("/")[1]) }), lines: `
Royal Enfield Classic 350, black;158000;2021/16500
Royal Enfield Meteor 350;172000;2022/11200
Royal Enfield Himalayan 411;165000;2020/27800
Bajaj Pulsar NS200, red;92000;2020/24300
Bajaj Dominar 400;155000;2021/19800
TVS Apache RTR 160 4V;88000;2021/17600
Hero Splendor Plus;52000;2020/31000
Hero Xpulse 200;102000;2021/18400
Honda CB Shine 125;61000;2020/26700
Honda Hness CB350;168000;2022/9800
Yamaha MT-15, ice fluo;128000;2021/15400
Yamaha FZ-S, matte black;86000;2020/22900
KTM Duke 200, orange;135000;2020/21500
Suzuki Gixxer SF 250;142000;2021/16100` },
    { category: "scooters", art: "scooter", details: (d) => { const [year, km, fuel] = d.split("/"); return { year: Number(year), km: Number(km), fuel: fuel! }; }, lines: `
Honda Activa 6G, pearl white;62000;2021/18400/Petrol
Honda Dio, matte green;55000;2020/21000/Petrol
TVS Jupiter 125, titanium grey;66000;2022/12500/Petrol
TVS Ntorq 125 race edition;74000;2021/16800/Petrol
TVS iQube electric scooter;89000;2022/9400/Electric
Suzuki Access 125, bronze;64000;2020/23600/Petrol
Ola S1 Pro electric scooter;84000;2022/11300/Electric
Ather 450X electric scooter;98000;2022/13900/Electric
Vespa VXL 150, yellow;82000;2019/19700/Petrol` },
    { category: "bicycles", art: "bicycle", details: (d) => ({ frame: d }), lines: `
Hero Sprint mountain bicycle, 21 gears;7400;Medium
Btwin Rockrider ST100;9900;Large
Firefox hybrid bicycle, 24 gears;12500;Medium
Giant Escape city bicycle;21900;Large
Trek Marlin 5 mountain bicycle;34900;Medium
Kids bicycle with side wheels, 16 inch;2900;Kids
Folding bicycle, 7 gears;11900;Small` },
  ],
  home: [
    { category: "furniture", art: "chair", details: (d) => ({ material: d }), lines: `
Three-seater sofa, green;14500;Fabric;sofa
L-shaped sofa with storage;28900;Fabric;sofa
Two-seater recliner sofa, brown;22500;Leather;sofa
Sofa bed, grey;13900;Fabric;sofa
Teak dining chairs, set of four;11800;Solid wood
Study chair with cushion;2400;Engineered wood
Cane rocking chair;4900;Cane
Six-seater sheesham dining table;24900;Solid wood;table
Coffee table with shelf;3900;Engineered wood;table
Work-from-home desk, 120 cm;5400;Engineered wood;table
Queen bed with storage;18900;Engineered wood;bed
King size teak bed;34500;Solid wood;bed
Single metal bed;5200;Metal;bed
Three-door wardrobe with mirror;16500;Engineered wood;cupboard
Steel almirah with locker;8900;Metal;cupboard
Bookshelf cabinet with doors;6700;Engineered wood;cupboard` },
    { category: "appliances", art: "fridge", details: (_, t) => ({ brand: t.split(" ")[0]! }), lines: `
LG double-door fridge, 260 litre;17900
Samsung single-door fridge, 192 litre;9800
Whirlpool triple-door fridge, 300 litre;22900
Haier bottom-mount fridge, 237 litre;15900
IFB front-load washing machine, 7 kg;18500;;washer
Samsung top-load washing machine, 6.5 kg;9900;;washer
Bosch front-load washing machine, 8 kg;23900;;washer
LG semi-automatic washing machine, 7 kg;6900;;washer
Prestige electric kettle, 1.5 litre;700;;kettle
Philips electric kettle with temperature control;1900;;kettle` },
    { category: "decor", art: "lamp", lines: `
Ceramic table lamp with cream shade;1450
Bedside lamps, pair;1900
Brass study lamp;2300
Tripod floor lamp;3400
Handmade paper lantern lamp;850
Jute lamp with wooden base;1200
Terracotta table lamp;950
Reading lamp with dimmer;1100` },
    { category: "kitchen", art: "pot", lines: `
Stainless steel cooking pot, 5 litre;900
Pressure cooker, 3 litre;1300
Non-stick cookware, set of five;2700
Cast iron kadhai with lid;1500
Copper-bottom handi, set of three;1800
Clay biryani pot, large;600
Steel idli steamer;850
Induction base stock pot, 8 litre;1700
Whistling tea kettle, steel;800;;kettle
Milk boiler with whistle;550;;kettle` },
    { category: "garden", art: "plant", lines: `
Rubber plant in terracotta pot;650
Snake plant, 60 cm tall;450
Areca palm, 1.2 metres;900
Money plant in ceramic pot;300
Peace lily in bloom;500
Jade plant, three years old;400
Monstera with support pole;1400
Tulsi plant with brass-look pot;350` },
  ],
  fashion: [
    { category: "women", art: "dress", details: size, lines: `
Anarkali dress with dupatta, red;1900;M
Printed cotton kurta set, blue;1100;L
Silk lehenga with gold border;6900;M
Floral summer dress;850;S
Black evening gown;2400;M
Chikankari long kurta, white;1500;XL
Denim midi dress;950;S
Bandhani skirt and blouse;1700;M
Linen wrap dress, olive;1300;L
Party dress with sequins;1800;S
Maternity dress, navy;750;L
Embroidered sharara set;2800;M` },
    { category: "men", art: "shirt", details: size, lines: `
Linen shirt, sky blue;900;L
Oxford formal shirt, white;750;M
Checked casual shirt;600;XL
Handloom khadi shirt;850;L
Denim shirt, dark wash;1100;M
Short-sleeve printed shirt;550;L
Festive silk kurta, maroon;1900;L
Cotton kurta, mustard;700;M
Polo shirts, pack of three;1200;XL
Slim fit black shirt;800;S
Flannel shirt, green;950;L
Mandarin collar shirt, grey;850;M` },
    { category: "shoes", art: "shoes", details: (d) => ({ size: Number(d) }), lines: `
Nike Revolution running shoes;2600;8
Adidas Ultraboost, white;5900;9
Puma everyday sneakers;1900;7
Asics Gel running shoes;3900;10
Skechers walking shoes;2400;6
Woodland leather outdoor shoes;2800;9
Bata formal leather shoes;1400;8
Converse high-top sneakers;1800;7
Reebok training shoes;2100;9
Campus sports shoes, blue;900;8` },
    { category: "bags", art: "bag", lines: `
Leather office bag, tan;3400
Women's handbag with gold clasp;1600
Canvas tote bag;450
Laptop shoulder bag, 15 inch;1300
Handwoven jute handbag;700
Small sling bag, brown;850
Vintage leather satchel;2900
Weekend travel bag;2200
Kalamkari print handbag;950` },
    { category: "jewellery", art: "ring", lines: `
Silver ring with blue stone;1200
Gold-plated cocktail ring;650
Adjustable oxidised ring, set of three;400
Sterling silver couple rings;1800
Pearl ring, size 14;950
Kundan finger ring;750
Turquoise statement ring;1100
Rose gold plated ring;900
Temple design ring;550` },
  ],
  hobbies: [
    { category: "books", art: "books", details: (d) => { const [author, language] = d.split("/"); return { author: author!, language: language ?? "English" }; }, lines: `
The Guide, paperback;180;R. K. Narayan
Malgudi Days, illustrated;220;R. K. Narayan
Godan;160;Munshi Premchand/Hindi
Gaban;150;Munshi Premchand/Hindi
The White Tiger;230;Aravind Adiga
Midnight's Children;320;Salman Rushdie
The God of Small Things;260;Arundhati Roy
Train to Pakistan;190;Khushwant Singh
Wings of Fire;210;A. P. J. Abdul Kalam
Ponniyin Selvan, five volumes;1400;Kalki/Tamil
Gitanjali;170;Rabindranath Tagore/Bengali
Mrityunjay;340;Shivaji Sawant/Marathi
Chemmeen;200;Thakazhi Sivasankara Pillai/Malayalam
Indian Polity for civil services;480;M. Laxmikanth
Concepts of Physics, two volumes;750;H. C. Verma
Quantitative Aptitude;390;R. S. Aggarwal
The Palace of Illusions;280;Chitra Banerjee Divakaruni
India After Gandhi;520;Ramachandra Guha` },
    { category: "instruments", art: "guitar", lines: `
Yamaha F310 acoustic guitar;6800
Fender acoustic guitar with bag;11900
Juarez beginner guitar, 38 inch;1900
Classical guitar with nylon strings;5400
Gibson-style electric guitar;14500
Ukulele, 23 inch, with case;2100
Bass guitar, four strings;12900
Semi-acoustic guitar with pickup;8700
Casio keyboard, 61 keys;6200;;keyboard
Yamaha PSR keyboard with stand;13900;;keyboard
Digital piano, 88 keys;32900;;keyboard
Portable MIDI keyboard, 25 keys;4400;;keyboard` },
    { category: "collectibles", art: "coin", lines: `
Commemorative ten rupee coins, set of eight;900
Old one rupee coins, album of forty;1600
Copper coins from the 1940s;1300
Silver-plated medallion;750
World coins, fifty countries;2400
Two rupee coin collection;600
Brass temple tokens, set of six;850
Sports medals, vintage;1100
Coin album with 120 pockets;450
Anniversary coin in display box;1900` },
    { category: "art", art: "paint", lines: `
Acrylic paint, set of 24 colours;800
Oil paint starter kit;1500
Watercolour palette, 36 colours;950
Wooden palette and brush set;650
Artist brushes, set of fifteen;500
Fabric paints, set of twelve;400
Gouache paint, set of eighteen;1100
Poster colours, large bottles;550
Travel watercolour kit;1200
Warli painting kit;700
Madhubani art kit;750
Glass painting set;600` },
  ],
  sports: [
    { category: "gym", art: "dumbbell", lines: `
Adjustable dumbbells, pair, 20 kg;3900
Rubber hex dumbbells, pair, 5 kg;1300
Rubber hex dumbbells, pair, 10 kg;2500
Vinyl dumbbells, pair, 2 kg;500
Chrome dumbbell set with case;2900
Barbell with 50 kg plates;6900
Olympic barbell, 20 kg;7400
Curl bar with weight plates;2700
Home gym weights, 30 kg set;3200
Kettle and dumbbell combination set;3600
Cast iron plates, 40 kg;4100
Dumbbell rack with six pairs;12900
Water-filled travel dumbbells;900
Neoprene dumbbells, set of three pairs;1900` },
    { category: "cricket", art: "bat", lines: `
English willow bat, short handle;5200
Kashmir willow bat, size 6;1300
Tennis ball cricket bat;900
SG cricket bat with cover;3400
SS cricket bat, full size;4100
MRF bat, grade two willow;6900
Junior cricket kit, size 4;2400
Full cricket kit with bag;7900
Cricket bat signed by club team;2900
Poplar willow practice bat;650
Bat and ball set for beginners;800
Kookaburra bat, knocked in;7400
Plastic beach cricket set;450` },
    { category: "outdoor", art: "tent", lines: `
Two-person camping tent;2900
Four-person dome tent;4800
Six-person family tent;8900
Pop-up tent, sets up in a minute;3400
Quechua hiking tent, two people;5400
Waterproof trekking tent;6200
Beach shade tent;1700
Lightweight one-person tent;3900
Canvas camping tent, large;11900
Tent with porch, four people;7300
Kids garden tent;1200
Tent footprint and pegs kit;800` },
    { category: "other-sports", art: "racket", lines: `
Yonex badminton racket, graphite;2400
Li-Ning badminton racket;1900
Badminton rackets, pair with shuttles;900
Wilson tennis racket, adult;4200
Head tennis racket, junior;1800
Babolat tennis racket with bag;6900
Squash racket, lightweight;2300
Beach tennis rackets, pair;750
Nivia football, size 5;600;;ball
Adidas match football, size 5;1500;;ball
Cosco football, size 4;450;;ball
Futsal ball, low bounce;850;;ball
Training footballs, pack of four;1900;;ball` },
  ],
  kids: [
    { category: "prams", art: "pram", lines: `
Foldable pram, green;3900
Lightweight travel stroller;4500
Pram with reversible handle;5200
Twin stroller, side by side;8900
Three-wheel jogging stroller;9900
Newborn pram with carry cot;6700
Umbrella stroller, blue;2400
Travel pram that fits cabin bags;7400
Chicco stroller with rain cover;6900
LuvLap pram with mosquito net;3200
Graco stroller with cup holder;8200
R for Rabbit pocket stroller;5900
Classic pram with large wheels;7800
Stroller with toy tray;3600
Compact pram, one-hand fold;4900` },
    { category: "toys", art: "blocks", lines: `
Wooden building blocks, 50 pieces;700
Alphabet blocks in English;450
Hindi letter blocks;500
Magnetic tiles, 60 pieces;1900
Stacking cubes for toddlers;350
Large foam blocks, set of 24;1400
Shape sorter cube;400
Number blocks with tray;550
Soft blocks for babies;600
Building bricks, 500 pieces;1100
Wooden castle block set;1300
Counting cubes, pack of 100;650
Picture cube puzzle, six designs;380
Balancing blocks game;480
Channapatna wooden toy blocks;850
Rainbow stacking blocks;950
City building block set;1200
Glow-in-the-dark blocks;750
Block trolley with 40 blocks;1600` },
    { category: "kids-clothing", art: "onesie", lines: `
Cotton onesies, pack of five, 0 to 3 months;650
Winter romper with hood, 6 months;700
Organic cotton onesie, 3 months;400
Newborn clothing set, ten pieces;900
Printed onesies, pack of three, 1 year;550
Full-sleeve bodysuits, pack of four;750
Festive kurta onesie, 9 months;600
Sleepsuits, pack of three, 6 months;850
Muslin baby clothes, set of six;800
Animal print romper, 1 year;500
Knitted baby romper, cream;950
Short-sleeve bodysuits, pack of six;700
Baby gift set with onesie and cap;1100
Fleece sleepsuit, 9 months;650
Striped onesies, pack of two;380
Denim baby romper, 1 year;720
Swaddle and onesie set;880
Twin onesies, matching pair;620
Heart print onesie, yellow;320` },
  ],
};

export type SampleProduct = { id: string; parent: string; category: string; title: string; rupees: number; attributes: Attributes; art: SampleArtName };
export const SAMPLE_PRODUCTS: SampleProduct[] = Object.entries(SECTIONS).flatMap(([parent, sections]) => sections.flatMap(({ category, art, details, lines }) =>
  lines.trim().split("\n").map((line) => {
    const [title, rupees, detail, drawing] = line.split(";") as [string, string, string?, SampleArtName?];
    const id = `sample-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
    return { id, parent, category, title, rupees: Number(rupees), attributes: details?.(detail ?? "", title) ?? {}, art: drawing ?? art };
  })));
