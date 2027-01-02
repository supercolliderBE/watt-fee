// SPDX-License-Identifier: AGPL-3.0-or-later

/** The sources of the real heights, in the words that they ask for: github.com/tilezen/joerd, docs/attribution.md. */
const TERRAIN = [
  "Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers",
  "United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey",
  "Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration",
  "ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards 1043681, 1559691, and 1542736",
  "Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017",
  "Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich",
  "Canada terrain data contains information licensed under the Open Government Licence – Canada",
  "Mexico terrain data source: INEGI, Continental relief, 2016",
  "New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government (All rights reserved)",
  "Norway terrain data © Kartverket",
  "United Kingdom terrain data © Environment Agency copyright and/or database right 2015. All rights reserved",
];

/** The name that the maker chose to show. */
export const MAKER = { name: "supercolliderBE", page: "https://github.com/supercolliderBE", code: "https://github.com/supercolliderBE/watt-fee" };

export const CREDITS = `
  <p><b>The game</b><br />Made by <a href="${MAKER.page}" target="_blank" rel="noreferrer">${MAKER.name}</a>. The code is open, under the GNU AGPL: <a href="${MAKER.code}" target="_blank" rel="noreferrer">github.com/supercolliderBE/watt-fee</a>.</p>
  <p><b>Real hills and mountains</b><br />Terrain Tiles by Mapzen, now part of the Linux Foundation, hosted by Amazon Web Services: <a href="https://registry.opendata.aws/terrain-tiles" target="_blank" rel="noreferrer">registry.opendata.aws/terrain-tiles</a>. Changed for this game: the land is adjusted to meet the road.</p>
  <ul>${TERRAIN.map((source) => `<li>${source}</li>`).join("")}</ul>
  <p><b>Real woods, fields and water</b><br />© ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>, <a href="https://esa-worldcover.org" target="_blank" rel="noreferrer">esa-worldcover.org</a>. Provided by the Microsoft Planetary Computer. Changed for this game: shown as colours, plants and water.</p>
  <p><b>Real buildings, roads and rivers</b><br /><a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>, © OpenStreetMap contributors.</p>
  <p><b>Photographed stone, grass and leaves</b><br />Scans from <a href="https://polyhaven.com" target="_blank" rel="noreferrer">Poly Haven</a>, CC0. Made ready for this game with Blender.</p>
  <p><b>Letters and numbers</b><br />The font <a href="https://github.com/googlefonts/nunito" target="_blank" rel="noreferrer">Nunito</a> by Vernon Adams, Jacques Le Bailly and others, under the SIL Open Font License.</p>
  <p><b>The bodies of the riders</b><br />Human Base Meshes by Dan Ulrich, from the <a href="https://www.blender.org" target="_blank" rel="noreferrer">Blender</a> project, CC0. Dressed and put on the bike for this game.</p>
  <p><b>Famous routes</b><br />Roads © OpenStreetMap contributors, Open Database License: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">openstreetmap.org/copyright</a>. Heights from the sources above. The width of the Mur de Huy was measured in Projet Informatique de Cartographie Continue (PICC), © Service public de Wallonie (SPW), <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>, <a href="https://geodata.wallonie.be/id/b795de68-726c-4bdf-a62a-a42686aa5b6f" target="_blank" rel="noreferrer">geodata.wallonie.be</a>.</p>
  <p><b>Along the Rhine</b><br />Contains information from EuroVelo GPX tracks downloaded from <a href="https://en.eurovelo.com/ev15" target="_blank" rel="noreferrer">www.EuroVelo.com</a> on 27 December 2026, which is made available here under the <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">Open Database License (ODbL)</a>. Changed for this game: one bank was chosen, and heights are from the sources above. EuroVelo® is a registered trademark of the European Cyclists' Federation, which has no part in this game.</p>
  <p><b>Along the Atlantic</b><br />Contains information from EuroVelo GPX tracks downloaded from <a href="https://en.eurovelo.com/ev1" target="_blank" rel="noreferrer">www.EuroVelo.com</a> on 31 December 2026, which is made available here under the <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">Open Database License (ODbL)</a>. Changed for this game: 30 stages were chosen, and bridges, tunnels and heights are from the sources above. EuroVelo® is a registered trademark of the European Cyclists' Federation, which has no part in this game.</p>
  <p><b>Sounds</b><br />Recordings of real bikes, real rain, real bells and real people from Freesound, given to everyone by their makers (CC0): <a href="https://freesound.org/people/Garuda1982/sounds/524115/" target="_blank" rel="noreferrer">gravel by Garuda1982</a>, <a href="https://freesound.org/people/gecop/sounds/528158/" target="_blank" rel="noreferrer">cobbles by gecop</a>, <a href="https://freesound.org/people/o_ciz/sounds/475432/" target="_blank" rel="noreferrer">tarmac by o_ciz</a> and <a href="https://freesound.org/people/vibe_crc/sounds/50062/" target="_blank" rel="noreferrer">rain by vibe_crc</a>, and <a href="https://freesound.org/people/kyles/sounds/455659/" target="_blank" rel="noreferrer">people cheering by kyles</a>, church bells: <a href="https://freesound.org/people/Kalomina/sounds/611469/" target="_blank" rel="noreferrer">one by Kalomina</a> and <a href="https://freesound.org/people/SamuelGremaud/sounds/454855/" target="_blank" rel="noreferrer">more by SamuelGremaud</a>, and <a href="https://freesound.org/people/Vurca/sounds/397352/" target="_blank" rel="noreferrer">a Japanese temple bell by Vurca</a>. Changed for this game: cut, filtered, evened out and mixed at random.</p>
  <p><b>Country borders</b><br />country-coder, ISC licence, © country-coder contributors.</p>
  <p><b>3D drawing</b><br />Three.js, MIT licence, © Three.js authors.</p>`;
