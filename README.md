# LottoRank

เว็บจัดอันดับเลข 2 ตัว (บน / ล่าง / บน+ล่าง) จากสถิติผลสลากกินแบ่งรัฐบาลย้อนหลังตั้งแต่ปี 2553 ใส่งบแล้วระบบจะแบ่งเงินซื้อให้ อันดับสูงได้เงินมากกว่า ซื้อเลขคู่กับเลขกลับ และคัดลอกโพยไปส่งต่อได้

> สถิติจากผลย้อนหลังเพื่อศึกษาข้อมูล ผลแต่ละงวดสุ่มแยกกัน การจัดอันดับไม่ได้เพิ่มโอกาสถูกรางวัล

- ข้อมูลผลรางวัล: ระบบของสำนักงานสลากกินแบ่งรัฐบาล (`glo.or.th`)
- เอกสารออกแบบ: [docs/superpowers/specs/2026-12-17-lottery-ranking-site-design.md](docs/superpowers/specs/2026-12-17-lottery-ranking-site-design.md)

## เปิดดูในเครื่อง

ต้องมี Node.js 22 ขึ้นไป (ไม่ต้องติดตั้งแพ็กเกจเพิ่ม)

```bash
npm run serve      # เปิด http://localhost:8080/
npm test           # รันชุดทดสอบ
```

## ข้อมูลอัปเดตอย่างไร

- **ไฟล์ข้อมูล:** `data/draws.json` เก็บผลทุกงวดตั้งแต่ 1 มี.ค. 2553
- **อัปเดตอัตโนมัติ:** GitHub Actions (`.github/workflows/update-data.yml`) รัน `scripts/update.mjs` ทุกวันเวลา 16:30, 17:30 และ 20:00 น.
  - สคริปต์ถามผลงวดล่าสุดจากสำนักงานสลากฯ ถ้ามีงวดใหม่และผลครบทุกรางวัล จะบันทึกลงไฟล์แล้ว commit ให้เอง
  - ระหว่างถ่ายทอดสด ผลยังไม่ครบ สคริปต์จะยังไม่บันทึก รอบถัดไปจะเก็บให้
- **อัปเดตเองด้วยมือ:** `npm run update`

### เมื่อสำนักงานสลากฯ ประกาศเลื่อนวันออกรางวัล

แก้ไฟล์ `data/schedule.json` (แก้บนเว็บ GitHub ได้เลย) โดยใส่วันที่ออกจริงในรูปแบบ ค.ศ. `YYYY-MM-DD`:

```json
{ "draws": ["2026-12-17", "2027-01-02"] }
```

- วันที่ในไฟล์นี้จะแทนวันปกติในครึ่งเดือนเดียวกัน เช่น `2026-12-17` แทน 16 ธ.ค.
- ถ้าไม่ได้ใส่ เว็บจะเดาตามกฎ: วันที่ 1 และ 16, ปีใหม่ → 2 ม.ค., วันครู → 17 ม.ค., วันแรงงาน → 2 พ.ค.
- ถ้าหวยออกวันอื่นจริง ๆ ระบบจะใช้วันที่ออกจริงจากผลรางวัลให้เอง

### ถ้า GitHub Actions ดึงข้อมูลไม่ได้ (ระบบทางการบล็อก)

ให้รันสคริปต์เดียวกันจากคอมพิวเตอร์ของคุณแล้ว push ขึ้น GitHub:

```bash
npm run update
git add data/draws.json
git commit -m "data: update draw results"
git push
```

**ตั้งให้รันเองทุกวันบน Windows (Task Scheduler):**
1. เปิด **Task Scheduler** → **Create Basic Task…** → ตั้งชื่อ `LottoRank update`
2. **Trigger:** Daily เวลา 17:30 (สร้างอีก task หนึ่งสำหรับ 20:00 ได้)
3. **Action:** Start a program
   - Program/script: `cmd.exe`
   - Add arguments: `/c node scripts\update.mjs && git add data\draws.json && git commit -m "data: update draw results" && git push`
   - Start in: โฟลเดอร์ของโปรเจกต์นี้ เช่น `C:\Users\<ชื่อผู้ใช้>\Desktop\lottery`
4. คอมต้องเปิดอยู่และล็อกอิน git ไว้แล้ว (push ได้โดยไม่ต้องใส่รหัส)

ระหว่างที่ข้อมูลยังไม่อัปเดต หน้าเว็บจะขึ้นป้าย "รอผล · อาจเลื่อนวัน" และถ้าเลยวันงวดมาเกิน 1 วันจะขึ้น "⚠ ข้อมูลอาจยังไม่อัปเดต"

## นำขึ้น GitHub Pages

1. สร้าง repository แบบ **Public** ที่ https://github.com/new (ไม่ต้องติ๊กสร้าง README)
2. push โค้ดขึ้นไป:
   ```bash
   git remote add origin https://github.com/<ชื่อผู้ใช้>/<ชื่อ-repo>.git
   git push -u origin main
   ```
3. ที่ repo: **Settings → Pages** → Source: **Deploy from a branch** → `main` / `/ (root)` → Save
4. **Settings → Actions → General → Workflow permissions** → เลือก **Read and write permissions** → Save
5. **Actions → update-data → Run workflow** เพื่อทดสอบว่าดึงข้อมูลได้
6. เปิดเว็บที่ `https://<ชื่อผู้ใช้>.github.io/<ชื่อ-repo>/`

## โครงสร้างโปรเจกต์

| ไฟล์ | หน้าที่ |
|---|---|
| `index.html`, `src/styles.css`, `src/app.js` | หน้าเว็บ |
| `src/lib/dates.js` | วันงวด, แท็บ, วันที่แบบไทย |
| `src/lib/stats.js` | การจัดอันดับแบบผสม (มาแรง / ค้าง / ตามวัน) |
| `src/lib/allocate.js`, `src/lib/slip.js` | การแบ่งเงิน และข้อความโพย |
| `src/lib/panels.js` | ข้อมูลส่วนสถิติ |
| `src/lib/glo.js` | อ่านผลจากระบบสำนักงานสลากฯ |
| `src/ui/*` | การแสดงผล และการจำค่าตั้งค่า |
| `scripts/update.mjs` | อัปเดตข้อมูลงวดใหม่ |
| `scripts/backfill.mjs` | ดึงผลย้อนหลังทั้งหมด (ใช้ครั้งแรก) |
| `test/` | ชุดทดสอบ (`npm test`) |
