// Mock OFFLINE das respostas do Google Fonts para `next build` em ambientes sem
// acesso a fonts.googleapis.com (sandbox/CI isolado). Não é usado em produção.
// Ativado somente via: NEXT_FONT_GOOGLE_MOCKED_RESPONSES=<caminho deste arquivo>
// Mecanismo suportado pelo Next.js (@next/font: fetch-css-from-google-fonts).
// A fonte final cai no fallback do sistema; o objetivo é apenas validar a
// compilação. A validação visual de tipografia exige build com rede.

const port = process.env.POLYCITY_FONT_MOCK_PORT || "4599"
const fontFile = `http://127.0.0.1:${port}/placeholder.woff2`

function css(family) {
  return `/* latin */
@font-face {
  font-family: '${family}';
  font-style: normal;
  font-weight: 100 900;
  font-display: swap;
  src: url(${fontFile}) format('woff2');
  unicode-range: U+0000-00FF;
}
`
}

module.exports = {
  "https://fonts.googleapis.com/css2?family=Inter:wght@100..900&display=swap": css("Inter"),
  "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300..700&display=swap": css("Space Grotesk"),
}
