/** @type {import('tailwindcss').Config} */
module.exports = {
  // Las clases también se generan desde JavaScript (app.js, art.js), por eso se escanean.
  content: ['./frontend/**/*.{html,js}'],
  theme: { extend: {} },
  plugins: [],
};
