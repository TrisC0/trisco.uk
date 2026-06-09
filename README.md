# trisco.uk

A retro CRT-style single-page site with interactive terminal windows. Pure
static HTML/CSS/JS — no build step, no backend.

## Files

- `index.html`  – page shell with four CRT windows
- `style.css`   – phosphor / scanline / vignette styling
- `terminal.js` – command engine, history, streaming panes, matrix rain
- `CNAME`       – GitHub Pages custom domain
- `.nojekyll`   – tells Pages to serve files verbatim

## Run locally

Open `index.html` directly, or:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Deploy on GitHub Pages

1. Push the branch and merge to `main`.
2. Repo **Settings → Pages**:
   - **Source**: *Deploy from a branch*
   - **Branch**: `main` / `(root)`
3. Under **Custom domain** enter `trisco.uk`, save, and tick
   **Enforce HTTPS** once the cert is issued.

## Point a GoDaddy domain at GitHub Pages

In GoDaddy → **My Products → DNS → Manage** for `trisco.uk`:

### Apex (`trisco.uk`) — four `A` records to GitHub Pages

| Type | Name | Value           | TTL  |
| ---- | ---- | --------------- | ---- |
| A    | @    | 185.199.108.153 | 600  |
| A    | @    | 185.199.109.153 | 600  |
| A    | @    | 185.199.110.153 | 600  |
| A    | @    | 185.199.111.153 | 600  |

(Optionally add `AAAA` records too for IPv6:
`2606:50c0:8000::153`, `2606:50c0:8001::153`,
`2606:50c0:8002::153`, `2606:50c0:8003::153`.)

### `www` subdomain — one `CNAME`

| Type  | Name | Value             | TTL  |
| ----- | ---- | ----------------- | ---- |
| CNAME | www  | trisc0.github.io. | 600  |

### Then in GoDaddy

- Delete any existing **Parked / Forwarding** A records that point at GoDaddy
  parking IPs, otherwise the apex records won't resolve to Pages.
- Disable domain forwarding for `trisco.uk` if it's on.

### Verify

```sh
dig +short trisco.uk         # should list the four 185.199.108-111.153 IPs
dig +short www.trisco.uk     # should resolve to trisc0.github.io.
```

Propagation: usually minutes, sometimes a few hours. GitHub Pages will then
provision an SSL cert automatically — tick **Enforce HTTPS** afterwards.

## Try it

Open the page and type `help` in the main window. Highlights:

- `neofetch`, `matrix`, `theme amber|blue|red|white`
- `calc (1+2)*3^4`, `sha256 hello`, `base64 hi`, `uuid`
- `roll 2d20`, `flip`, `random 1 100`, `binary 42`, `hex 255`
- `cowsay moo`, `ascii hello`, `fortune`, `joke`, `coffee`
- `ls`, `cat about.txt`, `tree`, `history`
- arrow ↑/↓ for history, `Tab` for completion, `Ctrl-L` to clear
