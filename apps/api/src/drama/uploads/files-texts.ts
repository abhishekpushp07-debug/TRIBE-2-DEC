// Why a video took the place of another (VD-220.12), as the studio shows it: in English and in Hindi.
import type { WHYS } from "@tribe/validators";

export interface Said {
  en: string;
  hi: string;
}
const said = (en: string, hi: string): Said => ({ en, hi });

/** A creator names one of the first six; the way back and a change before the release explain themselves. */
export const REASONS: Readonly<Record<(typeof WHYS)[number] | "back" | "early", Said>> = {
  picture: said("Better picture", "तस्वीर बेहतर की गई"),
  sound: said("Better sound", "आवाज़ बेहतर की गई"),
  cut: said("A new cut", "एडिट बदला गया"),
  mistake: said("A mistake was corrected", "गलती सुधारी गई"),
  rights: said("A part without rights was taken out", "बिना अधिकार वाला हिस्सा हटाया गया"),
  other: said("Another reason", "कोई और कारण"),
  back: said("The earlier video was brought back", "पहले वाला वीडियो वापस लाया गया"),
  early: said("Changed before the release", "रिलीज़ से पहले बदला गया"),
};
