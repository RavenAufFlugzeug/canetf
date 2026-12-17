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

This creates a temporary public link to the app running on this computer.

1. Start the app in one terminal:
   ```bash
   npm run dev
   ```
2. In a second terminal, start the tunnel:
   ```bash
   npx cloudflared tunnel --url http://localhost:3000
   ```
   The first run downloads the tool. Answer `y` if it asks.
3. Find the link it prints, which looks like `https://some-random-words.trycloudflare.com`. Open that link on any device.

**Good to know**
- The link only works while both terminals are running, and your computer must stay on and awake.
- You get a new link every time you start the tunnel.
- Anyone who has the link can open the app, so share it only with people you trust. Press `Ctrl+C` in the tunnel terminal when you're done.
