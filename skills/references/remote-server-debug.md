# Remote Server Debug — Session Reference (2026-09-09)

Source: session debugging path for multi-layer server issue (SSL/Nginx/port/firewall/build-sync).

## Tight loop command

```bash
ls /etc/letsencrypt/live/<domain>/fullchain.pem  # cert
ufw status | grep <port>; ss -tlnp | grep <port>  # firewall + listen
nginx -t && systemctl reload nginx  # config
curl -k -I https://127.0.0.1:<port>/  # local access (bypasses DNS/firewall)
curl -k -v --connect-to <domain>:<port>:<IP>:<port> https://<domain>:<port>/  # direct IP
ls <build-dir>/index.html  # static build presence
```

## Pitfalls discovered this session

- `cd backend` fails remotely when pwd=/root; use absolute paths (`/abs/path/to/backend`).
- Security group rule submitted in console is NOT the same as applied to instance; verify in console (not just CLI `ufw`).
- Build sync missing (`frontend/dist/` absent remotely) causes `404`/`Cannot GET /`; fix via `rsync` or `npm run build` on server, then update `nginx` `root` + `try_files`.
- SPA `try_files $uri $uri/ /index.html;` is required; without it `curl /` returns `404` even when `index.html` exists.
