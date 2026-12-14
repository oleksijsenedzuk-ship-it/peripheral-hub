# Запуск Peripheral Hub на Windows

## 1. Установи инструменты

- Node.js LTS: https://nodejs.org/
- Rust stable: https://rustup.rs/
- Visual Studio Build Tools: workload **Desktop development with C++**
- WebView2 Runtime (обычно уже есть в Windows 11)

Подробно: https://v2.tauri.app/start/prerequisites/

## 2. Запуск приложения

Открой PowerShell в распакованной папке проекта и выполни:

```powershell
npm install
npm run tauri -- dev
```

## 3. Сборка установщика EXE

```powershell
npm run tauri -- build
```

Найти установщик:

```powershell
Get-ChildItem .\src-tauri\target\release\bundle\nsis\ -Filter *.exe
```

## 4. Публикация в свой GitHub

Создай на GitHub пустой репозиторий с именем `peripheral-hub` (не добавляй README, license или .gitignore, потому что они уже есть в проекте). Затем из PowerShell внутри папки проекта выполни, заменив `YOUR_USERNAME` на свой логин:

```powershell
git init
git add .
git commit -m "Initial Peripheral Hub MVP scaffold"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/peripheral-hub.git
git push -u origin main
```

После push открой вкладку **Actions** репозитория. Workflow соберёт Windows NSIS installer и приложит его к результатам запуска как artifact. Его можно скачать в карточке workflow run.

## Что уже работает

- Окно Tauri + современный тёмный React UI.
- Rust перечисляет HID-интерфейсы и показывает VID/PID, производителя, название и usage.
- Фильтры категорий и поиск.

## Что пока НЕ работает

- Отправка RGB/DPI/макрос-команд.
- Запись профилей во встроенную память.
- USB Sniffer.

Эти функции включим после захвата и проверки реального протокола твоих устройств. Сейчас программа ничего не записывает в периферию.
