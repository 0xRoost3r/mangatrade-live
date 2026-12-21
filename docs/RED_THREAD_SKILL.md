# Skill Spec: Molten Thread Close All (`redthread`)

Tài liệu bàn giao để port hiệu ứng **Chỉ Nóng Chảy (Close All Finisher)** sang repo khác (ví dụ OMT).

## 1. Hành vi tổng quan

Khi kích hoạt **Close All** (hoặc preview bằng phím `Z` khi chọn skill `redthread`):

1. **Fly-out (`0 → 340ms`):** Icon bot bay vút ra **góc trái trên cùng** của chart (`x = 52px`, `y = 96px`, nằm dưới hộp legend ticker để không che giá/nến) với transition `duration-300 ease-out`.
2. **Pha 1 — Tung nhiều sợi chỉ & quấn chặt (`progress 0.00 → 0.40`):**
   - Gemini bot **bắn tỏa ra nhiều sợi chỉ riêng biệt (1 sợi / 1 vị thế đang mở)** trực tiếp từ góc trái trên `(botX, botY)` đến từng `target` (`Bot → Pos 1`, `Bot → Pos 2`, ... — **không nối chuỗi daisy-chain**), tách góc cong quạt nhẹ (`fanOffset = (idx - (n-1)/2) * 16`) và lệch nhịp nhỏ (`stagger = idx * 0.055`) để nhìn rõ từng sợi khi mở nhiều lệnh.
   - Tại mỗi vị thế, **2 vòng xoắn** siết chặt dần (`rx: 38px → 15px`, `ry = rx * 0.44`).
   - Có vignette mờ nhẹ + tàn lửa bay thưa (giới hạn particle).
3. **Pha 2 — Giật điện (`progress 0.40 → 0.63`):**
   - Tia sét fractal nhẹ (`depth = 3`) phóng dọc theo sợi chỉ và quấn quanh từng vị thế đang bị trói.
   - Các vòng xoắn rung nhẹ (`vibX/vibY ±2px`).
4. **Pha 3 — Nổ tung đồng loạt (`progress 0.63 → 1.00`):**
   - Kích hoạt **1 lần duy nhất** (`st.detonated = true`): chớp sáng màn hình, 2 vòng sóng xung kích + tia lửa/mảnh vỡ + `36` speed lines tại tất cả vị thế cùng lúc.
   - Sợi chỉ đứt và mờ dần, bot quay về vị trí chờ.

## 2. Màu sắc tự động theo chiều lệnh (`BUY` / `SELL`)

| Chiều lệnh | Tên Cut-In Banner | `edge` (viền) | `outer` | `mid` | `core` | `shock` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`BUY`** | `THANH TI NÓNG CHẢY` (`熔鉄の青糸・爆雷`) | `#022C1D` | `#00E676` | `#69F0AE` | `#EEFFF6` | `#38BDF8` |
| **`SELL`** | `HUYẾT TI NÓNG CHẢY` (`熔鉄の赤糸・爆雷`) | `#3B0707` | `#FF2D20` | `#FF7A18` | `#FFF4D6` | `#FDE047` |

- Mỗi đoạn chỉ nối và mỗi vòng xoắn lấy đúng màu theo `target.side` của vị thế đó (nếu mở lẫn cả `BUY` và `SELL` thì mỗi vị thế mang màu riêng).
- Banner Cut-In lấy màu theo `isBuy` của vị thế chính.

## 3. Tối ưu chống lag (bắt buộc giữ)

- **Không dùng `ctx.shadowBlur`** trong hàm vẽ sợi chỉ `drawMoltenThreadPath`. Thay bằng 4 stroke mảnh chồng lớp:
  1. Viền tối (`edge`, `3.8 * widthScale`, `alpha * 0.72`) — giúp chỉ nổi rõ trên cả nền sáng lẫn tối.
  2. Lớp halo ngoài (`outer`, `4.6 * widthScale`, `alpha * 0.42`, `lighter`).
  3. Lớp nhiệt giữa (`mid`, `2.0 * widthScale`, `alpha * 0.92`).
  4. Lõi trắng mảnh (`core`, `0.95 * widthScale`, `alpha`).
- Giữ **`depth = 3`** cho tia sét `generateFractalBolt` (không dùng `4–5`).
- Giới hạn particle: tối đa `2` vòng xoắn/vị thế, ember spawn chỉ chạy khi `sparks.length < 110`, vụ nổ tối đa `84` tia lửa chia đều theo số vị thế, `36` speed lines.
- Timing tổng:
  - Canvas strike `durationMs = 1520`
  - Overlay `flyDelayMs = 340`, `zapEndMs = 1860`, `idleEndMs = 2260`.

## 4. Âm thanh Web Audio 3 pha (`playSkillFx('redthread')`)

- **Pha 1 (`delay 0.00–0.05s`):** Tiếng rút dây thép nung + xì nhiệt (`triangle 1950→2900Hz`, `highpass noise 4200→2400Hz`).
- **Pha 2 (`delay 0.56–0.64s`):** Dòng điện phóng dọc dây (`square 1450→3600Hz` có distortion + `bandpass crackle`).
- **Pha 3 (`delay 0.94s`):** Tiếng nổ sub-bass trầm (`140→26Hz`) + `lowpass/bandpass` vỡ mảnh.
- Hỗ trợ thả file riêng `public/sfx/redthread.(mp3|wav|ogg)`, thiếu file tự fallback về synth.

## 4B. Hiệu ứng kèm theo khi gồng lỗ (`Floating P/L < 0`)

- Đã thay trạng thái sợ hãi (`NERVOUS` / chạy loạn / giọt mồ hôi) bằng **`GỒNG LỖ!` try-hard**:
  - Chuyển động bám trụ rung gồng (`tryHardStrain`), dấu gân nổi đỏ–vàng (`veinPulse`), khí lửa bốc lên (`▲` / `🔥`), viền medallion cam–vàng–đỏ.
  - Tem góc trái dưới: `🔥 GỒNG LỖ -$X.XX! TRY HARD!!`.
  - Tham chiếu CSS tại `src/index.css` và markup tại `src/components/GrokBotZapOverlay.tsx`.

## 5. Checklist port sang repo OMT (từ codebase này)

Copy/tham chiếu trực tiếp 5 file sau:

1. `src/types/trading.ts` — thêm `'redthread'` vào union `FlashSkill`.
2. `src/components/AnimeVfxCanvas.tsx` — copy `THREAD_PALETTE`, `drawMoltenThreadPath`, cờ `detonated?: boolean`, nhánh khởi tạo `redthread` (hoãn flash đến pha 3), và nhánh render 3 pha trong vòng `requestAnimationFrame`.
3. `src/components/GrokBotZapOverlay.tsx` — copy:
   - metadata `redthread` trong `FLASH_SKILL_META`,
   - logic đổi màu/tên động `BUY` (xanh) / `SELL` (đỏ),
   - `chosen = 'redthread'` khi `zapEvent.mode === 'closeAll'`,
   - `flyToTopLeft = isAttacking && (isCloseAll || resolvedSkill === 'redthread')` với `(52, 96)` và `duration-300`,
   - timing `flyDelayMs = 340`, `zapEndMs = 1860`, `idleEndMs = 2260`.
4. `src/utils/sound.ts` — thêm `'redthread'` vào `SKILL_LIST` và case `'redthread'` trong `playSkillFx`.
5. `src/components/ControlDrawer.tsx` — thêm `{ id: 'redthread', label: 'Chỉ Đỏ (Close All)' }` để test trực tiếp.

## 6. Cách kiểm tra sau khi port

1. Mở 2–4 lệnh `BUY` (hoặc `SELL`, hoặc lẫn cả hai).
2. Kích hoạt **Close All** (hoặc chọn `Chỉ Đỏ (Close All)` trong Settings rồi nhấn `Z`).
3. Xác nhận:
   - Bot bay mượt lên góc trái trên trước khi bắn chỉ (không che legend giá).
   - Sợi chỉ mỏng, nét, 60fps không giật lag.
   - Đúng màu (`BUY` xanh, `SELL` đỏ), đủ 3 pha (quấn → giật điện → nổ tung) và dọn sạch canvas khi kết thúc.
