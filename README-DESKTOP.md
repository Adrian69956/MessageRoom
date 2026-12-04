# MessageRoom для Windows

Приложение открывает текущую веб-версию MessageRoom в отдельном окне Electron. Данные и аккаунты остаются в Supabase, сайт продолжает работать отдельно.

## Локальная сборка

Требуется Node.js 22 или новее.

```bash
npm install
npm run dist:win
```

Установщик появится в папке `dist`.

## Автоматическая сборка

В GitHub открой Actions → Build MessageRoom for Windows → Run workflow.
После успешной сборки скачай артефакт MessageRoom-Windows-Installer — внутри будет установщик .exe.

Приложение загружает сайт с https://msgroom.pages.dev/. Для входа в аккаунт требуется интернет.
