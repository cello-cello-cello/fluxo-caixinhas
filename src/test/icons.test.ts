import { describe, expect, it } from 'vitest'
import html from '../../index.html?raw'
import iconGenerator from '../../scripts/generate-icons.mjs?raw'
import viteConfig from '../../vite.config.ts?raw'
import appleIcon from '../../public/apple-touch-icon.png?inline'
import icon192 from '../../public/icon-192.png?inline'
import icon512 from '../../public/icon-512.png?inline'
import maskable192 from '../../public/icon-maskable-192.png?inline'
import maskable512 from '../../public/icon-maskable-512.png?inline'

function pngDimensions(dataUrl: string): [number, number] {
  const binary = atob(dataUrl.slice(dataUrl.indexOf(',') + 1))
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
  return [
    (bytes[16] * 0x1000000) + (bytes[17] * 0x10000) + (bytes[18] * 0x100) + bytes[19],
    (bytes[20] * 0x1000000) + (bytes[21] * 0x10000) + (bytes[22] * 0x100) + bytes[23],
  ]
}

const icons: [string, string, number][] = [
  ['apple-touch-icon.png', appleIcon, 180],
  ['icon-192.png', icon192, 192],
  ['icon-512.png', icon512, 512],
  ['icon-maskable-192.png', maskable192, 192],
  ['icon-maskable-512.png', maskable512, 512],
]

describe('ícones da aplicação', () => {
  it.each(icons)('%s tem %ix%i pixels', (_file, dataUrl, size) => {
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true)
    expect(pngDimensions(dataUrl)).toEqual([size, size])
  })

  it('declara o ícone touch versionado no HTML', () => {
    expect(html).toContain('<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=3" />')
  })

  it('configura o manifest.json com ícones versionados', () => {
    expect(viteConfig).toContain("manifestFilename: 'manifest.json'")
    expect(viteConfig).toContain("src: '/apple-touch-icon.png?v=3', sizes: '180x180'")
    expect(viteConfig).toContain("src: '/icon-192.png?v=3', sizes: '192x192'")
    expect(viteConfig).toContain("src: '/icon-512.png?v=3', sizes: '512x512'")
    expect(viteConfig).toContain("src: '/icon-maskable-192.png?v=3', sizes: '192x192'")
    expect(viteConfig).toContain("src: '/icon-maskable-512.png?v=3', sizes: '512x512'")
    expect(viteConfig).toContain('ignoreURLParametersMatching: [/^v$/]')
  })

  it('mantém o símbolo pequeno sobre fundo azul-marinho sólido', () => {
    expect(iconGenerator).toContain('const navy = [21, 63, 120]')
    expect(iconGenerator).toContain('const scale = 0.53')
    expect(iconGenerator).not.toContain('maskable ? 0.72 : 1')
    expect(iconGenerator).not.toContain('navyEnd')
  })
})
