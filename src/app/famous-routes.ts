// SPDX-License-Identifier: AGPL-3.0-or-later
import alpeDHuez from "../../routes/alpe-dhuez.json";
import grossglockner from "../../routes/grossglockner.json";
import stelvio from "../../routes/stelvio.json";
import tourmalet from "../../routes/tourmalet.json";
import ventoux from "../../routes/ventoux.json";
import { isRoute } from "../core/route/route.ts";

const files: unknown[] = [alpeDHuez, grossglockner, stelvio, tourmalet, ventoux];

/** Real roads that come with the game. See routes/README.md. */
export const FAMOUS_ROUTES = files.filter(isRoute);
