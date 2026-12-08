// Canonical string table (REQ-7): every user-facing string, keyed once. English is required; Hindi is filled
// for the five tabs and core actions; a missing Hindi value falls back to English (REQ-8).
// Pure TypeScript so the string test can run in plain Node.

export type Language = "en" | "hi";
export type Entry = { en: string; hi?: string };

export const strings = {
  // Tabs (fixed order lives in the navigation registry)
  "tab.home": { en: "Home", hi: "होम" },
  "tab.colleges": { en: "Colleges", hi: "कॉलेज" },
  "tab.tribes": { en: "Tribes", hi: "ट्राइब्स" },
  "tab.connections": { en: "Connections", hi: "कनेक्शन" },
  "tab.create": { en: "Create", hi: "बनाएं" },
  "nav.primary": { en: "Main sections", hi: "मुख्य हिस्से" },

  // Title bar and stacked screens
  "action.search": { en: "Search", hi: "खोजें" },
  "action.inbox": { en: "Inbox", hi: "इनबॉक्स" },
  "action.profile": { en: "Profile", hi: "प्रोफ़ाइल" },
  "action.back": { en: "Back", hi: "वापस" },
  "action.backHome": { en: "Back to Home", hi: "होम पर वापस जाएं" },
  "action.close": { en: "Close", hi: "बंद करें" },
  "wordmark.label": { en: "Tribe", hi: "Tribe" },

  // Create sheet
  "create.title": { en: "Create", hi: "बनाएं" },
  "create.subtitle": { en: "Everything you post shows who can see it", hi: "हर पोस्ट पर लिखा होगा कि उसे कौन देख सकता है" },
  "create.post": { en: "Post", hi: "पोस्ट" },
  "create.question": { en: "Question", hi: "सवाल" },
  "create.event": { en: "Event", hi: "इवेंट" },
  "create.photo": { en: "Photo", hi: "फ़ोटो" },
  "create.confession": { en: "Confession", hi: "कन्फ़ेशन" },
  "create.notYet": { en: "Not available yet", hi: "अभी उपलब्ध नहीं" },
  "audience.campus": { en: "Campus", hi: "कैंपस" },
  "audience.label": { en: "Visible to", hi: "कौन देख सकता है" },

  // Honest empty states: what is missing, then what will be here
  "empty.home.1": { en: "Nothing from your campus yet", hi: "आपके कैंपस से अभी कुछ नहीं है" },
  "empty.home.2": { en: "Posts, questions and events from your college will appear here once you join", hi: "जुड़ने के बाद आपके कॉलेज की पोस्ट, सवाल और इवेंट यहां दिखेंगे" },
  "empty.colleges.1": { en: "No colleges to show yet", hi: "दिखाने के लिए अभी कोई कॉलेज नहीं है" },
  "empty.colleges.2": { en: "Verified colleges and their public pages will be listed here", hi: "सत्यापित कॉलेज और उनके सार्वजनिक पेज यहां दिखेंगे" },
  "empty.tribes.1": { en: "Tribes are not open yet", hi: "ट्राइब्स अभी शुरू नहीं हुए हैं" },
  "empty.tribes.2": { en: "The 12 Tribes that connect students across colleges will live here", hi: "अलग-अलग कॉलेजों के छात्रों को जोड़ने वाले 12 ट्राइब्स यहां होंगे" },
  "empty.connections.1": { en: "No connections yet", hi: "अभी कोई कनेक्शन नहीं है" },
  "empty.connections.2": { en: "People you connect with on campus and in your Tribe will be listed here", hi: "कैंपस और आपके ट्राइब में जिनसे आप जुड़ेंगे, वे यहां दिखेंगे" },
  "empty.search.1": { en: "Search is not available yet", hi: "खोज अभी उपलब्ध नहीं है" },
  "empty.search.2": { en: "You will be able to find people, clubs and posts on your campus here", hi: "यहां आप अपने कैंपस के लोग, क्लब और पोस्ट खोज पाएंगे" },
  "empty.inbox.1": { en: "No messages yet", hi: "अभी कोई संदेश नहीं है" },
  "empty.inbox.2": { en: "Requests and conversations will arrive here", hi: "अनुरोध और बातचीत यहां आएंगी" },
  "empty.profile.1": { en: "You are not signed in", hi: "आपने साइन इन नहीं किया है" },
  "empty.profile.2": { en: "Your verified profile and settings will be here after sign-in", hi: "साइन इन के बाद आपकी सत्यापित प्रोफ़ाइल और सेटिंग यहां होंगी" },

  // Not-available screen
  // Sign-in (Tribe 8 P6)
  "auth.welcome.line": { en: "Your campus, the people on it, and twelve Tribes across colleges", hi: "आपका कैंपस, उसके लोग, और कॉलेजों में बारह ट्राइब्स" },
  "auth.google": { en: "Continue with Google", hi: "Google से जारी रखें" },
  "auth.email": { en: "Continue with email", hi: "ईमेल से जारी रखें" },
  "auth.googleFailed": { en: "Google sign-in didn't finish. Try again", hi: "Google साइन-इन पूरा नहीं हुआ। फिर से कोशिश करें" },
  "auth.email.title": { en: "Your email", hi: "आपका ईमेल" },
  "auth.email.hint": { en: "We'll send a 6-digit code to sign you in", hi: "साइन इन के लिए हम 6 अंकों का कोड भेजेंगे" },
  "auth.email.placeholder": { en: "name@college.edu", hi: "name@college.edu" },
  "auth.email.invalid": { en: "Enter a full email address, like name@college.edu", hi: "पूरा ईमेल पता लिखें, जैसे name@college.edu" },
  "auth.continue": { en: "Continue", hi: "जारी रखें" },
  "auth.code.title": { en: "Enter the code", hi: "कोड डालें" },
  "auth.code.sentTo": { en: "We sent a 6-digit code to", hi: "हमने 6 अंकों का कोड भेजा है" },
  "auth.code.label": { en: "6-digit code", hi: "6 अंकों का कोड" },
  "auth.code.wrong": { en: "That code isn't right. Check it and try again", hi: "यह कोड सही नहीं है। जांचें और फिर से कोशिश करें" },
  "auth.code.expired": { en: "That code has expired. Send a new code", hi: "यह कोड समाप्त हो गया है। नया कोड भेजें" },
  "auth.backToStart": { en: "Back to start", hi: "शुरुआत पर वापस जाएं" },
  "auth.code.resend": { en: "Send a new code", hi: "नया कोड भेजें" },
  "auth.code.resent": { en: "A new code is on its way", hi: "नया कोड भेजा जा रहा है" },
  "auth.tryAgainIn": { en: "Too many tries. Try again in", hi: "बहुत ज़्यादा कोशिशें। फिर से कोशिश करें" },
  "auth.minutes": { en: "min", hi: "मिनट" },
  "auth.age.title": { en: "Tribe is for students aged 18 and over", hi: "Tribe 18 वर्ष और उससे अधिक उम्र के छात्रों के लिए है" },
  "auth.age.body": { en: "Confirm your age to create your account. We don't ask for your birthdate", hi: "अपना खाता बनाने के लिए अपनी उम्र की पुष्टि करें। हम आपकी जन्मतिथि नहीं पूछते" },
  "auth.age.yes": { en: "I am 18 or older", hi: "मेरी उम्र 18 या उससे अधिक है" },
  "auth.age.no": { en: "I'm under 18", hi: "मेरी उम्र 18 से कम है" },
  "auth.age.declined": { en: "Tribe is for students aged 18 and over", hi: "Tribe 18 वर्ष और उससे अधिक उम्र के छात्रों के लिए है" },
  "auth.expired": { en: "That sign-in has expired. Start again", hi: "यह साइन-इन समाप्त हो गया। फिर से शुरू करें" },
  "auth.network": { en: "Couldn't reach Tribe. Check your connection and try again", hi: "Tribe से संपर्क नहीं हो सका। कनेक्शन जांचें और फिर कोशिश करें" },
  "auth.finishing": { en: "Finishing sign-in", hi: "साइन-इन पूरा हो रहा है" },
  "auth.account.signedInAs": { en: "Signed in as", hi: "इस रूप में साइन इन" },
  "auth.signOut": { en: "Sign out", hi: "साइन आउट" },
  "missing.title": { en: "This page isn't available", hi: "यह पेज उपलब्ध नहीं है" },
  "missing.body": { en: "The link may be old, or this part of Tribe is switched off", hi: "लिंक पुराना हो सकता है, या Tribe का यह हिस्सा बंद है" },
  // Tribe 9: devices and sign-in methods (P4)
  "auth.locked": { en: "This account is locked for safety. Try again later", hi: "सुरक्षा के लिए यह अकाउंट लॉक है। बाद में फिर कोशिश करें" },
  "profile.devices": { en: "Devices", hi: "डिवाइस" },
  "profile.methods": { en: "Sign-in methods", hi: "साइन-इन के तरीके" },
  "devices.title": { en: "Devices", hi: "डिवाइस" },
  "devices.thisDevice": { en: "This device", hi: "यह डिवाइस" },
  "devices.kind.ios": { en: "iPhone or iPad", hi: "iPhone या iPad" },
  "devices.kind.android": { en: "Android phone", hi: "Android फ़ोन" },
  "devices.kind.web": { en: "Web browser", hi: "वेब ब्राउज़र" },
  "devices.kind.unknown": { en: "Unknown device", hi: "अनजान डिवाइस" },
  "devices.band.now": { en: "Active now", hi: "अभी सक्रिय" },
  "devices.band.today": { en: "Active today", hi: "आज सक्रिय" },
  "devices.band.this_week": { en: "Active this week", hi: "इस हफ़्ते सक्रिय" },
  "devices.band.this_month": { en: "Active this month", hi: "इस महीने सक्रिय" },
  "devices.band.earlier": { en: "Active earlier", hi: "पहले सक्रिय" },
  "devices.rename": { en: "Rename", hi: "नाम बदलें" },
  "devices.rename.label": { en: "Device name", hi: "डिवाइस का नाम" },
  "devices.rename.invalid": { en: "Use 1 to 40 characters for the name", hi: "नाम में 1 से 40 अक्षर रखें" },
  "devices.save": { en: "Save", hi: "सेव करें" },
  "devices.cancel": { en: "Cancel", hi: "रद्द करें" },
  "devices.end": { en: "End", hi: "बंद करें" },
  "devices.endOthers": { en: "Sign out all other devices", hi: "बाकी सभी डिवाइस से साइन आउट करें" },
  "devices.more": { en: "Show more", hi: "और दिखाएं" },
  "devices.failed": { en: "Couldn't update your devices. Try again", hi: "डिवाइस अपडेट नहीं हो सके। फिर कोशिश करें" },
  "methods.title": { en: "Sign-in methods", hi: "साइन-इन के तरीके" },
  "methods.google": { en: "Google", hi: "Google" },
  "methods.remove": { en: "Remove", hi: "हटाएं" },
  "methods.add": { en: "Add backup email", hi: "बैकअप ईमेल जोड़ें" },
  "methods.add.hint": { en: "We'll send a 6-digit code to that address", hi: "हम उस पते पर 6 अंकों का कोड भेजेंगे" },
  "methods.sendCode": { en: "Send code", hi: "कोड भेजें" },
  "methods.confirm": { en: "Add email", hi: "ईमेल जोड़ें" },
  "methods.cantAdd": { en: "This email can't be added", hi: "यह ईमेल नहीं जोड़ा जा सकता" },
  "update.title": { en: "Update Tribe to keep going", hi: "जारी रखने के लिए Tribe अपडेट करें" }, // T12 REQ-14
  "update.body": { en: "This version of Tribe is no longer supported. Update it from your app store", hi: "Tribe का यह वर्शन अब सपोर्ट नहीं होता। इसे अपने ऐप स्टोर से अपडेट करें" },
  "update.notice": { en: "A new version of Tribe is available", hi: "Tribe का नया वर्शन उपलब्ध है" },
  "update.dismiss": { en: "Dismiss", hi: "हटाएं" },
  "common.tryAgainMoment": { en: "Try again in a moment", hi: "थोड़ी देर में फिर से कोशिश करें" }, // T11 REQ-18
  "methods.cap": { en: "You can have up to 2 emails and 1 Google sign-in", hi: "आप ज़्यादा से ज़्यादा 2 ईमेल और 1 Google साइन-इन रख सकते हैं" },
  "methods.last": { en: "You can't remove your only sign-in method", hi: "आप साइन-इन का अपना इकलौता तरीका नहीं हटा सकते" },
  "methods.busy": { en: "Something changed at the same time. Try again", hi: "उसी समय कुछ बदल गया। फिर कोशिश करें" },
  "profile.edit": { en: "Edit profile", hi: "प्रोफ़ाइल बदलें" }, // T17 P2
  "profile.preview": { en: "Preview my card", hi: "मेरा कार्ड देखें" }, // T17 P2
  "profile.field.display_name": { en: "Display name", hi: "दिखने वाला नाम" }, // T17 P2
  "profile.field.headline": { en: "Headline", hi: "परिचय" }, // T17 P2
  "profile.field.pronouns": { en: "Pronouns", hi: "सर्वनाम" }, // T17 P2
  "profile.audience": { en: "Who can see this", hi: "इसे कौन देख सकता है" }, // T17 P2
  "profile.audience.owner": { en: "Only me", hi: "सिर्फ़ मैं" }, // T17 P2
  "profile.audience.campus": { en: "Your campus (after verification)", hi: "आपका कैंपस (सत्यापन के बाद)" }, // T17 P2
  "profile.audience.public": { en: "Public", hi: "सार्वजनिक" }, // T17 P2
  "profile.public.unavailable": { en: "Public opens after campus verification", hi: "कैंपस सत्यापन के बाद सार्वजनिक चुन सकेंगे" }, // T17 P2
  "profile.public.confirmTitle": { en: "Make this public", hi: "इसे सार्वजनिक करें" }, // T17 P2
  "profile.public.confirmBody": { en: "Anyone, including people outside Tribe, will be able to see it", hi: "Tribe के बाहर के लोग भी इसे देख सकेंगे" }, // T17 P2
  "profile.public.confirm": { en: "Yes, make it public", hi: "हां, सार्वजनिक करें" }, // T17 P2
  "profile.public.cancel": { en: "Keep it as it is", hi: "जैसा है वैसा रखें" }, // T17 P2
  "profile.save": { en: "Save", hi: "सेव करें" }, // T17 P2
  "profile.saved": { en: "Saved", hi: "सेव हो गया" }, // T17 P2
  "profile.loading": { en: "Loading your profile", hi: "आपकी प्रोफ़ाइल लोड हो रही है" }, // T17 P2
  "profile.loadFailed": { en: "Your profile couldn't load", hi: "आपकी प्रोफ़ाइल लोड नहीं हो सकी" }, // T17 P2
  "profile.retry": { en: "Try again", hi: "फिर कोशिश करें" }, // T17 P2
  "profile.conflict": { en: "This profile changed on another device. Reload to get the latest version, your typed text stays here", hi: "यह प्रोफ़ाइल किसी दूसरे डिवाइस पर बदली गई है। नया वर्शन लाने के लिए रीलोड करें, आपका लिखा यहीं रहेगा" }, // T17 P2
  "profile.reload": { en: "Reload", hi: "रीलोड करें" }, // T17 P2
  "profile.reloaded": { en: "Latest version loaded. Check your text and save again", hi: "नया वर्शन आ गया। अपना लिखा देखें और फिर सेव करें" }, // T17 P2
  "profile.invalid.length.display_name": { en: "Use 1 to 40 characters for the name", hi: "नाम में 1 से 40 अक्षर रखें" }, // T17 P2
  "profile.invalid.length.headline": { en: "Use up to 120 characters for the headline", hi: "परिचय में ज़्यादा से ज़्यादा 120 अक्षर रखें" }, // T17 P2
  "profile.invalid.length.pronouns": { en: "Use up to 20 characters for pronouns", hi: "सर्वनाम में ज़्यादा से ज़्यादा 20 अक्षर रखें" }, // T17 P2
  "profile.invalid.forbidden_character": { en: "Remove hidden or special characters", hi: "छिपे हुए या खास अक्षर हटाएं" }, // T17 P2
  "profile.invalid.no_links_or_emails": { en: "Links and email addresses aren't allowed here", hi: "यहां लिंक और ईमेल पते नहीं डाल सकते" }, // T17 P2
  "profile.invalid.other": { en: "This can't be saved. Check the field", hi: "यह सेव नहीं हो सका। फ़ील्ड जांचें" }, // T17 P2
  "profile.publicIneligible": { en: "Public isn't available for your account yet", hi: "आपके खाते के लिए सार्वजनिक अभी उपलब्ध नहीं है" }, // T17 P2
  "profile.assentRequired": { en: "Confirm that you want this to be public", hi: "पुष्टि करें कि आप इसे सार्वजनिक करना चाहते हैं" }, // T17 P2
  "profile.audienceUnavailable": { en: "That audience isn't available yet", hi: "यह विकल्प अभी उपलब्ध नहीं है" }, // T17 P2
  "profile.saveFailed": { en: "Couldn't save. Try again", hi: "सेव नहीं हो सका। फिर कोशिश करें" }, // T17 P2
  "profile.preview.as": { en: "See it as", hi: "ऐसे देखें" }, // T17 P2
  "profile.preview.guest": { en: "Guest", hi: "मेहमान" }, // T17 P2
  "profile.preview.campus": { en: "Campus member", hi: "कैंपस सदस्य" }, // T17 P2
  "profile.preview.empty": { en: "Nothing on your card is visible to this viewer", hi: "इस व्यक्ति को आपके कार्ड पर कुछ नहीं दिखेगा" }, // T17 P2
  "profile.preview.note": { en: "Shown exactly as the server answers for this viewer", hi: "यह वैसा ही है जैसा सर्वर इस व्यक्ति को दिखाता है" }, // T17 P2
  "profile.card.label": { en: "Student card", hi: "स्टूडेंट कार्ड" }, // T17 P2
  "profile.photo": { en: "Profile photo", hi: "प्रोफ़ाइल फ़ोटो" }, // T17 P3
  "profile.photo.choose": { en: "Choose photo", hi: "फ़ोटो चुनें" }, // T17 P3
  "profile.photo.remove": { en: "Remove photo", hi: "फ़ोटो हटाएं" }, // T17 P3
  "profile.photo.none": { en: "No photo yet", hi: "अभी कोई फ़ोटो नहीं" }, // T17 P3
  "profile.photo.uploading": { en: "Uploading your photo", hi: "आपकी फ़ोटो अपलोड हो रही है" }, // T17 P3
  "profile.photo.checking": { en: "Checking and cleaning your photo", hi: "आपकी फ़ोटो जांची और साफ़ की जा रही है" }, // T17 P3
  "profile.photo.done": { en: "Photo updated", hi: "फ़ोटो बदल गई" }, // T17 P3
  "profile.photo.removed": { en: "Photo removed", hi: "फ़ोटो हटा दी गई" }, // T17 P3
  "profile.photo.note": { en: "We remove location and camera details before anyone sees it", hi: "किसी को दिखने से पहले हम जगह और कैमरे की जानकारी हटा देते हैं" }, // T17 P3
  "profile.photo.permissionWhy": { en: "Tribe needs access to your photos so you can choose a profile photo", hi: "प्रोफ़ाइल फ़ोटो चुनने के लिए Tribe को आपकी फ़ोटो तक पहुंच चाहिए" }, // T17 P3
  "profile.photo.permissionContinue": { en: "Continue", hi: "आगे बढ़ें" }, // T17 P3
  "profile.photo.permissionDenied": { en: "Photo access is off. Turn it on in Settings to choose a photo", hi: "फ़ोटो की अनुमति बंद है। फ़ोटो चुनने के लिए सेटिंग्स में चालू करें" }, // T17 P3
  "profile.photo.openSettings": { en: "Open Settings", hi: "सेटिंग्स खोलें" }, // T17 P3
  "profile.photo.corrupt": { en: "This image couldn't be read. Try another photo, your current photo stays", hi: "यह इमेज पढ़ी नहीं जा सकी। दूसरी फ़ोटो आज़माएं, आपकी मौजूदा फ़ोटो बनी रहेगी" }, // T17 P3
  "profile.photo.tooLarge": { en: "This image is too large. Use one up to 4096 pixels a side, your current photo stays", hi: "यह इमेज बहुत बड़ी है। हर तरफ़ 4096 पिक्सल तक वाली इस्तेमाल करें, आपकी मौजूदा फ़ोटो बनी रहेगी" }, // T17 P3
  "profile.photo.tooBig": { en: "This file is over 5 MB. Choose a smaller photo, your current photo stays", hi: "यह फ़ाइल 5 MB से बड़ी है। छोटी फ़ोटो चुनें, आपकी मौजूदा फ़ोटो बनी रहेगी" }, // T17 P3
  "profile.photo.type": { en: "Use a JPEG, PNG or WebP photo. Your current photo stays", hi: "JPEG, PNG या WebP फ़ोटो इस्तेमाल करें। आपकी मौजूदा फ़ोटो बनी रहेगी" }, // T17 P3
  "profile.photo.quota": { en: "You've changed your photo a lot today. Try again tomorrow, your current photo stays", hi: "आज आपने कई बार फ़ोटो बदली है। कल फिर कोशिश करें, आपकी मौजूदा फ़ोटो बनी रहेगी" }, // T17 P3
  "profile.photo.unavailable": { en: "Photos can't be saved right now. Your current photo stays", hi: "अभी फ़ोटो सेव नहीं हो सकती। आपकी मौजूदा फ़ोटो बनी रहेगी" }, // T17 P3
  "profile.photo.failed": { en: "Your photo couldn't be saved. Your current photo stays", hi: "आपकी फ़ोटो सेव नहीं हो सकी। आपकी मौजूदा फ़ोटो बनी रहेगी" }, // T17 P3
  "profile.field.avatar": { en: "Photo", hi: "फ़ोटो" }, // T17 P3
  "profile.photo.uploadInvalid": { en: "Upload the photo again. Your current photo stays", hi: "फ़ोटो फिर से अपलोड करें। आपकी मौजूदा फ़ोटो बनी रहेगी" }, // T17-R1
  "profile.photo.conflict": { en: "Your profile changed on another device. Try again, your current photo stays", hi: "आपकी प्रोफ़ाइल किसी दूसरे डिवाइस पर बदली गई। फिर कोशिश करें, आपकी मौजूदा फ़ोटो बनी रहेगी" }, // T17-R1
  "relationships.card.title": { en: "Member card", hi: "सदस्य कार्ड" }, // T18 P1
  "relationships.card.unavailable": { en: "This card isn't available", hi: "यह कार्ड उपलब्ध नहीं है" }, // T18 P1
  "relationships.card.failed": { en: "This card couldn't load", hi: "यह कार्ड लोड नहीं हो सका" }, // T18 P1
  "relationships.more": { en: "More", hi: "और" }, // T18 P1
  "relationships.block": { en: "Block", hi: "ब्लॉक करें" }, // T18 P1
  "relationships.mute": { en: "Mute", hi: "म्यूट करें" }, // T18 P1
  "relationships.confirm.title": { en: "Block this person", hi: "इस व्यक्ति को ब्लॉक करें" }, // T18 P1
  "relationships.confirm.body": { en: "You won't see each other's cards or photos, and they won't be told. You can still report them, and you can unblock any time in Blocked accounts", hi: "आप दोनों एक-दूसरे का कार्ड या फ़ोटो नहीं देख पाएंगे, और उन्हें बताया नहीं जाएगा। आप फिर भी उनकी रिपोर्ट कर सकते हैं, और कभी भी ब्लॉक किए गए अकाउंट में जाकर अनब्लॉक कर सकते हैं" }, // T18 P1
  "relationships.confirm.yes": { en: "Block", hi: "ब्लॉक करें" }, // T18 P1
  "relationships.confirm.no": { en: "Cancel", hi: "रद्द करें" }, // T18 P1
  "relationships.blocked": { en: "Blocked", hi: "ब्लॉक किया गया" }, // T18 P1
  "relationships.blockFailed": { en: "Couldn't block right now. Try again", hi: "अभी ब्लॉक नहीं हो सका। फिर कोशिश करें" }, // T18 P1
  "relationships.unblockFailed": { en: "Couldn't unblock right now. Try again", hi: "अभी अनब्लॉक नहीं हो सका। फिर कोशिश करें" }, // T18 P1
  "relationships.unavailable": { en: "This person isn't available", hi: "यह व्यक्ति उपलब्ध नहीं है" }, // T18 P1
  "relationships.blockedAccounts": { en: "Blocked accounts", hi: "ब्लॉक किए गए अकाउंट" }, // T18 P1
  "relationships.blockedAccounts.note": { en: "Only you see this list. People you block aren't told", hi: "यह सूची सिर्फ़ आपको दिखती है। जिन्हें आप ब्लॉक करते हैं, उन्हें बताया नहीं जाता" }, // T18 P1
  "relationships.blockedAccounts.empty": { en: "You haven't blocked anyone", hi: "आपने किसी को ब्लॉक नहीं किया है" }, // T18 P1
  "relationships.blockedAccounts.failed": { en: "Your blocked accounts couldn't load", hi: "आपके ब्लॉक किए गए अकाउंट लोड नहीं हो सके" }, // T18 P1
  "relationships.unblock": { en: "Unblock", hi: "अनब्लॉक करें" }, // T18 P1
  "relationships.loadMore": { en: "Show more", hi: "और दिखाएं" }, // T18 P1
  "relationships.mute.title": { en: "Mute this person", hi: "इस व्यक्ति को म्यूट करें" }, // T18 P2
  "relationships.mute.body": { en: "Their posts leave your lists for the time you pick. They won't be told, and nothing changes for them", hi: "आपके चुने समय तक उनकी पोस्ट आपकी सूचियों में नहीं दिखेंगी। उन्हें बताया नहीं जाएगा, और उनके लिए कुछ नहीं बदलेगा" }, // T18 P2
  "relationships.mute.8h": { en: "8 hours", hi: "8 घंटे" }, // T18 P2
  "relationships.mute.7d": { en: "7 days", hi: "7 दिन" }, // T18 P2
  "relationships.mute.30d": { en: "30 days", hi: "30 दिन" }, // T18 P2
  "relationships.mute.until_removed": { en: "Until I unmute", hi: "जब तक मैं अनम्यूट न करूं" }, // T18 P2
  "relationships.muted": { en: "Muted", hi: "म्यूट किया गया" }, // T18 P2
  "relationships.unmuted": { en: "Unmuted", hi: "अनम्यूट किया गया" }, // T18 P2
  "relationships.unmute": { en: "Unmute", hi: "अनम्यूट करें" }, // T18 P2
  "relationships.muteFailed": { en: "Couldn't mute right now. Try again", hi: "अभी म्यूट नहीं हो सका। फिर कोशिश करें" }, // T18 P2
  "relationships.unmuteFailed": { en: "Couldn't unmute right now. Try again", hi: "अभी अनम्यूट नहीं हो सका। फिर कोशिश करें" }, // T18 P2
  "relationships.mutedAccounts": { en: "Muted accounts", hi: "म्यूट किए गए अकाउंट" }, // T18 P2
  "relationships.mutedAccounts.note": { en: "Only you see this list. People you mute aren't told", hi: "यह सूची सिर्फ़ आपको दिखती है। जिन्हें आप म्यूट करते हैं, उन्हें बताया नहीं जाता" }, // T18 P2
  "relationships.mutedAccounts.empty": { en: "You haven't muted anyone", hi: "आपने किसी को म्यूट नहीं किया है" }, // T18 P2
  "relationships.mutedAccounts.failed": { en: "Your muted accounts couldn't load", hi: "आपके म्यूट किए गए अकाउंट लोड नहीं हो सके" }, // T18 P2
  "relationships.left.untilRemoved": { en: "Until you unmute", hi: "जब तक आप अनम्यूट न करें" }, // T18 P2
  "relationships.left.days": { en: "{n} days left", hi: "{n} दिन बाकी" }, // T18 P2
  "relationships.left.hours": { en: "{n} hours left", hi: "{n} घंटे बाकी" }, // T18 P2
  "relationships.left.minutes": { en: "{n} minutes left", hi: "{n} मिनट बाकी" }, // T18 P2
  "account.delete": { en: "Delete account", hi: "अकाउंट डिलीट करें" }, // T18 P3c
  "account.delete.intro": { en: "Your account closes now and is erased after 14 days. Until then you can sign in and cancel", hi: "आपका अकाउंट अभी बंद हो जाएगा और 14 दिन बाद मिटा दिया जाएगा। तब तक आप साइन इन करके इसे रद्द कर सकते हैं" }, // T18 P3c
  "account.delete.goneTitle": { en: "What we delete", hi: "हम क्या मिटाते हैं" }, // T18 P3c
  "account.delete.gone.signIn": { en: "Your sign-in, your sessions on every device and your backup emails", hi: "आपका साइन-इन, हर डिवाइस पर आपके सेशन और आपके बैकअप ईमेल" }, // T18 P3c
  "account.delete.gone.profile": { en: "Your profile, your card and your handle. Your handle is never given to anyone else", hi: "आपकी प्रोफ़ाइल, आपका कार्ड और आपका हैंडल। आपका हैंडल किसी और को कभी नहीं दिया जाता" }, // T18 P3c
  "account.delete.gone.photos": { en: "Your photos, unless a legal hold means we must keep them", hi: "आपकी फ़ोटो, जब तक किसी कानूनी रोक की वजह से उन्हें रखना ज़रूरी न हो" }, // T18 P3c
  "account.delete.gone.relationships": { en: "The people you blocked or muted, and other people's mutes of you", hi: "जिन्हें आपने ब्लॉक या म्यूट किया, और दूसरों के आपको किए गए म्यूट" }, // T18 P3c
  "account.delete.keptTitle": { en: "What we keep, and why", hi: "हम क्या रखते हैं, और क्यों" }, // T18 P3c
  "account.delete.kept.security": { en: "Security records for 400 days, with IDs only and no name or email, so we can look into abuse", hi: "400 दिन तक सुरक्षा रिकॉर्ड, सिर्फ़ ID के साथ, बिना नाम या ईमेल के, ताकि हम गलत इस्तेमाल की जांच कर सकें" }, // T18 P3c
  "account.delete.kept.blocks": { en: "Other people's blocks of you, as IDs only, so they stay protected", hi: "दूसरों के आपको किए गए ब्लॉक, सिर्फ़ ID के रूप में, ताकि वे सुरक्षित रहें" }, // T18 P3c
  "account.delete.kept.register": { en: "A note that this account was erased: its ID and the date, nothing else", hi: "यह जानकारी कि यह अकाउंट मिटाया गया: उसकी ID और तारीख, और कुछ नहीं" }, // T18 P3c
  "account.delete.otherDevices": { en: "This signs you out on your other devices. You stay signed in here so you can cancel", hi: "इससे आप अपने दूसरे डिवाइस पर साइन आउट हो जाएंगे। यहां आप साइन इन रहेंगे ताकि रद्द कर सकें" }, // T18 P3c
  "account.delete.confirm": { en: "Delete my account", hi: "मेरा अकाउंट डिलीट करें" }, // T18 P3c
  "account.delete.codeTitle": { en: "Enter the code we emailed you", hi: "हमने जो कोड ईमेल किया है, वह डालें" }, // T18 P3c
  "account.delete.codeHint": { en: "It confirms that you want to delete this account. It can't be used to sign in", hi: "इससे पुष्टि होती है कि आप यह अकाउंट डिलीट करना चाहते हैं। इससे साइन इन नहीं किया जा सकता" }, // T18 P3c
  "account.delete.codeLabel": { en: "Deletion code", hi: "डिलीट करने का कोड" }, // T18 P3c
  "account.delete.resend": { en: "Send a new code", hi: "नया कोड भेजें" }, // T18 P3c
  "account.delete.resent": { en: "We sent a new code", hi: "हमने नया कोड भेज दिया है" }, // T18 P3c
  "account.delete.pendingTitle": { en: "Your account is closing", hi: "आपका अकाउंट बंद हो रहा है" }, // T18 P3c
  "account.delete.pendingBody": { en: "It will be erased on {date}. Until then nobody else can see it, and you can cancel", hi: "इसे {date} को मिटा दिया जाएगा। तब तक इसे कोई और नहीं देख सकता, और आप रद्द कर सकते हैं" }, // T18 P3c
  "account.delete.banner": { en: "Your account will be erased on {date}", hi: "आपका अकाउंट {date} को मिटा दिया जाएगा" }, // T18 P3c
  "account.delete.cancel": { en: "Cancel deletion", hi: "डिलीट करना रद्द करें" }, // T18 P3c
  "account.delete.cancelled": { en: "Deletion cancelled. Your account is back", hi: "डिलीट करना रद्द हो गया। आपका अकाउंट वापस आ गया है" }, // T18 P3c
  "account.delete.started": { en: "Deletion has already started", hi: "डिलीट करना पहले ही शुरू हो चुका है" }, // T18 P3c
  "account.delete.changed": { en: "This changed on another device. Check the status and try again", hi: "यह किसी दूसरे डिवाइस पर बदल गया। स्थिति देखें और फिर से कोशिश करें" }, // T18 P3c
  "account.delete.proof": { en: "Confirm with the code we email you, or sign in again", hi: "हमारे ईमेल किए गए कोड से पुष्टि करें, या फिर से साइन इन करें" }, // T18 P3c
  "account.delete.failed": { en: "That didn't work. Try again", hi: "यह नहीं हो सका। फिर से कोशिश करें" }, // T18 P3c
  "account.delete.statusFailed": { en: "Your deletion status couldn't load", hi: "डिलीट करने की स्थिति लोड नहीं हो सकी" }, // T18 P3c
  "account.closed": { en: "This account is closed", hi: "यह अकाउंट बंद हो चुका है" }, // T18 P3c
  "safety.report": { en: "Report", hi: "रिपोर्ट करें" }, // T19 P1b
  "safety.report.title": { en: "Report this profile", hi: "इस प्रोफ़ाइल की रिपोर्ट करें" }, // T19 P1b
  "safety.report.body": { en: "Pick what's wrong. They won't be told who reported them", hi: "चुनें कि क्या गलत है। उन्हें नहीं बताया जाएगा कि रिपोर्ट किसने की" }, // T19 P1b
  "safety.report.note": { en: "Add a note (optional)", hi: "नोट जोड़ें (ज़रूरी नहीं)" }, // T19 P1b
  "safety.report.notePlaceholder": { en: "What happened", hi: "क्या हुआ" }, // T19 P1b
  "safety.report.submit": { en: "Submit", hi: "भेजें" }, // T19 P1b
  "safety.report.thanks": { en: "Thanks. We got your report", hi: "धन्यवाद। हमें आपकी रिपोर्ट मिल गई है" }, // T19 P1b
  "safety.report.reference": { en: "Reference {ref}", hi: "संदर्भ {ref}" }, // T19 P1b
  "safety.report.self": { en: "You can't report yourself", hi: "आप अपनी रिपोर्ट नहीं कर सकते" }, // T19 P1b
  "safety.report.limit": { en: "You've sent a lot of reports. Try again later", hi: "आपने बहुत सारी रिपोर्ट भेजी हैं। बाद में फिर से कोशिश करें" }, // T19 P1b
  "safety.report.noteInvalid": { en: "The note is too long or has characters we can't accept", hi: "नोट बहुत लंबा है या उसमें ऐसे अक्षर हैं जो हम नहीं ले सकते" }, // T19 P1b
  "safety.report.failed": { en: "Your report didn't send. Try again", hi: "आपकी रिपोर्ट नहीं भेजी जा सकी। फिर से कोशिश करें" }, // T19 P1b
  "safety.category.child_safety": { en: "Child safety", hi: "बच्चों की सुरक्षा" }, // T19 P1b
  "safety.category.intimate_imagery": { en: "Intimate images shared without consent", hi: "बिना सहमति के साझा की गई निजी तस्वीरें" }, // T19 P1b
  "safety.category.self_harm": { en: "Self-harm or suicide", hi: "खुद को नुकसान या आत्महत्या" }, // T19 P1b
  "safety.category.violence_threat": { en: "Threat of violence", hi: "हिंसा की धमकी" }, // T19 P1b
  "safety.category.harassment": { en: "Harassment or bullying", hi: "उत्पीड़न या धमकाना" }, // T19 P1b
  "safety.category.hate": { en: "Hate", hi: "नफ़रत" }, // T19 P1b
  "safety.category.impersonation": { en: "Pretending to be someone else", hi: "किसी और होने का दिखावा" }, // T19 P1b
  "safety.category.spam": { en: "Spam", hi: "स्पैम" }, // T19 P1b
  "safety.category.other": { en: "Something else", hi: "कुछ और" }, // T19 P1b
  "safety.mine.title": { en: "My reports", hi: "मेरी रिपोर्ट" }, // T19 P1b
  "safety.mine.note": { en: "Only you see this list. It shows where each report is, not what was decided", hi: "यह सूची सिर्फ़ आपको दिखती है। इसमें हर रिपोर्ट की स्थिति दिखती है, फ़ैसला नहीं" }, // T19 P1b
  "safety.mine.empty": { en: "You haven't reported anything", hi: "आपने अभी तक कोई रिपोर्ट नहीं की है" }, // T19 P1b
  "safety.mine.failed": { en: "Your reports couldn't load", hi: "आपकी रिपोर्ट लोड नहीं हो सकीं" }, // T19 P1b
  "safety.mine.more": { en: "Show more", hi: "और दिखाएं" }, // T19 P1b
  "safety.state.received": { en: "Received", hi: "मिल गई" }, // T19 P1b
  "safety.state.in_review": { en: "In review", hi: "जांच जारी" }, // T19 P1b
  "safety.state.reviewed": { en: "Reviewed", hi: "जांच हो गई" }, // T19 P1b
  "safety.console.title": { en: "Moderation", hi: "मॉडरेशन" }, // T19 P3b
  "safety.console.role.lead": { en: "Lead", hi: "लीड" }, // T19 P3b
  "safety.console.role.moderator": { en: "Moderator", hi: "मॉडरेटर" }, // T19 P3b
  "safety.console.age.s": { en: "{n}s", hi: "{n} सेकंड" }, // T19 P3b
  "safety.console.age.m": { en: "{n} min", hi: "{n} मिनट" }, // T19 P3b
  "safety.console.age.h": { en: "{n} h", hi: "{n} घंटे" }, // T19 P3b
  "safety.console.age.d": { en: "{n} d", hi: "{n} दिन" }, // T19 P3b
  "safety.console.age.none": { en: "none", hi: "कोई नहीं" }, // T19 P3b
  "safety.console.lost": { en: "This case is no longer yours", hi: "यह केस अब आपके पास नहीं है" }, // T19 P3b
  "safety.console.nothing": { en: "Nothing waiting in your queues", hi: "आपकी कतारों में कुछ भी इंतज़ार में नहीं है" }, // T19 P3b
  "safety.console.queuesFailed": { en: "Couldn't load the queues", hi: "कतारें लोड नहीं हो सकीं" }, // T19 P3b
  "safety.console.open": { en: "{n} open", hi: "{n} खुले" }, // T19 P3b
  "safety.console.oldest": { en: "Oldest: {age}", hi: "सबसे पुराना: {age}" }, // T19 P3b
  "safety.console.due": { en: "Due soon {soon} · Past due {past}", hi: "जल्द देय {soon} · समय निकला {past}" }, // T19 P3b
  "safety.console.claim": { en: "Claim next", hi: "अगला लें" }, // T19 P3b
  "safety.console.lane.L": { en: "Legal", hi: "कानूनी" }, // T19 P3b
  "safety.console.lane.S0": { en: "Urgent", hi: "अति ज़रूरी" }, // T19 P3b
  "safety.console.lane.S1": { en: "High", hi: "ऊँची" }, // T19 P3b
  "safety.console.lane.S2": { en: "Standard", hi: "सामान्य" }, // T19 P3b
  "safety.console.lane.S3": { en: "Low", hi: "कम" }, // T19 P3b
  "safety.console.err.case_changed": { en: "This case changed while you were looking. It has been reloaded", hi: "आपके देखते समय यह केस बदल गया। इसे फिर से लोड किया गया है" }, // T19 P3b
  "safety.console.err.subject_changed": { en: "The member changed their profile. Check it again before you act", hi: "सदस्य ने अपनी प्रोफ़ाइल बदली है। कार्रवाई से पहले इसे फिर देखें" }, // T19 P3b
  "safety.console.err.restricted": { en: "This can't be restored now. The account is closing, erased or on hold", hi: "इसे अभी वापस नहीं किया जा सकता। खाता बंद हो रहा है, मिटाया गया है या रोक पर है" }, // T19 P3b
  "safety.console.err.invalid": { en: "Check the reason and the note", hi: "कारण और नोट जाँचें" }, // T19 P3b
  "safety.console.err.failed": { en: "Something went wrong. Try again", hi: "कुछ गलत हो गया। फिर कोशिश करें" }, // T19 P3b
  "safety.console.case": { en: "Case", hi: "केस" }, // T19 P3b
  "safety.console.caseFailed": { en: "Couldn't load the case", hi: "केस लोड नहीं हो सका" }, // T19 P3b
  "safety.console.overdue": { en: "Overdue by {time}", hi: "{time} से समय निकल चुका" }, // T19 P3b
  "safety.console.dueIn": { en: "Due in {time}", hi: "{time} में देय" }, // T19 P3b
  "safety.console.reports": { en: "{n} reports", hi: "{n} रिपोर्ट" }, // T19 P3b
  "safety.console.categories": { en: "Categories", hi: "श्रेणियाँ" }, // T19 P3b
  "safety.console.notes": { en: "Reporters' notes", hi: "रिपोर्ट करने वालों के नोट" }, // T19 P3b
  "safety.console.noNotes": { en: "No notes", hi: "कोई नोट नहीं" }, // T19 P3b
  "safety.console.noteCount": { en: "{n} with notes", hi: "{n} में नोट" }, // T20 P1
  "safety.console.showNotes": { en: "Show reporter notes", hi: "रिपोर्ट करने वालों के नोट दिखाएँ" }, // T20 P1
  "safety.console.hideNotes": { en: "Hide notes", hi: "नोट छिपाएँ" }, // T20 P1
  "safety.console.notesFailed": { en: "Could not show the notes. Try again", hi: "नोट नहीं दिख सके। फिर कोशिश करें" }, // T20 P1
  "safety.console.subject": { en: "Reported profile", hi: "रिपोर्ट की गई प्रोफ़ाइल" }, // T19 P3b
  "safety.console.subjectEmpty": { en: "Nothing shared beyond the owner", hi: "मालिक के अलावा कुछ भी साझा नहीं" }, // T19 P3b
  "safety.console.actions": { en: "Action", hi: "कार्रवाई" }, // T19 P3b
  "safety.console.action.dismiss": { en: "Dismiss", hi: "खारिज करें" }, // T19 P3b
  "safety.console.action.remove_avatar": { en: "Remove photo", hi: "फ़ोटो हटाएँ" }, // T19 P3b
  "safety.console.action.clear_fields": { en: "Clear fields", hi: "फ़ील्ड साफ़ करें" }, // T19 P3b
  "safety.console.action.hide_profile": { en: "Hide profile", hi: "प्रोफ़ाइल छिपाएँ" }, // T19 P3b
  "safety.console.action.unhide_profile": { en: "Unhide profile", hi: "प्रोफ़ाइल फिर दिखाएँ" }, // T19 P3b
  "safety.console.action.escalate": { en: "Escalate", hi: "आगे बढ़ाएँ" }, // T19 P3b
  "safety.console.lanePick": { en: "Escalate to", hi: "किसे आगे बढ़ाएँ" }, // T19 P3b
  "safety.console.fieldsPick": { en: "Fields to clear", hi: "साफ़ करने वाले फ़ील्ड" }, // T19 P3b
  "safety.console.reason": { en: "Reason", hi: "कारण" }, // T19 P3b
  "safety.console.reasonCode.no_violation": { en: "No violation", hi: "कोई उल्लंघन नहीं" }, // T19 P3b
  "safety.console.reasonCode.harassment": { en: "Harassment", hi: "उत्पीड़न" }, // T19 P3b
  "safety.console.reasonCode.hate": { en: "Hate", hi: "नफ़रत" }, // T19 P3b
  "safety.console.reasonCode.sexual_content": { en: "Sexual content", hi: "यौन सामग्री" }, // T19 P3b
  "safety.console.reasonCode.child_safety": { en: "Child safety", hi: "बच्चों की सुरक्षा" }, // T19 P3b
  "safety.console.reasonCode.self_harm": { en: "Self-harm", hi: "खुद को नुकसान" }, // T19 P3b
  "safety.console.reasonCode.violence": { en: "Violence", hi: "हिंसा" }, // T19 P3b
  "safety.console.reasonCode.impersonation": { en: "Impersonation", hi: "किसी और का रूप धरना" }, // T19 P3b
  "safety.console.reasonCode.spam": { en: "Spam", hi: "स्पैम" }, // T19 P3b
  "safety.console.reasonCode.privacy": { en: "Privacy", hi: "निजता" }, // T19 P3b
  "safety.console.reasonCode.legal": { en: "Legal", hi: "कानूनी" }, // T19 P3b
  "safety.console.reasonCode.needs_senior_review": { en: "Needs senior review", hi: "वरिष्ठ समीक्षा चाहिए" }, // T19 P3b
  "safety.console.reasonCode.other": { en: "Other", hi: "अन्य" }, // T19 P3b
  "safety.console.note": { en: "Staff note (optional, only in the decision log)", hi: "स्टाफ़ नोट (वैकल्पिक, केवल निर्णय लॉग में)" }, // T19 P3b
  "safety.console.notePlaceholder": { en: "Why you chose this", hi: "आपने यह क्यों चुना" }, // T19 P3b
  "safety.console.next": { en: "Continue", hi: "आगे" }, // T19 P3b
  "safety.console.confirmTitle": { en: "Confirm this action", hi: "इस कार्रवाई की पुष्टि करें" }, // T19 P3b
  "safety.console.reasonIs": { en: "Reason: {reason}", hi: "कारण: {reason}" }, // T19 P3b
  "safety.console.confirm": { en: "Confirm", hi: "पुष्टि करें" }, // T19 P3b
  "safety.console.back": { en: "Back", hi: "वापस" }, // T19 P3b
  "safety.console.release": { en: "Release case", hi: "केस छोड़ें" }, // T19 P3b
  "safety.legal.instruction.restrict": { en: "Legal instruction: restrict the profile", hi: "क़ानूनी निर्देश: प्रोफ़ाइल प्रतिबंधित करें" }, // T20 P3b
  "safety.legal.instruction.remove_avatar": { en: "Legal instruction: remove the photo", hi: "क़ानूनी निर्देश: फ़ोटो हटाएँ" }, // T20 P3b
  "safety.legal.instruction.preserve": { en: "Legal instruction: preserve records", hi: "क़ानूनी निर्देश: रिकॉर्ड सुरक्षित रखें" }, // T20 P3b
  "safety.legal.authority.court": { en: "From a court", hi: "अदालत से" }, // T20 P3b
  "safety.legal.authority.government": { en: "From a government authority", hi: "सरकारी प्राधिकरण से" }, // T20 P3b
  "safety.legal.state.received": { en: "Not yet applied", hi: "अभी लागू नहीं" }, // T20 P3b
  "safety.legal.state.applied": { en: "Applied", hi: "लागू किया गया" }, // T20 P3b
  "safety.legal.state.released": { en: "Released", hi: "हटाया गया" }, // T20 P3b
  "safety.legal.received": { en: "Received {time}", hi: "प्राप्त {time}" }, // T20 P3b
  "safety.legal.due": { en: "Due {time}", hi: "समय सीमा {time}" }, // T20 P3b
  "safety.legal.banner50": { en: "Half of this case's time has passed", hi: "इस केस का आधा समय बीत गया" }, // T20 P3b
  "safety.legal.banner80": { en: "80% of this case's time has passed. Act now", hi: "इस केस का 80% समय बीत गया। अभी कार्रवाई करें" }, // T20 P3b
  "safety.legal.queuesBanner": { en: "An L or S0 case is past 80% of its time", hi: "एक L या S0 केस अपने समय के 80% से आगे है" }, // T20 P3b
  "safety.legal.showReference": { en: "Show the legal reference", hi: "क़ानूनी संदर्भ दिखाएँ" }, // T20 P3b
  "safety.console.action.preserve": { en: "Preserve records", hi: "रिकॉर्ड सुरक्षित रखें" }, // T20 P3b
  "safety.console.lane.A": { en: "Appeals", hi: "अपील" }, // T20 P2b
  "safety.notices.title": { en: "Account notices", hi: "खाते की सूचनाएँ" }, // T20 P2b
  "safety.notices.intro": { en: "Decisions our safety team made about your profile. You can appeal each one within 14 days", hi: "हमारी सुरक्षा टीम ने आपकी प्रोफ़ाइल पर जो फ़ैसले लिए। हर फ़ैसले पर 14 दिन के अंदर अपील कर सकते हैं" }, // T20 P2b
  "safety.notices.failed": { en: "Couldn't load your notices", hi: "आपकी सूचनाएँ लोड नहीं हो सकीं" }, // T20 P2b
  "safety.notices.empty": { en: "No notices. Nothing has been decided about your account", hi: "कोई सूचना नहीं। आपके खाते पर कोई फ़ैसला नहीं लिया गया" }, // T20 P2b
  "safety.notices.more": { en: "Show more", hi: "और दिखाएँ" }, // T20 P2b
  "safety.notices.action.hide_profile": { en: "Your profile was hidden", hi: "आपकी प्रोफ़ाइल छिपाई गई" }, // T20 P2b
  "safety.notices.action.clear_fields": { en: "Some profile details were cleared", hi: "प्रोफ़ाइल की कुछ जानकारी हटाई गई" }, // T20 P2b
  "safety.notices.action.remove_avatar": { en: "Your photo was removed", hi: "आपकी फ़ोटो हटाई गई" }, // T20 P2b
  "safety.notices.reason": { en: "Reason: {reason}", hi: "कारण: {reason}" }, // T20 P2b
  "safety.notices.date": { en: "Decided on {date}", hi: "फ़ैसले की तारीख़: {date}" }, // T20 P2b
  "safety.notices.appealBy": { en: "Appeal by {date} IST ({d}d {h}h left)", hi: "{date} IST तक अपील करें ({d} दिन {h} घंटे बाकी)" }, // T20 P2b
  "safety.notices.windowClosed": { en: "The appeal window has closed", hi: "अपील का समय खत्म हो गया" }, // T20 P2b
  "safety.notices.appeal": { en: "Appeal", hi: "अपील करें" }, // T20 P2b
  "safety.notices.statement": { en: "Tell us why this decision should change (optional)", hi: "बताएँ कि यह फ़ैसला क्यों बदलना चाहिए (वैकल्पिक)" }, // T20 P2b
  "safety.notices.statementPlaceholder": { en: "Your statement", hi: "आपका बयान" }, // T20 P2b
  "safety.notices.submit": { en: "Send appeal", hi: "अपील भेजें" }, // T20 P2b
  "safety.notices.retrySubmit": { en: "Try sending again", hi: "फिर से भेजें" }, // T20 P2b
  "safety.notices.status.submitted": { en: "Submitted", hi: "जमा की गई" }, // T20 P2b
  "safety.notices.status.in_review": { en: "In review", hi: "समीक्षा में" }, // T20 P2b
  "safety.notices.status.upheld": { en: "Upheld", hi: "फ़ैसला बरकरार" }, // T20 P2b
  "safety.notices.status.reversed": { en: "Reversed", hi: "फ़ैसला पलटा गया" }, // T20 P2b
  "safety.notices.err.closed": { en: "The 14-day appeal window has closed, so this decision can no longer be appealed", hi: "14 दिन का अपील समय खत्म हो गया, इसलिए इस फ़ैसले पर अब अपील नहीं हो सकती" }, // T20 P2b
  "safety.notices.err.retry": { en: "We couldn't confirm your appeal. Try again, it won't be sent twice", hi: "आपकी अपील की पुष्टि नहीं हो सकी। फिर से कोशिश करें, यह दो बार नहीं भेजी जाएगी" }, // T20 P2b
  "safety.notices.err.invalid": { en: "Check your statement: up to 1,000 characters, no hidden characters", hi: "अपना बयान जाँचें: 1,000 अक्षर तक, कोई छिपे अक्षर नहीं" }, // T20 P2b
  "safety.notices.err.gone": { en: "This notice is no longer available", hi: "यह सूचना अब उपलब्ध नहीं है" }, // T20 P2b
  "safety.notices.err.failed": { en: "Something went wrong. Try again", hi: "कुछ गड़बड़ हो गई। फिर से कोशिश करें" }, // T20 P2b
  "safety.notices.inline": { en: "A safety decision was made about your profile. You can see it and appeal", hi: "आपकी प्रोफ़ाइल पर एक सुरक्षा फ़ैसला लिया गया। आप इसे देख सकते हैं और अपील कर सकते हैं" }, // T20 P2b
  "safety.notices.open": { en: "View notices", hi: "सूचनाएँ देखें" }, // T20 P2b
  "safety.appeal.title": { en: "Appeal", hi: "अपील" }, // T20 P2b
  "safety.appeal.leadOnly": { en: "Escalated: only a lead can decide this appeal", hi: "आगे बढ़ाया गया: इस अपील पर केवल लीड फ़ैसला कर सकता है" }, // T20 P2b
  "safety.appeal.original": { en: "Original decision", hi: "मूल फ़ैसला" }, // T20 P2b
  "safety.appeal.snapshot": { en: "Evidence at the time", hi: "उस समय का सबूत" }, // T20 P2b
  "safety.appeal.hadPhoto": { en: "A profile photo was part of the evidence", hi: "प्रोफ़ाइल फ़ोटो सबूत का हिस्सा थी" }, // T20 P2b
  "safety.appeal.changed": { en: "The member has changed their profile since. Reversing a clear only records it", hi: "सदस्य ने तब से अपनी प्रोफ़ाइल बदली है। हटाई गई जानकारी का फ़ैसला पलटने पर बस दर्ज होगा" }, // T20 P2b
  "safety.appeal.statement": { en: "Appellant's statement", hi: "अपील करने वाले का बयान" }, // T20 P2b
  "safety.appeal.noStatement": { en: "No statement given", hi: "कोई बयान नहीं दिया गया" }, // T20 P2b
  "safety.appeal.decision": { en: "Decision", hi: "फ़ैसला" }, // T20 P2b
  "safety.appeal.decision.uphold": { en: "Uphold", hi: "बरकरार रखें" }, // T20 P2b
  "safety.appeal.decision.reverse": { en: "Reverse", hi: "पलटें" }, // T20 P2b
  "safety.appeal.confirmTitle": { en: "Confirm this appeal decision", hi: "इस अपील फ़ैसले की पुष्टि करें" }, // T20 P2b
  "safety.appeal.err.restricted": { en: "This can't be reversed: a legal hold or instruction applies. It has been sent to a lead", hi: "इसे पलटा नहीं जा सकता: कानूनी रोक या निर्देश लागू है। इसे लीड को भेज दिया गया है" }, // T20 P2b
  "safety.console.action.restrict_account": { en: "Restrict account", hi: "खाता प्रतिबंधित करें" }, // T21 P4b
  "safety.console.capsPick": { en: "What to restrict", hi: "क्या प्रतिबंधित करना है" }, // T21 P4b
  "safety.console.durationPick": { en: "For how long", hi: "कितने समय के लिए" }, // T21 P4b
  "safety.console.duration.24h": { en: "24 hours", hi: "24 घंटे" }, // T21 P4b
  "safety.console.duration.7d": { en: "7 days", hi: "7 दिन" }, // T21 P4b
  "safety.console.duration.30d": { en: "30 days", hi: "30 दिन" }, // T21 P4b
  "safety.capability.profile.edit": { en: "Editing the profile", hi: "प्रोफ़ाइल बदलना" }, // T21 P4b
  "safety.capability.profile.avatar": { en: "Changing the profile photo", hi: "प्रोफ़ाइल फ़ोटो बदलना" }, // T21 P4b
  "safety.capability.safety.appeal": { en: "Appealing", hi: "अपील करना" }, // T21 P4b
  "safety.capability.relationships.block_mute": { en: "Blocking and muting", hi: "ब्लॉक और म्यूट करना" }, // T21 P4b
  "safety.console.restrictions": { en: "Active restrictions", hi: "सक्रिय प्रतिबंध" }, // T21 P4b
  "safety.console.restrictionUntil": { en: "{caps} · until {date} IST", hi: "{caps} · {date} IST तक" }, // T21 P4b
  "safety.console.lift": { en: "Lift restriction", hi: "प्रतिबंध हटाएँ" }, // T21 P4b
  "safety.console.liftReason": { en: "Reason to lift", hi: "हटाने का कारण" }, // T21 P4b
  "safety.console.lifted": { en: "Restriction lifted", hi: "प्रतिबंध हटा दिया गया" }, // T21 P4b
  "safety.console.err.lift_not_active": { en: "This restriction has already ended. The case has been reloaded", hi: "यह प्रतिबंध पहले ही ख़त्म हो चुका है। केस फिर से लोड किया गया" }, // T21 P4b
  "safety.console.err.lift_gone": { en: "This restriction is no longer available. The case has been reloaded", hi: "यह प्रतिबंध अब उपलब्ध नहीं है। केस फिर से लोड किया गया" }, // T21 P4b
  "safety.restricted.title": { en: "You can't do this right now", hi: "आप अभी यह नहीं कर सकते" }, // T21 P4b
  "safety.restricted.body": { en: "{capability} is restricted until {date} IST", hi: "{capability} {date} IST तक बंद है" }, // T21 P4b; P4c (D-109) HI grammar
} as const satisfies Record<string, Entry>;

export type StringKey = keyof typeof strings;

/** Keys that must have Hindi values (D-21: the five tabs and core actions). */
export const requiredHindi: StringKey[] = [
  "safety.console.action.restrict_account", "safety.console.capsPick", "safety.console.durationPick", "safety.console.duration.24h", "safety.console.duration.7d", "safety.console.duration.30d", "safety.capability.profile.edit", "safety.capability.profile.avatar", "safety.capability.safety.appeal", "safety.capability.relationships.block_mute", "safety.console.restrictions", "safety.console.restrictionUntil", "safety.console.lift", "safety.console.liftReason", "safety.console.lifted", "safety.console.err.lift_not_active", "safety.console.err.lift_gone", "safety.restricted.title", "safety.restricted.body",
  "safety.legal.instruction.restrict", "safety.legal.instruction.remove_avatar", "safety.legal.instruction.preserve", "safety.legal.authority.court", "safety.legal.authority.government", "safety.legal.state.received", "safety.legal.state.applied", "safety.legal.state.released", "safety.legal.received", "safety.legal.due", "safety.legal.banner50", "safety.legal.banner80", "safety.legal.queuesBanner", "safety.legal.showReference", "safety.console.action.preserve",
  "safety.console.lane.A", "safety.notices.title", "safety.notices.intro", "safety.notices.failed", "safety.notices.empty", "safety.notices.more", "safety.notices.action.hide_profile", "safety.notices.action.clear_fields", "safety.notices.action.remove_avatar", "safety.notices.reason", "safety.notices.date", "safety.notices.appealBy", "safety.notices.windowClosed", "safety.notices.appeal", "safety.notices.statement", "safety.notices.statementPlaceholder", "safety.notices.submit", "safety.notices.retrySubmit", "safety.notices.status.submitted", "safety.notices.status.in_review", "safety.notices.status.upheld", "safety.notices.status.reversed", "safety.notices.err.closed", "safety.notices.err.retry", "safety.notices.err.invalid", "safety.notices.err.gone", "safety.notices.err.failed", "safety.notices.inline", "safety.notices.open", "safety.appeal.title", "safety.appeal.leadOnly", "safety.appeal.original", "safety.appeal.snapshot", "safety.appeal.hadPhoto", "safety.appeal.changed", "safety.appeal.statement", "safety.appeal.noStatement", "safety.appeal.decision", "safety.appeal.decision.uphold", "safety.appeal.decision.reverse", "safety.appeal.confirmTitle", "safety.appeal.err.restricted",
  "safety.console.noteCount", "safety.console.showNotes", "safety.console.hideNotes", "safety.console.notesFailed",
  "safety.console.title", "safety.console.role.lead", "safety.console.role.moderator", "safety.console.age.s", "safety.console.age.m", "safety.console.age.h", "safety.console.age.d", "safety.console.age.none", "safety.console.lost", "safety.console.nothing", "safety.console.queuesFailed", "safety.console.open", "safety.console.oldest", "safety.console.due", "safety.console.claim", "safety.console.lane.L", "safety.console.lane.S0", "safety.console.lane.S1", "safety.console.lane.S2", "safety.console.lane.S3", "safety.console.err.case_changed", "safety.console.err.subject_changed", "safety.console.err.restricted", "safety.console.err.invalid", "safety.console.err.failed", "safety.console.case", "safety.console.caseFailed", "safety.console.overdue", "safety.console.dueIn", "safety.console.reports", "safety.console.categories", "safety.console.notes", "safety.console.noNotes", "safety.console.subject", "safety.console.subjectEmpty", "safety.console.actions", "safety.console.action.dismiss", "safety.console.action.remove_avatar", "safety.console.action.clear_fields", "safety.console.action.hide_profile", "safety.console.action.unhide_profile", "safety.console.action.escalate", "safety.console.lanePick", "safety.console.fieldsPick", "safety.console.reason", "safety.console.reasonCode.no_violation", "safety.console.reasonCode.harassment", "safety.console.reasonCode.hate", "safety.console.reasonCode.sexual_content", "safety.console.reasonCode.child_safety", "safety.console.reasonCode.self_harm", "safety.console.reasonCode.violence", "safety.console.reasonCode.impersonation", "safety.console.reasonCode.spam", "safety.console.reasonCode.privacy", "safety.console.reasonCode.legal", "safety.console.reasonCode.needs_senior_review", "safety.console.reasonCode.other", "safety.console.note", "safety.console.notePlaceholder", "safety.console.next", "safety.console.confirmTitle", "safety.console.reasonIs", "safety.console.confirm", "safety.console.back", "safety.console.release",
  "safety.report", "safety.report.title", "safety.report.body", "safety.report.note", "safety.report.notePlaceholder", "safety.report.submit", "safety.report.thanks", "safety.report.reference", "safety.report.self", "safety.report.limit", "safety.report.noteInvalid", "safety.report.failed", "safety.category.child_safety", "safety.category.intimate_imagery", "safety.category.self_harm", "safety.category.violence_threat", "safety.category.harassment", "safety.category.hate", "safety.category.impersonation", "safety.category.spam", "safety.category.other", "safety.mine.title", "safety.mine.note", "safety.mine.empty", "safety.mine.failed", "safety.mine.more", "safety.state.received", "safety.state.in_review", "safety.state.reviewed", // T19 P1b
  "account.delete", "account.delete.intro", "account.delete.goneTitle", "account.delete.gone.signIn", "account.delete.gone.profile", "account.delete.gone.photos", "account.delete.gone.relationships", "account.delete.keptTitle", "account.delete.kept.security", "account.delete.kept.blocks", "account.delete.kept.register", "account.delete.otherDevices", "account.delete.confirm", "account.delete.codeTitle", "account.delete.codeHint", "account.delete.codeLabel", "account.delete.resend", "account.delete.resent", "account.delete.pendingTitle", "account.delete.pendingBody", "account.delete.banner", "account.delete.cancel", "account.delete.cancelled", "account.delete.started", "account.delete.changed", "account.delete.proof", "account.delete.failed", "account.delete.statusFailed", "account.closed",
  "relationships.mute.title", "relationships.mute.body", "relationships.mute.8h", "relationships.mute.7d", "relationships.mute.30d", "relationships.mute.until_removed", "relationships.muted", "relationships.unmuted", "relationships.unmute", "relationships.muteFailed", "relationships.unmuteFailed", "relationships.mutedAccounts", "relationships.mutedAccounts.note", "relationships.mutedAccounts.empty", "relationships.mutedAccounts.failed", "relationships.left.untilRemoved", "relationships.left.days", "relationships.left.hours", "relationships.left.minutes",
  "relationships.card.title", "relationships.card.unavailable", "relationships.card.failed", "relationships.more", "relationships.block", "relationships.mute", "relationships.confirm.title", "relationships.confirm.body", "relationships.confirm.yes", "relationships.confirm.no", "relationships.blocked", "relationships.blockFailed", "relationships.unblockFailed", "relationships.unavailable", "relationships.blockedAccounts", "relationships.blockedAccounts.note", "relationships.blockedAccounts.empty", "relationships.blockedAccounts.failed", "relationships.unblock", "relationships.loadMore",
  "profile.photo.uploadInvalid", "profile.photo.conflict",
  "profile.photo", "profile.photo.choose", "profile.photo.remove", "profile.photo.none", "profile.photo.uploading", "profile.photo.checking", "profile.photo.done", "profile.photo.removed", "profile.photo.note", "profile.photo.permissionWhy", "profile.photo.permissionContinue", "profile.photo.permissionDenied", "profile.photo.openSettings", "profile.photo.corrupt", "profile.photo.tooLarge", "profile.photo.tooBig", "profile.photo.type", "profile.photo.quota", "profile.photo.unavailable", "profile.photo.failed", "profile.field.avatar",
  "profile.edit", "profile.preview", "profile.field.display_name", "profile.field.headline", "profile.field.pronouns", "profile.audience", "profile.audience.owner", "profile.audience.campus", "profile.audience.public", "profile.public.unavailable", "profile.public.confirmTitle", "profile.public.confirmBody", "profile.public.confirm", "profile.public.cancel", "profile.save", "profile.saved", "profile.loading", "profile.loadFailed", "profile.retry", "profile.conflict", "profile.reload", "profile.reloaded", "profile.invalid.length.display_name", "profile.invalid.length.headline", "profile.invalid.length.pronouns", "profile.invalid.forbidden_character", "profile.invalid.no_links_or_emails", "profile.invalid.other", "profile.publicIneligible", "profile.assentRequired", "profile.audienceUnavailable", "profile.saveFailed", "profile.preview.as", "profile.preview.guest", "profile.preview.campus", "profile.preview.empty", "profile.preview.note", "profile.card.label",
  "tab.home", "tab.colleges", "tab.tribes", "tab.connections", "tab.create",
  "action.search", "action.inbox", "action.profile", "action.back", "action.backHome", "action.close",
  "create.post", "create.question", "create.event", "create.photo", "create.confession", "create.notYet",
  "audience.campus",
  "auth.google", "auth.email", "auth.continue", "auth.age.yes", "auth.age.no", "auth.signOut",
  "auth.locked", "profile.devices", "profile.methods", "devices.title", "devices.thisDevice", "devices.kind.ios", "devices.kind.android", "devices.kind.web", "devices.kind.unknown", "devices.band.now", "devices.band.today", "devices.band.this_week", "devices.band.this_month", "devices.band.earlier", "devices.rename", "devices.rename.label", "devices.rename.invalid", "devices.save", "devices.cancel", "devices.end", "devices.endOthers", "devices.more", "devices.failed", "methods.title", "methods.google", "methods.remove", "methods.add", "methods.add.hint", "methods.sendCode", "methods.confirm", "methods.cantAdd", "methods.cap", "common.tryAgainMoment", "update.title", "update.body", "update.notice", "update.dismiss", "methods.last", "methods.busy",
];

export function pick(e: Entry, lang: Language): string {
  return (lang === "hi" && e.hi) || e.en;
}

export function lookup(key: StringKey, lang: Language): string {
  return pick(strings[key], lang);
}

/** First supported language in the user's preference list; English otherwise. */
export function pickLanguage(locales: readonly string[]): Language {
  for (const l of locales) {
    const base = l.toLowerCase().split(/[-_]/)[0];
    if (base === "hi") return "hi";
    if (base === "en") return "en";
  }
  return "en";
}
