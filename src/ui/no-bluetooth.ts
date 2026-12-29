// SPDX-License-Identifier: AGPL-3.0-or-later

const link = (address: string, name: string) => `<a href="${address}" target="_blank" rel="noreferrer">${name}</a>`;
const [CHROME, EDGE] = [link("https://www.google.com/chrome/", "Chrome"), link("https://www.microsoft.com/edge", "Edge")];

/** What riders can do if their browser cannot reach a trainer. Only for browsers without Bluetooth. */
export function withoutBluetooth({ userAgent, maxTouchPoints }: { userAgent: string; maxTouchPoints: number }): string {
  // An iPad says that it is a Mac, but a Mac has no touch screen.
  if (/iPhone|iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) {
    return `<h2>Riding with a trainer? You need a computer</h2>
      <p>On an iPhone or iPad, no browser can connect to your trainer or sensors, not even Chrome. Open this page on a computer, in ${CHROME} or ${EDGE}.</p>`;
  }
  const browser = /Firefox/.test(userAgent) ? "Firefox" : /Safari/.test(userAgent) && !/Chrome|Chromium/.test(userAgent) ? "Safari" : "";
  const computer = /Macintosh/.test(userAgent) ? "Mac" : /Windows/.test(userAgent) ? "Windows" : "";
  return `<h2>Riding with a trainer? You need ${computer ? `the ${computer} app, ` : ""}Chrome or Edge</h2>
      <p>${browser ? `You are using ${browser}, which does` : "This browser does"} not let web pages connect to a trainer or sensors. ${computer ? "There are two free ways around it" : "The way around it is free and takes a few minutes"}:</p>
      ${computer ? `<ul><li><b>Chrome or Edge:</b> install ${CHROME} or ${EDGE}, open this same page there, and launch the game.</li>
        <li><b>The ${computer} app</b>${computer === "Mac" ? ", for Macs with an Apple chip" : ""}: <a href="#${computer.toLowerCase()}">download it here</a>. It is new, and your computer warns you the first time. We explain why, and what to do.</li></ul>`
    : `<ol><li>Install ${CHROME} or ${EDGE}, if you do not have it yet.</li><li>Open this same page there, and launch the game.</li></ol>`}
      <p>You only need it for riding${browser ? `, and can keep ${browser} for everything else` : ""}. Just looking around? That works right here: launch the game and click <b>Try without any sensors</b>.</p>`;
}
