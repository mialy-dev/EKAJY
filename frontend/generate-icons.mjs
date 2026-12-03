import sharp from 'sharp';
import { readFileSync } from 'fs';

const logo = readFileSync('./src/assets/logo2.PNG');

await sharp(logo).resize(192, 192).png().toFile('./public/icons/icon-192.png');
await sharp(logo).resize(512, 512).png().toFile('./public/icons/icon-512.png');

console.log('✅ Icônes générées : icon-192.png et icon-512.png');
