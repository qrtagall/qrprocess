// Per-QR language tab. The page list comes from registry Languages (fetch).
// The catalog of names lives in config/languages.json. Chrome strings live in lang/*.json.

const QR_LANG_STORAGE_KEY = "qrtagall_lang";
const QR_LANG_FALLBACK_CATALOG = [
    { code: "en", native: "English", label: "English" },
    { code: "hi", native: "हिन्दी", label: "Hindi" },
    { code: "kn", native: "ಕನ್ನಡ", label: "Kannada" },
];

let qrLangCatalog = QR_LANG_FALLBACK_CATALOG.slice();
let qrLangCopy = { en: { tagline: "Tag it. Own it. Share it.", editDescription: "Edit Description", language: "Language" } };
let qrLangCurrent = "en";
let qrLangPageCodes = ["en"];

function parseQrLanguageCodes(raw) {
    const parts = String(raw || "")
        .toLowerCase()
        .split(/[|,;\s]+/)
        .map((part) => part.trim())
        .filter((part) => /^[a-z]{2,3}$/.test(part));
    const out = [];
    parts.forEach((code) => {
        if (!out.includes(code)) out.push(code);
    });
    return out;
}

function qrLangMeta(code) {
    return (
        qrLangCatalog.find((item) => item.code === code) || {
            code,
            native: code,
            label: code,
        }
    );
}

function readSavedQrLanguage() {
    try {
        return String(localStorage.getItem(QR_LANG_STORAGE_KEY) || "").trim().toLowerCase();
    } catch (e) {
        return "";
    }
}

function saveQrLanguage(code) {
    try {
        localStorage.setItem(QR_LANG_STORAGE_KEY, code);
    } catch (e) {
        /* ignore */
    }
}

function ensureQrLangTab() {
    let tab = document.getElementById("qrLangTab");
    if (tab) return tab;
    tab = document.createElement("div");
    tab.id = "qrLangTab";
    tab.className = "qr-lang-tab";
    tab.hidden = true;
    tab.innerHTML =
        '<button type="button" class="qr-lang-btn" id="qrLangBtn" aria-haspopup="listbox" aria-expanded="false">' +
        '<span class="qr-lang-globe" aria-hidden="true">' +
        '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8">' +
        '<circle cx="12" cy="12" r="9"></circle>' +
        '<path d="M3 12h18"></path>' +
        '<path d="M12 3c2.6 2.8 3.9 5.8 3.9 9s-1.3 6.2-3.9 9c-2.6-2.8-3.9-5.8-3.9-9S9.4 5.8 12 3z"></path>' +
        "</svg></span>" +
        '<span class="qr-lang-current" id="qrLangCurrent">English</span>' +
        "</button>" +
        '<div class="qr-lang-menu" id="qrLangMenu" role="listbox"></div>';
    document.body.appendChild(tab);

    const btn = tab.querySelector("#qrLangBtn");
    btn.addEventListener("click", (event) => {
        event.stopPropagation();
        const open = tab.classList.toggle("open");
        btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    tab.querySelector("#qrLangMenu").addEventListener("click", (event) => {
        const choice = event.target.closest("button[data-lang]");
        if (!choice) return;
        setQrPageLanguage(choice.getAttribute("data-lang"));
        tab.classList.remove("open");
        btn.setAttribute("aria-expanded", "false");
    });
    document.addEventListener("click", (event) => {
        if (!tab.contains(event.target)) {
            tab.classList.remove("open");
            btn.setAttribute("aria-expanded", "false");
        }
    });
    return tab;
}

function syncQrLangTabPosition() {
    const tab = document.getElementById("qrLangTab");
    if (!tab || tab.hidden) return;
    const ribbon = document.getElementById("taglineWrapper");
    const bottom = ribbon ? Math.ceil(ribbon.getBoundingClientRect().bottom) : 48;
    tab.style.top = `${bottom + 8}px`;
}

function renderQrLangMenu() {
    const menu = document.getElementById("qrLangMenu");
    const current = document.getElementById("qrLangCurrent");
    const btn = document.getElementById("qrLangBtn");
    if (!menu || !current) return;
    const meta = qrLangMeta(qrLangCurrent);
    current.textContent = meta.native;
    if (btn) btn.setAttribute("aria-label", meta.label);
    menu.innerHTML = qrLangPageCodes
        .map((code) => {
            const item = qrLangMeta(code);
            const selected = code === qrLangCurrent ? "true" : "false";
            return (
                `<button type="button" role="option" data-lang="${code}" aria-selected="${selected}">` +
                `<span>${item.native}</span><span>${item.label}</span></button>`
            );
        })
        .join("");
}

function qrLangText(key, fallback) {
    const pack = qrLangCopy[qrLangCurrent] || qrLangCopy.en || {};
    const english = (qrLangCopy.en && qrLangCopy.en[key]) || fallback || "";
    return pack[key] || english;
}

const qrLangOriginalText = new WeakMap();
const qrLangTranslateCache = {};
let qrLangTranslating = false;
let qrLangTranslateQueued = false;

function setQrLangBusy(busy) {
    const tab = document.getElementById("qrLangTab");
    const btn = document.getElementById("qrLangBtn");
    if (tab) tab.classList.toggle("is-busy", !!busy);
    if (btn) btn.setAttribute("aria-busy", busy ? "true" : "false");
}

function qrLangShouldSkipNode(node) {
    const parent = node && node.parentElement;
    if (!parent) return true;
    if (parent.closest("#qrLangTab, .qrt-serial-pill, script, style, textarea, input, select, noscript")) return true;
    const text = String(node.nodeValue || "").replace(/\s+/g, " ").trim();
    if (!text) return true;
    if (!/[A-Za-z\u00C0-\u024F\u0900-\u0D7F]/.test(text)) return true;
    if (/^https?:\/\//i.test(text)) return true;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return true;
    if (/^[A-Z][A-Z0-9]{1,11}_\d{8,}/.test(text)) return true;
    return false;
}

function qrLangCacheKey(lang, text) {
    return lang + "\n" + text;
}

async function translateQrText(text, lang) {
    const source = String(text || "");
    if (!source.trim() || !lang || lang === "en") return source;
    const key = qrLangCacheKey(lang, source);
    if (qrLangTranslateCache[key]) return qrLangTranslateCache[key];
    try {
        const stored = sessionStorage.getItem("qrt_tr_" + key);
        if (stored) {
            qrLangTranslateCache[key] = stored;
            return stored;
        }
    } catch (e) {
        /* ignore */
    }
    const url =
        "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=" +
        encodeURIComponent(lang) +
        "&dt=t&q=" +
        encodeURIComponent(source);
    const res = await fetch(url);
    if (!res.ok) return source;
    const data = await res.json();
    const translated = Array.isArray(data && data[0])
        ? data[0].map((part) => (part && part[0]) || "").join("")
        : "";
    const out = translated.trim() ? translated : source;
    qrLangTranslateCache[key] = out;
    try {
        sessionStorage.setItem("qrt_tr_" + key, out);
    } catch (e) {
        /* ignore */
    }
    return out;
}

function collectQrLangTextNodes(root) {
    const nodes = [];
    if (!root) return nodes;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
        if (!qrLangShouldSkipNode(node)) nodes.push(node);
        node = walker.nextNode();
    }
    return nodes;
}

function restoreQrLangOriginals(root) {
    collectQrLangTextNodes(root).forEach((node) => {
        if (qrLangOriginalText.has(node)) node.nodeValue = qrLangOriginalText.get(node);
    });
}

async function translateQrPageContent() {
    const roots = [
        document.getElementById("assetTitle"),
        document.getElementById("assetLinks"),
        document.getElementById("mainContent"),
    ].filter(Boolean);
    if (!roots.length) {
        if (!qrLangTranslateQueued) setQrLangBusy(false);
        return;
    }
    if (qrLangCurrent === "en" || !qrLangCurrent) {
        roots.forEach((root) => restoreQrLangOriginals(root));
        setQrLangBusy(false);
        return;
    }
    if (qrLangTranslating) {
        qrLangTranslateQueued = true;
        setQrLangBusy(true);
        return;
    }
    qrLangTranslating = true;
    setQrLangBusy(true);
    const lang = qrLangCurrent;
    try {
        const nodes = [];
        roots.forEach((root) => {
            collectQrLangTextNodes(root).forEach((node) => nodes.push(node));
        });
        const unique = [];
        nodes.forEach((node) => {
            if (!qrLangOriginalText.has(node)) qrLangOriginalText.set(node, node.nodeValue);
            const original = qrLangOriginalText.get(node);
            const trimmed = String(original || "").trim();
            if (trimmed && !unique.includes(trimmed)) unique.push(trimmed);
        });
        const translated = {};
        for (let i = 0; i < unique.length; i += 4) {
            if (qrLangCurrent !== lang) return;
            const slice = unique.slice(i, i + 4);
            const results = await Promise.all(slice.map((text) => translateQrText(text, lang)));
            slice.forEach((text, idx) => {
                translated[text] = results[idx];
            });
        }
        if (qrLangCurrent !== lang) return;
        nodes.forEach((node) => {
            const original = qrLangOriginalText.get(node) || node.nodeValue;
            const trimmed = String(original || "").trim();
            const next = translated[trimmed];
            if (!next) return;
            node.nodeValue = String(original).replace(trimmed, next);
        });
    } catch (e) {
        console.warn("translateQrPageContent:", e);
    } finally {
        qrLangTranslating = false;
        if (qrLangTranslateQueued) {
            qrLangTranslateQueued = false;
            translateQrPageContent();
        } else if (qrLangCurrent === lang || qrLangCurrent === "en" || !qrLangCurrent) {
            setQrLangBusy(false);
        }
    }
}

function bindQrLangContentObserver() {
    if (window.__qrLangContentObserver) return;
    const host = document.getElementById("mainContent") || document.body;
    window.__qrLangContentObserver = new MutationObserver(() => {
        if (!qrLangCurrent || qrLangCurrent === "en") return;
        clearTimeout(window.__qrLangTranslateTimer);
        window.__qrLangTranslateTimer = setTimeout(() => translateQrPageContent(), 250);
    });
    window.__qrLangContentObserver.observe(host, { childList: true, subtree: true });
}

async function applyQrPageChrome() {
    document.documentElement.lang = qrLangCurrent || "en";
    if (qrLangCurrent && qrLangCurrent !== "en") setQrLangBusy(true);
    else setQrLangBusy(false);
    const tagline = document.getElementById("taglineText");
    if (tagline) {
        const local = qrLangText("tagline", "Tag it. Own it. Share it.");
        const english = (qrLangCopy.en && qrLangCopy.en.tagline) || "Tag it. Own it. Share it.";
        const shown =
            qrLangCurrent !== "en" && local === english
                ? await translateQrText(english, qrLangCurrent)
                : local;
        tagline.textContent = "  " + shown;
    }
    document.querySelectorAll(".qrt-artifact-btn-label").forEach((label) => {
        if (label.textContent.trim() === "Edit Description" || label.dataset.i18nKey === "editDescription") {
            label.dataset.i18nKey = "editDescription";
            label.textContent = qrLangText("editDescription", "Edit Description");
        }
    });
    const tab = document.getElementById("qrLangTab");
    if (tab) tab.setAttribute("aria-label", qrLangText("language", "Language"));
    renderQrLangMenu();
    bindQrLangContentObserver();
    translateQrPageContent();
}

function setQrPageLanguage(code) {
    const next = qrLangPageCodes.includes(code) ? code : qrLangPageCodes[0] || "en";
    qrLangCurrent = next;
    saveQrLanguage(next);
    applyQrPageChrome();
}

function applyQrPageLanguages(raw) {
    const codes = parseQrLanguageCodes(raw != null ? raw : window.qrPageLanguages);
    qrLangPageCodes = codes.length ? codes : ["en"];
    const saved = readSavedQrLanguage();
    qrLangCurrent = qrLangPageCodes.includes(saved) ? saved : qrLangPageCodes[0];
    const tab = ensureQrLangTab();
    const show = qrLangPageCodes.length > 1;
    tab.hidden = !show;
    tab.classList.toggle("is-visible", show);
    applyQrPageChrome();
    syncQrLangTabPosition();
}

async function loadQrLangAssets() {
    try {
        const catalogRes = await fetch(new URL("config/languages.json", window.location.href));
        if (catalogRes.ok) {
            const catalog = await catalogRes.json();
            if (Array.isArray(catalog.languages) && catalog.languages.length) {
                qrLangCatalog = catalog.languages;
            }
        }
    } catch (e) {
        /* keep fallback catalog */
    }
    const codes = ["en", "hi", "kn"];
    await Promise.all(
        codes.map(async (code) => {
            try {
                const res = await fetch(new URL(`lang/${code}.json`, window.location.href));
                if (!res.ok) return;
                qrLangCopy[code] = await res.json();
            } catch (e) {
                /* keep English fallback */
            }
        })
    );
}

window.applyQrPageLanguages = applyQrPageLanguages;
window.applyQrPageChrome = applyQrPageChrome;

document.addEventListener("DOMContentLoaded", () => {
    ensureQrLangTab();
    loadQrLangAssets().then(() => applyQrPageLanguages(window.qrPageLanguages || ""));
    window.addEventListener("resize", syncQrLangTabPosition);
});
