# Opening the app on other devices

## On the same Wi-Fi

1. Start the app:
   ```bash
   npm run dev -- -H 0.0.0.0
   ```
2. On the other device, open the **Network** address the command prints, such as `http://192.168.2.24:3000`.

**Page won't load?**
- **The firewall may be blocking it.** Run `sudo ufw allow 3000/tcp` on this computer.
- **The page loads but buttons don't work.** This computer's Wi-Fi address has probably changed. Run `hostname -I`, then put the first address in `allowedDevOrigins` in `next.config.ts`. Restart the app.

## From anywhere (different network)

This opens the app running on this computer at **https://dev.litbox.ca**.

1. Start the app in one terminal:
   ```bash
   npm run dev
   ```
2. In a second terminal, start the tunnel:
   ```bash
   cloudflared tunnel run --url http://localhost:3000 canetf-dev
   ```
3. Open https://dev.litbox.ca on any device.

**Good to know**
- The link only works while both terminals are running, and your computer must stay on and awake.
- Anyone who has the link can open the app. Press `Ctrl+C` in the tunnel terminal when you're done.

**One-time setup** (already done on this computer; repeat on a new one):
```bash
cloudflared tunnel login                         # pick litbox.ca in the browser
cloudflared tunnel create canetf-dev
cloudflared tunnel route dns canetf-dev dev.litbox.ca
```

**Quick link without the domain:** `npx cloudflared tunnel --url http://localhost:3000` prints a random `https://….trycloudflare.com` link, which changes every time.
