# M/N (Maa Ka Nasta) - Tilkut store

Chalane ke liye (Node 22.13+):
1. `.env.example` ko `.env` naam se copy karein, apna UPI_ID, ADMIN_PASSWORD, WHATSAPP bharein.
2. `npm run dev` chalayein, phir http://localhost:3000 (admin: /admin).

Zaroori baatein
- Saara data (orders, products, upload ki hui photos) `data/` folder me rehta hai. Deploy karte waqt host par persistent disk lagayein aur `DATA_DIR` usi par set karein, warna restart par orders mit sakte hain. `data/` ko git me na daalein (.gitignore me hai).
- Live par `NODE_ENV=production`, `ADMIN_PASSWORD` (8+ akshar) aur asli `UPI_ID` zaroor set karein.
- Stock grams me hota hai (20000 = 20 kg). Admin me kg me bharein.
- Product photos: `public/images/<product>.jpg` (main) aur `public/images/gallery/` (baaki). Admin se nayi photo upload karne par wo main photo ban jaati hai.
- Payment direct UPI se hota hai. Customer UTR dalta hai; order tabhi confirm hota hai jab aap admin me "Payment received, verify" dabate hain. 24 ghante me bina payment proof wale orders khud cancel hokar stock wapas jod dete hain.
