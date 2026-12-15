/** @type {import('next').NextConfig} */
// Sprint 00.1 (P-02): `typescript.ignoreBuildErrors` removido. O `next build`
// volta a executar a checagem de tipos e falha com qualquer erro de TypeScript.
// Não reintroduzir essa opção nem equivalentes (ver docs/TESTES.md §8).
const nextConfig = {
  images: {
    unoptimized: true,
  },
  devIndicators: false
}

export default nextConfig
