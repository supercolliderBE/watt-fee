// SPDX-License-Identifier: AGPL-3.0-or-later

/** A name as the first part of a file name, with only letters and numbers of any language. */
export const fileNameOf = (name = ""): string => name.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "").replace(/.$/su, "$&-");

/** Saves a text as a file in the rider's downloads folder. */
export function saveFile(name: string, text: string, type: string): void {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
