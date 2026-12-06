// Web-only strings: lines the shared table (mobile/src/i18n/strings.ts) has no web wording for. On the web, "update"
// means reload the page, not visit an app store (12w, user-approved default). Same shape as the shared table; no final
// period (copy rule). Move them into the shared table if mobile ever adds web wording.
export const webStrings = {
  "update.web.body": {
    en: "This version of Tribe is no longer supported. Reload to get the latest version",
    hi: "Tribe का यह वर्शन अब सपोर्ट नहीं होता। नया वर्शन पाने के लिए पेज फिर से लोड करें",
  },
  "update.web.reload": { en: "Reload", hi: "फिर से लोड करें" },
};
