// SPDX-License-Identifier: AGPL-3.0-or-later
import alpeDhuez from "../../routes/alpe-dhuez.json";
import bealachNaBa from "../../routes/bealach-na-ba.json";
import chapmansPeak from "../../routes/chapmans-peak.json";
import fuji from "../../routes/fuji.json";
import grossglockner from "../../routes/grossglockner.json";
import haleakala from "../../routes/haleakala.json";
import hotham from "../../routes/hotham.json";
import letras from "../../routes/letras.json";
import muur from "../../routes/muur.json";
import saCalobra from "../../routes/sa-calobra.json";
import schauinsland from "../../routes/schauinsland.json";
import stelvio from "../../routes/stelvio.json";
import tourmalet from "../../routes/tourmalet.json";
import tremola from "../../routes/tremola.json";
import trollstigen from "../../routes/trollstigen.json";
import ventoux from "../../routes/ventoux.json";
import vrsic from "../../routes/vrsic.json";
import { isRoute } from "../core/route/route.ts";

const files: unknown[] = [
  alpeDhuez, bealachNaBa, chapmansPeak, fuji, grossglockner, haleakala, hotham, letras, muur,
  saCalobra, schauinsland, stelvio, tourmalet, tremola, trollstigen, ventoux, vrsic,
];

/** Real roads that come with the game. See routes/README.md. */
export const FAMOUS_ROUTES = files.filter(isRoute);
