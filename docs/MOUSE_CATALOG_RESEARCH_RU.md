# Исследование каталога игровых мышей

## Источник и метод

В beta preview добавлены 24 новых карточки-кандидата на основе опубликованных device-match записей проекта [libratbag](https://github.com/libratbag/libratbag). Использован pinned commit `f77322f9c8fa3d6ef27685628a5bed8080954ac9`, а не плавающая ссылка на текущую ветку. Лицензия libratbag — MIT.

Использовались только факты идентификации из файлов `.device`: название модели, USB VID/PID и имя указанного backend. Код драйверов, HID-пакеты, алгоритмы обмена, изображения, графика и интерфейсные ресурсы libratbag/Piper не копировались. Это не порт драйверов и не заявление, что устройства на Windows уже управляются.

## Новые карточки

| Модель | USB VID:PID | Upstream backend |
|---|---|---|
| ASUS ROG Gladius II | 0B05:1845 | asus |
| ASUS ROG Pugio | 0B05:1846 | asus |
| ASUS ROG Strix Carry | 0B05:18B4 | asus |
| ASUS ROG Spatha X | 0B05:1979, 0B05:1977 | asus |
| ASUS ROG Chakram | 0B05:18E3, 0B05:18E5 | asus |
| ASUS GX860 Buzzard | 0B05:1816 | asus |
| Logitech G302 | 046D:C07F | hidpp20 |
| Logitech G402 | 046D:C07E | hidpp20 |
| Logitech G403 | 046D:C083 | hidpp20 |
| Logitech G700 | 046D:C06B | hidpp10 |
| Logitech G303 | 046D:C080 | hidpp20 |
| Logitech G900 | 046D:C081, 046D:4053 | hidpp20 |
| Logitech G903 | 046D:C086, 046D:4067 | hidpp20 |
| Logitech G703 | 046D:C087, 046D:4070 | hidpp20 |
| Logitech MX518 | 046D:C08E | hidpp20 |
| Logitech G500 | 046D:C068 | hidpp10 |
| Logitech M500s | 046D:C093 | hidpp20 |
| Logitech M545 | 046D:4052 | hidpp20 |
| Logitech G602 | 046D:402C | hidpp20 |
| ROCCAT Kone XTD | 1E7D:2E22 | roccat |
| Nubwo X7 Spectrum | 258A:0012 | sinowealth_nubwo |
| G.Skill MX-780 | 28DA:3101 | gskill |
| Mars Gaming MM4 | 04D9:FA58 | marsgaming |
| Logitech G303 Shroud Edition | 046D:C097 | hidpp20 |

## Уровни доверия

Все новые карточки имеют `identification.status=candidate` и `protocol.status=unverified`. Профили не содержат Peripheral Hub adapter и capabilities. HID scanner остаётся read-only для этих устройств.

Некоторые идентификаторы могут относиться к отдельному подключению, аппаратной ревизии или беспроводному USB-приёмнику. Совпадение VID/PID само по себе не доказывает точную розничную модель. Перед повышением статуса нужно проверить конкретный экземпляр и его режим подключения, а перед включением записи — изучить точный протокол, сделать allowlist, native encoder, тесты и аппаратную проверку.


## Дополнительные Razer-кандидаты из OpenRazer

В beta preview добавлены 26 отдельных Razer-карточек на основе таблицы устройств в README проекта OpenRazer. Использован pinned commit `d2ef6275b0a4b8accc30df10993dd0c2ed7f26dd`.

| Модель | USB VID:PID |
|---|---|
| Razer DeathAdder V2 | 1532:0084 |
| Razer DeathAdder V2 Pro | 1532:007C, 1532:007D |
| Razer DeathAdder V3 | 1532:00B2 |
| Razer DeathAdder V3 Pro | 1532:00B6, 1532:00B7, 1532:00C2, 1532:00C3 |
| Razer DeathAdder V4 Pro | 1532:00BE, 1532:00BF |
| Razer Viper Ultimate | 1532:007A, 1532:007B |
| Razer Viper V2 Pro | 1532:00A5, 1532:00A6 |
| Razer Viper V3 Pro | 1532:00C0, 1532:00C1 |
| Razer Viper V4 Pro | 1532:00E5, 1532:00E6 |
| Razer Viper Mini | 1532:008A |
| Razer Basilisk V3 | 1532:0099 |
| Razer Basilisk V3 Pro | 1532:00AA, 1532:00AB |
| Razer Basilisk V3 Pro 35K | 1532:00CC, 1532:00CD |
| Razer Naga V2 Pro | 1532:00A7, 1532:00A8 |
| Razer Orochi V2 | 1532:0094, 1532:0095 |
| Razer Cobra Pro | 1532:00AF, 1532:00B0 |
| Razer Basilisk X HyperSpeed | 1532:0083 |
| Razer Basilisk V2 | 1532:0085 |
| Razer Naga Trinity | 1532:0067 |
| Razer Naga X | 1532:0096 |
| Razer Pro Click V2 | 1532:00D0, 1532:00D1 |
| Razer DeathAdder V3 HyperSpeed | 1532:00C4, 1532:00C5 |
| Razer Basilisk V3 X HyperSpeed | 1532:00B9 |
| Razer DeathAdder Essential | 1532:006E |
| Razer DeathAdder Elite | 1532:005C |
| Razer Basilisk | 1532:0064 |

Эти IDs использованы только как факты идентификации из опубликованного списка. OpenRazer — Linux-side project; его запись о поддержке не означает поддержку Peripheral Hub или Windows. Код и драйверы OpenRazer не копировались. Все 26 профилей остаются `candidate` / `unverified`, без адаптера и без write capabilities.

Источник: [OpenRazer README at pinned commit](https://github.com/openrazer/openrazer/blob/d2ef6275b0a4b8accc30df10993dd0c2ed7f26dd/README.md).

## Основной upstream источник

- [libratbag README](https://github.com/libratbag/libratbag/blob/f77322f9c8fa3d6ef27685628a5bed8080954ac9/README.md)
- [libratbag data/devices](https://github.com/libratbag/libratbag/tree/f77322f9c8fa3d6ef27685628a5bed8080954ac9/data/devices)
- [MIT COPYING](https://github.com/libratbag/libratbag/blob/f77322f9c8fa3d6ef27685628a5bed8080954ac9/COPYING)

Piper — графический интерфейс поверх libratbag/ratbagd, а не универсальный Windows HID-протокол. Его GPL-licensed UI/code не переносился. OpenRGB, Solaar и OpenRazer использовались как архитектурные примеры разделения discovery, профилей и model-specific drivers; их реализации и GPL-код не включались в этот MIT-проект.
