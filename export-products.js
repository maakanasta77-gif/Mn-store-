// Writes public/products.json from your live database (used by the GitHub Pages / no-server catalogue).
// Run:  node export-products.js   (uses DATA_DIR or ./data)
const {DatabaseSync}=require('node:sqlite'),fs=require('fs'),path=require('path');
const D=process.env.DATA_DIR||path.join(__dirname,'data'),rel=u=>u&&!/^(https?:|data:)/.test(u)?u.replace(/^\//,''):u;
const db=new DatabaseSync(D+'/shop.db');
const P=db.prepare('select * from products order by id').all().map(p=>({id:p.id,name:p.name,category:p.category,description:p.description,emoji:p.emoji,image:rel(p.image),gallery:JSON.parse(p.gallery||'[]').map(rel),stock:p.stock,featured:p.featured,discount:p.discount,p100:p.p100,p250:p.p250,p500:p.p500,p1000:p.p1000}));
fs.writeFileSync(path.join(__dirname,'public','products.json'),JSON.stringify(P,null,1));console.log('Wrote public/products.json with',P.length,'products');
