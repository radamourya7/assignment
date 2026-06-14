/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                background: '#0f172a', /* Deep slate */
                surface: '#1e293b',
                primary: '#3b82f6',    /* Vibrant blue */
                accent: '#8b5cf6',     /* Purple */
            }
        },
    },
    plugins: [],
}
