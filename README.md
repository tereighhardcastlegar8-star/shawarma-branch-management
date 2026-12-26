# Shawarma Restaurant Branch Management System

نظام متكامل لإدارة فروع مطعم شاورما (Monorepo):
1. **Backend API (`backend/`)**: Node.js + Express + TypeScript + PostgreSQL (Prisma) + Socket.IO + `node-cron` (حذف تلقائي للبيانات الأقدم من 60 يوماً يومياً في منتصف الليل).
2. **Admin Web Dashboard (`admin-web/`)**: React + Vite + Tailwind CSS + Recharts + Socket.IO (يدعم العربية RTL، الروسية LTR، والإنجليزية LTR).
3. **Branch Android App (`android-app/`)**: Flutter Material 3 Android App (يدعم العربية RTL، الروسية LTR، والإنجليزية LTR، حفظ الجلسة، طلبات البازة بـ 4 تصنيفات، وإغلاق الكاشير اليومي).

---

## خطوات التشغيل والنشر على سيرفر Ubuntu VPS

### 1. تثبيت Docker و Docker Compose على Ubuntu
```bash
sudo apt update && sudo apt install -y git curl
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
```

### 2. إعداد المتغيرات البيئية
```bash
cp .env.example .env
nano .env   # عدّل كلمات المرور و JWT_SECRET وبيانات تيليجرام
```

### 3. تشغيل النظام بالكامل عبر Docker Compose
```bash
docker compose up -d --build
```
سيقوم النظام تلقائياً بـ:
- تشغيل قاعدة بيانات PostgreSQL.
- إنشاء الجداول وزرع البيانات الأولية (المشرف `admin` + الفروع التجريبية `branch1`, `branch2` + التصنيفات الـ 4 وجميع المواد الـ 48).
- تشغيل لوحة تحكم المدير على المنفذ `80` (عبر Nginx).
- تفعيل مهمة التنظيف التلقائي (`RETENTION_DAYS=60`) يومياً الساعة `00:00`.

### 4. تفعيل شهادة SSL (HTTPS) مجانية عبر Certbot
```bash
mkdir -p nginx/certs nginx/certbot
docker run --rm -v $(pwd)/nginx/certs:/etc/letsencrypt -v $(pwd)/nginx/certbot:/var/www/certbot certbot/certbot certonly --webroot -w /var/www/certbot -d your-domain.com
```
بعدها قم بإزالة التعليق `#` عن قسم HTTPS في `nginx/nginx.conf` وأعد تشغيل Nginx:
```bash
docker compose restart nginx
```

### 5. بناء ملف APK لتطبيق الأندرويد
```bash
cd android-app
flutter pub get
flutter build apk --release
```
ستجد ملف APK الجاهز في:
`android-app/build/app/outputs/flutter-apk/app-release.apk`
