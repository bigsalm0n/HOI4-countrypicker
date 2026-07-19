// Country data per campaign. Each country: { name, code, tier }
//   code: flagcdn.com code (ISO 3166-1 alpha-2, or subdivisions like "gb-sct").
//         Historical nations use the closest modern proxy flag.
//   tier: 'easy' | 'medium' | 'hard' — difficulty preset the country belongs to.
// You can add a 'customImage' property to any country to override the flag.

const GAME_DATA = {
    hoi4: {
        title: 'HOI4 Country Selection',
        short: 'HOI4',
        countries: [
            // --- Easy: majors and alt-history major paths ---
            { name: "Germany (Communist)", code: "de", tier: "easy" },
            { name: "Germany (Monarchy)", code: "de", tier: "easy" },
            { name: "Germany (Democratic)", code: "de", tier: "easy" },
            { name: "UK (Monarchy)", code: "gb", tier: "easy" },
            { name: "UK (Fascist)", code: "gb", tier: "easy" },
            { name: "USA (Fascist)", code: "us", tier: "easy" },
            { name: "Russia (White)", code: "ru", tier: "easy" },
            { name: "Japan (Any)", code: "jp", tier: "easy" },
            { name: "Italy (Rome)", code: "it", tier: "easy" },
            { name: "France", code: "fr", tier: "easy" },
            { name: "China (Major)", code: "cn", tier: "easy" },
            { name: "Spain", code: "es", tier: "easy" },
            { name: "Poland", code: "pl", tier: "easy" },
            { name: "Turkey", code: "tr", tier: "easy" },
            { name: "Czechoslovakia", code: "cz", tier: "easy" },
            { name: "Netherlands", code: "nl", tier: "easy" },
            { name: "Sweden", code: "se", tier: "easy" },
            { name: "British Raj", code: "in", tier: "easy" },
            { name: "Brazil", code: "br", tier: "easy" },
            { name: "Canada", code: "ca", tier: "easy" },
            // --- Medium: capable minors ---
            { name: "Mexico", code: "mx", tier: "medium" },
            { name: "Romania", code: "ro", tier: "medium" },
            { name: "Yugoslavia", code: "rs", tier: "medium" },
            { name: "Argentina", code: "ar", tier: "medium" },
            { name: "Hungary", code: "hu", tier: "medium" },
            { name: "Austria", code: "at", tier: "medium" },
            { name: "Finland", code: "fi", tier: "medium" },
            { name: "Norway", code: "no", tier: "medium" },
            { name: "Belgium", code: "be", tier: "medium" },
            { name: "Greece", code: "gr", tier: "medium" },
            { name: "Portugal", code: "pt", tier: "medium" },
            { name: "Australia", code: "au", tier: "medium" },
            { name: "South Africa", code: "za", tier: "medium" },
            { name: "Siam", code: "th", tier: "medium" },
            { name: "Switzerland", code: "ch", tier: "medium" },
            { name: "Bulgaria", code: "bg", tier: "medium" },
            { name: "Manchukuo", code: "cn", tier: "medium" },
            { name: "Colombia", code: "co", tier: "medium" },
            // --- Hard: true minors ---
            { name: "Venezuela", code: "ve", tier: "hard" },
            { name: "Peru", code: "pe", tier: "hard" },
            { name: "Iran", code: "ir", tier: "hard" },
            { name: "Baltics", code: "ee", tier: "hard" },
            { name: "China (Minor)", code: "cn", tier: "hard" },
        ],
    },
    eu4: {
        title: 'EU4 Country Selection',
        short: 'EU4 / EU5',
        countries: [
            // --- Easy: great powers with strong, forgiving starts ---
            { name: "France", code: "fr", tier: "easy" },
            { name: "Ottomans", code: "tr", tier: "easy" },
            { name: "Castile", code: "es", tier: "easy" },
            { name: "Portugal", code: "pt", tier: "easy" },
            { name: "England", code: "gb", tier: "easy" },
            { name: "Austria", code: "at", tier: "easy" },
            { name: "Muscovy", code: "ru", tier: "easy" },
            { name: "Poland", code: "pl", tier: "easy" },
            { name: "Ming", code: "cn", tier: "easy" },
            { name: "Venice", code: "it", tier: "easy" },
            { name: "Mamluks", code: "eg", tier: "easy" },
            { name: "Vijayanagar", code: "in", tier: "easy" },
            // --- Medium: solid regional powers ---
            { name: "Brandenburg", code: "de", tier: "medium" },
            { name: "Sweden", code: "se", tier: "medium" },
            { name: "Denmark", code: "dk", tier: "medium" },
            { name: "Bohemia", code: "cz", tier: "medium" },
            { name: "Hungary", code: "hu", tier: "medium" },
            { name: "Aragon", code: "es", tier: "medium" },
            { name: "Burgundy", code: "be", tier: "medium" },
            { name: "Naples", code: "it", tier: "medium" },
            { name: "Milan", code: "it", tier: "medium" },
            { name: "Genoa", code: "it", tier: "medium" },
            { name: "Scotland", code: "gb-sct", tier: "medium" },
            { name: "Lithuania", code: "lt", tier: "medium" },
            { name: "Novgorod", code: "ru", tier: "medium" },
            { name: "Timurids", code: "uz", tier: "medium" },
            { name: "Japan", code: "jp", tier: "medium" },
            { name: "Korea", code: "kr", tier: "medium" },
            { name: "Morocco", code: "ma", tier: "medium" },
            { name: "Tunis", code: "tn", tier: "medium" },
            { name: "Ethiopia", code: "et", tier: "medium" },
            { name: "Mali", code: "ml", tier: "medium" },
            { name: "Ayutthaya", code: "th", tier: "medium" },
            { name: "Delhi", code: "in", tier: "medium" },
            { name: "Bengal", code: "bd", tier: "medium" },
            // --- Hard: surrounded, tiny, or on a timer ---
            { name: "Byzantium", code: "gr", tier: "hard" },
            { name: "Granada", code: "es", tier: "hard" },
            { name: "Navarra", code: "es", tier: "hard" },
            { name: "Albania", code: "al", tier: "hard" },
            { name: "Serbia", code: "rs", tier: "hard" },
            { name: "Wallachia", code: "ro", tier: "hard" },
            { name: "Ragusa", code: "hr", tier: "hard" },
            { name: "Cyprus", code: "cy", tier: "hard" },
            { name: "Georgia", code: "ge", tier: "hard" },
            { name: "Trebizond", code: "tr", tier: "hard" },
            { name: "Theodoro", code: "ua", tier: "hard" },
            { name: "Ryukyu", code: "jp", tier: "hard" },
            { name: "Ireland", code: "ie", tier: "hard" },
            { name: "Wales", code: "gb-wls", tier: "hard" },
            { name: "Switzerland", code: "ch", tier: "hard" },
            { name: "Holland", code: "nl", tier: "hard" },
        ],
    },
};

// Helper to get flag URL
function getFlagUrl(country) {
    if (country.customImage) return country.customImage;
    if (country.code) return `https://flagcdn.com/w320/${country.code}.png`;
    return null;
}
