# 11月英文複習

給小孩在 iPad 上用的英文練習頁。單一檔案 `index.html`，無外部資源，iPad 白名單只需 `ningchencontact.github.io`。

## 內容

分頁切換四組進度：

- **學校 Unit 3**：pen、pencil、marker、eraser、book、ruler；Is this your pencil?；主詞與所有格
- **學校 Unit 4**（12 月新增）：box、chair、desk、in、on、under；Where's the eraser? It's under the chair. / Where are the books? They're in the box.。題目大多看圖作答，圖片由程式畫成 SVG（`PIC`），不用外部圖檔
- **安親班 Unit 3**：watch a movie 等四個片語；He's / He isn't / They're / They aren't
- **安親班 Unit 4**：sandwich、hot dog、soup、pancake、juice，12 月加 hamburger、french fries、salad、milkshake、yogurt（`C4_F2`）；What day…?；has / have、doesn't / don't、some / any

每組四種練習：單字、句型、縮寫、紙上聽寫。縮寫是重點（補撇、長短式互換、找錯、They're / Their / There）。

規則：每回 5 題；不到 1 秒就按不算分（`TOO_FAST = 1000`）；第一次答錯先給提示再試一次，**重試時選項、字卡位置不變**；不用紅色。進度存在該台 iPad，localStorage 前綴 `kid2_nov_`。

## 如何更新

1. 編輯 `index.html`：題庫在 `學校 Unit 3`、`學校 Unit 4`、`安親班 Unit 3`、`安親班 Unit 4` 四個區塊，改文字即可。新單元請複製區塊並加進 `UNITS`。新單字請加在清單最後面，舊的錯題紀錄才不會對到別題。
2. 執行自動檢查（見下方），再用瀏覽器開啟看一下新題目。
3. 推到 main：

   ```
   git add index.html
   git commit -m "更新題庫"
   git push origin main
   ```
4. 等 GitHub Pages 更新約 1～2 分鐘，iPad 重新整理。

太快作答的秒數在檔案開頭的 `TOO_FAST`（毫秒）。要改的話，`tests/pages.json` 的 `tooFast` 也要一起改。

## 自動檢查

每次推到 main，GitHub Actions 會執行 `tests/check.mjs`，把每一題實際作答一次：答對、第一次答錯出現提示、重試時位置不變、訂正。也會檢查 `tip`、挖空位置、選項重複、每個入口 5 題、localStorage 名稱、外部資源和 1 秒鎖定。

在電腦上執行（需要 Node 和 Google Chrome）：

```
npm install --no-save playwright-core
node tests/check.mjs
```

Pages 的 Source 設為「GitHub Actions」時，檢查通過才會更新網頁；設為「Deploy from a branch」時，檢查只會顯示結果，不會擋下更新。
