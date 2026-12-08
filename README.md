# MiniEventDJ Mobile (PWA & Android APK)

Phiên bản tối ưu cho điện thoại cảm ứng của **MiniEventDJ**, giữ trọn phong cách tối giản trắng–đen, 16 kênh cue sự kiện, 2 deck crossfade, tự bỏ khoảng lặng (Auto Trim), Stereo VU Meter 20 vạch (cảnh báo đỏ từ 70%), Equalizer 5 băng tần và trình cắt nhạc A/B offline.

## Chạy phát triển & kiểm thử
```bash
npm install
npm run dev
npm run build
npx tsx --test src/audio/audioControlLogic.test.ts
```

## Đẩy mã nguồn lên GitHub & tự động build file APK
Workflow `.github/workflows/build-apk.yml` đã được cấu hình sẵn với **Capacitor Android**. Chỉ cần đẩy mã nguồn lên nhánh `main` của `https://github.com/LeQuangAnhCT/minievenApp.git`:

```bash
git init
git add .
git commit -m "MiniEventDJ Mobile PWA & Android APK"
git branch -M main
git remote add origin https://github.com/LeQuangAnhCT/minievenApp.git
git push -u origin main
```

Sau khi push, GitHub Actions sẽ tự động build file `app-debug.apk` và đăng trong mục **Actions → Artifacts** và **Releases** của repository.
