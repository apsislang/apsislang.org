# apsislang.org

Official website for the **Apsis** programming language ([https://apsislang.org](https://apsislang.org)).

## Architecture
- **Zero dependencies, zero build step:** Pure semantic HTML5, modern CSS (with native scroll-driven animations & `IntersectionObserver` fallback), vanilla ES module JS, and bespoke SVG orbital branding.
- **SEO & AI Search (AEO) optimized:** Complete Open Graph & Twitter cards, JSON-LD `@graph` (`Organization`, `WebSite`, `SoftwareApplication`, `FAQPage`), `sitemap.xml`, `robots.txt`, `site.webmanifest`, and `llms.txt`.
- **GitHub Pages ready:** Includes `CNAME` (`apsislang.org`) and `.github/workflows/pages.yml` for automatic deployment on push to `main`.

## Local Preview
```bash
python3 -m http.server 8080
# Open http://localhost:8080
```

## Standard library checks

Run `node --test .github/stdlib.test.mjs` to execute the embedded Apsis tests with the playground compiler. The check compares the suites with `docs/std-reference.json` and requires a passing named test for every documented function. Refresh the JSON and `assets/apsis.wasm` from the same compiler revision.
