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
        '<span class="qr-lang-globe" aria-hidden="true">🌐</span>' +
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

function applyQrPageChrome() {
    document.documentElement.lang = qrLangCurrent || "en";
    const tagline = document.getElementById("taglineText");
    if (tagline) tagline.textContent = "  " + qrLangText("tagline", "Tag it. Own it. Share it.");
    document.querySelectorAll(".qrt-artifact-btn-label").forEach((label) => {
        if (label.textContent.trim() === "Edit Description" || label.dataset.i18nKey === "editDescription") {
            label.dataset.i18nKey = "editDescription";
            label.textContent = qrLangText("editDescription", "Edit Description");
        }
    });
    const tab = document.getElementById("qrLangTab");
    if (tab) tab.setAttribute("aria-label", qrLangText("language", "Language"));
    renderQrLangMenu();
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
