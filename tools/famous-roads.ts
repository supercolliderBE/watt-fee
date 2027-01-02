// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Place } from "./road-maker.ts";

export interface FamousRoad {
  id: string;
  name: string;
  from: Place;
  to: Place;
  /** The number or name of the road on the map. Other roads are only used where that one does not go. Without it, the way goes over the larger roads. */
  road?: RegExp;
  /** The known height of the end: the map makes sharp summits too low. */
  topM?: number;
  /** Whether it may go over farm tracks, as the races of northern France do. They are closed then, so one-way streets do not count. */
  tracks?: boolean;
  /** These two replace the usual limits, for short or very steep roads. */
  steepest?: number;
  smoothM?: number;
  /** How wide the real street is, in metres, if it is old and narrow. Then the game gives it pavements, and houses right beside it. */
  streetM?: number;
  /** The road goes up a volcano, with its crater here. The game adds lava, smoke and black land. */
  crater?: Place;
  /** What the road should be like, to check the result: its length, and the height of its highest place. Absent for a road that still has to be made. */
  km?: number;
  highestM?: number;
}

/** The roads that come with the game, by country: at least five for each. */
export const FAMOUS_ROADS: Record<string, FamousRoad[]> = {
  // The poles have hardly any roads, so these have fewer than five. No satellite map of what covers the land has Antarctica: the game makes that up.
  Antarctica: [
    { id: "mcmurdo", name: "McMurdo Station to Williams Field", from: [-77.8465, 166.6640], to: [-77.8670, 167.0570], tracks: true, km: 10.4, highestM: 11 },
    { id: "king-george-island", name: "King George Island, from base to base", from: [-62.1970, -58.9600], to: [-62.2165, -58.9620], tracks: true, km: 2.9, highestM: 59 },
  ],
  Australia: [
    { id: "hotham", name: "Mount Hotham", from: [-36.889, 147.0644], to: [-36.97419, 147.13229], road: /^B500$/, km: 29.5, highestM: 1840 },
    { id: "mount-buller", name: "Mount Buller", from: [-37.1103, 146.3974], to: [-37.1463, 146.4495], km: 16.6, highestM: 1609 },
    { id: "falls-creek", name: "Falls Creek", from: [-36.7424, 147.1699], to: [-36.8635, 147.2816], km: 30.0, highestM: 1536 },
    { id: "mount-buffalo", name: "Mount Buffalo", from: [-36.6990, 146.9130], to: [-36.7222, 146.8200], km: 27.7, highestM: 1345 },
    { id: "kunanyi", name: "kunanyi / Mount Wellington, Tasmania", from: [-42.8825, 147.3281], to: [-42.8960, 147.2373], topM: 1265, km: 20.4, highestM: 1265 },
    { id: "great-ocean-road", name: "Great Ocean Road, Lorne to Apollo Bay", from: [-38.5405, 143.9750], to: [-38.7560, 143.6690], road: /^B100$/, km: 44.5, highestM: 71 },
  ],
  Austria: [
    { id: "grossglockner", name: "Grossglockner High Alpine Road", from: [47.284, 12.823], to: [47.1168, 12.8239], road: /^(Großglockner Hochalpenstraße|Glocknerstraße)$/, topM: 2428, km: 27, highestM: 2428 },
    { id: "kitzbuheler-horn", name: "Kitzbüheler Horn", from: [47.4672, 12.3914], to: [47.4761, 12.4298], road: /Kitzbüheler Horn|Ried Riesberg/, steepest: 0.19, km: 9.3, highestM: 1984 },
    { id: "solden", name: "Ötztal Glacier Road", from: [46.9666, 11.0073], to: [46.9321, 10.9324], km: 13.4, highestM: 2711 },
    { id: "silvretta", name: "Silvretta High Alpine Road", from: [46.9690, 10.0607], to: [46.9180, 10.0956], road: /^(L ?188|Silvretta.*)$/, topM: 2032, km: 14.7, highestM: 2032 },
    { id: "timmelsjoch", name: "Timmelsjoch", from: [46.9666, 11.0073], to: [46.9053, 11.0973], road: /^(B ?186|Timmelsjoch.*)$/, topM: 2474, km: 23.2, highestM: 2473 },
  ],
  Belgium: [
    { id: "muur", name: "Muur van Geraardsbergen", from: [50.7716, 3.8797], to: [50.77223, 3.89012], road: /^(Brugstraat|Markt|Vesten|Oudebergstraat|Oudeberg|Kapelmuur)$/, steepest: 0.2, smoothM: 40, km: 1.1, highestM: 104 },
    { id: "oude-kwaremont", name: "Oude Kwaremont", from: [50.7844, 3.5252], to: [50.7703, 3.5298], road: /^(Broektestraat|Kwaremontplein|Schilderstraat)$/, smoothM: 60, km: 1.7, highestM: 99 },
    { id: "koppenberg", name: "Koppenberg", from: [50.8128, 3.5720], to: [50.81058, 3.58218], road: /^(Steengat|Koppenberg)$/, steepest: 0.2, smoothM: 40, km: 0.7, highestM: 74 },
    { id: "molenberg", name: "Molenberg", from: [50.8612, 3.6957], to: [50.8607, 3.7043], road: /^(Smarre|Molenberg)$/, steepest: 0.17, smoothM: 40, km: 0.9, highestM: 55 },
    { id: "haaghoek", name: "Haaghoek", from: [50.8351, 3.6996], to: [50.8225, 3.7163], road: /^Haaghoek$/, smoothM: 60, km: 1.9, highestM: 78 },
    { id: "paterberg", name: "Paterberg", from: [50.7838, 3.5414], to: [50.7821, 3.5490], road: /^(Middelloopstraat|Paterbergstraat)$/, steepest: 0.2, smoothM: 40, km: 0.6, highestM: 69 },
    { id: "taaienberg", name: "Taaienberg", from: [50.7947, 3.6266], to: [50.7957, 3.6353], road: /^Taaienberg$/, steepest: 0.16, smoothM: 40, km: 0.6, highestM: 79 },
    { id: "eikenberg", name: "Eikenberg", from: [50.8189, 3.6404], to: [50.8271, 3.6370], road: /^Eikenberg$/, smoothM: 60, km: 1.0, highestM: 79 },
    { id: "mariaborrestraat", name: "Mariaborrestraat and Stationsberg", from: [50.8105, 3.6011], to: [50.8006, 3.6213], road: /^(Steenbeekdries|Mariaborrestraat|Stationsberg)$/, smoothM: 60, km: 2.1, highestM: 62 },
    { id: "bosberg", name: "Bosberg", from: [50.7690, 3.9280], to: [50.7687, 3.9393], road: /^Kapellestraat$/, smoothM: 60, km: 0.8, highestM: 107 },
    { id: "huy", name: "Mur de Huy", from: [50.5193, 5.2474], to: [50.5138, 5.2495], road: /^(Chemin des Chapelles|Plaine de la Sarte)$/, steepest: 0.2, smoothM: 40, streetM: 4.6, km: 0.8, highestM: 198 },
    { id: "botrange", name: "Signal de Botrange", from: [50.6290, 6.0370], to: [50.5015, 6.0930], topM: 694, km: 17.5, highestM: 696 },
    { id: "belgian-coast", name: "Belgian Coast, De Panne to Ostend", from: [51.0990, 2.5930], to: [51.2270, 2.9150], road: /^N34$/, km: 31.1, highestM: 15 },
  ],
  Colombia: [
    { id: "letras", name: "Alto de Letras", from: [5.2, -74.893], to: [5.04434, -75.33253], road: /^50$/, topM: 3679, km: 80, highestM: 3679 },
    { id: "patios", name: "Alto de Patios", from: [4.6490, -74.0560], to: [4.6622, -74.0102], km: 9.1, highestM: 3012 },
    { id: "la-linea", name: "Alto de La Línea", from: [4.4406, -75.4277], to: [4.4727, -75.5559], road: /^40$/, km: 22.8, highestM: 3278 },
    { id: "las-palmas", name: "Alto de Las Palmas", from: [6.2369, -75.5692], to: [6.1533, -75.5344], km: 15.2, highestM: 2516 },
    { id: "el-verjon", name: "Alto del Verjón", from: [4.5952, -74.0683], to: [4.5600, -74.0100], km: 15.8, highestM: 3373 },
  ],
  France: [
    { id: "alpe-dhuez", name: "Alpe d'Huez", from: [45.0585, 6.0345], to: [45.092, 6.069], road: /^D ?211$/, km: 13.8, highestM: 1830 },
    { id: "ventoux", name: "Mont Ventoux", from: [44.124, 5.18], to: [44.1736, 5.2786], road: /^D ?974( G)?$/, topM: 1909, km: 21.4, highestM: 1909 },
    { id: "tourmalet", name: "Col du Tourmalet", from: [42.872, -0.003], to: [42.9083, 0.1451], road: /^D ?918$/, topM: 2115, km: 18.8, highestM: 2115 },
    { id: "galibier", name: "Col du Galibier", from: [45.1650, 6.4296], to: [45.0641, 6.4079], road: /^D ?902( B)?$/, topM: 2642, km: 18.0, highestM: 2642 },
    { id: "izoard", name: "Col d'Izoard", from: [44.8984, 6.6436], to: [44.8197, 6.7350], road: /^D ?902$/, topM: 2360, km: 17.6, highestM: 2359 },
    { id: "iseran", name: "Col de l'Iseran", from: [45.6180, 6.7690], to: [45.4172, 7.0309], road: /^D ?902$/, topM: 2764, steepest: 0.14, km: 47.2, highestM: 2763 },
    { id: "bonette", name: "Cime de la Bonette", from: [44.4125, 6.7315], to: [44.32045, 6.80690], road: /^(D ?64|M 2205)$|Bonette/, topM: 2802, km: 22.5, highestM: 2800 },
    { id: "arenberg", name: "Arenberg Forest", from: [50.3884, 3.4239], to: [50.4054, 3.4062], road: /^Drève des Boules d.Hérin$/, tracks: true, steepest: 0.05, km: 2.3, highestM: 37 },
    { id: "mons-en-pevele", name: "Mons-en-Pévèle", from: [50.4862, 3.1212], to: [50.4870, 3.1036], road: /^(Voie du Grand Cat|Pavé du Blocus)$/, tracks: true, steepest: 0.05, km: 1.9, highestM: 64 },
    { id: "carrefour-de-larbre", name: "Carrefour de l’Arbre", from: [50.5793, 3.2355], to: [50.5931, 3.2143], road: /^(Chemin de Bourghelles|Pavé de l.Arbre)$/, tracks: true, steepest: 0.05, km: 2.4, highestM: 53 },
    { id: "esterel", name: "Corniche de l'Esterel, French Riviera", from: [43.4240, 6.7700], to: [43.5060, 6.9439], road: /^D ?(559|1098|98|6098)$/, steepest: 0.08, smoothM: 500, km: 27.7, highestM: 108 },
  ],
  Germany: [
    { id: "schauinsland", name: "Schauinsland", from: [47.9682, 7.853], to: [47.90826, 7.89205], road: /^L 124$/, km: 14.9, highestM: 1200 },
    { id: "grosser-feldberg", name: "Grosser Feldberg", from: [50.2033, 8.5834], to: [50.2318, 8.4568], topM: 878, km: 15.5, highestM: 878 },
    { id: "brocken", name: "Brocken", from: [51.7647, 10.6597], to: [51.7991, 10.6156], topM: 1141, km: 10.6, highestM: 1138 },
    { id: "rossfeld", name: "Rossfeld Panorama Road", from: [47.6330, 13.0020], to: [47.6240, 13.0900], km: 12.9, highestM: 1535 },
    { id: "kandel", name: "Kandel", from: [48.0925, 7.9591], to: [48.0625, 8.0113], road: /^L ?186$/, km: 11.3, highestM: 1196 },
    { id: "sylt", name: "Sylt, from end to end", from: [54.7580, 8.2870], to: [55.0170, 8.4330], km: 33.3, highestM: 26 },
  ],
  Italy: [
    { id: "stelvio", name: "Stelvio Pass", from: [46.618, 10.59], to: [46.5286, 10.453], road: /^SS38$/, topM: 2757, km: 24.5, highestM: 2757 },
    { id: "mortirolo", name: "Passo del Mortirolo", from: [46.2582, 10.2554], to: [46.2479, 10.2983], topM: 1852, steepest: 0.17, km: 11.1, highestM: 1851 },
    { id: "gavia", name: "Passo di Gavia", from: [46.2586, 10.5087], to: [46.3435, 10.4873], road: /^SS ?300$/, topM: 2618, km: 17.1, highestM: 2618 },
    { id: "pordoi", name: "Passo Pordoi", from: [46.4769, 11.7711], to: [46.4876, 11.8122], road: /^SS ?48$/, topM: 2239, km: 12.6, highestM: 2238 },
    { id: "zoncolan", name: "Monte Zoncolan", from: [46.4829, 12.8654], to: [46.5010, 12.9260], topM: 1735, steepest: 0.19, km: 9.7, highestM: 1734 },
    { id: "etna", name: "Mount Etna, Sicily", from: [37.6137, 15.0240], to: [37.6996, 14.9990], road: /^SP ?92$/, crater: [37.7510, 14.9934], km: 18.6, highestM: 1911 },
    { id: "vesuvius", name: "Mount Vesuvius, Naples", from: [40.8060, 14.3480], to: [40.8283, 14.4280], crater: [40.8214, 14.4261], km: 12.7, highestM: 990 },
    { id: "amalfi", name: "Amalfi Coast, Positano to Vietri", from: [40.6290, 14.4850], to: [40.6720, 14.7270], road: /163/, steepest: 0.075, smoothM: 700, km: 35.7, highestM: 176 },
  ],
  Japan: [
    { id: "fuji", name: "Mount Fuji Subaru Line", from: [35.4523, 138.7587], to: [35.395, 138.733], road: /^(707|富士スバルライン)$/, topM: 2305, crater: [35.3606, 138.7274], km: 24, highestM: 2305 },
    { id: "norikura", name: "Norikura Echo Line", from: [36.1222, 137.6270], to: [36.1240, 137.5550], crater: [36.1064, 137.5536], km: 20.3, highestM: 2710 },
    { id: "hakone", name: "Hakone", from: [35.2332, 139.1035], to: [35.21720, 139.03839], road: /^1$/, topM: 874, crater: [35.2440, 139.0200], km: 13.3, highestM: 874 },
    { id: "shibu", name: "Shibu Pass", from: [36.6208, 138.5963], to: [36.66122, 138.53558], road: /^292$/, topM: 2172, km: 19.3, highestM: 2172 },
    { id: "irohazaka", name: "Irohazaka", from: [36.7390, 139.5271], to: [36.7368, 139.5170], road: /^120$/, topM: 1274, km: 7.2, highestM: 1300 },
    { id: "aso", name: "Mount Aso, Kyushu", from: [32.9376, 131.0790], to: [32.8830, 131.0560], road: /^111$/, crater: [32.8847, 131.0850], km: 13.1, highestM: 1155 },
    { id: "shonan", name: "Shonan Coast, Kamakura to Oiso", from: [35.3080, 139.5450], to: [35.3080, 139.3200], road: /^(134|1)$/, km: 22.0, highestM: 16 },
  ],
  Norway: [
    { id: "trollstigen", name: "Trollstigen", from: [62.5, 7.67], to: [62.432, 7.664], road: /^63$/, km: 12.2, highestM: 870 },
    { id: "lysebotn", name: "Lysebotn hairpins", from: [59.0551, 6.6467], to: [59.0430, 6.6550], km: 7.1, highestM: 611 },
    { id: "dalsnibba", name: "Dalsnibba from Geiranger", from: [62.1006, 7.2059], to: [62.0479, 7.2713], topM: 1476, km: 20.3, highestM: 1474 },
    { id: "sognefjellet", name: "Sognefjellet", from: [61.4920, 7.6010], to: [61.5652, 7.9977], road: /^55$/, km: 32.6, highestM: 1416 },
    { id: "aurlandsfjellet", name: "Aurlandsfjellet Snow Road", from: [60.9058, 7.1870], to: [60.92466, 7.30871], road: /^5627$/, km: 16.6, highestM: 1311 },
    { id: "atlantic-road", name: "Atlantic Road from Bud", from: [62.9080, 6.9130], to: [63.0080, 7.4450], road: /64$/, km: 36.0, highestM: 35 },
    { id: "north-cape", name: "North Cape", from: [70.9821, 25.9704], to: [71.1690, 25.7830], km: 33.5, highestM: 301 },
  ],
  Slovenia: [
    { id: "vrsic", name: "Vršič Pass", from: [46.484, 13.785], to: [46.43478, 13.74371], road: /^206$/, topM: 1611, km: 11.7, highestM: 1611 },
    { id: "mangart", name: "Mangart Saddle", from: [46.4067, 13.6036], to: [46.4444, 13.6468], road: /^902$/, topM: 2055, km: 10.4, highestM: 2054 },
    { id: "rogla", name: "Rogla", from: [46.3716, 15.3900], to: [46.4532, 15.3332], km: 16.4, highestM: 1483 },
    { id: "krvavec", name: "Krvavec", from: [46.2624, 14.4939], to: [46.2973, 14.5287], km: 14.6, highestM: 1548 },
    { id: "pokljuka", name: "Pokljuka from Bled", from: [46.3684, 14.1101], to: [46.3441, 13.9219], km: 21.5, highestM: 1363 },
  ],
  "South Africa": [
    { id: "chapmans-peak", name: "Chapman's Peak Drive", from: [-34.0466, 18.3618], to: [-34.0971, 18.3703], road: /^M6$/, steepest: 0.09, km: 9.4, highestM: 156 },
    { id: "suikerbossie", name: "Suikerbossie", from: [-34.0431, 18.3556], to: [-34.0110, 18.3504], road: /^M6$/, smoothM: 100, km: 4.4, highestM: 167 },
    { id: "franschhoek", name: "Franschhoek Pass", from: [-33.9092, 19.1194], to: [-33.9071, 19.1570], road: /^R45$/, km: 7.6, highestM: 739 },
    { id: "bainskloof", name: "Bainskloof Pass", from: [-33.6431, 19.0106], to: [-33.6177, 19.1006], road: /^R301$/, km: 14.4, highestM: 594 },
    { id: "du-toitskloof", name: "Du Toitskloof Pass", from: [-33.7310, 18.9642], to: [-33.6963, 19.0740], road: /^R101$/, km: 18.7, highestM: 818 },
  ],
  Spain: [
    { id: "sa-calobra", name: "Sa Calobra, Mallorca", from: [39.851, 2.7991], to: [39.82754, 2.81799], road: /^Ma-2141$/, topM: 682, km: 9.9, highestM: 682 },
    { id: "angliru", name: "Alto de l'Angliru", from: [43.2307, -5.8820], to: [43.2216, -5.9424], topM: 1570, steepest: 0.2, km: 12.9, highestM: 1575 },
    { id: "covadonga", name: "Lagos de Covadonga", from: [43.3080, -5.0518], to: [43.2690, -4.9850], road: /^CO-4$/, km: 11.7, highestM: 1115 },
    { id: "sierra-nevada", name: "Sierra Nevada to Hoya de la Mora", from: [37.1637, -3.5019], to: [37.0934, -3.3869], road: /^A-395$/, topM: 2500, km: 27.4, highestM: 2499 },
    { id: "teide", name: "Mount Teide, Tenerife", from: [28.3899, -16.5236], to: [28.2546, -16.6260], road: /^TF-21$/, crater: [28.2724, -16.6425], km: 39.1, highestM: 2372 },
    { id: "costa-brava", name: "Costa Brava, Tossa to Sant Feliu", from: [41.7220, 2.9310], to: [41.7810, 3.0250], road: /^GI-?682$/, km: 20.8, highestM: 162 },
  ],
  Svalbard: [
    { id: "adventdalen", name: "Longyearbyen to Adventdalen", from: [78.2180, 15.6350], to: [78.1700, 16.0300], tracks: true, km: 11.2, highestM: 43 },
    { id: "bjorndalen", name: "Longyearbyen to Bjørndalen", from: [78.2180, 15.6350], to: [78.2449, 15.3779], tracks: true, km: 8.3, highestM: 47 },
  ],
  Switzerland: [
    { id: "tremola", name: "Gotthard Pass by the Tremola", from: [46.529, 8.608], to: [46.55901, 8.56232], road: /^(561|Via San Gottardo)$/, topM: 2106, km: 13.2, highestM: 2106 },
    { id: "furka", name: "Furka Pass", from: [46.5988, 8.5021], to: [46.5727, 8.4152], road: /^19$/, topM: 2429, km: 12.1, highestM: 2429 },
    { id: "grimsel", name: "Grimsel Pass", from: [46.7054, 8.2286], to: [46.5615, 8.3377], road: /^6$/, topM: 2164, km: 26.3, highestM: 2163 },
    { id: "susten", name: "Susten Pass", from: [46.7068, 8.5996], to: [46.7299, 8.4471], road: /^11$/, topM: 2224, km: 17.7, highestM: 2226 },
    { id: "klausen", name: "Klausen Pass", from: [46.8821, 8.6414], to: [46.8682, 8.8554], road: /^17$/, topM: 1948, km: 23.9, highestM: 1947 },
    { id: "great-st-bernard", name: "Great St Bernard Pass", from: [46.0826, 7.0598], to: [45.8690, 7.1705], road: /^21$/, topM: 2469, km: 40.4, highestM: 2468 },
  ],
  "United Kingdom": [
    { id: "bealach-na-ba", name: "Bealach na Bà", from: [57.4183, -5.6026], to: [57.41158, -5.70075], road: /^C1087$/, topM: 626, steepest: 0.2, km: 9, highestM: 626 },
    { id: "great-dun-fell", name: "Great Dun Fell", from: [54.6379, -2.4983], to: [54.6841, -2.4516], topM: 847, steepest: 0.19, km: 8.1, highestM: 847 },
    { id: "holme-moss", name: "Holme Moss", from: [53.5571, -1.8181], to: [53.5303, -1.8553], road: /^A6024$/, topM: 524, km: 4.8, highestM: 523 },
    { id: "box-hill", name: "Box Hill Zig Zag Road", from: [51.2566, -0.3230], to: [51.2494, -0.3083], road: /^Zig Zag Road$/, smoothM: 100, km: 2.9, highestM: 187 },
    { id: "cheddar-gorge", name: "Cheddar Gorge", from: [51.2826, -2.7657], to: [51.27565, -2.72087], road: /^B3135$/, smoothM: 100, km: 5.0, highestM: 224 },
    { id: "antrim-coast", name: "Antrim Coast Road, Northern Ireland", from: [54.8560, -5.8180], to: [55.0830, -6.0590], road: /^A2$/, km: 39.0, highestM: 26 },
  ],
  "United States": [
    { id: "haleakala", name: "Haleakalā, Hawaii", from: [20.915, -156.382], to: [20.7097, -156.2533], road: /^HI (36|37|365|377|378|390)$/, topM: 3055, crater: [20.7140, -156.2170], km: 56.8, highestM: 3055 },
    { id: "pikes-peak", name: "Pikes Peak, Colorado", from: [38.8968, -104.9721], to: [38.8404, -105.0440], road: /^Pikes Peak (Highway|Toll Road)$/, topM: 4302, km: 30.3, highestM: 4301 },
    { id: "mount-blue-sky", name: "Mount Blue Sky, Colorado", from: [39.7426, -105.5136], to: [39.5883, -105.6437], road: /^(CO|SH) (103|5)$/, topM: 4307, km: 44.5, highestM: 4307 },
    { id: "mount-washington", name: "Mount Washington Auto Road, New Hampshire", from: [44.2890, -71.2280], to: [44.2705, -71.3033], road: /^Mount Washington Auto Road$/, topM: 1910, steepest: 0.16, km: 12.0, highestM: 1908 },
    { id: "mount-lemmon", name: "Mount Lemmon, Arizona", from: [32.3090, -110.7190], to: [32.4448, -110.7606], road: /Catalina Highway|General Hitchcock/, km: 35.4, highestM: 2492 },
    { id: "kilauea", name: "Kīlauea by the Chain of Craters, Hawaii", from: [19.2946, -155.0983], to: [19.4295, -155.2570], road: /Chain of Craters|Crater Rim/, crater: [19.4060, -155.2810], km: 35.2, highestM: 1211 },
    { id: "big-sur", name: "Big Sur, California", from: [36.5380, -121.9110], to: [36.2520, -121.7870], road: /^CA 1$/, km: 41.5, highestM: 169 },
    { id: "florida-keys", name: "Seven Mile Bridge, Florida Keys", from: [24.7110, -81.0920], to: [24.6700, -81.3540], road: /^US 1$/, km: 29.2, highestM: 5 },
    { id: "hana", name: "Road to Hāna, Hawaii", from: [20.9150, -156.3820], to: [20.7570, -155.9880], road: /^HI 360?$/, km: 70.4, highestM: 389 },
  ],
};
