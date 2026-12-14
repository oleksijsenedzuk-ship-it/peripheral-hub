import { useCallback, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Activity, AudioLines, BookOpen, Check, ChevronRight, CircleHelp, Cpu,
  Gamepad2, Keyboard, LayoutDashboard, LoaderCircle, Mic,
  Mouse, RefreshCw, Search, Settings2, ShieldCheck,
  Usb, Waves, X,
} from "lucide-react";
import { deviceIdentityLabel, deviceProtocolLabel, hidInterfaceKey, toCatalogItems, type CatalogItem } from "./deviceCatalog";
import { DEVICE_CARTRIDGES } from "./deviceKnowledgeBase";
import type { Category, DeviceCartridge, HidDevice } from "./types";

type ViewMode = "connected" | "catalog";

const filters: { id: Category; label: string; icon: typeof Cpu }[] = [
  { id: "all", label: "Все устройства", icon: LayoutDashboard },
  { id: "mouse", label: "Мыши", icon: Mouse },
  { id: "keyboard", label: "Клавиатуры", icon: Keyboard },
  { id: "microphone", label: "Микрофоны", icon: Mic },
  { id: "other", label: "Другие устройства", icon: Usb },
];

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

function categoryLabel(category: Category): string {
  switch (category) {
    case "mouse": return "Мышь";
    case "keyboard": return "Клавиатура";
    case "microphone": return "Микрофон";
    case "headset": return "Гарнитура";
    case "wheel": return "Руль";
    default: return "Другое устройство";
  }
}

function hex(value: number) {
  return `0x${value.toString(16).padStart(4, "0").toUpperCase()}`;
}

function cartridgeUsbIds(cartridge: DeviceCartridge): string {
  return cartridge.match.usb_ids
    .map((match) => `${match.vid.replace(/^0x/i, "").toUpperCase()}:${match.pid.replace(/^0x/i, "").toUpperCase()}`)
    .join(" · ");
}

function cartridgeIdentityLabel(cartridge: DeviceCartridge): string {
  switch (cartridge.identification.status) {
    case "sample_confirmed": return "Модель сопоставлена на тестовом экземпляре";
    case "family_match": return "Совпадение семейства, не точной модели";
    case "candidate": return "Кандидат из внешнего каталога";
  }
}

function cartridgeProtocolLabel(cartridge: DeviceCartridge): string {
  switch (cartridge.protocol.status) {
    case "verified": return "Протокол проверен";
    case "unverified": return "Протокол не проверен";
    case "template": return "Только шаблон";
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
      });
      setLightingActive(true);
      setLightingMessage("Предпросмотр RGB передаётся микрофону. Изменения не сохраняются во flash.");
    } catch (reason) {
      setLightingActive(false);
      setLightingMessage(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setLightingBusy(false);
    }
  }, [selected, selectedInterface, canPreviewQuadCastS, upperRgb, lowerRgb]);

  const stopQuadCastPreview = useCallback(async () => {
    setLightingBusy(true);
    try {
      await invoke("stop_quadcast_s_rgb_preview");
      setLightingActive(false);
      setLightingMessage("Передача RGB-предпросмотра остановлена.");
    } catch (reason) {
      setLightingMessage(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setLightingBusy(false);
    }
  }, []);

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
          setLightingMessage(status.lastError ?? "RGB preview был остановлен.");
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
  }, [lightingActive]);

  const candidateCount = DEVICE_CARTRIDGES.filter(
    (cartridge) => cartridge.identification.status === "candidate",
  ).length;
  const unverifiedProtocolCount = DEVICE_CARTRIDGES.filter(
    (cartridge) => cartridge.protocol.status !== "verified",
  ).length;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark"><Cpu size={21} strokeWidth={2.2} /></div>
          <div><div className="brand-name">PERIPHERAL HUB</div><div className="brand-caption">DEVICE CONTROL CENTER</div></div>
        </div>

        <div className="side-label">РАЗДЕЛЫ</div>
        <nav className="nav-list" aria-label="Разделы приложения">
          <button className={`nav-item ${viewMode === "connected" ? "active" : ""}`} onClick={() => setViewMode("connected")}>
            <Usb size={18} /><span>Подключённые</span><span className="nav-count">{devices.length}</span>
          </button>
          <button className={`nav-item ${viewMode === "catalog" ? "active" : ""}`} onClick={() => setViewMode("catalog")}>
            <BookOpen size={18} /><span>База устройств</span><span className="nav-count">{DEVICE_CARTRIDGES.length}</span>
          </button>
        </nav>

        <div className="side-label side-label-spaced">КАТЕГОРИИ</div>
        <nav className="nav-list" aria-label="Категории устройств">
          {filters.map((filter) => {
            const Icon = filter.icon;
            const active = category === filter.id;
            return <button key={filter.id} className={`nav-item ${active ? "active" : ""}`} onClick={() => setCategory(filter.id)}>
              <Icon size={18} /><span>{filter.label}</span>
              {filter.id === "all" && <span className="nav-count">{viewMode === "connected" ? devices.length : DEVICE_CARTRIDGES.length}</span>}
            </button>;
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="privacy-card"><ShieldCheck size={17} /><div><strong>Локальное управление</strong><span>Без аккаунта и облака</span></div></div>
          <div className="version-row"><span>PERIPHERAL HUB</span><span>ALPHA 0.1.0</span></div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb"><span>УСТРОЙСТВА</span><ChevronRight size={14} /><strong>{viewMode === "connected" ? "ПОДКЛЮЧЁННЫЕ" : "БАЗА МОДЕЛЕЙ"}</strong></div>
          <div className="topbar-actions"><div className="system-pill"><span className="status-dot" />{viewMode === "connected" ? "HID SCAN READY" : "LOCAL DEVICE LIBRARY"}</div><button className="icon-button" title="Настройки (скоро)" disabled><Settings2 size={18} /></button></div>
        </header>

        <section className="welcome-row">
          <div>
            <div className="eyebrow">ТВОЯ ПЕРИФЕРИЯ. ОДНО МЕСТО.</div>
            <h1>{viewMode === "connected" ? "Игровое пространство" : "База устройств"}</h1>
            <p>{viewMode === "connected" ? "Обнаруживай подключённые устройства и готовь их к настройке." : "Ищи модели в локальном каталоге, даже когда они не подключены к компьютеру."}</p>
          </div>
          {viewMode === "connected"
            ? <button className="primary-button" onClick={() => void scan()} disabled={loading}><RefreshCw size={17} className={loading ? "spin" : ""} />{loading ? "Сканируем" : "Сканировать USB / HID"}</button>
            : <button className="primary-button" onClick={() => setViewMode("connected")}><Usb size={17} />К подключённым устройствам</button>}
        </section>

        {viewMode === "connected" ? (
          <section className="stats-row">
            <div className="stat-card"><div className="stat-icon violet"><Usb size={18} /></div><div><span>НАЙДЕНО HID</span><strong>{devices.length}</strong></div></div>
            <div className="stat-card"><div className="stat-icon green"><Check size={18} /></div><div><span>ПРОТОКОЛЫ ПОДТВЕРЖДЕНЫ В КАТАЛОГЕ</span><strong>{verifiedProtocolCount}</strong></div></div>
            <div className="stat-card"><div className="stat-icon blue"><Activity size={18} /></div><div><span>ФОНОВЫЕ СЛУЖБЫ</span><strong>0</strong></div></div>
          </section>
        ) : (
          <section className="stats-row">
            <div className="stat-card"><div className="stat-icon violet"><BookOpen size={18} /></div><div><span>МОДЕЛЕЙ В БАЗЕ</span><strong>{DEVICE_CARTRIDGES.length}</strong></div></div>
            <div className="stat-card"><div className="stat-icon blue"><Search size={18} /></div><div><span>ПРЕДВАРИТЕЛЬНЫХ КАНДИДАТОВ</span><strong>{candidateCount}</strong></div></div>
            <div className="stat-card"><div className="stat-icon green"><ShieldCheck size={18} /></div><div><span>ПРОТОКОЛОВ ЕЩЁ НЕ ПРОВЕРЕНО</span><strong>{unverifiedProtocolCount}</strong></div></div>
          </section>
        )}

        <section className="devices-section">
          <div className="section-heading">
            <div>
              <h2>{viewMode === "connected" ? "Подключённые устройства" : "Модели в локальной базе"}</h2>
              <p>{viewMode === "connected"
                ? lastScan ? `Последнее сканирование: ${lastScan.toLocaleTimeString()}` : "Ожидаем первое сканирование"
                : "Каталог работает офлайн. Наличие карточки не означает поддержку управления."}</p>
            </div>
            <div className="search-box"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={viewMode === "connected" ? "Поиск подключённого устройства..." : "Поиск модели, бренда или USB ID..."} aria-label="Поиск устройства" />{search && <button onClick={() => setSearch("")} aria-label="Очистить поиск"><X size={14} /></button>}</div>
          </div>

          {viewMode === "connected" ? (
            <>
              {error && <div className="error-banner"><CircleHelp size={17} /><span>Не удалось получить список HID: {error}</span><button onClick={() => void scan()}>Повторить</button></div>}

              {loading && devices.length === 0 ? <div className="empty-state"><LoaderCircle className="spin" size={30} /><strong>Ищем USB / HID устройства</strong><span>Считываем только дескрипторы. Команды записи не отправляются.</span></div>
              : visible.length === 0 ? <div className="empty-state"><Usb size={31} /><strong>{devices.length ? "Ничего не найдено" : "HID-устройства пока не обнаружены"}</strong><span>{devices.length ? "Измени запрос или категорию." : "Подключи периферию и нажми «Сканировать USB / HID»."}</span><button className="secondary-button" onClick={() => void scan()}><RefreshCw size={15} /> Повторить сканирование</button></div>
              : <div className="device-groups">
                {visible.filter((device) => device.support === "identified").length > 0 && <section className="device-group">
                  <div className="group-heading"><div><h3>Есть название или совпадение в каталоге</h3><p>Уровень уверенности показан в карточке. Совпадение модели и протокол управления проверяются отдельно.</p></div><span>{visible.filter((device) => device.support === "identified").length} шт.</span></div>
                  <div className="device-grid">{visible.filter((device) => device.support === "identified").map((device) => renderDeviceCard(device, selected, selectedKey, setSelectedKey))}</div>
                </section>}
                {visible.filter((device) => device.support === "unknown").length > 0 && <section className="device-group other-group">
                  <div className="group-heading"><div><h3>Другие HID-устройства</h3><p>У этих интерфейсов пока нет подходящей карточки модели. Позже здесь появится заявка на добавление устройства.</p></div><span>{visible.filter((device) => device.support === "unknown").length} шт.</span></div>
                  <div className="device-grid">{visible.filter((device) => device.support === "unknown").map((device) => renderDeviceCard(device, selected, selectedKey, setSelectedKey))}</div>
                </section>}
              </div>}
            </>
          ) : (
            visibleCartridges.length === 0
              ? <div className="empty-state"><BookOpen size={31} /><strong>Модель не найдена</strong><span>Попробуй другое название, бренд или USB ID.</span></div>
              : <div className="device-groups">
                <section className="device-group">
                  <div className="group-heading"><div><h3>Каталог Peripheral Hub</h3><p>Зелёный статус обнаружения не подразумевается: это записи базы, а не список подключённого оборудования.</p></div><span>{visibleCartridges.length} шт.</span></div>
                  <div className="device-grid">{visibleCartridges.map((cartridge) => renderCartridgeCard(cartridge, selectedCartridge?.id ?? null, setSelectedCartridgeId))}</div>
                </section>
              </div>
          )}
        </section>

        {viewMode === "connected" && selected && <section className="details-panel">
          <div className="details-title"><div><div className="eyebrow">ВЫБРАННОЕ УСТРОЙСТВО</div><h2>{selected.displayName}</h2></div><span className="read-only-tag">РЕЖИМ ОБНАРУЖЕНИЯ</span></div>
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
                      setLightingMessage("RGB preview остановлен перед сменой HID-интерфейса.");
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
              <div><span>РОЛЬ USB</span><strong>{selected.matchedUsbId?.role ?? "Не указана"}</strong></div>
              <div><span>ИДЕНТИФИКАЦИЯ</span><strong>{deviceIdentityLabel(selected)}</strong></div>
              <div><span>СТАТУС ПРОТОКОЛА</span><strong>{deviceProtocolLabel(selected)}</strong></div>
            </>}
          </div>
          <div className="notice-row"><ShieldCheck size={16} /><span>{selected.cartridge ? `${selected.cartridge.identification.notes} ${selected.cartridge.protocol.notes}` : "Безопасный режим: программа пока только читает HID-дескрипторы. Настройки устройства не изменяются. HID-интерфейсы с одинаковыми USB ID и названиями объединяются; различение двух одинаковых физических устройств добавим отдельно."}</span></div>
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
              <span className={`control-state ${lightingActive ? "active" : ""}`}>{lightingActive ? "PREVIEW ACTIVE" : "NOT RUNNING"}</span>
            </div>
            <p className="control-description">Публично описанный протокол для HP-контроллера 03F0:028C. Можно отдельно выбрать верхнюю и нижнюю зоны. Изменения передаются временным прямым режимом и не записываются во flash-память.</p>
            <div className="control-color-row">
              <label className="color-control"><span>Верхняя зона</span><input type="color" value={upperRgb} onChange={(event) => setUpperRgb(event.target.value)} disabled={lightingBusy} /></label>
              <label className="color-control"><span>Нижняя зона</span><input type="color" value={lowerRgb} onChange={(event) => setLowerRgb(event.target.value)} disabled={lightingBusy} /></label>
            </div>
            {!canPreviewQuadCastS && <p className="control-warning">Устройство найдено, но HID Usage Page не совпадает с ожидаемой 0xFF90. Отправка команд заблокирована.</p>}
            <div className="control-actions">
              <button className="primary-button" onClick={() => void startQuadCastPreview()} disabled={!canPreviewQuadCastS || lightingBusy}>
                {lightingBusy ? "Применяем..." : lightingActive ? "Применить новые цвета" : "Запустить RGB preview"}
              </button>
              <button className="secondary-button" onClick={() => void stopQuadCastPreview()} disabled={!lightingActive || lightingBusy}>Остановить preview</button>
            </div>
            {lightingMessage && <p className={`control-message ${lightingActive ? "success" : ""}`}>{lightingMessage}</p>}
            <p className="control-footnote">Важно: это первая экспериментальная реализация. Перед тестом закрой HyperX NGENUITY, OpenRGB и другие программы управления микрофоном. На твоём экземпляре нужно проверить, что цвета меняются правильно и возвращаются в ожидаемое состояние после остановки. Команды сохранения, прошивки и настройки аудио не реализованы.</p>
          </div>}
        </section>}

        {viewMode === "catalog" && selectedCartridge && <section className="details-panel">
          <div className="details-title"><div><div className="eyebrow">КАРТОЧКА МОДЕЛИ</div><h2>{selectedCartridge.manufacturer} {selectedCartridge.model}</h2></div><span className="read-only-tag">ТОЛЬКО ИНФОРМАЦИЯ</span></div>
          <div className="details-grid">
            <div><span>ПРОИЗВОДИТЕЛЬ</span><strong>{selectedCartridge.manufacturer}</strong></div>
            <div><span>КАТЕГОРИЯ</span><strong>{categoryLabel(selectedCartridge.category)}</strong></div>
            <div><span>USB VID:PID</span><strong>{cartridgeUsbIds(selectedCartridge)}</strong></div>
            <div><span>ID КАРТОЧКИ</span><strong>{selectedCartridge.id}</strong></div>
            <div><span>ИДЕНТИФИКАЦИЯ</span><strong>{cartridgeIdentityLabel(selectedCartridge)}</strong></div>
            <div><span>СТАТУС ПРОТОКОЛА</span><strong>{cartridgeProtocolLabel(selectedCartridge)}</strong></div>
            <div><span>ПРОВЕРЕНО ВЕРСИЙ ЖЕЛЕЗА</span><strong>{selectedCartridge.protocol.tested_hardware_revisions.length}</strong></div>
          </div>
          <div className="notice-row"><ShieldCheck size={16} /><span>{selectedCartridge.identification.notes} {selectedCartridge.protocol.notes}</span></div>
          {selectedCartridge.capabilities.length > 0 && <div className="catalog-capabilities">
            <div className="eyebrow">ЗАЯВЛЕННЫЕ ВОЗМОЖНОСТИ</div>
            <div className="device-meta">{selectedCartridge.capabilities.map((capability) => <span key={capability.id}>{capability.label} · {capability.metadata?.control_verified === true ? "управление проверено" : "управление не проверено"}</span>)}</div>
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
) {
  const Icon = categoryIcon(device.category);
  const active = deviceKey(device) === (selected ? deviceKey(selected) : selectedKey);
  return <button key={deviceKey(device)} className={`device-card ${active ? "selected" : ""}`} onClick={() => onSelect(deviceKey(device))}>
    <div className="card-top"><span className="connected-label"><span className="tiny-dot" /> ОБНАРУЖЕНО</span><span className="card-ellipsis">···</span></div>
    <div className="device-art"><div className="device-glow" /><Icon size={64} strokeWidth={1.15} /></div>
    <div className="device-info"><div className="device-maker">{device.manufacturerName}</div><h3>{device.displayName}</h3><div className="device-meta"><span>{hex(device.vendor_id)}:{hex(device.product_id)}</span><span>{device.interfaceCount} HID-интерфейс(а)</span></div></div>
    <div className="card-footer"><span className="support-tag"><Waves size={13} /> {device.cartridge ? `${deviceIdentityLabel(device)} · ${deviceProtocolLabel(device)}` : device.support === "identified" ? "Название обнаружено · протокол не проверен" : "Неизвестное HID-устройство"}</span><ChevronRight size={17} /></div>
  </button>;
}

function renderCartridgeCard(
  cartridge: DeviceCartridge,
  selectedId: string | null,
  onSelect: (id: string) => void,
) {
  const Icon = categoryIcon(cartridge.category);
  const active = cartridge.id === selectedId;
  return <button key={cartridge.id} className={`device-card ${active ? "selected" : ""}`} onClick={() => onSelect(cartridge.id)}>
    <div className="card-top"><span className="catalog-label"><BookOpen size={12} /> В БАЗЕ</span><span className="card-ellipsis">···</span></div>
    <div className="device-art"><div className="device-glow" /><Icon size={64} strokeWidth={1.15} /></div>
    <div className="device-info"><div className="device-maker">{cartridge.manufacturer}</div><h3>{cartridge.model}</h3><div className="device-meta"><span>{cartridgeUsbIds(cartridge)}</span><span>{categoryLabel(cartridge.category)}</span></div></div>
    <div className="card-footer"><span className="support-tag"><ShieldCheck size={13} /> {cartridgeIdentityLabel(cartridge)} · {cartridgeProtocolLabel(cartridge)}</span><ChevronRight size={17} /></div>
  </button>;
}
