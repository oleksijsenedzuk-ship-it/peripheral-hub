import { useCallback, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Activity, AudioLines, Check, ChevronRight, CircleHelp, Cpu,
  Gamepad2, Keyboard, LayoutDashboard, LoaderCircle, Mic,
  Mouse, RefreshCw, Search, Settings2, ShieldCheck,
  Usb, Waves, X,
} from "lucide-react";
import { deviceIdentityLabel, deviceProtocolLabel, toCatalogItems, type CatalogItem } from "./deviceCatalog";
import type { Category, HidDevice } from "./types";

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

function hex(value: number) {
  return `0x${value.toString(16).padStart(4, "0").toUpperCase()}`;
}

export default function App() {
  const [devices, setDevices] = useState<CatalogItem[]>([]);
  const [category, setCategory] = useState<Category>("all");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastScan, setLastScan] = useState<Date | null>(null);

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
    return matchesCategory && haystack.includes(search.toLowerCase());
  }), [devices, category, search]);

  const selected = visible.find((device) => deviceKey(device) === selectedKey)
    ?? devices.find((device) => deviceKey(device) === selectedKey)
    ?? null;
  const verifiedProtocolCount = new Set(
    devices
      .filter((device) => device.cartridge?.protocol.status === "verified")
      .map((device) => device.cartridge?.id),
  ).size;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark"><Cpu size={21} strokeWidth={2.2} /></div>
          <div><div className="brand-name">PERIPHERAL HUB</div><div className="brand-caption">DEVICE CONTROL CENTER</div></div>
        </div>

        <div className="side-label">РАБОЧЕЕ ПРОСТРАНСТВО</div>
        <nav className="nav-list" aria-label="Категории устройств">
          {filters.map((filter) => {
            const Icon = filter.icon;
            const active = category === filter.id;
            return <button key={filter.id} className={`nav-item ${active ? "active" : ""}`} onClick={() => setCategory(filter.id)}>
              <Icon size={18} /><span>{filter.label}</span>
              {filter.id === "all" && <span className="nav-count">{devices.length}</span>}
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
          <div className="breadcrumb"><span>УСТРОЙСТВА</span><ChevronRight size={14} /><strong>ОБЗОР</strong></div>
          <div className="topbar-actions"><div className="system-pill"><span className="status-dot" /> HID SCAN READY</div><button className="icon-button" title="Настройки (скоро)" disabled><Settings2 size={18} /></button></div>
        </header>

        <section className="welcome-row">
          <div><div className="eyebrow">ТВОЯ ПЕРИФЕРИЯ. ОДНО МЕСТО.</div><h1>Игровое пространство</h1><p>Обнаруживай устройства и готовь их к настройке.</p></div>
          <button className="primary-button" onClick={() => void scan()} disabled={loading}><RefreshCw size={17} className={loading ? "spin" : ""} />{loading ? "Сканируем" : "Сканировать USB / HID"}</button>
        </section>

        <section className="stats-row">
          <div className="stat-card"><div className="stat-icon violet"><Usb size={18} /></div><div><span>НАЙДЕНО HID</span><strong>{devices.length}</strong></div></div>
          <div className="stat-card"><div className="stat-icon green"><Check size={18} /></div><div><span>ПРОТОКОЛЫ ПОДТВЕРЖДЕНЫ</span><strong>{verifiedProtocolCount}</strong></div></div>
          <div className="stat-card"><div className="stat-icon blue"><Activity size={18} /></div><div><span>ФОНОВЫЕ СЛУЖБЫ</span><strong>0</strong></div></div>
        </section>

        <section className="devices-section">
          <div className="section-heading"><div><h2>Подключённые устройства</h2><p>{lastScan ? `Последнее сканирование: ${lastScan.toLocaleTimeString()}` : "Ожидаем первое сканирование"}</p></div><div className="search-box"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Поиск устройства..." aria-label="Поиск устройства" />{search && <button onClick={() => setSearch("")} aria-label="Очистить поиск"><X size={14} /></button>}</div></div>

          {error && <div className="error-banner"><CircleHelp size={17} /><span>Не удалось получить список HID: {error}</span><button onClick={() => void scan()}>Повторить</button></div>}

          {loading && devices.length === 0 ? <div className="empty-state"><LoaderCircle className="spin" size={30} /><strong>Ищем USB / HID устройства</strong><span>Считываем только дескрипторы. Команды записи не отправляются.</span></div>
          : visible.length === 0 ? <div className="empty-state"><Usb size={31} /><strong>{devices.length ? "Ничего не найдено" : "HID-устройства пока не обнаружены"}</strong><span>{devices.length ? "Измени запрос или категорию." : "Подключи периферию и нажми «Сканировать USB / HID»."}</span><button className="secondary-button" onClick={() => void scan()}><RefreshCw size={15} /> Повторить сканирование</button></div>
          : <div className="device-groups">
            {visible.filter((device) => device.support === "identified").length > 0 && <section className="device-group">
              <div className="group-heading"><div><h3>Устройства с определённым названием</h3><p>Windows передала название производителя или модели. Это ещё не означает, что протокол управления поддерживается.</p></div><span>{visible.filter((device) => device.support === "identified").length} шт.</span></div>
              <div className="device-grid">{visible.filter((device) => device.support === "identified").map((device) => renderDeviceCard(device, selected, selectedKey, setSelectedKey))}</div>
            </section>}
            {visible.filter((device) => device.support === "unknown").length > 0 && <section className="device-group other-group">
              <div className="group-heading"><div><h3>Другие HID-устройства</h3><p>У этих интерфейсов нет понятного названия. Поиск по USB ID и заявка на добавление модели появятся в следующем этапе.</p></div><span>{visible.filter((device) => device.support === "unknown").length} шт.</span></div>
              <div className="device-grid">{visible.filter((device) => device.support === "unknown").map((device) => renderDeviceCard(device, selected, selectedKey, setSelectedKey))}</div>
            </section>}
          </div>}
        </section>

        {selected && <section className="details-panel"><div className="details-title"><div><div className="eyebrow">ВЫБРАННОЕ УСТРОЙСТВО</div><h2>{selected.displayName}</h2></div><span className="read-only-tag">РЕЖИМ ОБНАРУЖЕНИЯ</span></div><div className="details-grid"><div><span>ПРОИЗВОДИТЕЛЬ</span><strong>{selected.manufacturerName}</strong></div><div><span>USB VID</span><strong>{hex(selected.vendor_id)}</strong></div><div><span>USB PID</span><strong>{hex(selected.product_id)}</strong></div><div><span>USAGE PAGE / USAGE</span><strong>{selected.usage_page === null ? "—" : hex(selected.usage_page)} / {selected.usage === null ? "—" : hex(selected.usage)}</strong></div><div><span>HID ИНТЕРФЕЙСЫ</span><strong>{selected.interfaceNumbers.join(", ")} ({selected.interfaceCount})</strong></div>
          {selected.cartridge && <>
            <div><span>КАРТОЧКА КАТАЛОГА</span><strong>{selected.cartridge.id}</strong></div>
            <div><span>РОЛЬ USB</span><strong>{selected.matchedUsbId?.role ?? "Не указана"}</strong></div>
            <div><span>ИДЕНТИФИКАЦИЯ</span><strong>{deviceIdentityLabel(selected)}</strong></div>
            <div><span>СТАТУС ПРОТОКОЛА</span><strong>{deviceProtocolLabel(selected)}</strong></div>
          </>}
        </div><div className="notice-row"><ShieldCheck size={16} /><span>{selected.cartridge ? `${selected.cartridge.identification.notes} ${selected.cartridge.protocol.notes}` : "Безопасный режим: программа пока только читает HID-дескрипторы. Настройки устройства не изменяются. HID-интерфейсы с одинаковыми USB ID и названиями объединяются; различение двух одинаковых физических устройств добавим отдельно."}</span></div></section>}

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
