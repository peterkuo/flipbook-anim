# Flipbook Studio (`flipbook-anim`) 專案交接

> **狀態：本機已驗收提交，待 GH 發布員單線建倉與 Pages 發布**

## 目標與使用情境

- 來源：Top 100 公投榜 #079（攝影設計與繪畫工藝），對標 FlipaClip / RoughAnimator / Procreate Dreams。
- 核心定位：80/20 純淨手繪翻頁動畫本，解決他牌「匯出強制巨大浮水印、多圖層鎖訂閱」痛點，提供極簡時間軸、紅藍洋蔥皮、解鎖 6 圖層、開箱即用 12 幀示範動畫與純本地無浮水印 GIF / 影片（MP4/WebM）/ PNG 精靈圖匯出。
- 目標裝置：全裝置（桌面 `1280×800` 單頁透寫台工作室＋手機 `390×844` 橫向工具列與抽屜式圖層／洋蔥皮面板），支援觸控與觸控筆（Pointer Events 壓感）。

## 使用者已確認的偏好、專案例外及原因

- 2026-12-26 當次授權：直接完成實作、自動化驗收、本機 Git 首次提交、填妥 `tools/directory-names.json`（18 語系）與交接文件（標註待 GH 發布）、登記 Local `catalog.mjs` 並釋放鎖。
- **GH 單線解耦**：本對話**未執行** `gh repo create`、未等待 `gh-throttle.mjs`、未推送 GitHub、未修改 `webApps`。統一交由常駐窗口「**GH 發布員**」單線排隊建倉、推送、啟用 Pages 與投遞 `directory-queue`。
- `Beta` 發表標記：沿用三位數版號 `version.js = v001`，頁首低調顯示 `v001 · Beta`。Beta 期工具介面先做英文＋繁中雙語，其餘 16 語系退回英文；共用說明殼層與公開目錄名稱維持全 18 語系。
- **地區分類**：(C) 可泛化通用工具，**不標記** `data-region`。
- **分享二分（R053）**：屬個人創作工具，主頁維持極簡不放分享按鈕。

## 檔案分工、資料保存、版本與快取機制

- `index.html` / `style.css`：透寫台工作室介面、安全區 `--top-gap`、響應式 RWD（桌機三欄、手機抽屜）、標準 `webapp-kit` Help／Export／Project 對話框、RTL 邏輯屬性。
- `gif.js`：零依賴純 JS GIF89a 動畫編碼器（中位數切割調色盤、可選透明背景、LZW 壓縮、Netscape 循環擴充）。
- `sample.js`：程式生成 12 幀雙圖層手繪「彈跳小球（擠壓伸展、速度線、衝擊灰塵、擺動草叢）」示範動畫，預設停在第 3 幀讓紅藍洋蔥皮一目了然。
- `app.js`：Pointer Events 壓感貝茲平滑繪圖、每層獨立橡皮擦、掃描線油漆桶填色、6 圖層管理、洋蔥皮著色合成、時間軸與播放迴圈、30 步 Undo/Redo、GIF/Video/PNG 匯出、JSON 備份還原。
- `locales.js`：完整 18 語系 `webapp-kit` 殼層文字＋雙語（`en` / `zh-TW`）工具 UI 字串。
- `site.js`：SW 註冊、手動更新保護（`canApplyUpdate()` 檢查 `count === 0` 未儲存變更，且修正鎖定 `#helpDialog`）、GoatCounter 嚴格限定 `https://peterkuo.github.io/flipbook-anim/`。
- `download.js` / `versions.js` / `sw.js`：`Ctrl+S`/`⌘S` 離線單檔下載、按需讀取 `history/index.json`、瀏覽器與安裝版快取雙軌隔離（`sw.js` 已納入 `./gif.js` 與 `./sample.js`）。
- **資料保存**：以 `localStorage` 直呼 `getItem`/`setItem`/`removeItem` 自動暫存（鍵名 `flipbook-anim.project` 與 `flipbook-anim.language`），並具損毀 JSON 自動修復與容量滿提示，加上一鍵 `.flipbook.json` 備份還原。嚴格禁用 `indexedDB`／`sessionStorage`／`fetch(` 於離線核心以確保 `history.mjs` 封存隔離相容。

## 單檔離線版產生與驗收、授權和素材來源

- 離線版由 `node tools/prepare-preview.mjs`（呼叫 `tools/offline.mjs`）內嵌產生 `offline.html`，含完整 MIT 授權與精確白名單回饋連結，無外部 CDN、無統計碼。
- 圖示由 `tools/icons.mjs` 原創程式繪製產生 `icons/app-180.png`、`app-192.png`、`app-512.png`（深松綠背景、翻頁米白畫紙捲角與朱紅彈跳球）。
- 權利與授權見 `docs/RIGHTS.md` 與根目錄 `LICENSE`（MIT，TaiOne）。

## 本次更新的通用偏好與範本同步狀態

- 2026-12-26：自 `webapp-kit` 範本建立（`common.mjs` 產生 `.webapp-kit` 基準與 `docs/WEBAPP-RULES.md` 完整規則快照）。
- 修正 `site.js` 中 `dialog.open` 選擇器為 `document.getElementById('helpDialog') || document.querySelector('dialog')`，避免頁面有多個 `<dialog>` 時誤讀。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態

- **Local 測試清單（`catalog.mjs`）**：已於收尾前執行 `--add flipbook-anim` 與 `--refresh` 登記（見最終回報）。
- **GitHub 公開目錄（`webApps`）**：**尚未登記（待 GH 發布員單線建倉、部署 Pages 並投遞 `directory-queue`）**。
- `tools/directory-names.json`：已填妥全 18 語系自然名稱，待公開清單同步使用。
- 公開清單簡介草稿建議（供 GH 發布員／公關確認）：
  - `en`: Hand-drawn flipbook animation studio with onion skin, 6 unlocked layers, and watermark-free local GIF/Video export.
  - `zh-TW`: 極簡手繪翻頁動畫本，支援紅藍洋蔥皮、解鎖 6 圖層與純本機無浮水印 GIF／影片匯出。

## 本機預覽、測試、建置及發布指令

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
# 於 webapp-kit 執行靜態與無頭瀏覽器通用煙霧檢查
node ../webapp-kit/tools/stability-lint.mjs flipbook-anim
node ../webapp-kit/tools/stability-smoke.mjs flipbook-anim
```

## GitHub 儲存庫、分支、Pages 來源、正式網址

- **狀態**：**待 GH 發布員單線建立與發布**
- 預計儲存庫：`peterkuo/flipbook-anim`（公開）
- 分支與來源：`main` 根目錄（靜態檔案，含 `.nojekyll`）
- 預計正式網址：`https://peterkuo.github.io/flipbook-anim/`
- 建議 GitHub About：`Minimalist hand-drawn flipbook animation studio with onion skin, multi-layer support, and watermark-free local GIF/Video export.`

## 如何查核線上版本與本機待發布內容

- 目前尚無遠端 `origin`，所有實作已於本機 `main` 乾淨提交（`v001 · Beta`）。
- 待 GH 發布員建倉推送並啟用 Pages 後，核對：
  - `https://peterkuo.github.io/flipbook-anim/version.js` 回傳 `const RELEASE = 'v001';`
  - `https://peterkuo.github.io/flipbook-anim/history/index.json` 回傳 `[]`
  - 首頁標題與 `v001 · Beta`、`by TaiOne`、GoatCounter `/flipbook-anim/` 模擬與線上請求。

## 統計、搜尋驗證及索引狀態

- GoatCounter：已配置限定 `https://peterkuo.github.io/flipbook-anim/` 與 `/flipbook-anim/index.html`，單元測試通過。後台入帳待正式上線後獨立核對。
- Google Search Console / 主站 Sitemap：待 GH 發布員首發收錄 `webApps` 後依 R044 流程同步。

## 已測項目與結果、實機待測項目

- **已測項目（本機自動化，2026-12-26 全過）**：
  - `node tools/prepare-preview.mjs`：`Preview v001`（`offline.html` 與來源一致）。
  - `node --test tools/verify.mjs`：19/19 PASS（18 語系殼層與目錄名稱、離線單檔與白名單、SW 雙軌快取、GoatCounter 嚴格隔離、歷史封存相容、零孤兒控件）。
  - `node ../webapp-kit/tools/stability-lint.mjs flipbook-anim`：0 error(s), 0 warn(s)。
  - `node ../webapp-kit/tools/stability-smoke.mjs flipbook-anim`：5/5 gates PASS。
  - 無頭 Edge CDP 實測：無重複 `id`、桌機 `1280×800` 與手機 `390×844` 零水平溢位、主要按鈕 `elementFromPoint` 皆無遮擋、`en`/`zh-TW`/`de`/`ar` RTL 正常、畫布落筆與 Undo/Redo/增刪複畫格/新增圖層/洋蔥皮/播放暫停全過、純 JS GIF89a 輸出有效二進位檔（`GIF89a` + `0x3b`，`320×240` 約 40.9 KB）、`localStorage` 重整保留、`file://offline.html` 互動正常、0 `console.error`/`pageerror`/失敗請求。
  - 視覺複核截圖已修掉 `imageLoading` 併發回呼遺漏（導致首幀空白）與 `svg[hidden]`（導致播放鍵雙圖示疊加），並優化桌機工具列高度與圖示右上角摺角。
- **實機待測項目（待上線或實機掃描確認）**：
  - iPhone / iPad Safari 實機：Apple Pencil 壓感、加入主畫面預填名稱、iOS `MediaRecorder` MP4 實際匯出與相簿儲存、長動畫記憶體壓力。
  - Android Chrome 實機：觸控繪圖順暢度、PWA 安裝、WebM/MP4 匯出。

## 已知限制與下一步

- Beta 期工具 UI 僅先完成 `en` 與 `zh-TW`；其餘 16 語系退回英文，轉正前需補齊並通過 Persona QA。
- `localStorage` 受限於瀏覽器配額（約 5 MB），大量高解析畫格會提示改用 JSON 備份下載。
- 下一步：由「**GH 發布員**」接手單線建倉、推送 `main`、啟用 Pages、線上驗收並投遞 `directory-queue` 同步公開目錄。

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-26T14:29:18.754Z
- **GitHub 儲存庫**：https://github.com/peterkuo/flipbook-anim（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/flipbook-anim/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs flipbook-anim --sync --queue` 投遞至 `webApps` 待合批收錄。

## Wave 2 P0/P1 修繕（v002 · Beta，2026-12-27）
- **手機頁首單行化**：將 `<select id="language">` 移入 `#helpDialog` 頂部、將 `#undoBtn`／`#redoBtn` 移至 `.tool-rail`，手機 `390px` 頁首僅留品牌、`Project`、`Export`、`?` 維持單行。
- **色票熱區與工具列零裁切**：`.swatch-btn` 改以偽元素繪製色圈並擴展透明熱區（手機 `44×44px`），`.tool-rail` 於手機寬度改為自動換行、避免控件 offscreen。
- **移除原生對話框**：`app.js` 3 處 `prompt`／`confirm`（圖層重新命名、載入示範動畫、建立新空白畫布）全數改為自訂 `<dialog id="renameLayerDialog">` 與 `<dialog id="confirmDialog">`。
- **規範合規（R110／R053／R168）**：`#helpDialog` 置於 `<dialog>` 首位；底部補 `#moreApps` 精確連結 `https://peterkuo.github.io/webApps/`（18 語系 `locales.js` 與 `tools/verify.mjs`／`tools/history.mjs` 精確白名單同步）；`#helpDialog` 頂端補 `#helpShareBtn`、`#exportDialog` 匯出結果列補 `#shareBtn`（`data-role="share"`）。
- **驗收**：`verify.mjs` 19/19、`stability-lint` 0 error / 0 warn、`stability-smoke` 8/8 gates；已封存 `history/v001.html`。

## v004 回歸檢查

補足縮放鍵的 44px 透明點擊範圍，驗證中心與四向邊緣。
