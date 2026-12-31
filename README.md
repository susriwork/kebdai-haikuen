# เก็บได้-ให้คืน
เว็บประกาศของหายและของที่เก็บได้ เขตตลิ่งชัน โดยกลุ่มตลิ่งชันอยากอยู่ดี

- หน้าเว็บ: GitHub Pages / ข้อมูลและรูป: Supabase
- `config.js` ที่อยู่ฐานข้อมูลและ publishable key (ห้ามใส่ secret key)
- `supabase/setup.sql` โครงฐานข้อมูลและกติกาสิทธิ์ทั้งหมด
- `admin.html` หลังบ้านสำหรับแอดมิน

เพิ่มแอดมิน: สร้างผู้ใช้ใน Supabase > Authentication > Users แล้วรันใน SQL Editor

```sql
insert into public.admins (user_id) select id from auth.users where email = 'อีเมลแอดมิน';
```
