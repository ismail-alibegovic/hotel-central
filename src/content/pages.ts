import type { Locale } from "@/lib/i18n";

/**
 * Secondary-page copy. Every statement is drawn from hotelcentral.ba (EN + BS pages).
 * Where the hotel publishes no detail (menus, opening hours, capacities by layout,
 * walking distances), none is invented.
 */
const en = {
  about: {
    meta: { title: "About", description: "A four-star, Irish-owned hotel in the heart of Old Town Sarajevo, blending traditional Irish hospitality with Bosnian charm." },
    hero: { eyebrow: "About the hotel", title: ["Irish hospitality", "Bosnian charm"], intro: "Experience the charm of Old Town Sarajevo at our four-star, Irish-owned hotel." },
    story: {
      label: "(01) The hotel",
      title: ["Old Town", "Sarajevo"],
      body: [
        "Nestled in the heart of Old Town Sarajevo, Hotel Central blends traditional Irish hospitality with Bosnian charm to offer you a truly unique stay. Located just steps away from historic landmarks such as the Old Bazaar and Baščaršija Square, Hotel Central provides the perfect base for exploring the rich culture and history of Sarajevo.",
        "Whether you're visiting Sarajevo for business or pleasure, Hotel Central offers the perfect blend of comfort, convenience, and hospitality.",
      ],
    },
    rooms: {
      label: "(02) Rooms",
      title: ["Comfort,", "thoughtfully designed"],
      body: [
        "Our 32 rooms and suites are designed with your comfort in mind, with modern amenities, quality beds and stylish decor.",
        "Start your day with a delicious breakfast buffet and Bosnian coffee.",
      ],
      cta: "View rooms & suites",
    },
    wellness: {
      label: "(03) Unwind",
      title: ["After a day", "of sightseeing"],
      body: [
        "Unwind and relax in our sauna, steam room and 25 m pool as well as our state of the art fitness center spread over three floors.",
        "Our friendly and attentive staff are always on hand to ensure you have a memorable stay.",
      ],
      cta: "Explore Club & Spa",
    },
    facts: [
      { k: "Category", v: "Four stars" },
      { k: "Rooms", v: "32 rooms and suites" },
      { k: "Capacity", v: "65–70 guests" },
      { k: "Address", v: "Ćumurija 8, 71000 Sarajevo" },
    ],
    statement: "A perfect blend of comfort, convenience and hospitality.",
  },
  rooms: {
    meta: { title: "Rooms & Suites", description: "Six categories of rooms and suites at Hotel Central Sarajevo, from the single room to the presidential suite with terrace." },
    hero: { eyebrow: "Rooms & suites", title: ["Rooms", "& suites"], intro: "Six room categories, from the single room to the presidential suite with its terrace." },
    size: "Size",
  },
  spa: {
    meta: { title: "Club & Spa", description: "A heated 25-metre pool, Finnish sauna, steam bath, caldarium, plunge pool, a gym over three floors and the Wellness Day Spa at Hotel Central Sarajevo." },
    hero: { eyebrow: "Club & Spa", title: ["Relaxation", "& wellness"], intro: "A relaxation and wellness oasis in Sarajevo." },
    pool: {
      label: "(01) Pool",
      title: ["A tranquil", "poolside escape"],
      body: [
        "Immerse yourself in serenity at our 25-meter pool. Whether you're looking to swim laps or simply relax by the water, our pool provides a peaceful sanctuary for guests of all ages.",
        "Relax in our Finnish sauna, unwind in our steam bath, rejuvenate in our caldarium — a low-temperature sauna at 40–50 °C with heated benches — and cool off in the plunge pool.",
      ],
    },
    gym: {
      label: "(02) Fitness",
      title: ["Three floors", "of fitness"],
      body: [
        "Maintain your fitness regime at our state-of-the-art gym, featuring three floors of cardio and strength training equipment. Whether you're a fitness enthusiast or just starting out, our gym offers everything you need to stay active during your stay.",
        "Group classes include yoga, pilates, HIIT, kettlebell, aqua aerobic, indoor spinning and more.",
      ],
    },
    dayspa: {
      label: "(03) Wellness Day Spa",
      title: ["Treatments", "& rituals"],
      body: [
        "Treat yourself to a host of treatments at any of our six deluxe therapy rooms — including massage, facials, pedicures and manicures.",
        "Two hours of free pool area access with all treatments booked.",
      ],
      cta: "Treatments & price list",
    },
    facilities: "Facilities",
    facts: [
      { k: "Pool", v: "Heated, 25 metres" },
      { k: "Heat", v: "Finnish sauna · steam bath · caldarium" },
      { k: "Cool", v: "Plunge pool · hydrotherapy pools" },
      { k: "Gym", v: "Cardio and strength over three floors" },
      { k: "Day spa", v: "Six deluxe therapy rooms" },
    ],
  },
  restaurant: {
    meta: { title: "Restaurant Central", description: "Breakfast with local delicacies and international favourites, Bosnian coffee, and catered lunches for corporate events on request." },
    hero: { eyebrow: "Restaurant Central", title: ["Restaurant", "Central"], intro: "A tranquil escape where every morning begins with a delightful breakfast." },
    breakfast: {
      label: "(01) Breakfast",
      title: ["Every morning", "a ritual"],
      body: [
        "Nestled in the heart of Sarajevo, Hotel Central is a tranquil escape where every morning begins with a delightful breakfast experience. Start your day with a sumptuous breakfast spread at our charming restaurant, featuring a tempting selection of local delicacies and international favorites.",
        "And, of course, Bosnian coffee.",
      ],
    },
    catering: {
      label: "(02) Corporate dining",
      title: ["Catered", "lunches"],
      body: [
        "In addition to our breakfast offerings, we also provide catered lunches for corporate events upon request.",
        "Whether you're hosting a business meeting, conference, or seminar, our culinary team will craft a bespoke menu to suit your event's needs.",
      ],
      cta: "Enquire about catering",
    },
  },
  cafe: {
    meta: { title: "Central Café", description: "Central Café at Hotel Central Sarajevo: coffee, tea, hot chocolate, cold drinks, fresh juices, smoothies and sweet treats, with catering for guests and corporate events on request." },
    hero: { eyebrow: "Central Café", title: ["Central", "Café"], intro: "Coffee, tea and hot chocolate, fresh juices, smoothies and sweet treats, in a welcoming city-centre setting." },
    cafe: {
      label: "(01) The café",
      title: ["A window", "on the city"],
      body: [
        "On the ground floor of Hotel Central, the café looks straight onto Ćumurija street through tall windows. Stop for a morning espresso, a Bosnian coffee in a copper džezva, or a quiet hour with your laptop.",
        "The café is open to hotel guests and to everyone passing by on Ćumurija street.",
      ],
      offerTitle: "What we offer",
      offer: ["Hot drinks: coffee (including Bosnian coffee), tea and hot chocolate", "Cold drinks", "Fresh juices from our juice bar", "Smoothies", "Cakes and sweet treats"],
    },
    catering: {
      label: "(02) Catering",
      title: ["Catering", "on request"],
      body: [
        "We don't run a restaurant, but we are happy to cater for our hotel guests and for corporate events on request: coffee breaks, refreshments and catered lunches for meetings, seminars and celebrations.",
        "Tell us the date, the number of guests and what you need, and we will prepare a proposal for you.",
      ],
      cta: "Enquire about catering",
      events: "Meetings & events",
    },
    statement: "A coffee in Sarajevo is never just a coffee: it is time taken slowly, with company.",
    lounge: {
      label: "(03) The lounge",
      title: ["Under the", "arched windows"],
      body: [
        "Deep leather armchairs, high ceilings and arched windows: the lounge is the place to meet a friend, wait for a meeting or end the day quietly.",
        "Free Wi-Fi throughout the hotel.",
      ],
    },
  },
  events: {
    meta: { title: "Meetings & Events", description: "A fully equipped conference room on the first floor of Hotel Central Sarajevo for seminars, conferences, workshops, presentations, celebrations and business lunches." },
    hero: { eyebrow: "Meetings & events", title: ["The space", "to connect"], intro: "Seminars, conferences, workshops, presentations, celebrations and business lunches in the heart of old town Sarajevo." },
    room: {
      label: "(01) Conference room",
      title: ["Peace", "& privacy"],
      body: [
        "The conference room is located on the first floor, in a new and separate part of our premises, which guarantees peace and privacy. It is fully equipped with all necessary IT equipment and meets the needs for organizing all types of meetings, events and celebrations.",
        "Modern and nicely decorated with all accompanying amenities, the conference room can change its setup and seating arrangement depending on the number of participants and the type of event.",
      ],
    },
    business: {
      label: "(02) Your event",
      title: ["Entrust us", "with it"],
      body: [
        "Entrust us to handle the organization of your business event and your wishes will be realized, your business partners impressed.",
        "All conference, meeting and event fees are negotiable and defined by individual request — hotel rooms, food and drinks, coffee breaks.",
      ],
      cta: "Request a proposal",
    },
    facts: [
      { k: "Location", v: "First floor, separate wing" },
      { k: "Equipment", v: "Full IT equipment" },
      { k: "Seating", v: "Maximum 60–70 seats" },
      { k: "Catering", v: "Available upon request" },
      { k: "Hotel", v: "32 rooms · 65–70 guests" },
      { k: "Pricing", v: "On individual request" },
    ],
  },
  location: {
    meta: { title: "Location", description: "Hotel Central is at Ćumurija 8 in the centre of Sarajevo, near the Sacred Heart Cathedral, the Latin Bridge and Baščaršija." },
    hero: { eyebrow: "Ćumurija 8, Sarajevo", title: ["In the heart", "of Sarajevo"], intro: "Sarajevo suits the walker. We're in the city centre and almost all sights are within walking distance." },
    arrive: "Getting here",
    transport: [
      {
        title: "Taxi",
        body: "A taxi from the airport costs approximately 15 € / 30 KM and can be booked through our reception desk.",
      },
      {
        title: "Airport coach",
        body: "From Sarajevo Airport, ask for the Hotel Central stop at the Latin Bridge or at the Sacred Heart Cathedral. The ticket is normally 2.50 € / 5.00 KM single and 4 € / 8.00 KM return. The hotel is approximately 25 minutes from the airport. Timetables are on centrotrans.com.",
      },
      {
        title: "Bus & tram",
        body: "Bus stops beside the hotel serve the centre and surroundings, usually every 5–6 minutes. Tram no. 3 runs between Ilidža and Baščaršija (Old Town). Tickets are around 0.90 € / 1.80 KM.",
      },
      {
        title: "Sightseeing bus",
        body: "The Centrotrans sightseeing bus stops 50 m outside the hotel. Tours run daily from May to September, starting at 12:00 and 14:00.",
      },
      {
        title: "By car",
        body: "Enter “Hotel Central, Ćumurija, Sarajevo” as your destination. The hotel has no private parking, but several paid public and commercial car parks are nearby; reception will help you.",
      },
    ],
    walk: {
      label: "(02) On foot",
      title: ["Leave the car", "and walk"],
      body: [
        "Sarajevo suits the walker. We're in the city centre and almost all sights are within walking distance. The hotel has no private parking, but several paid public car parks are nearby; reception will help you.",
        "It's the best way to stumble upon something interesting along the way.",
      ],
    },
    nearby: "Nearby",
    landmarks: ["Sacred Heart Cathedral", "Latin Bridge", "Baščaršija & the Old Bazaar", "Sarajevo International Airport · approx. 25 min"],
  },
  contact: {
    meta: { title: "Contact", description: "Contact Hotel Central Sarajevo: Ćumurija 8, 71000 Sarajevo · +387 33 561 800 · info@hotelcentral.ba" },
    hero: { eyebrow: "Contact", title: ["We're", "standing by"], intro: "Our hotel office and reservation agents are happy to help." },
    office: "Hotel office",
    officeBody: "Please contact our hotel office for all general questions.",
    reservations: "Reservation office",
    reservationsBody: "We have agents waiting to talk to you about your hotel booking.",
    write: "Send us an email",
    social: "Social media",
    socialBody: "Follow us on Instagram and Facebook for the latest updates and news.",
  },
};

export type PagesContent = typeof en;

const bs: PagesContent = {
  about: {
    meta: { title: "O nama", description: "Hotel sa četiri zvjezdice u vlasništvu irske kompanije, u srcu Starog grada Sarajeva — irsko gostoprimstvo i bosanski šarm." },
    hero: { eyebrow: "O hotelu", title: ["Irsko gostoprimstvo", "bosanski šarm"], intro: "Doživite potpuni šarm Starog grada Sarajeva u našem hotelu sa četiri zvjezdice, koji je u vlasništvu irske kompanije." },
    story: {
      label: "(01) Hotel",
      title: ["Stari grad", "Sarajevo"],
      body: [
        "Smješten u srcu Starog grada Sarajeva, Hotel Central spaja tradicionalno irsko gostoprimstvo sa bosanskim šarmom, nudeći vam zaista jedinstven boravak. Nalazi se na samo nekoliko koraka od historijskih znamenitosti kao što su Stari dio grada, Baščaršijski trg i sarajevska Katedrala, čineći ga savršenom polaznom tačkom za istraživanje bogate kulture i historije Sarajeva.",
        "Bilo da posjećujete Sarajevo zbog posla ili zadovoljstva, Hotel Central nudi savršen spoj udobnosti i gostoprimstva.",
      ],
    },
    rooms: {
      label: "(02) Sobe",
      title: ["Udobnost", "do detalja"],
      body: [
        "Naše 32 sobe i apartmana uređeni su za vašu udobnost, s modernim sadržajima, kvalitetnim krevetima i elegantnim enterijerom.",
        "Započnite dan ukusnim doručkom na bazi švedskog stola i bosanskom kafom.",
      ],
      cta: "Pogledajte sobe i apartmane",
    },
    wellness: {
      label: "(03) Opuštanje",
      title: ["Nakon dana", "razgledanja"],
      body: [
        "Opustite se u našoj finskoj sauni, parnoj kupelji i bazenu od 25 metara, kao i u vrhunskom fitnes centru koji se prostire na tri etaže.",
        "Ljubazno i pažljivo osoblje našeg hotela uvijek je pri ruci kako bi vam osiguralo nezaboravan boravak.",
      ],
      cta: "Istražite Club & Spa",
    },
    facts: [
      { k: "Kategorija", v: "Četiri zvjezdice" },
      { k: "Sobe", v: "32 sobe i apartmana" },
      { k: "Kapacitet", v: "65–70 osoba" },
      { k: "Adresa", v: "Ćumurija 8, 71000 Sarajevo" },
    ],
    statement: "Savršen spoj udobnosti i gostoprimstva.",
  },
  rooms: {
    meta: { title: "Sobe i apartmani", description: "Šest kategorija soba i apartmana u Hotelu Central Sarajevo, od jednokrevetne sobe do predsjedničkog apartmana sa terasom." },
    hero: { eyebrow: "Sobe i apartmani", title: ["Sobe", "i apartmani"], intro: "Šest kategorija soba, od jednokrevetne sobe do predsjedničkog apartmana s terasom." },
    size: "Veličina",
  },
  spa: {
    meta: { title: "Club & Spa", description: "Grijani bazen od 25 metara, finska sauna, parna kupelj, caldarium, bazen za hlađenje, teretana na tri sprata i Wellness Day Spa u Hotelu Central Sarajevo." },
    hero: { eyebrow: "Club & Spa", title: ["Opuštanje", "i wellness"], intro: "Oaza za opuštanje i wellness u Sarajevu." },
    pool: {
      label: "(01) Bazen",
      title: ["Mirni bijeg", "uz bazen"],
      body: [
        "Uronite u spokoj na našem bazenu od 25 metara. Bilo da želite plivati krugove ili se jednostavno opustiti uz vodu, naš bazen pruža mirno utočište za goste svih uzrasta.",
        "Opustite se u finskoj sauni i parnoj kupelji, obnovite se u caldariumu — sauni niske temperature od 40–50 °C sa grijanim klupama — i rashladite se u bazenu za hlađenje.",
      ],
    },
    gym: {
      label: "(02) Fitness",
      title: ["Tri sprata", "fitnessa"],
      body: [
        "Održavajte svoju fitness rutinu u našoj vrhunskoj teretani koja se prostire na tri sprata i sadrži kardio i opremu za jačanje mišića. Bilo da ste zaljubljenik u fitness ili tek počinjete, naša teretana nudi sve što vam je potrebno tokom vašeg boravka.",
        "Grupni treninzi uključuju jogu, pilates, HIIT, kettlebell, aqua aerobik, indoor spinning i još mnogo toga.",
      ],
    },
    dayspa: {
      label: "(03) Wellness Day Spa",
      title: ["Tretmani", "i rituali"],
      body: [
        "Priuštite sebi niz tretmana u nekoj od naših šest luksuznih tretman soba — uključujući masaže, tretmane lica, pedikir i manikir.",
        "Dva sata besplatnog korištenja bazena uz sve rezervisane tretmane.",
      ],
      cta: "Tretmani i cjenovnik",
    },
    facilities: "Sadržaji",
    facts: [
      { k: "Bazen", v: "Grijani, 25 metara" },
      { k: "Toplina", v: "Finska sauna · parna kupelj · caldarium" },
      { k: "Hlađenje", v: "Bazen za hlađenje · hidroterapija" },
      { k: "Teretana", v: "Kardio i snaga na tri sprata" },
      { k: "Day spa", v: "Šest luksuznih tretman soba" },
    ],
  },
  restaurant: {
    meta: { title: "Restoran Central", description: "Doručak sa domaćim delicijama i internacionalnim jelima, bosanska kafa i ručak za poslovne događaje na upit." },
    hero: { eyebrow: "Restoran Central", title: ["Restoran", "Central"], intro: "Mirna oaza u kojoj svako jutro počinje divnim iskustvom svježe pripremljenog doručka." },
    breakfast: {
      label: "(01) Doručak",
      title: ["Svako jutro", "ritual"],
      body: [
        "Smješten u srcu Sarajeva, Hotel Central je mirna oaza u kojoj svako jutro počinje divnim iskustvom svježe pripremljenog doručka. Započnite dan u našem šarmantnom restoranu, gdje vas očekuje primamljiv izbor domaćih delicija i internacionalnih jela.",
        "I, naravno, bosanska kafa.",
      ],
    },
    catering: {
      label: "(02) Poslovni ručkovi",
      title: ["Ručak", "po mjeri"],
      body: [
        "Osim izuzetne ponude doručka, na upit nudimo i ručak za poslovne događaje.",
        "Bilo da organizujete poslovni sastanak, konferenciju ili seminar, naš kulinarski tim će osmisliti jelovnik po mjeri vašeg događaja.",
      ],
      cta: "Upit za ketering",
    },
  },
  cafe: {
    meta: { title: "Central Café", description: "Central Café u Hotelu Central Sarajevo: kafa, čaj i topla čokolada, hladni napici, svježi sokovi, smoothieji i slatke poslastice na Ćumuriji, uz ketering za goste i poslovne događaje na upit." },
    hero: { eyebrow: "Central Café", title: ["Central", "Café"], intro: "Kafa, čaj i topla čokolada, svježi sokovi, smoothieji i slatke poslastice, u ugodnom ambijentu u samom centru grada." },
    cafe: {
      label: "(01) Kafić",
      title: ["Prozor", "u grad"],
      body: [
        "U prizemlju Hotela Central, kafić gleda pravo na ulicu Ćumurija kroz visoke prozore. Svratite na jutarnji espresso, bosansku kafu u bakrenoj džezvi ili na miran sat uz laptop.",
        "Kafić je otvoren za goste hotela i za sve prolaznike u Ćumuriji.",
      ],
      offerTitle: "Šta nudimo",
      offer: ["Topli napici: kafa (uključujući bosansku kafu), čaj i topla čokolada", "Hladni napici", "Svježi sokovi iz našeg juice bara", "Smoothieji", "Kolači i slatke poslastice"],
    },
    catering: {
      label: "(02) Ketering",
      title: ["Ketering", "na upit"],
      body: [
        "Nemamo restoran, ali na upit rado pripremamo ketering za naše goste i za poslovne događaje: pauze za kafu, osvježenje i ručak za sastanke, seminare i proslave.",
        "Javite nam datum, broj gostiju i šta vam je potrebno, a mi ćemo vam pripremiti ponudu.",
      ],
      cta: "Upit za ketering",
      events: "Sastanci i događaji",
    },
    statement: "Kafa u Sarajevu nikad nije samo kafa: to je vrijeme koje se uzima polako, u društvu.",
    lounge: {
      label: "(03) Lounge",
      title: ["Pod lučnim", "prozorima"],
      body: [
        "Duboke kožne fotelje, visoki stropovi i lučni prozori: lounge je mjesto za susret s prijateljem, čekanje sastanka ili miran kraj dana.",
        "Besplatan Wi-Fi u cijelom hotelu.",
      ],
    },
  },
  events: {
    meta: { title: "Sastanci i događaji", description: "Potpuno opremljena konferencijska sala na prvom spratu Hotela Central Sarajevo za seminare, konferencije, radionice, prezentacije, slavlja i poslovne ručkove." },
    hero: { eyebrow: "Sastanci · Događaji · Slavlja", title: ["Prostor", "za susrete"], intro: "Seminari, konferencije, radionice, prezentacije, slavlja i poslovni ručkovi u samom centru Sarajeva." },
    room: {
      label: "(01) Konferencijska sala",
      title: ["Mir", "i privatnost"],
      body: [
        "Konferencijska sala smještena je na prvom spratu, u dijelu odvojenom od smještajnih jedinica, što garantira mir i privatnost. U potpunosti je opremljena svom potrebnom informatičkom opremom te udovoljava potrebama za organizacijom svih vrsta skupova.",
        "Moderno i lijepo uređena sala sa svim pratećim sadržajima ima mogućnost promjene postava ovisno o broju sudionika i vrsti samog događaja.",
      ],
    },
    business: {
      label: "(02) Vaš događaj",
      title: ["Povjerite", "nam ga"],
      body: [
        "Povjerite nam organizaciju Vašeg poslovnog događaja i Vaše će želje biti ostvarene, a Vaši poslovni partneri impresionirani.",
        "Sve ponude i naknade formiraju se prema individualnim upitima — hotelski smještaj, sala za sastanke, hrana i piće, kafe pauze.",
      ],
      cta: "Zatražite ponudu",
    },
    facts: [
      { k: "Lokacija", v: "Prvi sprat, odvojeni dio" },
      { k: "Oprema", v: "Kompletna informatička oprema" },
      { k: "Kapacitet", v: "Maksimalno 60–70 sjedećih mjesta" },
      { k: "Ketering", v: "Dostupan na upit" },
      { k: "Hotel", v: "32 sobe · 65–70 osoba" },
      { k: "Cijene", v: "Prema individualnom upitu" },
    ],
  },
  location: {
    meta: { title: "Lokacija", description: "Hotel Central se nalazi na adresi Ćumurija 8, u centru Sarajeva, u blizini Katedrale, Latinske ćuprije i Baščaršije." },
    hero: { eyebrow: "Ćumurija 8, Sarajevo", title: ["U srcu", "Sarajeva"], intro: "Sarajevo je pogodno za šetanje. Nalazimo se u srcu grada i skoro sve znamenitosti su u blizini." },
    arrive: "Kako do nas",
    transport: [
      {
        title: "Taxi",
        body: "Taxi od aerodroma košta otprilike 18 € / 35 KM, a od hotela do aerodroma 15 € / 30 KM. Taxi se može rezervisati preko recepcije hotela.",
      },
      {
        title: "Autobus sa aerodroma",
        body: "Na izlazu sa aerodroma nalazi se autobus Centrotrans; zamolite vozača za stanicu kod Latinske ćuprije ili Katedrale Srca Isusova. Karta košta 2,50 € / 5,00 KM u jednom pravcu i 4,00 € / 8,00 KM povratna. Hotel je udaljen otprilike 25 minuta od aerodroma. Red vožnje: centrotrans.com.",
      },
      {
        title: "Autobus i tramvaj",
        body: "Stanice gradskog prijevoza nalaze se u blizini hotela; autobusi obično voze svakih 5–6 minuta. Tramvaj broj 3 saobraća od Ilidže do Baščaršije. Karta košta oko 0,90 € / 1,80 KM.",
      },
      {
        title: "Turistički bus",
        body: "Stanica turističkog autobusa Centrotrans nalazi se 50 m od hotela. Ture se realizuju svaki dan od maja do septembra, sa početkom u 12:00 i 14:00.",
      },
      {
        title: "Autom",
        body: "Kao destinaciju unesite „Hotel Central, Ćumurija 8, Sarajevo“. Hotel nema vlastiti parking, ali u blizini je nekoliko javnih i komercijalnih parkinga koji se naplaćuju; recepcija će vam pomoći.",
      },
    ],
    walk: {
      label: "(02) Pješice",
      title: ["Ostavite auto", "i prošetajte"],
      body: [
        "Sarajevo je grad za šetnju. Nalazimo se u centru i skoro sve znamenitosti su na pješačkoj udaljenosti. Hotel nema vlastiti parking, ali u blizini je nekoliko javnih parkinga koji se naplaćuju; recepcija će vam pomoći.",
        "To je i najbolji način da „naletite“ na nešto interesantno.",
      ],
    },
    nearby: "U blizini",
    landmarks: ["Katedrala Srca Isusova", "Latinska ćuprija", "Baščaršija i Stari grad", "Međunarodni aerodrom Sarajevo · oko 25 min"],
  },
  contact: {
    meta: { title: "Kontakt", description: "Kontaktirajte Hotel Central Sarajevo: Ćumurija 8, 71000 Sarajevo · +387 33 561 800 · info@hotelcentral.ba" },
    hero: { eyebrow: "Kontakt", title: ["Tu smo", "za Vas"], intro: "Naš hotelski ured i recepcija rado će Vam pomoći." },
    office: "Hotelski ured",
    officeBody: "Za sva opća pitanja obratite se našem hotelskom uredu.",
    reservations: "Rezervacije",
    reservationsBody: "Naši agenti rado će razgovarati s Vama o rezervaciji.",
    write: "Pošaljite email",
    social: "Društvene mreže",
    socialBody: "Pratite nas na Instagramu i Facebooku za najnovije vijesti.",
  },
};

export function getPages(locale: Locale): PagesContent {
  return locale === "bs" ? bs : en;
}
