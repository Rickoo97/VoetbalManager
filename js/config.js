export const CONFIG = {
    version: "3.29.0", 
    gameTitle: "Online Voetbal Manager",
    startBudget: 150000,
    currency: "€",
    maxMatchdays: 34,

    // Prijzengeld per plek per divisie (x aantal plekken boven laatste)
    // Div 5 winnaar (18 teams): 14.000 * 18 = € 252.000
    // Div 1 winnaar (18 teams): 110.000 * 18 = € 1.980.000
    prizePerPlace: { 1: 110000, 2: 70000, 3: 40000, 4: 22000, 5: 14000 },

    // KNVB Beker: premie per gewonnen ronde (1/8, kwart, halve, finale) en voor de verliezend finalist
    // Europa Cup: startpremie, per groepswinst/gelijkspel, doorgaan, winst kwartfinale/halve finale/finale
    europe: { participation: 400000, groupWin: 120000, groupDraw: 40000, advance: 500000, koWins: [600000, 1000000, 2500000], runnerUp: 1200000 },
    cupPrizes: { rounds: [40000, 75000, 125000, 300000], runnerUp: 125000 },

    // Moeilijkheidsgraad (kies je bij een nieuw spel)
    difficulties: {
        easy: {
            name: "Makkelijk", icon: "🙂",
            startBudget: 500000,
            autoShirtSponsor: true,
            autoStadiumSponsor: true,
            desc: "Je start met € 500.000 en er zijn al een shirt- en stadionsponsor getekend voor het hele seizoen. Ideaal om het spel te leren kennen."
        },
        hard: {
            name: "Moeilijk", icon: "💀",
            startBudget: 150000,
            autoShirtSponsor: false,
            autoStadiumSponsor: false,
            desc: "Je start met € 150.000 en geen sponsors. Alles regel je zelf — elke euro telt."
        }
    },

    // --- SPONSORING ---
    // Sponsorplekken. base = weekbedrag per divisiefactor (6 - divisie); stadion via getStadiumSponsorBase.
    sponsorSlots: {
        shirt:   { label: "Hoofdsponsor (borst)", short: "Hoofdsponsor", newsLabel: "hoofdsponsor", icon: "👕", base: 15000, field: "shirtSponsor",   offers: "shirtSponsorOffers",   dur: [10, 34] },
        sleeve:  { label: "Mouwsponsor",          short: "Mouwsponsor",  newsLabel: "mouwsponsor",  icon: "💪", base: 3750,  field: "sleeveSponsor",  offers: "sleeveSponsorOffers",  dur: [15, 38] },
        back:    { label: "Rugsponsor",           short: "Rugsponsor",   newsLabel: "rugsponsor",   icon: "🔙", base: 3000,  field: "backSponsor",    offers: "backSponsorOffers",    dur: [15, 38] },
        stadium: { label: "Stadionnaam",          short: "Stadionnaam",  newsLabel: "naamgever van het stadion", icon: "🏟️", field: "stadiumSponsor", offers: "stadiumSponsorOffers", dur: [15, 40] }
    },
    // Prestatiecontract: deel van het vaste bedrag + bonussen (als factor van het normale weekbedrag)
    sponsorPerformance: { fixedShare: 0.7, winBonus: 0.6, promoBonus: 6, cupBonus: 4 },
    // Reclameborden: aantal = 1 + stadionniveau (max 8), betaald per thuiswedstrijd
    boards: { maxSlots: 8, basePerHomeMatch: 1000 },

    // Merken met branche (cat) en niveau (tier: 1 lokaal, 2 regionaal, 3 nationaal, 4 internationaal).
    // Twee merken uit dezelfde branche kunnen niet tegelijk op shirt/stadion.
    brands: [
        { name: "Bakkerij Jansen", cat: "bakker", tier: 1 }, { name: "Garage Snel", cat: "auto", tier: 1 },
        { name: "Café 't Hoekje", cat: "horeca", tier: 1 }, { name: "Slagerij Henk", cat: "slager", tier: 1 },
        { name: "Kapsalon Modern", cat: "kapper", tier: 1 }, { name: "Visboer Urk", cat: "vis", tier: 1 },
        { name: "Schilderbedrijf Kwast", cat: "bouw", tier: 1 }, { name: "Fietsenmaker Trapper", cat: "fiets", tier: 1 },
        { name: "Pizzeria Napoli", cat: "horeca", tier: 1 }, { name: "Bouwbedrijf Stevig", cat: "bouw", tier: 1 },
        { name: "Autobedrijf Roos", cat: "auto", tier: 1 }, { name: "Tandartspraktijk Glimlach", cat: "zorg", tier: 1 },
        { name: "Makelaardij Thuis", cat: "makelaar", tier: 1 }, { name: "Bloemen de Tulp", cat: "bloemen", tier: 1 },
        { name: "Brouwerij De Zwaan", cat: "bier", tier: 2 }, { name: "Omroep Regio", cat: "media", tier: 2 },
        { name: "Autohuis Van Leeuwen", cat: "auto", tier: 2 }, { name: "Bouwgroep Noord", cat: "bouw", tier: 2 },
        { name: "Wooncorporatie Samen", cat: "makelaar", tier: 2 }, { name: "Installatietechniek Van Dam", cat: "installatie", tier: 2 },
        { name: "Transport Snelweg", cat: "transport", tier: 2 }, { name: "Zuivel Boerenland", cat: "zuivel", tier: 2 },
        { name: "Hotel De Kroon", cat: "horeca", tier: 2 }, { name: "Uitzendbureau Werkt", cat: "uitzend", tier: 2 },
        { name: "Jumbo", cat: "supermarkt", tier: 3 }, { name: "Albert Heijn", cat: "supermarkt", tier: 3 },
        { name: "Gamma", cat: "bouwmarkt", tier: 3 }, { name: "Praxis", cat: "bouwmarkt", tier: 3 },
        { name: "Coolblue", cat: "elektronica", tier: 3 }, { name: "Bol.com", cat: "webshop", tier: 3 },
        { name: "Hema", cat: "warenhuis", tier: 3 }, { name: "Kruidvat", cat: "drogist", tier: 3 },
        { name: "MediaMarkt", cat: "elektronica", tier: 3 }, { name: "Ziggo", cat: "telecom", tier: 3 },
        { name: "KPN", cat: "telecom", tier: 3 }, { name: "Heineken", cat: "bier", tier: 4 },
        { name: "Philips", cat: "elektronica", tier: 4 }, { name: "ASML", cat: "tech", tier: 4 },
        { name: "Shell", cat: "energie", tier: 4 }, { name: "ING", cat: "bank", tier: 4 },
        { name: "Adidas", cat: "sport", tier: 4 }, { name: "Nike", cat: "sport", tier: 4 },
        { name: "Fly Emirates", cat: "luchtvaart", tier: 4 }, { name: "Booking.com", cat: "reizen", tier: 4 }
    ],

    // --- SCOUTINGNETWERK ---
    // Spelers uit regio's zonder scout zie je met een geschatte rating (scoutRangeWidth breed).
    // weeklyBase = weekloon per divisiefactor (6 - divisie).
    scoutRangeWidth: 10,
    scoutRegions: {
        nl:   { name: "Nederland",      icon: "🇳🇱", nations: ["NL"], weeklyBase: 0 },
        bede: { name: "België & Duitsland", icon: "🇧🇪", nations: ["BE", "DE"], weeklyBase: 1500 },
        uk:   { name: "Engeland",       icon: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", nations: ["EN"], weeklyBase: 1800 },
        zuid: { name: "Zuid-Europa",    icon: "🇪🇸", nations: ["FR", "ES", "IT", "PT"], weeklyBase: 2000 },
        oost: { name: "Kroatië & Turkije", icon: "🇭🇷", nations: ["HR", "TR"], weeklyBase: 1200 },
        afr:  { name: "Marokko",        icon: "🇲🇦", nations: ["MA"], weeklyBase: 1000 }
    },

    // Kans per speelronde op een clubgebeurtenis (investeerder, schandaal, blessuregolf, ...)
    eventChance: 0.15,

    // Echte derby's (op clubnaam). Voor andere clubs wordt automatisch een rivaal gekozen.
    derbies: [
        ["Ajax", "Feyenoord"], ["PSV", "Feyenoord"], ["FC Twente", "Heracles Almelo"],
        ["FC Groningen", "SC Heerenveen"], ["NEC", "Vitesse"], ["FC Utrecht", "Ajax"],
        ["Sparta Rotterdam", "Excelsior"], ["Go Ahead Eagles", "PEC Zwolle"],
        ["Willem II", "NAC Breda"], ["FC Den Bosch", "TOP Oss"], ["MVV", "Fortuna Sittard"],
        ["VVV-Venlo", "MVV"], ["Roda JC", "Fortuna Sittard"], ["FC Emmen", "FC Groningen"],
        ["De Graafschap", "Vitesse"], ["Cambuur", "SC Heerenveen"], ["ADO Den Haag", "Sparta Rotterdam"],
        ["Telstar", "AZ"], ["FC Volendam", "AZ"], ["Almere City", "Ajax"], ["RKC Waalwijk", "Willem II"],
        ["Helmond Sport", "FC Eindhoven"], ["FC Dordrecht", "Excelsior"]
    ],

    // Conditie: boven 'fit' geen nadeel, onder 'tired' echt moe. load = wat een wedstrijd kost per leeftijd,
    // recovery = deel van de vermoeidheid dat per speelronde verdwijnt.
    condition: {
        fit: 80, tired: 70, penaltyPerPoint: 0.35,
        load: { young: 14, prime: 16, older: 20, veteran: 24 }, keeperFactor: 0.5,
        recovery: { base: 0.45, perMedicalLevel: 0.02, physio: 0.10 }
    },

    // Transferprijzen (js/pricing.js). Waarde = baseAt50 x growthPerPoint^(rating - 50) x leeftijd;
    // potentialWeight = welk deel van de groeiruimte (max. maxRoom punten) meetelt. [t/m leeftijd, factor]
    transfers: {
        baseAt50: 80000, growthPerPoint: 1.115, minimum: 5000, maxRoom: 20,
        potentialWeight: [[18, 0.45], [20, 0.4], [22, 0.3], [24, 0.2], [27, 0.1]],
        ageFactor: [[27, 1], [28, 0.95], [29, 0.85], [30, 0.7], [31, 0.55], [32, 0.42], [33, 0.32], [35, 0.2]], oldestFactor: 0.12,
        askingMarkup: [1.04, 1.22], bargain: 0.85, maxTries: 3, rudeBelow: 0.75, coolOff: 4,
        lastYear: 0.65, haggle: { success: 0.5, stay: 0.3 },
        unproven: 0.35, provenApps: 15, saleApps: 10,                    // eigen jeugd: pas na 10 duels komen er biedingen
        maxFee: { 1: 12000000, 2: 4000000, 3: 1500000, 4: 600000, 5: 300000 }, // wat AI-clubs per divisie betalen
        signingWeeks: 5                                                  // tekengeld bij verlengen, in weken salaris
    },

    // Jeugdacademie (js/youth.js). Leeftijden zijn t/m; oppLevel = trainingsniveau van de
    // tegenstanders per divisie, rivals = extra punten voor de tegenstanders van dat elftal.
    youth: {
        unlockLevel: 3,
        teams: {
            o15: { name: 'Onder 15', short: 'O15', from: 13, to: 14, cap: 12, prize: 10000, rivals: 0 },
            o18: { name: 'Onder 18', short: 'O18', from: 15, to: 17, cap: 12, prize: 25000, rivals: 4.5 },
            o20: { name: 'Onder 20', short: 'O20', from: 18, to: 19, cap: 8, prize: 50000, rivals: 2 }
        },
        intake: [4, 6],                                          // nieuwe jongens per zomer
        trips: 3, tripChoices: 3, tripBase: 25000, tripPerLevel: 10000, tripBonus: 3, // scoutreizen per seizoen
        startAt13: { base: 27, perLevel: 1 },                    // rating op 13 jaar
        growth: { base: 2.2, perLevel: 0.32, staff: 0.6 },       // punten per seizoen
        potential: { base: 55, perLevel: 1.8, staff: 2.5, spread: 7, wonderChance: 0.03, wonderBonus: 10 },
        extraSlots: 3, extraFactor: 1.4,                         // extra training
        minAgePro: 16, contractCost: 5000,
        oppLevel: { 5: 2.6, 4: 3.2, 3: 4.3, 2: 5.8, 1: 7.2 }
    },

    // Economie
    economy: {
        wageExponent: 3.2,          // salaris = ovr^wageExponent / wageDivisor (per week)
        wageDivisor: 140,
        debtInterestPerWeek: 0.01,  // 1% rente per week over een negatief saldo
    },

    costs: {
        stadium: [0, 100000, 250000, 500000, 1000000, 2500000, 5000000, 10000000],
        training: [0, 75000, 150000, 300000, 750000, 1500000, 3000000, 6000000],
        medical:  [0, 50000, 100000, 200000, 500000, 1000000, 2000000, 4000000]
    },

    tactics: {
        neutral: { 
            name: "Neutraal (4-4-2)", 
            desc: "Gebalanceerd. Sterk tegen 4-3-3, zwak tegen 5-3-2.",
            strongAgainst: "attack",
            weakAgainst: "defense",
            attBonus: 0, defBonus: 0,
            formation: { def: 4, mid: 4, att: 2 },
            // Posities per plek, van links naar rechts (zoals op het veld)
            roles: { def: ["VL", "CV", "CV", "VR"], mid: ["CM", "DM", "VVM", "CAM"], att: ["SP", "SP"] }
        },
        attack: { 
            name: "Aanvallend (4-3-3)", 
            desc: "Vol op de aanval: meer kansen voor én tegen. Sterk tegen 5-3-2, zwak tegen 4-4-2.",
            strongAgainst: "defense",
            weakAgainst: "neutral",
            attBonus: 5, defBonus: -5,
            formation: { def: 4, mid: 3, att: 3 },
            roles: { def: ["VL", "CV", "CV", "VR"], mid: ["CM", "DM", "CAM"], att: ["LB", "SP", "RB"] }
        },
        defense: { 
            name: "Verdedigend (5-3-2)", 
            desc: "De bus parkeren: minder doelpunten aan beide kanten, handig als underdog. Sterk tegen 4-4-2, zwak tegen 4-3-3.",
            strongAgainst: "neutral",
            weakAgainst: "attack",
            attBonus: -5, defBonus: 5,
            formation: { def: 5, mid: 3, att: 2 },
            roles: { def: ["VL", "CV", "CV", "CV", "VR"], mid: ["CM", "DM", "VVM"], att: ["SP", "SP"] }
        }
    },

    // Positiegroepen voor de opstelling
    positionGroups: {
        GK: ["K"],
        DEF: ["VL", "CV", "VR"],
        MID: ["DM", "VVM", "CM", "CAM"],
        ATT: ["LB", "RB", "SP"]
    },

    groupLabels: { GK: "Keeper", DEF: "Verdediging", MID: "Middenveld", ATT: "Aanval" },

    sponsors: {
        local: ["Bakkerij Jansen", "Garage Snel", "Café 't Hoekje", "Slagerij Henk", "Kapsalon Modern", "Visboer Urk", "Schilderbedrijf Kwast"],
        national: ["Jumbo", "Albert Heijn", "Gamma", "Praxis", "Coolblue", "Bol.com", "Hema", "Kruidvat", "MediaMarkt"],
        global: ["Ziggo", "KPN", "Philips", "Heineken", "ASML", "Shell", "ING", "Adidas", "Nike", "Fly Emirates"]
    },

    // Naamgevingsrechten-suffix voor stadionsponsors (bijv. "Philips Stadion")
    stadiumSuffixes: ["Stadion", "Arena", "Park"],
    
    // --- NIEUWE NAMEN DATABASE PER LAND ---
    nations: {
        NL: { 
            flag: "🇳🇱", name: "Nederland",
            first: ["Jan", "Piet", "Klaas", "Luuk", "Daan", "Sem", "Lucas", "Milan", "Levi", "Noah", "Thijs", "Jesse", "Bram", "Tom", "Tim", "Lars", "Finn", "Kevin", "Rico", "Nick", "Xavi", "Joey", "Teun", "Gijs", "Sven", "Stijn", "Koen", "Julian", "Ruben", "Floris", "Jens", "Noud", "Mees", "Guus", "Mats", "Tijn", "Jurren", "Hidde", "Joep", "Ties"],
            last: ["Jansen", "de Vries", "Bakker", "Visser", "Smit", "Meijer", "de Jong", "Mulder", "Groot", "Bos", "Vos", "Peters", "Hendriks", "Dekker", "Brouwer", "Koning", "Maas", "Simons", "Gakpo", "Van Dijk", "De Ligt", "Koopmeiners", "Weghorst", "Klaassen", "Berghuis", "Bergwijn", "Dumfries", "Aké", "Van de Ven", "Frimpong", "Malen", "Brobbey", "Veerman", "Schouten", "Geertruida", "Wieffer", "Bijlow", "Flekken"]
        },
        BE: { 
            flag: "🇧🇪", name: "België",
            first: ["Arthur", "Liam", "Louis", "Noah", "Adam", "Jules", "Lucas", "Victor", "Gabriel", "Eden", "Kevin", "Romelu", "Thibaut", "Yannick", "Dries", "Axel", "Jan", "Toby", "Youri", "Leander", "Amadou", "Jeremy", "Charles", "Lois", "Zeno", "Koen", "Wout", "Hans", "Simon", "Matz", "Sebastiaan", "Timothy"],
            last: ["Peeters", "Janssens", "Maes", "Jacobs", "Mertens", "Willems", "Claes", "Goossens", "De Bruyne", "Lukaku", "Courtois", "Carrasco", "Witsel", "Vertonghen", "Alderweireld", "Tielemans", "Dendoncker", "Onana", "Doku", "De Ketelaere", "Openda", "Castagne", "Meunier", "Faes", "Theate", "Debast", "Vermeeren", "Bakayoko", "Trossard", "Vanaken", "Casteels", "Sels"]
        },
        DE: { 
            flag: "🇩🇪", name: "Duitsland",
            first: ["Hans", "Klaus", "Lukas", "Thomas", "Stefan", "Felix", "Maximilian", "Leon", "Paul", "Elias", "Jonas", "Julian", "Florian", "Jamal", "Leroy", "Joshua", "Manuel", "Marc", "Ilkay", "Toni", "Antonio", "Kai", "Niclas", "Serge", "Timo", "Mats", "Niklas", "Emre", "Benjamin", "Robin", "Kevin", "David", "Bernd"],
            last: ["Müller", "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner", "Becker", "Hoffmann", "Schäfer", "Neuer", "Kimmich", "Goretzka", "Gündogan", "Kroos", "Rüdiger", "Havertz", "Füllkrug", "Gnabry", "Sané", "Musiala", "Wirtz", "Brandt", "Hummels", "Süle", "Schlotterbeck", "Tah", "Can", "Henrichs", "Raum", "Gosens", "Trapp", "Ter Stegen"]
        },
        EN: { 
            flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", name: "Engeland",
            first: ["Jack", "Harry", "George", "Oliver", "Charlie", "Jacob", "Freddie", "Jude", "Mason", "Declan", "Phil", "Bukayo", "Marcus", "Trent", "Kyle", "John", "Jordan", "Luke", "Kieran", "Ben", "Aaron", "James", "Conor", "Cole", "Ollie", "Ivan", "Jarrod", "Anthony", "Kobbie", "Ezri", "Lewis", "Rico"],
            last: ["Smith", "Jones", "Taylor", "Brown", "Wilson", "Evans", "Walker", "Kane", "Sterling", "Foden", "Bellingham", "Saka", "Rashford", "Alexander-Arnold", "Stones", "Maguire", "Pickford", "Shaw", "Trippier", "Rice", "Grealish", "Maddison", "Gallagher", "Palmer", "Watkins", "Toney", "Bowen", "Gordon", "Mainoo", "Konsa", "Dunk", "Ramsdale"]
        },
        FR: { 
            flag: "🇫🇷", name: "Frankrijk",
            first: ["Kylian", "Antoine", "Hugo", "Louis", "Gabriel", "Léo", "Raphaël", "Maël", "Jules", "Paul", "Ousmane", "Kingsley", "Olivier", "Theo", "Lucas", "Ibrahima", "Dayot", "William", "Eduardo", "Aurelien", "Adrien", "Youssouf", "Randal", "Marcus", "Mike", "Brice", "Alphonse", "Warren", "Bradley", "Moussa", "N'Golo"],
            last: ["Mbappé", "Griezmann", "Pogba", "Giroud", "Dembele", "Hernandez", "Lloris", "Varane", "Kante", "Camavinga", "Tchouameni", "Rabiot", "Fofana", "Kolo Muani", "Thuram", "Maignan", "Samba", "Areola", "Saliba", "Upamecano", "Konaté", "Pavard", "Koundé", "Mendy", "Coman", "Diaby", "Barcola", "Zaïre-Emery", "Benzema", "Zidane", "Henry"]
        },
        ES: { 
            flag: "🇪🇸", name: "Spanje",
            first: ["Sergio", "Pablo", "Gavi", "Pedri", "Ansu", "Ferran", "Unai", "Iker", "Xavi", "Andres", "Alvaro", "Rodri", "Dani", "Aymeric", "Pau", "Alejandro", "Lamine", "Nico", "Mikel", "Alex", "David", "Kepa", "Robert", "Joselu", "Jesus", "Nacho", "Cesar", "Martin", "Yeremy", "Fabian", "Oihan", "Robin"],
            last: ["Garcia", "Rodriguez", "Gonzalez", "Fernandez", "Lopez", "Martinez", "Sanchez", "Perez", "Ramos", "Busquets", "Iniesta", "Morata", "Carvajal", "Laporte", "Torres", "Olmo", "Yamal", "Williams", "Oyarzabal", "Merino", "Raya", "Simon", "Balde", "Gaya", "Azpilicueta", "Navas", "Asensio", "Pino", "Ruiz", "Sancet", "Le Normand", "Cucurella"]
        },
        IT: {
            flag: "🇮🇹", name: "Italië",
            first: ["Gianluigi", "Alessandro", "Federico", "Nicolo", "Marco", "Lorenzo", "Ciro", "Leonardo", "Giorgio", "Francesco", "Davide", "Matteo", "Giovanni", "Giacomo", "Bryan", "Manuel", "Jorginho", "Rafael", "Andrea", "Luca", "Domenico", "Alessio", "Gianluca", "Mattia", "Riccardo", "Salvatore", "Vincenzo", "Stefano", "Antonio", "Michele"],
            last: ["Donnarumma", "Bastoni", "Bonucci", "Chiellini", "Barella", "Verratti", "Chiesa", "Immobile", "Insigne", "Pellegrini", "Locatelli", "Cristante", "Di Lorenzo", "Spinazzola", "Dimarco", "Acerbi", "Mancini", "Buongiorno", "Scalvini", "Frattesi", "Scamacca", "Retegui", "Zaccagni", "El Shaarawy", "Politano", "Berardi", "Vicario", "Meret", "Provedel", "Gatti", "Darmian"]
        },
        PT: { 
            flag: "🇵🇹", name: "Portugal",
            first: ["Cristiano", "Bernardo", "Bruno", "Ruben", "Diogo", "Joao", "Rafael", "Pepe", "Vitinha", "Otavio", "Goncalo", "Antonio", "Nuno", "Danilo", "Matheus", "Pedro", "Rui", "Jose", "Francisco", "Nelson", "Diogo", "Andre", "Ricardo", "Mario", "Tiago", "Miguel", "Luis", "Carlos", "Manuel", "Jorge"],
            last: ["Ronaldo", "Silva", "Fernandes", "Dias", "Jota", "Cancelo", "Leao", "Felix", "Palhinha", "Neves", "Ramos", "Inacio", "Mendes", "Pereira", "Nunes", "Neto", "Patricio", "Costa", "Sa", "Dalot", "Semedo", "Guerreiro", "Horta", "Conceicao", "Mario", "Bruma", "Pote", "Trincao", "Carvalho", "Moutinho", "Guedes"]
        },
        HR: {
            flag: "🇭🇷", name: "Kroatië",
            first: ["Luka", "Ivan", "Mateo", "Marcelo", "Andrej", "Josko", "Dominik", "Mario", "Josip", "Lovro", "Borna", "Domagoj", "Bruno", "Nikola", "Ante", "Marko", "Mislav", "Luka", "Ivica", "Dario", "Stipe", "Vedran", "Dejan", "Sime", "Tin", "Martin", "Nediljko", "Duje", "Kristijan", "Zvonimir"],
            last: ["Modric", "Rakitic", "Kovacic", "Brozovic", "Gvardiol", "Livakovic", "Perisic", "Pasalic", "Kramaric", "Petkovic", "Vlasic", "Sosa", "Juranovic", "Sutalo", "Erlic", "Vida", "Majer", "Ivanusec", "Orsic", "Budimir", "Pjaca", "Labrovic", "Ivusic", "Stanisic", "Pongracic", "Caleta-Car", "Barisic", "Baturina", "Sucic", "Marco-Pasalic"]
        },
        MA: {
            flag: "🇲🇦", name: "Marokko",
            first: ["Hakim", "Achraf", "Noussair", "Sofyan", "Yassine", "Nayef", "Romain", "Azzedine", "Youssef", "Amine", "Bilal", "Ismael", "Abde", "Selim", "Sofiane", "Munir", "Ilias", "Chadi", "Abdel", "Tarik", "Walid", "Jawad", "Karim", "Nordin", "Faycal", "Mehdi", "Brahim", "Oussama", "Anass", "Zakaria"],
            last: ["Ziyech", "Hakimi", "Mazraoui", "Amrabat", "Bounou", "Aguerd", "Saiss", "Ounahi", "En-Nesyri", "Harit", "El Khannouss", "Saibari", "Ezzalzouli", "Amallah", "Boufal", "El Kajoui", "Akhomach", "Riad", "Abqar", "Tissoudali", "Cheddira", "El Kaabi", "Rahimi", "Diaz", "Adli", "Benatia", "Belhanda", "Dirar", "El Ahmadi", "Boussoufa", "Hamdallah"]
        },
        TR: {
            flag: "🇹🇷", name: "Turkije",
            first: ["Hakan", "Arda", "Orkun", "Kerem", "Ferdi", "Merih", "Caglar", "Zeki", "Baris", "Ismail", "Salih", "Kenan", "Yusuf", "Semih", "Mert", "Ugurcan", "Altay", "Abdülkerim", "Kaan", "Cenk", "Enes", "Bertug", "Ridvan", "Ozan", "Samet", "Eren", "Okay", "Yunus", "Irfan", "Cengiz"],
            last: ["Calhanoglu", "Güler", "Kökcü", "Aktürkoglu", "Kadioglu", "Demiral", "Söyüncü", "Celik", "Yilmaz", "Yüksek", "Özcan", "Yildiz", "Yazici", "Kilicsoy", "Günok", "Cakir", "Bayindir", "Bardakci", "Ayhan", "Tosun", "Ünal", "Yildirim", "Elmali", "Kabak", "Akaydin", "Elmali", "Yokuslu", "Akgün", "Can Kahveci", "Ünder", "Müldür"]
        }
    },

    positions: ["K", "DM", "VL", "CV", "VR", "VVM", "CM", "CAM", "LB", "SP", "RB"],

    // Startselectie sjabloon: garandeert een speelbare 4-4-2 + reserves
    squadTemplate: ["K", "K", "CV", "CV", "VL", "VR", "CV", "DM", "CM", "CM", "CAM", "VVM", "LB", "RB", "SP", "SP", "LB", "SP"],

    newsTemplates: {
        bigWin: [
            "Gala-voorstelling van [WINNER] tegen [LOSER]!",
            "[WINNER] vernedert [LOSER] met monstescore.",
            "Supporters [LOSER] eisen ontslag trainer na wanvertoning.",
            "Genieten geblazen bij [WINNER] - [LOSER]."
        ],
        upset: [
            "Stunt van de week: [WINNER] verslaat [LOSER]!",
            "David verslaat Goliath: [WINNER] pakt de punten.",
            "Crisis bij [LOSER] na verlies tegen kleintje.",
            "Blamage voor [LOSER] op bezoek bij [WINNER]."
        ],
        draw: [
            "Slaapverwekkende remise tussen [HOME] en [AWAY].",
            "Brilstand bij [HOME] - [AWAY], toeschouwers de dupe.",
            "Spectaculair gelijkspel: [HOME] en [AWAY] delen punten."
        ],
        transfer: [
            "[PLAYER] maakt droomtransfer naar [CLUB].",
            "[CLUB] smijt met geld en haalt [PLAYER].",
            "Nieuwe aanwinst [PLAYER] gepresenteerd bij [CLUB].",
            "Fans [CLUB] blij met komst [PLAYER]."
        ]
    },
    
    realLeagues: {
        1: ["PSV", "Feyenoord", "FC Twente", "AZ", "Ajax", "NEC", "FC Utrecht", "Sparta Rotterdam", "Go Ahead Eagles", "Fortuna Sittard", "sc Heerenveen", "PEC Zwolle", "Almere City FC", "Heracles Almelo", "RKC Waalwijk", "Willem II", "FC Groningen", "NAC Breda"],
        2: ["Excelsior", "FC Volendam", "Vitesse", "ADO Den Haag", "Roda JC", "FC Dordrecht", "De Graafschap", "FC Emmen", "SC Cambuur", "VVV-Venlo", "MVV Maastricht", "Helmond Sport", "Telstar", "TOP Oss", "FC Den Bosch", "FC Eindhoven", "Jong Ajax", "Jong PSV", "Jong AZ", "Jong FC Utrecht"]
    },
    cities: ["Amsterdam", "Rotterdam", "Utrecht", "Eindhoven", "Groningen", "Tilburg", "Breda", "Zwolle", "Leiden", "Maastricht", "Dordrecht", "Emmen", "Venlo", "Almere", "Haarlem", "Apeldoorn", "Amersfoort", "Hengelo", "Assen", "Middelburg"],
    suffixes: ["FC", "United", "City", "Boys", "'04", "SV", "Rangers", "Stars", "Quick", "Boys", "Wanderers", "Rovers"]
};