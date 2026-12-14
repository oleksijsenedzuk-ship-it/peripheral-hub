import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { LANGUAGES, localeTag, readSavedLanguage, translate, type LanguageCode } from "./i18n";
import { effectLabel, preferenceText } from "./rgbEffects";
import { invoke } from "@tauri-apps/api/core";
import {
  Activity, AudioLines, BookOpen, Check, ChevronRight, CircleHelp, Cpu,
  Gamepad2, Keyboard, LayoutDashboard, LoaderCircle, Mic,
  Mouse, RefreshCw, Search, Settings2, ShieldCheck,
  Usb, Waves, X,
} from "lucide-react";
import { hidInterfaceKey, toCatalogItems, type CatalogItem } from "./deviceCatalog";
import { DEVICE_CARTRIDGES } from "./deviceKnowledgeBase";
import type { Category, DeviceCartridge, HidDevice } from "./types";

type ViewMode = "connected" | "catalog" | "settings";
type RgbEffect = "static" | "breathing" | "spectrum" | "wave" | "twinPulse" | "aurora" | "ember";

const filters: { id: Category; labelKey: Parameters<typeof translate>[1]; icon: typeof Cpu }[] = [
  { id: "all", labelKey: "allDevices", icon: LayoutDashboard },
  { id: "mouse", labelKey: "mice", icon: Mouse },
  { id: "keyboard", labelKey: "keyboards", icon: Keyboard },
  { id: "microphone", labelKey: "microphones", icon: Mic },
  { id: "other", labelKey: "otherDevices", icon: Usb },
];

function readBooleanPreference(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

function categoryIcon(category: Category) {
  switch (category) {
    case "mouse": return Mouse;
    case "keyboard": return Keyboard;
    case "microphone": return Mic;
    case "headset": return AudioLines;
    case "wheel": return Gamepad2;
    default: return Usb;
  }
}

function categoryLabel(category: Category, language: LanguageCode): string {
  const key = category === "mouse" ? "mice"
    : category === "keyboard" ? "keyboards"
    : category === "microphone" ? "microphones"
    : category === "all" ? "allDevices"
    : "otherDevices";
  if (category === "headset") return translate(language, "headset");
  if (category === "wheel") return translate(language, "wheel");
  return translate(language, key);
}

function hex(value: number) {
  return `0x${value.toString(16).padStart(4, "0").toUpperCase()}`;
}

function cartridgeUsbIds(cartridge: DeviceCartridge): string {
  return cartridge.match.usb_ids
    .map((match) => `${match.vid.replace(/^0x/i, "").toUpperCase()}:${match.pid.replace(/^0x/i, "").toUpperCase()}`)
    .join(" · ");
}

function cartridgeIdentityLabel(cartridge: DeviceCartridge, language: LanguageCode): string {
  switch (cartridge.identification.status) {
    case "sample_confirmed": return translate(language, "matchedTest");
    case "family_match": return translate(language, "familyMatch");
    case "candidate": return translate(language, "candidate");
  }
}

function cartridgeProtocolLabel(cartridge: DeviceCartridge, language: LanguageCode): string {
  switch (cartridge.protocol.status) {
    case "verified": return translate(language, "protocolVerified");
    case "unverified": return translate(language, "protocolUnverified");
    case "template": return translate(language, "templateOnly");
  }
}

export default function App() {
  const [devices, setDevices] = useState<CatalogItem[]>([]);
  const [category, setCategory] = useState<Category>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("connected");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedInterfaceKey, setSelectedInterfaceKey] = useState<string | null>(null);
  const [selectedCartridgeId, setSelectedCartridgeId] = useState<string | null>(
    DEVICE_CARTRIDGES[0]?.id ?? null,
  );
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastScan, setLastScan] = useState<Date | null>(null);
  const [upperRgb, setUpperRgb] = useState("#A56BFF");
  const [lowerRgb, setLowerRgb] = useState("#7A45C5");
  const [lightingActive, setLightingActive] = useState(false);
  const [lightingBusy, setLightingBusy] = useState(false);
  const [lightingMessage, setLightingMessage] = useState<string | null>(null);
  const [lightingEffect, setLightingEffect] = useState<RgbEffect>("static");
  const [lightingSpeed, setLightingSpeed] = useState(1);
  const [language, setLanguage] = useState<LanguageCode>(() => readSavedLanguage());
  const [compactMode, setCompactMode] = useState(() => readBooleanPreference("peripheral-hub.compact-cards"));
  const [reducedMotion, setReducedMotion] = useState(() => readBooleanPreference("peripheral-hub.reduce-motion"));

  const scan = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const found = await invoke<HidDevice[]>("list_hid_devices");
      const next = toCatalogItems(found);
      setDevices(next);
      setSelectedKey((previous) => {
        if (previous && next.some((device) => deviceKey(device) === previous)) return previous;
        return next.length ? deviceKey(next[0]) : null;
      });
      setLastScan(new Date());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void scan(); }, [scan]);

  useEffect(() => {
    try {
      window.localStorage.setItem("peripheral-hub.language", language);
      document.documentElement.lang = localeTag(language);
      document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    } catch {
      // The selected language still works for this session when storage is unavailable.
    }
  }, [language]);

  useEffect(() => {
    try {
      window.localStorage.setItem("peripheral-hub.compact-cards", String(compactMode));
      window.localStorage.setItem("peripheral-hub.reduce-motion", String(reducedMotion));
    } catch {
      // Preferences remain active for this session if local storage is unavailable.
    }
  }, [compactMode, reducedMotion]);

  const visible = useMemo(() => devices.filter((device) => {
    const matchesCategory = category === "all" || device.category === category;
    const haystack = `${device.displayName} ${device.manufacturerName} ${hex(device.vendor_id)} ${hex(device.product_id)} ${device.interfaceNumbers.join(" ")}`.toLowerCase();
    return matchesCategory && haystack.includes(search.trim().toLowerCase());
  }), [devices, category, search]);

  const visibleCartridges = useMemo(() => DEVICE_CARTRIDGES.filter((cartridge) => {
    const matchesCategory = category === "all" || cartridge.category === category;
    const haystack = `${cartridge.manufacturer} ${cartridge.model} ${cartridge.id} ${cartridgeUsbIds(cartridge)} ${cartridge.protocol.status}`.toLowerCase();
    return matchesCategory && haystack.includes(search.trim().toLowerCase());
  }), [category, search]);

  const selected = visible.find((device) => deviceKey(device) === selectedKey)
    ?? devices.find((device) => deviceKey(device) === selectedKey)
    ?? null;
  const selectedCartridge = visibleCartridges.find((cartridge) => cartridge.id === selectedCartridgeId)
    ?? visibleCartridges[0]
    ?? null;
  const selectedInterface = selected
    ? selected.interfaces.find((candidate) => hidInterfaceKey(candidate) === selectedInterfaceKey)
      ?? selected.interfaces[0]
      ?? selected
    : null;

  const isQuadCastSController = selected?.vendor_id === 0x03F0 && selected.product_id === 0x028C;
  const canPreviewQuadCastS = isQuadCastSController && selectedInterface?.usage_page === 0xFF90;

  const verifiedProtocolCount = DEVICE_CARTRIDGES.filter(
    (cartridge) => cartridge.protocol.status === "verified",
  ).length;

  const startQuadCastPreview = useCallback(async () => {
    if (!selected || !canPreviewQuadCastS) return;
    const parseColor = (value: string) => ({
      red: Number.parseInt(value.slice(1, 3), 16),
      green: Number.parseInt(value.slice(3, 5), 16),
      blue: Number.parseInt(value.slice(5, 7), 16),
    });

    setLightingBusy(true);
    setLightingMessage(null);
    try {
      await invoke("start_quadcast_s_rgb_preview", {
        target: {
          vendorId: selected.vendor_id,
          productId: selected.product_id,
          interfaceNumber: selectedInterface?.interface_number ?? selected.interface_number,
          usagePage: selectedInterface?.usage_page ?? selected.usage_page,
          usage: selectedInterface ? selectedInterface.usage : selected.usage,
        },
        upper: parseColor(upperRgb),
        lower: parseColor(lowerRgb),
        effect: lightingEffect,
        speed: lightingSpeed,
      });
      setLightingActive(true);
      setLightingMessage(translate(language, "previewDescription"));
    } catch (reason) {
      setLightingActive(false);
      setLightingMessage(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setLightingBusy(false);
    }
  }, [selected, selectedInterface, canPreviewQuadCastS, upperRgb, lowerRgb, lightingEffect, lightingSpeed, language]);

  const stopQuadCastPreview = useCallback(async () => {
    setLightingBusy(true);
    try {
      await invoke("stop_quadcast_s_rgb_preview");
      setLightingActive(false);
      setLightingMessage(translate(language, "stopPreview"));
    } catch (reason) {
      setLightingMessage(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setLightingBusy(false);
    }
  }, [language]);

  useEffect(() => {
    if (lightingActive && (!isQuadCastSController || !canPreviewQuadCastS || viewMode !== "connected")) {
      void invoke("stop_quadcast_s_rgb_preview")
        .finally(() => setLightingActive(false));
    }
  }, [selectedKey, selectedInterfaceKey, lightingActive, isQuadCastSController, canPreviewQuadCastS, viewMode]);

  useEffect(() => {
    if (!lightingActive) return;

    let disposed = false;
    const pollStatus = async () => {
      try {
        const status = await invoke<{ active: boolean; lastError: string | null }>(
          "get_quadcast_s_rgb_preview_status",
        );
        if (!disposed && !status.active) {
          setLightingActive(false);
          setLightingMessage(status.lastError ?? translate(language, "notRunning"));
        }
      } catch (reason) {
        if (!disposed) {
          setLightingMessage(reason instanceof Error ? reason.message : String(reason));
        }
      }
    };

    void pollStatus();
    const timer = window.setInterval(() => { void pollStatus(); }, 900);
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, [lightingActive, language]);

  const candidateCount = DEVICE_CARTRIDGES.filter(
    (cartridge) => cartridge.identification.status === "candidate",
  ).length;
  const unverifiedProtocolCount = DEVICE_CARTRIDGES.filter(
    (cartridge) => cartridge.protocol.status !== "verified",
  ).length;

  return (
    <div className={`app-shell ${viewMode === "settings" ? "settings-active" : ""} ${compactMode ? "compact-mode" : ""} ${reducedMotion ? "reduce-motion" : ""}`} dir={language === "ar" ? "rtl" : "ltr"}>
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark"><Cpu size={21} strokeWidth={2.2} /></div>
          <div><div className="brand-name">PERIPHERAL HUB</div><div className="brand-caption">DEVICE CONTROL CENTER</div></div>
        </div>

        <div className="side-label">{translate(language, "sections")}</div>
        <nav className="nav-list" aria-label={translate(language, "sectionsAria")}>
          <button className={`nav-item ${viewMode === "connected" ? "active" : ""}`} onClick={() => setViewMode("connected")}>
            <Usb size={18} /><span>{translate(language, "connected")}</span><span className="nav-count">{devices.length}</span>
          </button>
          <button className={`nav-item ${viewMode === "catalog" ? "active" : ""}`} onClick={() => setViewMode("catalog")}>
            <BookOpen size={18} /><span>{translate(language, "catalog")}</span><span className="nav-count">{DEVICE_CARTRIDGES.length}</span>
          </button>
        </nav>
        <nav className="nav-list" aria-label={translate(language, "appSettingsAria")}>
          <button className={`nav-item ${viewMode === "settings" ? "active" : ""}`} onClick={() => setViewMode("settings")}>
            <Settings2 size={18} /><span>{translate(language, "settings")}</span>
          </button>
        </nav>

        <div className="side-label side-label-spaced">{translate(language, "categories")}</div>
        <nav className="nav-list" aria-label={translate(language, "categoriesAria")}>
          {filters.map((filter) => {
            const Icon = filter.icon;
            const active = category === filter.id;
            return <button key={filter.id} className={`nav-item ${active ? "active" : ""}`} onClick={() => setCategory(filter.id)}>
              <Icon size={18} /><span>{translate(language, filter.labelKey)}</span>
              {filter.id === "all" && <span className="nav-count">{viewMode === "connected" ? devices.length : DEVICE_CARTRIDGES.length}</span>}
            </button>;
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="privacy-card"><ShieldCheck size={17} /><div><strong>{translate(language, "localControl")}</strong><span>{translate(language, "noCloud")}</span></div></div>
          <div className="version-row"><span>PERIPHERAL HUB</span><span>BETA 0.2.0 · PREVIEW</span></div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb"><span>{translate(language, "devices")}</span><ChevronRight size={14} /><strong>{viewMode === "connected" ? translate(language, "connectedHeading") : viewMode === "catalog" ? translate(language, "catalogHeading") : translate(language, "settingsHeading")}</strong></div>
          <div className="topbar-actions"><div className="system-pill"><span className="status-dot" />{viewMode === "connected" ? "HID SCAN READY" : viewMode === "catalog" ? "LOCAL DEVICE LIBRARY" : translate(language, "settings")}</div><button className="icon-button" title={translate(language, "settings")} onClick={() => setViewMode(viewMode === "settings" ? "connected" : "settings")}><Settings2 size={18} /></button></div>
        </header>

        {viewMode === "settings" && <section className="settings-page">
          <div className="eyebrow">{translate(language, "settings")}</div>
          <h1>{translate(language, "settingsHeading")}</h1>
          <p className="settings-intro">{translate(language, "languageDescription")}</p>
          <div className="settings-card">
            <div className="settings-row">
              <div className="settings-copy">
                <h3>{translate(language, "languageTitle")}</h3>
                <p>{translate(language, "languageDescription")}</p>
              </div>
              <label className="settings-select-wrap">
                <span>{translate(language, "languageLabel")}</span>
                <select className="settings-select" value={language} onChange={(event) => setLanguage(event.target.value as LanguageCode)}>
                  {LANGUAGES.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
                </select>
              </label>
            </div>
            <div className="settings-notes">
              <p>{translate(language, "offlineLanguageNote")}</p>
              <p>{translate(language, "languageUpdateNote")}</p>
            </div>
            <div className="settings-count">{translate(language, "languagesAvailable").replace("{count}", String(LANGUAGES.length))}</div>
          </div>
          <div className="settings-card preferences-card">
            <div className="settings-copy">
              <h3>{preferenceText(language, "visualHeading")}</h3>
              <p>{preferenceText(language, "visualDescription")}</p>
            </div>
            <label className="preference-toggle">
              <span><strong>{preferenceText(language, "compactTitle")}</strong><small>{preferenceText(language, "compactDescription")}</small></span>
              <input type="checkbox" checked={compactMode} onChange={(event) => setCompactMode(event.target.checked)} />
            </label>
            <label className="preference-toggle">
              <span><strong>{preferenceText(language, "motionTitle")}</strong><small>{preferenceText(language, "motionDescription")}</small></span>
              <input type="checkbox" checked={reducedMotion} onChange={(event) => setReducedMotion(event.target.checked)} />
            </label>
            <div className="settings-count">{preferenceText(language, "savedLocally")}</div>
          </div>
          <button className="secondary-button settings-back" onClick={() => setViewMode("connected")}><Usb size={15} />{translate(language, "goConnected")}</button>
        </section>}

        <section className="welcome-row">
          <div>
            <div className="eyebrow">{translate(language, "tagline")}</div>
            <h1>{viewMode === "connected" ? translate(language, "workspace") : translate(language, "catalogHeading")}</h1>
            <p>{viewMode === "connected" ? translate(language, "workspaceDescription") : translate(language, "catalogModels")}</p>
          </div>
          {viewMode === "connected"
            ? <button className="primary-button" onClick={() => void scan()} disabled={loading}><RefreshCw size={17} className={loading ? "spin" : ""} />{loading ? translate(language, "scanning") : translate(language, "scanUsbHid")}</button>
            : <button className="primary-button" onClick={() => setViewMode("connected")}><Usb size={17} />{translate(language, "goConnected")}</button>}
        </section>

        {viewMode === "connected" ? (
          <section className="stats-row">
            <div className="stat-card"><div className="stat-icon violet"><Usb size={18} /></div><div><span>{translate(language, "foundHid")}</span><strong>{devices.length}</strong></div></div>
            <div className="stat-card"><div className="stat-icon green"><Check size={18} /></div><div><span>{translate(language, "verifiedProtocols")}</span><strong>{verifiedProtocolCount}</strong></div></div>
            <div className="stat-card"><div className="stat-icon blue"><Activity size={18} /></div><div><span>{translate(language, "backgroundServices")}</span><strong>0</strong></div></div>
          </section>
        ) : (
          <section className="stats-row">
            <div className="stat-card"><div className="stat-icon violet"><BookOpen size={18} /></div><div><span>МОДЕЛЕЙ {translate(language, "inDatabase")}</span><strong>{DEVICE_CARTRIDGES.length}</strong></div></div>
            <div className="stat-card"><div className="stat-icon blue"><Search size={18} /></div><div><span>ПРЕДВАРИТЕЛЬНЫХ КАНДИДАТОВ</span><strong>{candidateCount}</strong></div></div>
            <div className="stat-card"><div className="stat-icon green"><ShieldCheck size={18} /></div><div><span>ПРОТОКОЛОВ ЕЩЁ НЕ ПРОВЕРЕНО</span><strong>{unverifiedProtocolCount}</strong></div></div>
          </section>
        )}

        <section className="devices-section">
          <div className="section-heading">
            <div>
              <h2>{viewMode === "connected" ? translate(language, "connectedDevices") : translate(language, "catalogModels")}</h2>
              <p>{viewMode === "connected"
                ? lastScan ? translate(language, "lastScan").replace("{time}", lastScan.toLocaleTimeString(localeTag(language))) : translate(language, "waitingScan")
                : translate(language, "catalogOfflineDescription")}</p>
            </div>
            <div className="search-box"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={viewMode === "connected" ? translate(language, "searchConnected") : translate(language, "searchCatalog")} aria-label={translate(language, "searchLabel")} />{search && <button onClick={() => setSearch("")} aria-label={translate(language, "clearSearch")}><X size={14} /></button>}</div>
          </div>

          {viewMode === "connected" ? (
            <>
              {error && <div className="error-banner"><CircleHelp size={17} /><span>Не удалось получить список HID: {error}</span><button onClick={() => void scan()}>Повторить</button></div>}

              {loading && devices.length === 0 ? <div className="empty-state"><LoaderCircle className="spin" size={30} /><strong>Ищем USB / HID устройства</strong><span>Считываем только дескрипторы. Команды записи не отправляются.</span></div>
              : visible.length === 0 ? <div className="empty-state"><Usb size={31} /><strong>{devices.length ? translate(language, "noResults") : translate(language, "noHidFound")}</strong><span>{devices.length ? translate(language, "changeQueryOrCategory") : translate(language, "connectAndScan")}</span><button className="secondary-button" onClick={() => void scan()}><RefreshCw size={15} /> Повторить сканирование</button></div>
              : <div className="device-groups">
                {visible.filter((device) => device.support === "identified").length > 0 && <section className="device-group">
                  <div className="group-heading"><div><h3>{translate(language, "identifiedGroupTitle")}</h3><p>{translate(language, "identifiedGroupDescription")}</p></div><span>{visible.filter((device) => device.support === "identified").length} шт.</span></div>
                  <div className="device-grid">{visible.filter((device) => device.support === "identified").map((device) => renderDeviceCard(device, selected, selectedKey, setSelectedKey, language))}</div>
                </section>}
                {visible.filter((device) => device.support === "unknown").length > 0 && <section className="device-group other-group">
                  <div className="group-heading"><div><h3>{translate(language, "otherGroupTitle")}</h3><p>{translate(language, "otherGroupDescription")}</p></div><span>{visible.filter((device) => device.support === "unknown").length} шт.</span></div>
                  <div className="device-grid">{visible.filter((device) => device.support === "unknown").map((device) => renderDeviceCard(device, selected, selectedKey, setSelectedKey, language))}</div>
                </section>}
              </div>}
            </>
          ) : (
            visibleCartridges.length === 0
              ? <div className="empty-state"><BookOpen size={31} /><strong>Модель не найдена</strong><span>Попробуй другое название, бренд или USB ID.</span></div>
              : <div className="device-groups">
                <section className="device-group">
                  <div className="group-heading"><div><h3>Каталог Peripheral Hub</h3><p>Зелёный статус обнаружения не подразумевается: это записи базы, а не список подключённого оборудования.</p></div><span>{visibleCartridges.length} шт.</span></div>
                  <div className="device-grid">{visibleCartridges.map((cartridge) => renderCartridgeCard(cartridge, selectedCartridge?.id ?? null, setSelectedCartridgeId, language))}</div>
                </section>
              </div>
          )}
        </section>

        {viewMode === "connected" && selected && <section className="details-panel">
          <div className="details-title"><div><div className="eyebrow">{translate(language, "selectedDevice")}</div><h2>{selected.displayName}</h2></div><span className="read-only-tag">{translate(language, "detectionMode")}</span></div>
          <div className="details-grid">
            <div><span>ПРОИЗВОДИТЕЛЬ</span><strong>{selected.manufacturerName}</strong></div>
            <div><span>USB VID</span><strong>{hex(selected.vendor_id)}</strong></div>
            <div><span>USB PID</span><strong>{hex(selected.product_id)}</strong></div>
            <div><span>USAGE PAGE / USAGE</span><strong>{selectedInterface?.usage_page === null || selectedInterface?.usage_page === undefined ? "—" : hex(selectedInterface.usage_page)} / {selectedInterface?.usage === null || selectedInterface?.usage === undefined ? "—" : hex(selectedInterface.usage)}</strong></div>
            <div><span>HID ИНТЕРФЕЙСЫ</span><strong>{selected.interfaceNumbers.join(", ")} ({selected.interfaceCount})</strong></div>
            {selected.interfaces.length > 1 && <div className="interface-picker-wrap">
              <span>ТОЧНАЯ HID-КОЛЛЕКЦИЯ ДЛЯ УПРАВЛЕНИЯ</span>
              <select className="interface-picker" value={selectedInterface ? hidInterfaceKey(selectedInterface) : ""} disabled={lightingBusy} onChange={(event) => {
                const nextKey = event.target.value;
                if (lightingActive) {
                  setLightingBusy(true);
                  void invoke("stop_quadcast_s_rgb_preview")
                    .then(() => {
                      setLightingActive(false);
                      setLightingMessage(translate(language, "stopBeforeInterface"));
                      setSelectedInterfaceKey(nextKey);
                    })
                    .catch((reason) => setLightingMessage(reason instanceof Error ? reason.message : String(reason)))
                    .finally(() => setLightingBusy(false));
                } else {
                  setSelectedInterfaceKey(nextKey);
                }
              }}>
                {selected.interfaces.map((candidate) => <option key={hidInterfaceKey(candidate)} value={hidInterfaceKey(candidate)}>
                  Interface {candidate.interface_number} · Page {candidate.usage_page === null ? "—" : hex(candidate.usage_page)} · Usage {candidate.usage === null ? "—" : hex(candidate.usage)}
                </option>)}
              </select>
            </div>}
            {selected.cartridge && <>
              <div><span>КАРТОЧКА КАТАЛОГА</span><strong>{selected.cartridge.id}</strong></div>
              <div><span>РОЛЬ USB</span><strong>{selected.matchedUsbId?.role ?? translate(language, "notSpecified")}</strong></div>
              <div><span>ИДЕНТИФИКАЦИЯ</span><strong>{cartridgeIdentityLabel(selected.cartridge, language)}</strong></div>
              <div><span>СТАТУС ПРОТОКОЛА</span><strong>{cartridgeProtocolLabel(selected.cartridge, language)}</strong></div>
            </>}
          </div>
          <div className="notice-row"><ShieldCheck size={16} /><span>{selected.cartridge ? `${selected.cartridge.identification.notes} ${selected.cartridge.protocol.notes}` : translate(language, "safeModeNotice")}</span></div>
          {selected.vendor_id === 0x1D57 && (selected.product_id === 0x212C || selected.product_id === 0xFA60) && <div className="control-panel control-panel-pending">
            <div className="control-panel-heading">
              <div><div className="eyebrow">МОДУЛЬ МЫШИ</div><h3>Attack Shark G3 Pro</h3></div>
              <span className="control-state">PROTOCOL UNTESTED</span>
            </div>
            <p className="control-description">Устройство обнаружено. Для G3 Pro найдено описание BK family B: DPI stages и polling rate. Но открытый configurator помечает эту модель как untested; перед отправкой настроек нужно сверить данные с твоей версией фирменного ПО и проверить точную ревизию.</p>
            <div className="device-meta"><span>DPI stages · заблокировано</span><span>Polling rate · заблокировано</span><span>Кнопки · заблокировано</span><span>RGB док-станции · неизвестно</span></div>
            <p className="control-footnote">Кабельный PID 1D57:212C и приёмник 1D57:FA60 подтверждены отдельными инвентаризациями. PID приёмника общий для семейства Attack Shark. Команды управления пока не отправляются.</p>
          </div>}
          {selected.vendor_id === 0x0C45 && selected.product_id === 0x8508 && <div className="control-panel control-panel-pending">
            <div className="control-panel-heading">
              <div><div className="eyebrow">МОДУЛЬ КЛАВИАТУРЫ</div><h3>SPC Gear GK540 Magna SPG021</h3></div>
              <span className="control-state">PROTOCOL UNKNOWN</span>
            </div>
            <p className="control-description">Устройство обнаружено и модель подтверждена. По спецификации клавиатура поддерживает RGB-подсветку, эффекты и профили, но USB-протокол управления Peripheral Hub ещё не исследован.</p>
            <div className="device-meta"><span>RGB подсветка · заблокировано</span><span>Эффекты · заблокировано</span><span>Профили · заблокировано</span><span>Макросы · заблокировано</span></div>
            <p className="control-footnote">Сначала сверяем версии твоего установленного GK540 Keyboard software. Никаких неизвестных Fn-комбинаций, Output Reports или Feature Reports программа не отправляет.</p>
          </div>}
          {isQuadCastSController && <div className="control-panel">
            <div className="control-panel-heading">
              <div><div className="eyebrow">ЭКСПЕРИМЕНТАЛЬНЫЙ АДАПТЕР</div><h3>Подсветка HyperX QuadCast S</h3></div>
              <span className={`control-state ${lightingActive ? "active" : ""}`}>{lightingActive ? translate(language, "previewActive") : translate(language, "notRunning")}</span>
            </div>
            <p className="control-description">{translate(language, "previewDescription")}</p>
            <div className={`lighting-demo effect-${lightingEffect}`} style={{ "--upper-color": upperRgb, "--lower-color": lowerRgb } as CSSProperties}>
              <div className="lighting-demo-zone upper" />
              <div className="lighting-demo-zone lower" />
              <div className="lighting-demo-mic"><Mic size={38} strokeWidth={1.35} /></div>
            </div>
            <div className="control-color-row">
              <label className="color-control"><span>{translate(language, "upperZone")}</span><input type="color" value={upperRgb} onChange={(event) => setUpperRgb(event.target.value)} disabled={lightingBusy} /></label>
              <label className="color-control"><span>{translate(language, "lowerZone")}</span><input type="color" value={lowerRgb} onChange={(event) => setLowerRgb(event.target.value)} disabled={lightingBusy} /></label>
            </div>
            <div className="lighting-options">
              <label className="effect-control">
                <span>{translate(language, "effectLabel")}</span>
                <select className="interface-picker" value={lightingEffect} onChange={(event) => setLightingEffect(event.target.value as RgbEffect)} disabled={lightingBusy}>
                  <option value="static">{translate(language, "staticEffect")}</option>
                  <option value="breathing">{translate(language, "breathingEffect")}</option>
                  <option value="spectrum">{translate(language, "spectrumEffect")}</option>
                  <option value="wave">{translate(language, "waveEffect")}</option>
                  <option value="twinPulse">{effectLabel("twinPulse", language)}</option>
                  <option value="aurora">{effectLabel("aurora", language)}</option>
                  <option value="ember">{effectLabel("ember", language)}</option>
                </select>
              </label>
              <label className="effect-control speed-control">
                <span>{translate(language, "speedLabel")}: {lightingSpeed.toFixed(2)}×</span>
                <input type="range" min="0.5" max="2" step="0.25" value={lightingSpeed} onChange={(event) => setLightingSpeed(Number(event.target.value))} disabled={lightingBusy} />
                <span className="speed-labels"><small>{translate(language, "slow")}</small><small>{translate(language, "fast")}</small></span>
              </label>
            </div>
            {!canPreviewQuadCastS && <p className="control-warning">Устройство найдено, но HID Usage Page не совпадает с ожидаемой 0xFF90. Отправка команд заблокирована.</p>}
            <div className="control-actions">
              <button className="primary-button" onClick={() => void startQuadCastPreview()} disabled={!canPreviewQuadCastS || lightingBusy}>
                {lightingBusy ? translate(language, "applying") : lightingActive ? translate(language, "applyColors") : translate(language, "startPreview")}
              </button>
              <button className="secondary-button" onClick={() => void stopQuadCastPreview()} disabled={!lightingActive || lightingBusy}>{translate(language, "stopPreview")}</button>
            </div>
            {lightingMessage && <p className={`control-message ${lightingActive ? "success" : ""}`}>{lightingMessage}</p>}
            <p className="control-footnote">Важно: это первая экспериментальная реализация. Перед тестом закрой HyperX NGENUITY, OpenRGB и другие программы управления микрофоном. На твоём экземпляре нужно проверить, что цвета меняются правильно и возвращаются в ожидаемое состояние после остановки. Команды сохранения, прошивки и настройки аудио не реализованы.</p>
          </div>}
        </section>}

        {viewMode === "catalog" && selectedCartridge && <section className="details-panel">
          <div className="details-title"><div><div className="eyebrow">{translate(language, "modelCard")}</div><h2>{selectedCartridge.manufacturer} {selectedCartridge.model}</h2></div><span className="read-only-tag">ТОЛЬКО ИНФОРМАЦИЯ</span></div>
          <div className="details-grid">
            <div><span>ПРОИЗВОДИТЕЛЬ</span><strong>{selectedCartridge.manufacturer}</strong></div>
            <div><span>КАТЕГОРИЯ</span><strong>{categoryLabel(selectedCartridge.category, language)}</strong></div>
            <div><span>USB VID:PID</span><strong>{cartridgeUsbIds(selectedCartridge)}</strong></div>
            <div><span>ID КАРТОЧКИ</span><strong>{selectedCartridge.id}</strong></div>
            <div><span>ИДЕНТИФИКАЦИЯ</span><strong>{cartridgeIdentityLabel(selectedCartridge, language)}</strong></div>
            <div><span>СТАТУС ПРОТОКОЛА</span><strong>{cartridgeProtocolLabel(selectedCartridge, language)}</strong></div>
            <div><span>ПРОВЕРЕНО ВЕРСИЙ ЖЕЛЕЗА</span><strong>{selectedCartridge.protocol.tested_hardware_revisions.length}</strong></div>
          </div>
          <div className="notice-row"><ShieldCheck size={16} /><span>{selectedCartridge.identification.notes} {selectedCartridge.protocol.notes}</span></div>
          {selectedCartridge.capabilities.length > 0 && <div className="catalog-capabilities">
            <div className="eyebrow">ЗАЯВЛЕННЫЕ ВОЗМОЖНОСТИ</div>
            <div className="device-meta">{selectedCartridge.capabilities.map((capability) => <span key={capability.id}>{capability.label} · {capability.metadata?.control_verified === true ? translate(language, "controlVerified") : translate(language, "controlUnverified")}</span>)}</div>
            <p>Наличие возможности в описании не означает, что Peripheral Hub умеет её менять.</p>
          </div>}
          <div className="catalog-sources">
            <div className="eyebrow">ИСТОЧНИКИ</div>
            {selectedCartridge.protocol.sources.map((source) => /^https?:\/\//i.test(source)
              ? <a href={source} target="_blank" rel="noreferrer" key={source}>{source}</a>
              : <span className="catalog-source-note" key={source}>{source}</span>)}
          </div>
        </section>}

        <footer className="page-footer"><span><ShieldCheck size={14} /> NO BACKGROUND SERVICE</span><span>ПРОТОКОЛЫ ВКЛЮЧАЮТСЯ ТОЛЬКО ПОСЛЕ ПРОВЕРКИ НА ЖЕЛЕЗЕ</span></footer>
      </main>
    </div>
  );
}

function deviceKey(device: CatalogItem): string {
  return device.identityKey;
}

function renderDeviceCard(
  device: CatalogItem,
  selected: CatalogItem | null,
  selectedKey: string | null,
  onSelect: (key: string) => void,
  language: LanguageCode,
) {
  const Icon = categoryIcon(device.category);
  const active = deviceKey(device) === (selected ? deviceKey(selected) : selectedKey);
  return <button key={deviceKey(device)} className={`device-card ${active ? "selected" : ""}`} onClick={() => onSelect(deviceKey(device))}>
    <div className="card-top"><span className="connected-label"><span className="tiny-dot" /> {translate(language, "detected")}</span><span className="card-ellipsis">···</span></div>
    <div className="device-art"><div className="device-glow" /><Icon size={64} strokeWidth={1.15} /></div>
    <div className="device-info"><div className="device-maker">{device.manufacturerName}</div><h3>{device.displayName}</h3><div className="device-meta"><span>{hex(device.vendor_id)}:{hex(device.product_id)}</span><span>{device.interfaceCount} HID-интерфейс(а)</span></div></div>
    <div className="card-footer"><span className="support-tag"><Waves size={13} /> {device.cartridge ? `${cartridgeIdentityLabel(device.cartridge, language)} · ${cartridgeProtocolLabel(device.cartridge, language)}` : device.support === "identified" ? translate(language, "nameDetectedUnverified") : translate(language, "unknownHid")}</span><ChevronRight size={17} /></div>
  </button>;
}

function renderCartridgeCard(
  cartridge: DeviceCartridge,
  selectedId: string | null,
  onSelect: (id: string) => void,
  language: LanguageCode,
) {
  const Icon = categoryIcon(cartridge.category);
  const active = cartridge.id === selectedId;
  return <button key={cartridge.id} className={`device-card ${active ? "selected" : ""}`} onClick={() => onSelect(cartridge.id)}>
    <div className="card-top"><span className="catalog-label"><BookOpen size={12} /> {translate(language, "inDatabase")}</span><span className="card-ellipsis">···</span></div>
    <div className="device-art"><div className="device-glow" /><Icon size={64} strokeWidth={1.15} /></div>
    <div className="device-info"><div className="device-maker">{cartridge.manufacturer}</div><h3>{cartridge.model}</h3><div className="device-meta"><span>{cartridgeUsbIds(cartridge)}</span><span>{categoryLabel(cartridge.category, language)}</span></div></div>
    <div className="card-footer"><span className="support-tag"><ShieldCheck size={13} /> {cartridgeIdentityLabel(cartridge, language)} · {cartridgeProtocolLabel(cartridge, language)}</span><ChevronRight size={17} /></div>
  </button>;
}
