// SPDX-License-Identifier: AGPL-3.0-or-later
import { showStart } from "../ui/start.ts";

// The game asks who is riding, or for a name and weights on the first visit.
showStart(document.body, "ride.html", "bluetooth" in navigator);
