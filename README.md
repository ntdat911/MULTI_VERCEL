# MULTIVERCEL (PWA & Android Native APK)

> **Bản quyền**: © 2026 Simon  
> **Kiến trúc**: 100% Client-Side • Chuẩn bảo mật tương tự `MULTI_GITHUB`  
> **File APK**: [MultiVercel.apk](file:///home/simon/vercel%20app/MultiVercel.apk) (Đã biên dịch sẵn)

Dashboard & Ứng dụng Android độc lập quản lý đa tài khoản Vercel, gom toàn bộ ứng dụng và các tên miền (custom domains), tự động theo dõi lượt truy cập (Web Analytics Pageviews & Unique Visitors) trong 7 - 14 ngày.

---

## 🔒 Tính Năng Cốt Lõi

1. **0% Server - 100% Client-Side**:
   - Gọi trực tiếp Vercel REST API thông qua chuẩn CORS (`Access-Control-Allow-Origin: *`).
   - Không có máy chủ trung gian nào có thể tiếp cận hoặc lưu trữ token của bạn.
2. **Bảo Mật AES-GCM 256-bit**:
   - Toàn bộ Vercel Personal Access Tokens được mã hóa bằng **Master Password** (sử dụng thuật toán PBKDF2 100.000 vòng lặp) trước khi ghi vào thiết bị.
   - Khi chưa mở khóa Master Key, toàn bộ dữ liệu ở trạng thái bảo vệ tuyệt đối.
3. **Theo Dõi Tên Miền & Analytics**:
   - Tự động gom danh sách custom domains & production aliases theo từng tài khoản.
   - Thống kê lượt xem (Pageviews) và khách (Visitors) theo thời gian thực.
   - Biểu đồ Timeseries phân bổ lưu lượng truy cập theo ngày.
   - Sao chép tên miền 1-click hoặc mở trực tiếp trên trình duyệt.
4. **Android Native APK & GitHub Actions**:
   - Có sẵn project Android (`android/`) với WebView bảo mật.
   - Tự động biên dịch APK và phát hành lên GitHub Release (`apk-latest`) mỗi khi push code lên GitHub.
   - File APK cài trực tiếp trên điện thoại: `MultiVercel.apk`.

---

## 📱 Cách Cài Đặt & Sử Dụng

### 1. Cài đặt trên Điện Thoại Android (File APK)
- Bạn có thể chuyển file [MultiVercel.apk](file:///home/simon/vercel%20app/MultiVercel.apk) vào điện thoại và mở cài đặt ngay lập tức.
- Hoặc tải bản mới nhất từ tab **Releases** trên GitHub sau khi đẩy code.

### 2. Chạy trên Trình Duyệt Máy Tính (Linux / Windows / Mac)
Khởi chạy web server tĩnh đơn giản:
```bash
python3 -m http.server 8080
```
Truy cập: [http://localhost:8080](http://localhost:8080)

### 3. Đẩy lên GitHub để tự động build APK
```bash
git init
git add .
git commit -m "feat: init MultiVercel with Android APK workflow"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```
Sau khi push, GitHub Actions sẽ tự động chạy workflow `.github/workflows/build-apk.yml`, biên dịch Gradle và đính kèm file `MultiVercel.apk` tại tab **Releases / apk-latest**.

---

## 🔑 Thiết Lập Ban Đầu

1. Khi mở ứng dụng lần đầu, bấm **"Tạo & Khóa Bảo Mật"** để đặt **Master Password** của riêng bạn.
2. Bấm **"➕ Thêm Token"**: Dán Vercel Personal Access Token (tạo tại [https://vercel.com/account/tokens](https://vercel.com/account/tokens)).
3. Bấm **"🔄 Đồng bộ"** để tự động kéo toàn bộ danh sách projects, tên miền và dữ liệu Web Analytics về máy.
