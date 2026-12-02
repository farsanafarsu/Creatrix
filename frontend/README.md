# CREATRIX frontend

Plain HTML, CSS and JavaScript (ES modules, no framework) with three.js for the 3D hero.
Vite is used only as the dev server and production bundler.

```powershell
npm install
copy .env.example .env      # VITE_API_URL=http://localhost:8000/api
npm run dev                 # http://localhost:5173
npm run build               # static files in dist/
```

- `index.html` is the page shell; `src/main.js` registers the routes and renders into `#app`.
- Pages are functions that build DOM with the small `h()` helper in `src/lib/dom.js`
  (text is always inserted as text, never as HTML).
- Theme tokens live in `src/styles/tokens.css`.
- three.js is loaded lazily (`src/three/`), so the dashboard never downloads it.
