// Generate PWA icons (192x192 and 512x512) from a simple SVG
import sharp from 'sharp'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const svg = `
<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg">
  <rect width="512" height="512" rx="96" fill="#ea580c"/>
  <text x="256" y="290" font-size="260" text-anchor="middle" fill="white" font-family="Arial, sans-serif" font-weight="bold">FP</text>
</svg>
`

async function main() {
  const outDir = path.join(__dirname, '..', 'public')
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true })

  await sharp(Buffer.from(svg)).resize(192, 192).png().toFile(path.join(outDir, 'icon-192.png'))
  await sharp(Buffer.from(svg)).resize(512, 512).png().toFile(path.join(outDir, 'icon-512.png'))

  console.warn('Generated icon-192.png and icon-512.png')
}

main().catch((err) => console.error('Failed:', err))
