import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

async function generate() {
  const publicDir = path.join(process.cwd(), 'public');
  const assetsDir = path.join(publicDir, 'assets');

  // 1. Generate 512x512 High-Res App Icon / Emblem for Google Cloud Console & PWA
  const svgPath = path.join(assetsDir, 'logo_vector.svg');
  const svgBuffer = fs.readFileSync(svgPath);

  const outPng512 = path.join(publicDir, 'logo.png');
  const outAssetsPng = path.join(assetsDir, 'logo.png');
  
  await sharp(svgBuffer)
    .resize(512, 512)
    .png({ palette: false, quality: 100 })
    .toFile(outPng512);

  fs.copyFileSync(outPng512, outAssetsPng);

  // 2. Generate 192x192 PNG for PWA / Web App Icon
  const outPng192 = path.join(publicDir, 'logo192.png');
  await sharp(svgBuffer)
    .resize(192, 192)
    .png({ palette: false, quality: 100 })
    .toFile(outPng192);

  // 3. Generate 64x64 Favicon
  const outFavicon = path.join(publicDir, 'favicon.png');
  await sharp(svgBuffer)
    .resize(64, 64)
    .png({ palette: false, quality: 100 })
    .toFile(outFavicon);

  // 4. Generate Standalone 'S' Emblem (512x512) with transparent background
  const sSvgPath = path.join(assetsDir, 'logo_s_only.svg');
  if (fs.existsSync(sSvgPath)) {
    const sSvgBuffer = fs.readFileSync(sSvgPath);
    const outSPng = path.join(publicDir, 'logo_s.png');
    const outAssetsSPng = path.join(assetsDir, 'logo_s.png');
    await sharp(sSvgBuffer)
      .resize(512, 512)
      .png({ palette: false, quality: 100 })
      .toFile(outSPng);
    fs.copyFileSync(outSPng, outAssetsSPng);
  }

  // 5. Generate Full Brand Logo with Text (Horizontal Lockup 1000x300)
  const fullSvgPath = path.join(assetsDir, 'logo_full_vector.svg');
  if (fs.existsSync(fullSvgPath)) {
    const fullSvgBuffer = fs.readFileSync(fullSvgPath);
    const outFullPng = path.join(publicDir, 'logo_full.png');
    const outAssetsFullPng = path.join(assetsDir, 'logo_full.png');
    await sharp(fullSvgBuffer)
      .resize(1000, 300)
      .png({ palette: false, quality: 100 })
      .toFile(outFullPng);
    fs.copyFileSync(outFullPng, outAssetsFullPng);
  }

  console.log('Successfully generated official logo.png (512x512), logo_full.png (1000x300), logo192.png, and favicon.png with TrueColor 32-bit RGBA');
}

generate().catch(console.error);
