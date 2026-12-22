(function () {
  "use strict";

  var ICON_SVGS = {
    chat_bubble:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    robot:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4"/><line x1="8" y1="16" x2="8" y2="16"/><line x1="16" y1="16" x2="16" y2="16"/></svg>',
    support_agent:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    message_square:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    sparkles_ai:
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m12 3-1.9 5.8L4 12l6.1 3.2L12 21l1.9-5.8L20 12l-6.1-3.2L12 3z"/><path d="M5 3v4M3 5h4M19 17v4M17 19h4"/></svg>',
  };

  var THEMES = {
    light: {
      header: "#171717",
      userBubble: "#171717",
      button: "#171717",
      accent: "#171717",
      panelBg: "#ffffff",
      botBubble: "#ffffff",
      text: "#171717",
      border: "#e5e5e5",
      messagesBg: "#fafafa",
    },
    dark: {
      header: "#262626",
      userBubble: "#404040",
      button: "#404040",
      accent: "#a3a3a3",
      panelBg: "#171717",
      botBubble: "#262626",
      text: "#fafafa",
      border: "#404040",
      messagesBg: "#0a0a0a",
    },
    ocean_blue: {
      header: "#0369a1",
      userBubble: "#0284c7",
      button: "#0284c7",
      accent: "#0ea5e9",
      panelBg: "#f0f9ff",
      botBubble: "#ffffff",
      text: "#0c4a6e",
      border: "#bae6fd",
      messagesBg: "#e0f2fe",
    },
    emerald: {
      header: "#047857",
      userBubble: "#059669",
      button: "#059669",
      accent: "#10b981",
      panelBg: "#ecfdf5",
      botBubble: "#ffffff",
      text: "#064e3b",
      border: "#a7f3d0",
      messagesBg: "#d1fae5",
    },
    purple: {
      header: "#7c3aed",
      userBubble: "#8b5cf6",
      button: "#8b5cf6",
      accent: "#a78bfa",
      panelBg: "#faf5ff",
      botBubble: "#ffffff",
      text: "#4c1d95",
      border: "#ddd6fe",
      messagesBg: "#ede9fe",
    },
    sunset_orange: {
      header: "#c2410c",
      userBubble: "#ea580c",
      button: "#ea580c",
      accent: "#f97316",
      panelBg: "#fff7ed",
      botBubble: "#ffffff",
      text: "#7c2d12",
      border: "#fed7aa",
      messagesBg: "#ffedd5",
    },
  };

  var DEVANAGARI_RE = /[\u0900-\u097F]/;
  var LATIN_RE = /[a-zA-Z]/;
  var HINGLISH_TOKENS = [
    "aap", "aapka", "aapke", "kya", "hai", "hain", "nahi", "nahin", "kaise",
    "kahan", "kab", "kyun", "kyu", "mujhe", "mera", "meri", "hum", "tum",
    "yeh", "ye", "woh", "wo", "koi", "sab", "batao", "bataiye", "chahiye",
    "karna", "karo", "krna", "kr", "acha", "theek", "thik", "haan", "han",
    "ji", "bhai", "dost", "kitna", "kitne", "kaun", "kaunsa",
  ];
  var browserLocale = navigator.language || "en";

  var SpeechRecognitionCtor =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  var voiceInputSupported = !!SpeechRecognitionCtor;
  var speechRecognition = null;
  var isListening = false;

  var MIC_SVG =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>';

  function hasRomanizedHinglish(text) {
    var lower = text.toLowerCase();
    var words = lower.split(/[\s,.!?;:'"()[\]{}\-–—]+/);
    for (var i = 0; i < words.length; i++) {
      if (words[i] && HINGLISH_TOKENS.indexOf(words[i]) !== -1) return true;
    }
    return false;
  }

  function detectLanguage(text) {
    var trimmed = (text || "").trim();
    if (!trimmed) {
      return browserLocale.toLowerCase().indexOf("hi") === 0 ? "hi" : "en";
    }
    var hasDevanagari = DEVANAGARI_RE.test(trimmed);
    var hasLatin = LATIN_RE.test(trimmed);
    if (hasDevanagari && hasLatin) return "hinglish";
    if (hasDevanagari) return "hi";
    if (hasRomanizedHinglish(trimmed)) return "hinglish";
    if (browserLocale.toLowerCase().indexOf("hi") === 0) return "hi";
    return "en";
  }

  function toRecognitionLocale(language) {
    if (language === "hi" || language === "hinglish") return "hi-IN";
    return "en-IN";
  }

  function getContactHeading(language) {
    if (language === "hi") return "या सीधे हमसे संपर्क करें:";
    if (language === "hinglish") return "Ya seedhe humse contact karein:";
    return "Or reach us directly:";
  }

  function answerAlreadyCapturesLead(text) {
    if (!text) return false;
    var lower = String(text).toLowerCase();
    return (
      lower.indexOf("whatsapp") !== -1 ||
      lower.indexOf("email") !== -1 ||
      lower.indexOf("contact you soon") !== -1 ||
      lower.indexOf("share your name") !== -1 ||
      lower.indexOf("mobile number") !== -1
    );
  }

  function getServiceUnavailableMessage(language) {
    if (language === "hi") {
      return "हमारा चैटबॉट अस्थायी रूप से उपलब्ध नहीं है। कृपया कुछ मिनट बाद पुनः प्रयास करें।";
    }
    if (language === "hinglish") {
      return "Hamara chatbot abhi temporarily unavailable hai. Kuch minute baad dubara try karein.";
    }
    return "Our chatbot is temporarily unavailable. Please try again in a few minutes.";
  }

  function hasContactInfo(contact) {
    if (!contact) return false;
    return (
      (contact.emails && contact.emails.length > 0) ||
      (contact.phones && contact.phones.length > 0) ||
      (contact.tollFree && contact.tollFree.length > 0) ||
      (contact.whatsapp && contact.whatsapp.length > 0)
    );
  }

  // Mirrors lib/chat/contact-links.ts.
  function whatsappHref(number) {
    var digits = String(number).replace(/\D/g, "");
    if (digits.length === 11 && digits.charAt(0) === "0") digits = digits.slice(1);
    if (digits.length === 10 && /^[6-9]/.test(digits)) digits = "91" + digits;
    return "https://wa.me/" + digits;
  }

  function contactLabel(contact, value) {
    var label = contact.labels && contact.labels[value];
    return typeof label === "string" && label ? label : null;
  }

  var script = document.currentScript;
  if (!script) {
    var embedScripts = document.querySelectorAll(
      "script[data-org-id][data-site-id], script[data-org-id][data-widget-key]"
    );
    script = embedScripts.length
      ? embedScripts[embedScripts.length - 1]
      : null;
  }
  if (!script) {
    console.error("[MyApp Widget] Could not find script element.");
    return;
  }

  var orgId = script.getAttribute("data-org-id");
  // The Site ID. Older installs use the data-widget-key attribute.
  var widgetKey =
    script.getAttribute("data-site-id") || script.getAttribute("data-widget-key");
  var apiUrl = script.getAttribute("data-api-url") || new URL(script.src).origin;
  // The dashboard's live preview: settings arrive from the parent page and
  // nothing is sent to the API (no config, session, visit or chat requests).
  var isPreview = script.getAttribute("data-preview") === "true";
  var PREVIEW_REPLY =
    "This is a preview. Try real answers in the Chat tester.";

  // Browser CORS preflights omit custom-header values, so the API cannot see
  // X-Org-Id until after it has decided whether to allow the request. The
  // organization UUID is already public in this embed and carries no key; it
  // lets the server load the exact per-organization origin policy for the
  // preflight without putting the widget key in a URL.
  function widgetApiUrl(path) {
    var url = new URL(path, apiUrl);
    url.searchParams.set("widgetOrg", orgId);
    return url.toString();
  }

  var title = script.getAttribute("data-title") || "Chat with us";
  var primaryColor = script.getAttribute("data-primary-color") || "#171717";
  var themeId = "light";
  var colors = THEMES.light;
  var iconConfig = { type: "preset", preset: "robot" };
  var welcomeMessage = "Hi! Ask me anything about our website content.";
  var launcherHint = null;
  var suggestedFaqs = [];
  var hasInteracted = false;
  var branding = { showPoweredBy: false, poweredByText: null, poweredByUrl: null };

  if (!orgId || !widgetKey) {
    console.error(
      "[MyApp Widget] data-org-id and data-site-id attributes are required."
    );
    return;
  }

  if (document.getElementById("myapp-widget-container")) {
    return;
  }

  var isOpen = false;
  var isLoading = false;
  var visitorSessionId = null;
  var visitorId = null;
  var widgetSessionToken = null;
  var visitorSessionPromise = null;
  var LANDING_STORAGE_KEY = "snapbot_landing_" + orgId;
  var VISITOR_COOKIE_KEY = "snapbot_vid_" + orgId;

  var container = document.createElement("div");
  container.id = "myapp-widget-container";
  document.body.appendChild(container);

  var button = document.createElement("button");
  button.id = "myapp-widget-button";
  button.setAttribute("aria-label", "Open chat");
  button.setAttribute("aria-expanded", "false");

  var launcher = document.createElement("div");
  launcher.id = "myapp-widget-launcher";

  var launcherHintEl = document.createElement("div");
  launcherHintEl.id = "myapp-widget-launcher-hint";
  launcherHintEl.setAttribute("aria-hidden", "true");

  launcher.appendChild(launcherHintEl);
  launcher.appendChild(button);

  var panel = document.createElement("div");
  panel.id = "myapp-widget-panel";
  panel.className = "anim-reveal";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Chat");

  var header = document.createElement("div");
  header.id = "myapp-widget-header";
  var headerTitle = document.createElement("h3");
  headerTitle.textContent = title;
  var closeBtn = document.createElement("button");
  closeBtn.id = "myapp-widget-close";
  closeBtn.setAttribute("aria-label", "Close chat");
  closeBtn.innerHTML =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>';
  header.appendChild(headerTitle);
  header.appendChild(closeBtn);

  var messages = document.createElement("div");
  messages.id = "myapp-widget-messages";

  var suggestions = document.createElement("div");
  suggestions.id = "myapp-widget-suggestions";

  var inputArea = document.createElement("div");
  inputArea.id = "myapp-widget-input-area";
  var input = document.createElement("textarea");
  input.id = "myapp-widget-input";
  input.rows = 1;
  input.placeholder = "Ask a question...";
  input.setAttribute("aria-label", "Message");
  var sendBtn = document.createElement("button");
  sendBtn.id = "myapp-widget-send";
  sendBtn.textContent = "Send";
  var micBtn = document.createElement("button");
  micBtn.id = "myapp-widget-mic";
  micBtn.type = "button";
  micBtn.setAttribute("aria-label", "Voice input");
  micBtn.innerHTML = MIC_SVG;
  if (!voiceInputSupported) {
    micBtn.style.display = "none";
  }
  inputArea.appendChild(suggestions);
  inputArea.innerHTML = "";
  var inputRow = document.createElement("div");
  inputRow.className = "myapp-input-row";
  inputRow.appendChild(input);
  inputRow.appendChild(micBtn);
  inputRow.appendChild(sendBtn);
  inputArea.appendChild(suggestions);
  inputArea.appendChild(inputRow);

  var footer = document.createElement("div");
  footer.id = "myapp-widget-footer";
  footer.style.display = "none";

  panel.appendChild(header);
  panel.appendChild(messages);
  panel.appendChild(inputArea);
  panel.appendChild(footer);
  container.appendChild(launcher);
  container.appendChild(panel);

  // Dark mode. "fixed" keeps the theme; "auto" follows the page. A data-theme
  // attribute on the script tag or SnapBot.setTheme() overrides both.
  var colorMode = "fixed";
  var lightColors = null;
  var darkColors = null;
  var themeOverride = readThemeOverride(script.getAttribute("data-theme"));

  function readThemeOverride(value) {
    return value === "dark" || value === "light" ? value : null;
  }

  // "dark" or "light" from a class or data attribute on the page, else null.
  function themeFromMarkup(element) {
    if (!element) return null;
    var classes = " " + String(element.className && element.className.baseVal !== undefined
      ? element.className.baseVal
      : element.className || "").toLowerCase() + " ";
    if (/\s(dark|dark-mode|theme-dark)\s/.test(classes)) return "dark";
    if (/\s(light|light-mode|theme-light)\s/.test(classes)) return "light";
    var attrs = ["data-theme", "data-mode", "data-bs-theme", "data-color-mode", "data-color-scheme"];
    for (var i = 0; i < attrs.length; i++) {
      var value = (element.getAttribute(attrs[i]) || "").toLowerCase();
      if (value.indexOf("dark") !== -1) return "dark";
      if (value.indexOf("light") !== -1) return "light";
    }
    return null;
  }

  function backgroundIsDark(color) {
    var match = /^rgba?\(([^)]+)\)$/.exec(color || "");
    if (!match) return null;
    var parts = match[1].split(/[\s,/]+/).map(parseFloat);
    if (parts.length > 3 && parts[3] < 0.5) return null;
    return (0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2]) / 255 < 0.4;
  }

  // Is the page dark? Its own toggle first, then what it actually looks like.
  function hostLooksDark() {
    var elements = [document.documentElement, document.body];
    var i;
    for (i = 0; i < elements.length; i++) {
      var marked = themeFromMarkup(elements[i]);
      if (marked) return marked === "dark";
    }
    var hasImage = false;
    for (i = 0; i < elements.length; i++) {
      if (!elements[i]) continue;
      var style = window.getComputedStyle(elements[i]);
      if (style.colorScheme === "dark") return true;
      if (style.colorScheme === "light") return false;
      var dark = backgroundIsDark(style.backgroundColor);
      if (dark !== null) return dark;
      if (style.backgroundImage && style.backgroundImage !== "none") hasImage = true;
    }
    // Nothing painted at all means the browser's white page.
    if (!hasImage) return false;
    return matchesMedia("(prefers-color-scheme: dark)");
  }

  function applyColorMode() {
    if (!lightColors) return;
    var dark = themeOverride
      ? themeOverride === "dark"
      : colorMode === "auto" && hostLooksDark();
    var next = dark ? darkColors || THEMES.dark : lightColors;
    if (next === colors) return;
    colors = next;
    applyStyles();
    applyLauncherHint();
  }

  var colorModeTimer = null;

  // Sites often fade their background when toggling, so look again afterwards.
  function scheduleColorMode() {
    applyColorMode();
    clearTimeout(colorModeTimer);
    colorModeTimer = setTimeout(applyColorMode, 350);
  }

  function watchHostTheme() {
    if (window.MutationObserver) {
      var observer = new MutationObserver(scheduleColorMode);
      var options = {
        attributes: true,
        attributeFilter: ["class", "style", "data-theme", "data-mode", "data-bs-theme", "data-color-mode", "data-color-scheme"],
      };
      observer.observe(document.documentElement, options);
      if (document.body) observer.observe(document.body, options);
    }
    if (window.matchMedia) {
      var query = window.matchMedia("(prefers-color-scheme: dark)");
      if (query.addEventListener) query.addEventListener("change", scheduleColorMode);
      else if (query.addListener) query.addListener(scheduleColorMode);
    }
  }

  // For sites whose dark mode can't be detected: "light", "dark" or "auto".
  window.SnapBot = window.SnapBot || {};
  window.SnapBot.setTheme = function (theme) {
    themeOverride = readThemeOverride(theme);
    applyColorMode();
  };

  function resolveColors(id) {
    if (id === "auto") {
      return THEMES.light;
    }
    if (id === "custom") {
      return colors;
    }
    return THEMES[id] || THEMES.light;
  }

  // White or near-black, whichever reads better on a background colour, so a
  // light custom colour (e.g. pale yellow) doesn't get white text.
  function readableTextOn(background) {
    var hex = String(background || "").trim().replace(/^#/, "");
    if (/^[0-9a-f]{3}$/i.test(hex)) {
      hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
    }
    if (!/^[0-9a-f]{6}$/i.test(hex)) return "#fff";
    function channel(index) {
      var value = parseInt(hex.substr(index, 2), 16) / 255;
      return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
    }
    var luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
    // Keep white while it has at least 3:1 contrast (the brand colours of
    // every built-in theme); below that, use #171717 if it reads better.
    var onWhite = 1.05 / (luminance + 0.05);
    var onDark = (luminance + 0.05) / 0.0586;
    return onWhite < 3 && onDark > onWhite ? "#171717" : "#fff";
  }

  function applyStyles() {
    var c = colors;
    var onButton = readableTextOn(c.button);
    var onHeader = readableTextOn(c.header);
    var onUserBubble = readableTextOn(c.userBubble);
    var style = document.getElementById("myapp-widget-styles");
    if (!style) {
      style = document.createElement("style");
      style.id = "myapp-widget-styles";
      container.insertBefore(style, container.firstChild);
    }
    style.textContent = [
      // Registered so the reveal radius can be animated. Browsers without
      // @property open and close without the animation.
      "@property --myapp-reveal { syntax: '<length>'; inherits: false; initial-value: 0px; }",
      "#myapp-widget-container { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }",
      "#myapp-widget-launcher {",
      "  position: fixed; bottom: 24px; right: 24px; z-index: 2147483646;",
      "  display: flex; flex-direction: column; align-items: flex-end; gap: 8px;",
      "}",
      "#myapp-widget-launcher-hint {",
      "  display: none; max-width: 220px; padding: 8px 14px;",
      "  border-radius: 999px; font-size: 13px; font-weight: 600; line-height: 1.3;",
      "  text-align: center; color: " + onButton + "; background: " + c.button + ";",
      "  box-shadow: 0 4px 20px rgba(0,0,0,0.18);",
      "  position: relative; white-space: nowrap;",
      "  animation: myapp-hint-float 2.5s ease-in-out infinite, myapp-hint-pulse 2s ease-in-out infinite;",
      // Shown and hidden with opacity and scale (not transform, which the
      // float animation uses), growing from the launcher side.
      "  opacity: 0; visibility: hidden; pointer-events: none; scale: 0.85; transform-origin: bottom right;",
      "  transition: opacity 0.2s ease-in, scale 0.2s ease-in, visibility 0s linear 0.2s;",
      "}",
      "#myapp-widget-launcher-hint.has-text { display: block; }",
      "#myapp-widget-launcher-hint.visible {",
      "  opacity: 1; visibility: visible; pointer-events: auto; scale: 1;",
      "  transition: opacity 0.25s ease-out, scale 0.35s cubic-bezier(0.34, 1.4, 0.64, 1), visibility 0s;",
      "}",
      "#myapp-widget-launcher-hint::after {",
      "  content: ''; position: absolute; bottom: -5px; right: 22px;",
      "  width: 10px; height: 10px; background: " + c.button + ";",
      "  transform: rotate(45deg); border-radius: 2px;",
      "}",
      "#myapp-widget-button {",
      "  width: 56px; height: 56px; border-radius: 50%; border: none; cursor: pointer;",
      "  background: " + c.button + "; color: " + onButton + ";",
      "  box-shadow: 0 4px 20px rgba(0,0,0,0.18);",
      "  display: flex; align-items: center; justify-content: center;",
      "  transition: transform 0.2s ease; overflow: hidden; position: relative;",
      "}",
      "#myapp-widget-button:hover { transform: scale(1.05); }",
      "#myapp-widget-button .myapp-launcher-icon, #myapp-widget-button .myapp-launcher-close {",
      "  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;",
      "  transition: opacity 0.25s ease, transform 0.3s cubic-bezier(0.34, 1.4, 0.64, 1);",
      "}",
      "#myapp-widget-button .myapp-launcher-close { opacity: 0; transform: rotate(-90deg) scale(0.5); }",
      "#myapp-widget-button.open .myapp-launcher-icon { opacity: 0; transform: rotate(90deg) scale(0.5); }",
      "#myapp-widget-button.open .myapp-launcher-close { opacity: 1; transform: none; }",
      "#myapp-widget-button img { width: 32px; height: 32px; object-fit: contain; }",
      "#myapp-widget-panel {",
      "  position: fixed; bottom: 92px; right: 24px; z-index: 2147483646;",
      "  width: 380px; max-width: calc(100vw - 32px); height: 520px; max-height: calc(100vh - 120px);",
      "  background: " + c.panelBg + "; border-radius: 16px;",
      "  box-shadow: 0 8px 40px rgba(0,0,0,0.16);",
      "  display: flex; flex-direction: column; overflow: hidden; overscroll-behavior: contain;",
      "  border: 1px solid " + c.border + "; color: " + c.text + ";",
      // A closed panel is hidden only after its closing animation, so it can't
      // be clicked, tabbed into or read. Each anim-<name> class (see
      // setAnimation) defines its own motion and how long visibility waits.
      "  visibility: hidden; pointer-events: none;",
      "}",
      "#myapp-widget-panel.open { visibility: visible; pointer-events: auto; }",
      // reveal: a circle expanding from the launcher button's centre (28px in
      // from the panel's right edge, 40px below its bottom), its edge fading
      // over 48px. --myapp-reveal-max (set by setRevealRadius) just covers the
      // panel; the mask is dropped once open so it doesn't clip the shadow.
      "#myapp-widget-panel.anim-reveal {",
      "  --myapp-reveal: 0px;",
      "  -webkit-mask-image: radial-gradient(circle at calc(100% - 28px) calc(100% + 40px), #000 max(0px, calc(var(--myapp-reveal) - 48px)), transparent var(--myapp-reveal));",
      "  mask-image: radial-gradient(circle at calc(100% - 28px) calc(100% + 40px), #000 max(0px, calc(var(--myapp-reveal) - 48px)), transparent var(--myapp-reveal));",
      "  transition: --myapp-reveal 0.45s cubic-bezier(0.4, 0, 0.8, 0.6), visibility 0s linear 0.45s;",
      "}",
      "#myapp-widget-panel.anim-reveal.open {",
      "  --myapp-reveal: var(--myapp-reveal-max, 1500px);",
      "  transition: --myapp-reveal 0.7s cubic-bezier(0.35, 0, 0.25, 1), visibility 0s;",
      "}",
      // The mask hides the shadow while revealing, so the shadow starts off
      // and fades in once the mask is dropped instead of popping in.
      "#myapp-widget-panel.anim-reveal { box-shadow: 0 8px 40px rgba(0,0,0,0); }",
      "#myapp-widget-panel.anim-reveal.revealed {",
      "  -webkit-mask-image: none; mask-image: none;",
      "  box-shadow: 0 8px 40px rgba(0,0,0,0.16); transition: box-shadow 0.3s ease-out;",
      "}",
      // pop: scales up out of the launcher with a small spring.
      "#myapp-widget-panel.anim-pop {",
      "  opacity: 0; transform: scale(0.6); transform-origin: calc(100% - 28px) calc(100% + 40px);",
      "  transition: transform 0.3s cubic-bezier(0.5, 0, 0.75, 0), opacity 0.2s ease-in 0.1s, visibility 0s linear 0.3s;",
      "}",
      "#myapp-widget-panel.anim-pop.open {",
      "  opacity: 1; transform: none;",
      "  transition: transform 0.45s cubic-bezier(0.34, 1.4, 0.64, 1), opacity 0.2s ease-out, visibility 0s;",
      "}",
      // slide: rises a little while fading in.
      "#myapp-widget-panel.anim-slide {",
      "  opacity: 0; transform: translateY(24px);",
      "  transition: transform 0.3s ease-in, opacity 0.25s ease-in, visibility 0s linear 0.3s;",
      "}",
      "#myapp-widget-panel.anim-slide.open {",
      "  opacity: 1; transform: none;",
      "  transition: transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.3s ease-out, visibility 0s;",
      "}",
      // fade: opacity only.
      "#myapp-widget-panel.anim-fade { opacity: 0; transition: opacity 0.25s ease, visibility 0s linear 0.25s; }",
      "#myapp-widget-panel.anim-fade.open { opacity: 1; transition: opacity 0.3s ease, visibility 0s; }",
      // none: opens and closes instantly (the base visibility rules only).
      "#myapp-widget-header {",
      "  padding: 16px; background: " + c.header + "; color: " + onHeader + ";",
      "  display: flex; align-items: center; justify-content: space-between;",
      "}",
      // Set in full: a client site's own heading styles apply to this <h3> and
      // would override anything it only inherits.
      "#myapp-widget-header h3 {",
      "  margin: 0; font-family: inherit; font-size: 16px; font-weight: 600; font-style: normal;",
      "  line-height: 1.3; letter-spacing: normal; text-transform: none; color: " + onHeader + ";",
      "}",
      "#myapp-widget-close {",
      "  background: none; border: none; color: " + onHeader + "; cursor: pointer;",
      "  padding: 4px; display: flex; align-items: center; justify-content: center;",
      "}",
      "#myapp-widget-messages {",
      // contain: a swipe that reaches the end of the chat doesn't scroll the page.
      "  flex: 1; overflow-y: auto; overscroll-behavior: contain;",
      "  padding: 16px; display: flex; flex-direction: column; gap: 12px;",
      "  background: " + c.messagesBg + ";",
      "}",
      ".myapp-msg { max-width: 88%; padding: 10px 14px; border-radius: 12px; font-size: 14px; line-height: 1.5; word-wrap: break-word; }",
      ".myapp-msg-user { align-self: flex-end; background: " + c.userBubble + "; color: " + onUserBubble + "; border-bottom-right-radius: 4px; }",
      ".myapp-msg-bot { align-self: flex-start; background: " + c.botBubble + "; color: " + c.text + "; border: 1px solid " + c.border + "; border-bottom-left-radius: 4px; }",
      ".myapp-msg-bot-inner { display: flex; flex-direction: column; gap: 8px; }",
      ".myapp-msg-bot-text { flex: 1; }",
      ".myapp-reply-link { color: " + c.accent + "; text-decoration: underline; word-break: break-all; }",
      ".myapp-msg-loading { align-self: flex-start; color: #737373; font-size: 13px; }",
      ".myapp-typing {",
      "  display: inline-flex; align-items: center; gap: 5px;",
      "  padding: 10px 14px; background: " + c.botBubble + ";",
      "  border: 1px solid " + c.border + "; border-radius: 12px; border-bottom-left-radius: 4px;",
      "}",
      ".myapp-typing span {",
      "  width: 7px; height: 7px; border-radius: 50%; background: #737373;",
      "  animation: myapp-typing-bounce 1.2s ease-in-out infinite;",
      "}",
      ".myapp-typing span:nth-child(2) { animation-delay: 0.15s; }",
      ".myapp-typing span:nth-child(3) { animation-delay: 0.3s; }",
      "@keyframes myapp-typing-bounce {",
      "  0%, 60%, 100% { transform: translateY(0); opacity: 0.4; }",
      "  30% { transform: translateY(-4px); opacity: 1; }",
      "}",
      ".myapp-citations { margin-top: 8px; padding-top: 8px; border-top: 1px solid " + c.border + "; font-size: 12px; }",
      ".myapp-citations p { margin: 0 0 4px; font-weight: 600; color: #525252; }",
      ".myapp-citations a { display: block; color: #2563eb; text-decoration: none; margin-bottom: 2px; }",
      ".myapp-citations a:hover { text-decoration: underline; }",
      ".myapp-contact-block {",
      "  margin-top: 4px; padding-top: 10px; border-top: 1px dashed " + c.border + ";",
      "  font-size: 13px; display: flex; flex-direction: column; gap: 6px;",
      "}",
      ".myapp-contact-heading { margin: 0; font-weight: 600; font-size: 13px; color: " + c.text + "; }",
      ".myapp-contact-fallback { margin: 0; color: #525252; font-size: 13px; line-height: 1.45; }",
      ".myapp-contact-links { display: flex; flex-direction: column; gap: 4px; }",
      ".myapp-contact-link {",
      "  color: " + c.accent + "; text-decoration: none; font-size: 13px;",
      "  display: inline-flex; align-items: center; gap: 6px;",
      "}",
      ".myapp-contact-link:hover { text-decoration: underline; }",
      ".myapp-msg-unavailable { opacity: 0.92; border-style: dashed; }",
      "#myapp-widget-input-area {",
      "  padding: 12px; border-top: 1px solid " + c.border + "; background: " + c.panelBg + ";",
      "  display: flex; flex-direction: column; gap: 8px;",
      "}",
      ".myapp-input-row { display: flex; gap: 8px; }",
      "#myapp-widget-suggestions { display: flex; flex-wrap: wrap; gap: 6px; }",
      "#myapp-widget-suggestions.hidden { display: none; }",
      ".myapp-faq-chip {",
      "  font-size: 12px; padding: 6px 10px; border-radius: 999px; cursor: pointer;",
      "  border: 1px solid " + c.border + "; background: " + c.botBubble + "; color: " + c.text + ";",
      "  transition: background 0.15s, border-color 0.15s;",
      "}",
      ".myapp-faq-chip:hover { border-color: " + c.accent + "; background: " + c.messagesBg + "; }",
      "#myapp-widget-input {",
      "  flex: 1; border: 1px solid " + c.border + "; border-radius: 8px; padding: 10px 12px;",
      "  font-size: 14px; outline: none; resize: none; font-family: inherit; background: " + c.panelBg + "; color: " + c.text + ";",
      "}",
      "#myapp-widget-input:focus { border-color: " + c.accent + "; }",
      // iOS zooms the page into a focused field smaller than 16px, which
      // pushes the full-screen chat partly off the screen.
      "@media (pointer: coarse) { #myapp-widget-input { font-size: 16px; } }",
      "#myapp-widget-send {",
      "  background: " + c.button + "; color: " + onButton + "; border: none; border-radius: 8px;",
      "  padding: 0 16px; cursor: pointer; font-size: 14px; font-weight: 500;",
      "}",
      "#myapp-widget-send:disabled { opacity: 0.5; cursor: not-allowed; }",
      "#myapp-widget-mic {",
      "  background: " + c.panelBg + "; color: " + c.text + "; border: 1px solid " + c.border + ";",
      "  border-radius: 8px; width: 40px; cursor: pointer;",
      "  display: flex; align-items: center; justify-content: center; flex-shrink: 0;",
      "}",
      "#myapp-widget-mic:hover { border-color: " + c.accent + "; }",
      "#myapp-widget-mic.listening {",
      "  background: " + c.button + "; color: " + onButton + "; border-color: " + c.button + ";",
      "  animation: myapp-mic-pulse 1.2s ease-in-out infinite;",
      "}",
      "#myapp-widget-footer {",
      "  padding: 6px 12px 10px; text-align: center; font-size: 11px;",
      "  color: " + c.text + "; opacity: 0.65; border-top: 1px solid " + c.border + ";",
      "  background: " + c.panelBg + ";",
      "}",
      "#myapp-widget-footer a { color: inherit; text-decoration: underline; }",
      "@keyframes myapp-mic-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.65; } }",
      "@keyframes myapp-hint-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }",
      "@keyframes myapp-hint-pulse {",
      "  0%, 100% { box-shadow: 0 4px 20px rgba(0,0,0,0.18); }",
      "  50% { box-shadow: 0 6px 28px rgba(0,0,0,0.28); }",
      "}",
      "@media (prefers-reduced-motion: reduce) {",
      "  #myapp-widget-launcher-hint, #myapp-widget-launcher-hint.visible { animation: none; transition: none; }",
      "  #myapp-widget-panel, #myapp-widget-panel.open { transition: none !important; }",
      "  #myapp-widget-button .myapp-launcher-icon, #myapp-widget-button .myapp-launcher-close { transition: none; }",
      "}",
      // Phones: the open chat fills the screen. 100dvh is the visible height
      // (100vh, the fallback, includes the space behind the browser bars);
      // fitPanelToViewport narrows it further to the area above the keyboard.
      "@media (max-width: 480px) {",
      "  #myapp-widget-panel {",
      "    top: 0; left: 0; right: 0; bottom: auto; width: 100%; max-width: none;",
      "    height: 100vh; height: 100dvh; max-height: none; border-radius: 0; border: 0;",
      "  }",
      "  #myapp-widget-header { padding-top: calc(16px + env(safe-area-inset-top, 0px)); touch-action: none; }",
      "  #myapp-widget-input-area { padding-bottom: calc(12px + env(safe-area-inset-bottom, 0px)); }",
      "  #myapp-widget-launcher { right: 16px; bottom: 16px; }",
      // Hidden while open, so it doesn't cover the input row and Send button.
      "  #myapp-widget-launcher.panel-open { visibility: hidden; pointer-events: none; }",
      "  #myapp-widget-launcher-hint { max-width: calc(100vw - 96px); white-space: normal; }",
      // The launcher's centre is 44px in from the bottom right of the screen.
      "  #myapp-widget-panel.anim-reveal {",
      "    -webkit-mask-image: radial-gradient(circle at calc(100% - 44px) calc(100% - 44px), #000 max(0px, calc(var(--myapp-reveal) - 48px)), transparent var(--myapp-reveal));",
      "    mask-image: radial-gradient(circle at calc(100% - 44px) calc(100% - 44px), #000 max(0px, calc(var(--myapp-reveal) - 48px)), transparent var(--myapp-reveal));",
      "  }",
      "  #myapp-widget-panel.anim-pop { transform-origin: calc(100% - 44px) calc(100% - 44px); }",
      "}",
    ].join("\n");
  }

  // The launcher holds the chat icon and a down-chevron; CSS morphs one into
  // the other while the panel is open.
  function applyLauncherIcon() {
    button.innerHTML = "";
    var icon = document.createElement("span");
    icon.className = "myapp-launcher-icon";
    if (iconConfig.type === "custom" && iconConfig.url) {
      var img = document.createElement("img");
      img.src = iconConfig.url;
      img.alt = "";
      icon.appendChild(img);
    } else {
      var preset = iconConfig.preset || "robot";
      icon.innerHTML = ICON_SVGS[preset] || ICON_SVGS.robot;
    }
    var close = document.createElement("span");
    close.className = "myapp-launcher-close";
    close.innerHTML =
      '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
    button.appendChild(icon);
    button.appendChild(close);
  }

  function applyLauncherHint() {
    var text = launcherHint && launcherHint.trim();
    if (!text) {
      launcherHintEl.textContent = "";
      launcherHintEl.classList.remove("visible", "has-text");
      return;
    }
    launcherHintEl.textContent = text;
    launcherHintEl.classList.add("has-text");
    updateLauncherHintVisibility();
  }

  // How long each animation takes to close (matches the CSS), so the hint
  // reappears only once the panel has gone.
  var CLOSE_MS = { reveal: 450, pop: 300, slide: 300, fade: 250, none: 0 };
  var hintTimer = null;
  var lastClosedAt = 0;

  function updateLauncherHintVisibility() {
    var text = launcherHint && launcherHint.trim();
    clearTimeout(hintTimer);
    if (!text || isOpen) {
      launcherHintEl.classList.remove("visible");
      return;
    }
    // If the panel has just closed, wait for its closing animation to finish.
    var delay = Math.max(0, (CLOSE_MS[openAnimation] || 0) - (Date.now() - lastClosedAt));
    hintTimer = setTimeout(function () {
      if (!isOpen) launcherHintEl.classList.add("visible");
    }, delay);
  }

  function renderSuggestions() {
    suggestions.innerHTML = "";
    if (hasInteracted || !suggestedFaqs || suggestedFaqs.length < 2) {
      suggestions.classList.add("hidden");
      return;
    }
    suggestions.classList.remove("hidden");
    suggestedFaqs.forEach(function (faq) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "myapp-faq-chip";
      chip.textContent = faq.question;
      chip.addEventListener("click", function () {
        handleFaqClick(faq);
      });
      suggestions.appendChild(chip);
    });
  }

  function hideSuggestions() {
    hasInteracted = true;
    suggestions.classList.add("hidden");
    suggestions.innerHTML = "";
  }

  // Sent like a typed question, flagged as a chip, so the server replies with
  // the stored answer and the turn is part of the chat's memory. The preview
  // has no server, so it shows the answer directly.
  function handleFaqClick(faq) {
    if (isLoading) return;
    if (isPreview) {
      hideSuggestions();
      stopListening();
      addUserMessage(faq.question);
      addBotMessage(faq.answer, null, detectLanguage(faq.question));
      return;
    }
    sendMessage(faq.question, { fromFaq: true });
  }

  function renderFooter() {
    footer.innerHTML = "";
    if (!branding || !branding.showPoweredBy) {
      footer.style.display = "none";
      return;
    }
    var label =
      (branding.poweredByText && branding.poweredByText.trim()) ||
      "Powered by SnapBot";
    var url = sanitizePublicLinkUrl(branding.poweredByUrl && branding.poweredByUrl.trim());
    if (url) {
      var link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = label;
      footer.appendChild(link);
    } else {
      footer.textContent = label;
    }
    footer.style.display = "block";
  }

  var OPEN_ANIMATIONS = ["reveal", "pop", "slide", "fade", "none"];
  var openAnimation = "reveal";

  function setAnimation(name) {
    var next = OPEN_ANIMATIONS.indexOf(name) >= 0 ? name : "reveal";
    if (next === openAnimation) return;
    panel.classList.remove("anim-" + openAnimation, "revealed");
    openAnimation = next;
    panel.classList.add("anim-" + next);
    if (isOpen && next === "reveal") {
      setRevealRadius();
      panel.classList.add("revealed");
    }
  }

  function applyConfig(config) {
    if (!config) return;
    if (config.animation) setAnimation(config.animation);
    if (config.title) {
      title = config.title;
      headerTitle.textContent = title;
    }
    if (config.theme) themeId = config.theme;
    if (themeId === "auto") {
      themeId = "light";
    }
    if (config.colors) {
      colors = config.colors;
    } else if (themeId !== "custom") {
      colors = resolveColors(themeId);
    }
    lightColors = colors;
    colorMode = config.colorMode === "auto" ? "auto" : "fixed";
    darkColors = config.darkColors || null;
    if (themeOverride || colorMode === "auto") {
      var useDark = themeOverride ? themeOverride === "dark" : hostLooksDark();
      if (useDark) colors = darkColors || THEMES.dark;
    }
    if (config.icon) {
      if (config.icon.type === "custom" && config.icon.url) {
        iconConfig = { type: "custom", url: config.icon.url };
      } else if (config.icon.type === "preset" && config.icon.preset) {
        iconConfig = { type: "preset", preset: config.icon.preset };
      }
    }
    if (config.welcomeMessage) welcomeMessage = config.welcomeMessage;
    if (config.launcherHint !== undefined) {
      launcherHint = config.launcherHint;
    }
    if (Array.isArray(config.suggestedFaqs)) {
      suggestedFaqs = config.suggestedFaqs.slice(0, 3);
    }
    if (config.branding) {
      branding = {
        showPoweredBy: Boolean(config.branding.showPoweredBy),
        poweredByText: config.branding.poweredByText || null,
        poweredByUrl: config.branding.poweredByUrl || null,
      };
    } else if (
      config.showPoweredBy !== undefined ||
      config.poweredByText !== undefined ||
      config.poweredByUrl !== undefined
    ) {
      branding = {
        showPoweredBy: Boolean(config.showPoweredBy),
        poweredByText: config.poweredByText || null,
        poweredByUrl: config.poweredByUrl || null,
      };
    }
    applyStyles();
    applyLauncherIcon();
    applyLauncherHint();
    renderSuggestions();
    renderFooter();
  }

  function initWidget() {
    watchHostTheme();
    applyStyles();
    applyLauncherIcon();
    applyLauncherHint();
    renderFooter();
    addBotMessage(welcomeMessage, null, detectLanguage(welcomeMessage));
    renderSuggestions();

    button.addEventListener("click", togglePanel);
    closeBtn.addEventListener("click", closePanel);
    panel.addEventListener("transitionend", function (e) {
      if (e.target === panel && e.propertyName === "--myapp-reveal" && isOpen) {
        panel.classList.add("revealed");
      }
    });
    // Clicking or tapping anywhere on the page outside the widget closes it.
    document.addEventListener("pointerdown", function (e) {
      if (isOpen && !container.contains(e.target)) closePanel();
    });
    sendBtn.addEventListener("click", function () {
      sendMessage();
    });
    if (voiceInputSupported) {
      micBtn.addEventListener("click", toggleVoiceInput);
    }
    // The keyboard opening or closing resizes the visible area.
    input.addEventListener("focus", scheduleFit);
    input.addEventListener("blur", scheduleFit);
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });
  }

  function loadConfig() {
    fetch(widgetApiUrl("/api/widget/config"), {
      method: "GET",
      headers: {
        "X-Org-Id": orgId,
        "X-Widget-Key": widgetKey,
      },
    })
      .then(function (res) {
        if (!res.ok) throw new Error("config failed");
        return res.json();
      })
      .then(function (config) {
        applyConfig(config);
        // Re-render the welcome with the configured text only if the visitor
        // has not started chatting; a slow config must not erase a conversation.
        if (!hasInteracted) {
          messages.innerHTML = "";
          addBotMessage(welcomeMessage, null, detectLanguage(welcomeMessage));
          renderSuggestions();
        }
      })
      .catch(function () {
        colors = {
          header: primaryColor,
          userBubble: primaryColor,
          button: primaryColor,
          accent: primaryColor,
          panelBg: "#ffffff",
          botBubble: "#ffffff",
          text: "#171717",
          border: "#e5e5e5",
          messagesBg: "#fafafa",
        };
        applyStyles();
      });
  }

  function setLauncherOpen(open) {
    button.classList.toggle("open", open);
    button.setAttribute("aria-label", open ? "Close chat" : "Open chat");
    button.setAttribute("aria-expanded", open ? "true" : "false");
  }

  // Phones (the 480px CSS breakpoint) get a full-screen chat; touch screens
  // don't get the keyboard pushed up the moment the chat opens.
  function matchesMedia(query) {
    return Boolean(window.matchMedia && window.matchMedia(query).matches);
  }

  function isPhoneWidth() {
    return matchesMedia("(max-width: 480px)");
  }

  // Keeps the full-screen panel inside the visible area: above the keyboard,
  // and below the browser bars, on both iOS and Android.
  function fitPanelToViewport() {
    var viewport = window.visualViewport;
    if (!viewport || !isOpen || !isPhoneWidth()) {
      panel.style.height = "";
      panel.style.top = "";
      panel.style.left = "";
      panel.style.width = "";
      return;
    }
    panel.style.height = viewport.height + "px";
    panel.style.top = viewport.offsetTop + "px";
    // Also follow a zoomed-in view, which is narrower and can sit off to the side.
    panel.style.width = viewport.width + "px";
    panel.style.left = viewport.offsetLeft + "px";
  }

  var fitFrame = 0;
  var fitTimer = null;

  // iOS can report the keyboard's final size a little late, so fit again on
  // the next frame and once the keyboard animation has finished.
  function scheduleFit() {
    fitPanelToViewport();
    if (window.requestAnimationFrame) {
      window.cancelAnimationFrame(fitFrame);
      fitFrame = window.requestAnimationFrame(fitPanelToViewport);
    }
    clearTimeout(fitTimer);
    fitTimer = setTimeout(fitPanelToViewport, 300);
  }

  var savedPageOverflow = null;

  // While the full-screen chat is open the page behind it can't scroll.
  function lockPageScroll() {
    if (savedPageOverflow) return;
    savedPageOverflow = {
      html: document.documentElement.style.overflow,
      body: document.body.style.overflow,
    };
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
  }

  function unlockPageScroll() {
    if (!savedPageOverflow) return;
    document.documentElement.style.overflow = savedPageOverflow.html;
    document.body.style.overflow = savedPageOverflow.body;
    savedPageOverflow = null;
  }

  var phoneCloseTimer = null;

  function setPhoneOpenState(open) {
    var viewport = window.visualViewport;
    clearTimeout(phoneCloseTimer);
    if (viewport) {
      viewport.removeEventListener("resize", scheduleFit);
      viewport.removeEventListener("scroll", scheduleFit);
    }
    if (open && isPhoneWidth()) {
      launcher.classList.add("panel-open");
      lockPageScroll();
      if (viewport) {
        viewport.addEventListener("resize", scheduleFit);
        viewport.addEventListener("scroll", scheduleFit);
      }
      fitPanelToViewport();
      return;
    }
    unlockPageScroll();
    if (open) {
      // Opened at desktop width: drop anything left from a phone-width open.
      launcher.classList.remove("panel-open");
      fitPanelToViewport();
      return;
    }
    // The launcher comes back, and the panel drops its fitted size, once the
    // closing animation has finished.
    phoneCloseTimer = setTimeout(function () {
      if (isOpen) return;
      launcher.classList.remove("panel-open");
      fitPanelToViewport();
    }, CLOSE_MS[openAnimation] || 0);
  }

  // Crossing the phone breakpoint with the chat open (a rotated tablet, a
  // resized window) swaps between the full-screen and floating panel.
  function onPhoneWidthChange() {
    if (isOpen) {
      setPhoneOpenState(true);
      if (openAnimation === "reveal") setRevealRadius();
      return;
    }
    launcher.classList.remove("panel-open");
    fitPanelToViewport();
  }

  if (window.matchMedia) {
    var phoneWidthQuery = window.matchMedia("(max-width: 480px)");
    if (phoneWidthQuery.addEventListener) {
      phoneWidthQuery.addEventListener("change", onPhoneWidthChange);
    } else if (phoneWidthQuery.addListener) {
      phoneWidthQuery.addListener(onPhoneWidthChange);
    }
  }

  // The reveal circle's final radius: far enough from the launcher's centre to
  // cover the whole panel plus the faded edge, so the reveal ends as the
  // panel is fully shown rather than overshooting a fixed size.
  function setRevealRadius() {
    var r = Math.hypot(panel.offsetWidth, panel.offsetHeight + 40) + 48;
    panel.style.setProperty("--myapp-reveal-max", Math.ceil(r) + "px");
  }

  function togglePanel() {
    isOpen = !isOpen;
    if (!isOpen) lastClosedAt = Date.now();
    if (isOpen && openAnimation === "reveal") setRevealRadius();
    else panel.classList.remove("revealed");
    panel.classList.toggle("open", isOpen);
    setLauncherOpen(isOpen);
    setPhoneOpenState(isOpen);
    updateLauncherHintVisibility();
    if (isOpen) {
      // On touch screens the visitor taps the box when ready, rather than
      // the keyboard covering half the chat as it opens.
      if (!matchesMedia("(pointer: coarse)")) input.focus();
      if (!isPreview) ensureVisitorSession();
    }
  }

  function closePanel() {
    isOpen = false;
    lastClosedAt = Date.now();
    panel.classList.remove("revealed");
    panel.classList.remove("open");
    setLauncherOpen(false);
    setPhoneOpenState(false);
    updateLauncherHintVisibility();
    stopListening();
  }

  function mintVisitorId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return "v-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
  }

  function readCookie(name) {
    try {
      var parts = ("; " + document.cookie).split("; " + name + "=");
      if (parts.length === 2) {
        return decodeURIComponent(parts.pop().split(";").shift() || "") || null;
      }
    } catch {
      /* ignore */
    }
    return null;
  }

  function writeCookie(name, value) {
    try {
      var maxAge = 60 * 60 * 24 * 365 * 2;
      document.cookie =
        name +
        "=" +
        encodeURIComponent(value) +
        "; path=/; max-age=" +
        maxAge +
        "; SameSite=Lax";
    } catch {
      /* ignore */
    }
  }

  function getOrCreateAnonymousCookie() {
    var fromCookie = readCookie(VISITOR_COOKIE_KEY);
    if (fromCookie) return fromCookie;

    try {
      var fromStorage = window.localStorage.getItem(VISITOR_COOKIE_KEY);
      if (fromStorage) {
        writeCookie(VISITOR_COOKIE_KEY, fromStorage);
        return fromStorage;
      }
    } catch {
      /* ignore */
    }

    var minted = mintVisitorId();
    writeCookie(VISITOR_COOKIE_KEY, minted);
    try {
      window.localStorage.setItem(VISITOR_COOKIE_KEY, minted);
    } catch {
      /* ignore */
    }
    return minted;
  }

  function sanitizeTelemetryUrl(value) {
    if (!value) return null;
    try {
      var url = new URL(value, window.location.origin);
      if (url.protocol !== "http:" && url.protocol !== "https:") return null;
      url.username = "";
      url.password = "";
      url.search = "";
      url.hash = "";
      return url.toString();
    } catch {
      return null;
    }
  }

  function sanitizePublicLinkUrl(value) {
    if (!value) return null;
    try {
      var url = new URL(String(value));
      if (url.protocol !== "http:" && url.protocol !== "https:") return null;
      if (url.username || url.password) return null;
      url.hash = "";
      return url.toString();
    } catch {
      return null;
    }
  }

  function getSafeUtmValue(name) {
    try {
      var value = new URL(window.location.href).searchParams.get(name);
      return value ? value.slice(0, 500) : null;
    } catch {
      return null;
    }
  }

  function getLandingPage() {
    try {
      var stored = window.sessionStorage.getItem(LANDING_STORAGE_KEY);
      if (stored) return sanitizeTelemetryUrl(stored);
      var current = sanitizeTelemetryUrl(window.location.href);
      if (!current) return null;
      window.sessionStorage.setItem(LANDING_STORAGE_KEY, current);
      return current;
    } catch {
      return sanitizeTelemetryUrl(window.location.href);
    }
  }

  function collectSessionMetadata() {
    var timezone = null;
    try {
      timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || null;
    } catch {
      /* ignore */
    }

    return {
      anonymousCookie: getOrCreateAnonymousCookie(),
      sessionId: visitorSessionId || null,
      referrer: sanitizeTelemetryUrl(document.referrer),
      landingPage: getLandingPage(),
      currentPage: sanitizeTelemetryUrl(window.location.href),
      utmSource: getSafeUtmValue("utm_source"),
      utmMedium: getSafeUtmValue("utm_medium"),
      utmCampaign: getSafeUtmValue("utm_campaign"),
      utmTerm: getSafeUtmValue("utm_term"),
      utmContent: getSafeUtmValue("utm_content"),
      language: navigator.language || null,
      timezone: timezone,
      userAgent: navigator.userAgent || null,
    };
  }

  function ensureVisitorSession() {
    if (visitorSessionPromise) return visitorSessionPromise;

    var payload = collectSessionMetadata();

    visitorSessionPromise = fetch(widgetApiUrl("/api/widget/session"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Org-Id": orgId,
        "X-Widget-Key": widgetKey,
      },
      body: JSON.stringify(payload),
    })
      .then(function (res) {
        if (!res.ok) return null;
        return res.json().catch(function () {
          return null;
        });
      })
      .then(function (data) {
        if (data && data.sessionId) {
          visitorSessionId = data.sessionId;
        }
        if (data && data.visitorId) {
          visitorId = data.visitorId;
        }
        if (data && data.sessionToken) {
          widgetSessionToken = data.sessionToken;
        }
      })
      .catch(function () {
        /* swallow — never break widget */
      })
      .finally(function () {
        visitorSessionPromise = null;
      });
    return visitorSessionPromise;
  }

  // A message sent while the session request started on open is still in
  // flight would otherwise go out without a session token and run stateless
  // (no memory, no lead capture). Wait briefly for it, but never block chat.
  function waitForPendingVisitorSession() {
    if (!visitorSessionPromise) return Promise.resolve();
    return Promise.race([
      visitorSessionPromise,
      new Promise(function (resolve) {
        setTimeout(resolve, 4000);
      }),
    ]);
  }

  var visitorVisitSent = false;

  function ensureVisitorVisit() {
    if (visitorVisitSent) return;
    visitorVisitSent = true;

    var payload = collectSessionMetadata();

    fetch(widgetApiUrl("/api/widget/visit"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Org-Id": orgId,
        "X-Widget-Key": widgetKey,
      },
      body: JSON.stringify({
        anonymousCookie: payload.anonymousCookie,
        referrer: payload.referrer,
        landingPage: payload.landingPage,
        currentPage: payload.currentPage,
        language: payload.language,
        timezone: payload.timezone,
        userAgent: payload.userAgent,
      }),
    })
      .then(function (res) {
        if (!res.ok) return null;
        return res.json().catch(function () {
          return null;
        });
      })
      .then(function (data) {
        if (data && data.visitorId) {
          visitorId = data.visitorId;
        }
      })
      .catch(function () {
        /* swallow — never break widget */
      });
  }

  function stopListening() {
    if (speechRecognition) {
      try {
        speechRecognition.stop();
      } catch {
        /* ignore */
      }
      speechRecognition = null;
    }
    isListening = false;
    micBtn.classList.remove("listening");
    micBtn.setAttribute("aria-label", "Voice input");
  }

  function showVoiceHint(message) {
    var hint = document.createElement("div");
    hint.className = "myapp-msg-loading";
    hint.textContent = message;
    messages.appendChild(hint);
    scrollToBottom();
    setTimeout(function () {
      if (hint.parentNode) hint.parentNode.removeChild(hint);
    }, 3000);
  }

  function toggleVoiceInput() {
    if (!voiceInputSupported || isLoading) return;

    if (isListening) {
      stopListening();
      return;
    }

    stopListening();
    speechRecognition = new SpeechRecognitionCtor();
    speechRecognition.continuous = false;
    speechRecognition.interimResults = false;
    speechRecognition.maxAlternatives = 1;

    var lang = detectLanguage(input.value.trim() || "");
    speechRecognition.lang = toRecognitionLocale(lang);

    speechRecognition.onstart = function () {
      isListening = true;
      micBtn.classList.add("listening");
      micBtn.setAttribute("aria-label", "Listening…");
    };

    speechRecognition.onresult = function (event) {
      var transcript = "";
      if (event.results && event.results.length > 0) {
        transcript = event.results[0][0].transcript.trim();
      }
      stopListening();
      if (transcript) {
        input.value = transcript;
        input.focus();
      }
    };

    speechRecognition.onerror = function (event) {
      stopListening();
      if (event.error === "no-speech") {
        showVoiceHint("No speech detected. Please try again.");
      } else if (event.error !== "aborted") {
        showVoiceHint("Voice input failed. Please type your question.");
      }
    };

    speechRecognition.onend = function () {
      if (isListening) stopListening();
    };

    try {
      speechRecognition.start();
    } catch {
      stopListening();
      showVoiceHint("Voice input is not available.");
    }
  }

  /**
   * Display-only cleanup: strip markdown markers and decorative junk
   * so the visitor sees a clean plain-text reply (no raw ** / * / ` / #).
   */
  function normalizeBotAnswerForDisplay(raw) {
    if (raw == null || raw === "") return "";
    var text = String(raw);
    text = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    text = text.replace(/[\u200B-\u200D\uFEFF]/g, "");

    text = text.replace(/```[\w+-]*\n?/g, "").replace(/~~~[\w+-]*\n?/g, "");
    text = text.replace(/```/g, "").replace(/~~~/g, "");
    text = text.replace(/`([^`]+)`/g, "$1");

    text = text.replace(/^#{1,6}\s+/gm, "");

    var prev;
    var guard = 0;
    do {
      prev = text;
      text = text.replace(/\*\*([^*]+)\*\*/g, "$1");
      text = text.replace(/__([^_]+)__/g, "$1");
      text = text.replace(/~~([^~]+)~~/g, "$1");
      text = text.replace(/\*([^*\n]+)\*/g, "$1");
      text = text.replace(/_([^_\n]+)_/g, "$1");
      guard += 1;
    } while (text !== prev && guard < 8);

    text = text.replace(/^(\s*)[*+-]\s+/gm, "$1• ");
    text = text.replace(/^(\s*)\d+\.\s+/gm, "$1• ");

    // Markdown links are kept here and rendered as anchors by renderReplyText.
    text = text.replace(/<(https?:\/\/[^>\s]+)>/gi, "$1");

    text = text.replace(/(^|[\s(])\*{1,2}(?=[\s)]|$)/g, "$1");
    text = text.replace(/(^|[\s(])_{1,2}(?=[\s)]|$)/g, "$1");
    text = text.replace(/\*{1,2}/g, "");

    text = text.replace(/[ \t]+\n/g, "\n");
    text = text.replace(/\n{3,}/g, "\n\n");
    text = text.replace(/[ \t]{2,}/g, " ");

    return text.trim();
  }

  // Mirrors splitReplyLinks in lib/chat/reply-links.ts.
  var REPLY_LINK_RE =
    /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)(?:\s+"[^"\n]*")?\)|(https?:\/\/[^\s<>()]*[^\s<>().,;:!?'"])/g;

  function renderReplyText(el, text) {
    el.textContent = "";
    var last = 0;
    var match;
    REPLY_LINK_RE.lastIndex = 0;
    while ((match = REPLY_LINK_RE.exec(text)) !== null) {
      var href = sanitizePublicLinkUrl(match[2] || match[3]);
      if (!href) continue;
      if (match.index > last) el.appendChild(document.createTextNode(text.slice(last, match.index)));
      var link = document.createElement("a");
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "myapp-reply-link";
      link.textContent = match[1] || match[3];
      el.appendChild(link);
      last = match.index + match[0].length;
    }
    if (last < text.length) el.appendChild(document.createTextNode(text.slice(last)));
  }

  function addUserMessage(text) {
    var el = document.createElement("div");
    el.className = "myapp-msg myapp-msg-user";
    el.textContent = text;
    messages.appendChild(el);
    scrollToBottom();
  }

  function addBotMessage(text, citations, language, meta) {
    meta = meta || {};
    var kind = meta.kind || "answer";
    var contact = meta.contact || null;
    var displayText = normalizeBotAnswerForDisplay(text);
    // The server decides whether to list contacts; responses without the
    // flag fall back to checking the reply's wording.
    var showContactBlock =
      typeof meta.showContactBlock === "boolean"
        ? meta.showContactBlock
        : !answerAlreadyCapturesLead(displayText);
    var msgLanguage = language || detectLanguage(displayText || text || "");

    var el = document.createElement("div");
    el.className = "myapp-msg myapp-msg-bot";
    if (kind === "service_unavailable") {
      el.className += " myapp-msg-unavailable";
    }

    var inner = document.createElement("div");
    inner.className = "myapp-msg-bot-inner";

    var textEl = document.createElement("div");
    textEl.className = "myapp-msg-bot-text";
    renderReplyText(textEl, displayText);
    inner.appendChild(textEl);

    // Prefer bot lead-capture copy; only show site contact links when available
    if (kind === "no_answer" && hasContactInfo(contact) && showContactBlock) {
      var contactBlock = document.createElement("div");
      contactBlock.className = "myapp-contact-block";

      var heading = document.createElement("p");
      heading.className = "myapp-contact-heading";
      heading.textContent = getContactHeading(msgLanguage);
      contactBlock.appendChild(heading);

      var links = document.createElement("div");
      links.className = "myapp-contact-links";

      (contact.emails || []).forEach(function (email) {
        var link = document.createElement("a");
        link.className = "myapp-contact-link";
        link.href = "mailto:" + email;
        var emailLabel = contactLabel(contact, email);
        link.textContent = emailLabel ? emailLabel + ": " + email : email;
        links.appendChild(link);
      });

      (contact.tollFree || []).forEach(function (number) {
        var link = document.createElement("a");
        link.className = "myapp-contact-link";
        link.href = "tel:" + number.replace(/\s+/g, "");
        link.textContent = "Toll-free: " + number;
        links.appendChild(link);
      });

      (contact.phones || []).forEach(function (phone) {
        var link = document.createElement("a");
        link.className = "myapp-contact-link";
        link.href = "tel:" + phone.replace(/\s+/g, "");
        var phoneLabel = contactLabel(contact, phone);
        link.textContent = phoneLabel ? phoneLabel + ": " + phone : phone;
        links.appendChild(link);
      });

      (contact.whatsapp || []).forEach(function (number) {
        var link = document.createElement("a");
        link.className = "myapp-contact-link";
        link.href = whatsappHref(number);
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        var waLabel = contactLabel(contact, number);
        link.textContent = (waLabel ? waLabel + " (WhatsApp): " : "WhatsApp: ") + number;
        links.appendChild(link);
      });

      contactBlock.appendChild(links);
      inner.appendChild(contactBlock);
    }

    if (citations && citations.length > 0) {
      var cites = document.createElement("div");
      cites.className = "myapp-citations";
      cites.innerHTML = "<p>Sources</p>";
      var seenPageUrls = {};
      citations.forEach(function (c) {
        if (!c || !c.pageUrl) return;
        var safeUrl = sanitizePublicLinkUrl(c.pageUrl);
        if (!safeUrl) return;
        var urlKey = safeUrl.trim().toLowerCase().replace(/\/+$/, "");
        if (seenPageUrls[urlKey]) return;
        seenPageUrls[urlKey] = true;
        var link = document.createElement("a");
        link.href = safeUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = c.pageTitle || c.pageUrl;
        cites.appendChild(link);
      });
      if (cites.querySelectorAll("a").length > 0) {
        inner.appendChild(cites);
      }
    }

    el.appendChild(inner);
    messages.appendChild(el);
    scrollToBottom();
    return el;
  }

  function addLoading() {
    var el = document.createElement("div");
    el.className = "myapp-msg-loading";
    el.id = "myapp-widget-loading";
    el.setAttribute("aria-label", "Assistant is typing");
    var typing = document.createElement("div");
    typing.className = "myapp-typing";
    typing.setAttribute("aria-hidden", "true");
    for (var i = 0; i < 3; i++) {
      typing.appendChild(document.createElement("span"));
    }
    el.appendChild(typing);
    messages.appendChild(el);
    scrollToBottom();
    return el;
  }

  function removeLoading() {
    var el = document.getElementById("myapp-widget-loading");
    if (el) el.remove();
  }

  function scrollToBottom() {
    messages.scrollTop = messages.scrollHeight;
  }

  // True while the message being sent came from a suggested-FAQ chip.
  var sendingFaqChip = false;

  function chatRequestBody(question) {
    return {
      question: question,
      browserLocale: browserLocale,
      sessionId: visitorSessionId || undefined,
      visitorId: visitorId || undefined,
      fromFaq: sendingFaqChip || undefined,
    };
  }

  function chatRequestHeaders(streaming) {
    var headers = {
      "Content-Type": "application/json",
      Accept: streaming ? "text/event-stream" : "application/json",
      "X-Org-Id": orgId,
      "X-Widget-Key": widgetKey,
    };
    if (widgetSessionToken) headers["X-Widget-Session"] = widgetSessionToken;
    return headers;
  }

  async function sendJsonFallback(question) {
    var res = await fetch(widgetApiUrl("/api/widget/chat"), {
      method: "POST",
      headers: chatRequestHeaders(false),
      body: JSON.stringify(chatRequestBody(question)),
    });
    var data = await res.json();
    if (!res.ok) {
      var requestError = new Error(data.error || "Chat request failed");
      requestError.isLimit = data.error === "limit_exceeded";
      throw requestError;
    }
    return data;
  }

  async function sendStreamingMessage(question) {
    var requestStartedAt = performance.now();
    var res = await fetch(widgetApiUrl("/api/widget/chat/stream"), {
      method: "POST",
      headers: chatRequestHeaders(true),
      body: JSON.stringify(chatRequestBody(question)),
    });

    if (!res.ok || !res.body) {
      var errorData = {};
      try {
        errorData = await res.json();
      } catch {
        /* Ignore non-JSON error responses. */
      }
      var responseError = new Error(errorData.error || "Chat stream failed");
      responseError.isLimit = errorData.error === "limit_exceeded";
      throw responseError;
    }

    var reader = res.body.getReader();
    var decoder = new TextDecoder();
    var buffer = "";
    var fullText = "";
    var provisionalBubble = null;
    var donePayload = null;
    var firstTokenMs = null;
    var requestId = res.headers.get("X-Request-Id");

    function applyEvent(rawEvent) {
      var eventMatch = rawEvent.match(/^event:\s*(.+)$/m);
      var dataMatch = rawEvent.match(/^data:\s*(.+)$/m);
      if (!eventMatch || !dataMatch) return;
      var eventName = eventMatch[1].trim();
      var payload = JSON.parse(dataMatch[1]);

      if (eventName === "delta" && typeof payload.text === "string") {
        if (firstTokenMs === null) firstTokenMs = Math.round(performance.now() - requestStartedAt);
        fullText += payload.text;
        if (!provisionalBubble) {
          removeLoading();
          provisionalBubble = addBotMessage(fullText, null, detectLanguage(question), { kind: "answer" });
        } else {
          var textEl = provisionalBubble.querySelector(".myapp-msg-bot-text");
          if (textEl) renderReplyText(textEl, normalizeBotAnswerForDisplay(fullText));
          scrollToBottom();
        }
      } else if (eventName === "done") {
        donePayload = payload;
      } else if (eventName === "error") {
        throw new Error(payload.message || "Chat stream failed");
      }
    }

    try {
      while (true) {
        var part = await reader.read();
        if (part.done) break;
        buffer += decoder.decode(part.value, { stream: true });
        var separator = buffer.indexOf("\n\n");
        while (separator !== -1) {
          var rawEvent = buffer.slice(0, separator);
          buffer = buffer.slice(separator + 2);
          applyEvent(rawEvent);
          separator = buffer.indexOf("\n\n");
        }
      }
    } catch (streamError) {
      if (provisionalBubble) provisionalBubble.remove();
      throw streamError;
    }

    if (!donePayload) throw new Error("Chat stream ended unexpectedly");
    if (provisionalBubble) provisionalBubble.remove();
    removeLoading();
    addBotMessage(
      fullText,
      donePayload.citations,
      donePayload.language || detectLanguage(question),
      {
        kind: donePayload.kind || "answer",
        contact: donePayload.contact || null,
        showContactBlock: donePayload.showContactBlock,
      }
    );
    if (window.SNAPBOT_DEBUG_TIMING === true) {
      console.info("[SnapBot timing]", {
        requestId: requestId,
        firstTokenMs: firstTokenMs,
        totalMs: Math.round(performance.now() - requestStartedAt),
        kind: donePayload.kind,
      });
    }
  }

  async function sendMessage(textOverride, options) {
    var question =
      typeof textOverride === "string" ? textOverride.trim() : input.value.trim();
    if (!question || isLoading) return;
    sendingFaqChip = Boolean(options && options.fromFaq);

    stopListening();
    hideSuggestions();
    input.value = "";
    addUserMessage(question);
    if (isPreview) {
      addBotMessage(PREVIEW_REPLY, null, "en");
      return;
    }
    isLoading = true;
    sendBtn.disabled = true;
    if (voiceInputSupported) micBtn.disabled = true;
    addLoading();

    try {
      await waitForPendingVisitorSession();
      if (window.ReadableStream && window.TextDecoder) {
        await sendStreamingMessage(question);
      } else {
        var result = await sendJsonFallback(question);
        removeLoading();
        addBotMessage(
          result.answer,
          result.citations,
          result.language || detectLanguage(question),
          {
            kind: result.kind || "answer",
            contact: result.contact || null,
            showContactBlock: result.showContactBlock,
          }
        );
      }
    } catch (error) {
      removeLoading();
      var msgLanguage = detectLanguage(question);
      var errMsg = error && error.isLimit
        ? "This chatbot has reached its usage limit. Please contact the site owner to upgrade their plan."
        : getServiceUnavailableMessage(msgLanguage);
      addBotMessage(errMsg, null, msgLanguage, { kind: "service_unavailable" });
    } finally {
      sendingFaqChip = false;
      isLoading = false;
      sendBtn.disabled = false;
      if (voiceInputSupported) micBtn.disabled = false;
      // Not on touch screens, where it would raise the keyboard over the reply.
      if (!matchesMedia("(pointer: coarse)")) input.focus();
    }
  }

  // Preview messages are accepted only from the parent page on the same origin.
  function startPreview() {
    window.addEventListener("message", function (event) {
      if (event.source !== window.parent || event.origin !== window.origin) return;
      var data = event.data || {};
      if (data.type === "snapbot-preview:config") {
        applyConfig(data.config);
        if (!hasInteracted) {
          messages.innerHTML = "";
          addBotMessage(welcomeMessage, null, detectLanguage(welcomeMessage));
          renderSuggestions();
        }
      } else if (data.type === "snapbot-preview:theme") {
        window.SnapBot.setTheme(data.theme);
      } else if (data.type === "snapbot-preview:toggle") {
        togglePanel();
      } else if (data.type === "snapbot-preview:replay") {
        // Show a newly chosen animation: close (if open), then open again.
        if (!isOpen) {
          togglePanel();
        } else {
          closePanel();
          setTimeout(function () {
            if (!isOpen) togglePanel();
          }, 700);
        }
      }
    });
    if (window.parent !== window) {
      window.parent.postMessage({ type: "snapbot-preview:ready" }, window.origin);
    }
  }

  initWidget();
  if (isPreview) {
    startPreview();
  } else {
    loadConfig();
    ensureVisitorVisit();
  }
})();
