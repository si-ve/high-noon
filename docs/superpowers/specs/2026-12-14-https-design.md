# HTTPS – design

## Intent
Browsers keep some things for secure pages: tilt aiming, microphone, offline storage, WebGPU, staying awake. The game is served over plain HTTP, so none of them can be used. Make HTTPS possible so those mechanics can be built later.

## Goals
- The server speaks HTTPS and WSS when it has a certificate.
- Without a certificate nothing changes.
- The printed address, the QR codes and a typed address without `https://` still work.

## Non-goals
Any of the new mechanics. Publishing the game on the internet.

## Approaches to the certificate (open: the host decides)
| Route | Players see | Needs |
|---|---|---|
| Self-signed | a warning to click through, once per device | nothing; iPhones may still refuse the game's connection |
| Own domain + public certificate | nothing | a domain, internet at the event, renewal; some routers block names that point into the LAN |
| Own certificate authority | nothing | installing it on every device |
| Tunnel (e.g. Cloudflare) | nothing | internet; all traffic leaves the LAN, more delay |

The server takes any certificate as two files, so this choice does not change the server.

## Design
- `data/tls/cert.pem` and `data/tls/key.pem` switch HTTPS on. `data/` is not in git, so the key cannot be published by accident.
- One port for both: a connection that starts a TLS handshake goes to the HTTPS server, any other to the HTTP server.
- Plain HTTP from another device is redirected to HTTPS. Plain HTTP from the host machine is served as before (admin, big screen, start scripts, tools and tunnels keep working; `localhost` counts as secure anyway).
- Join addresses start with `https://` when HTTPS is on.
- `npm run cert` makes a self-signed certificate for the machine's LAN addresses, using OpenSSL (comes with Git on Windows, built in on Mac and Linux).

## Still to do once the route is chosen
Own domain: advertise the domain name instead of the IP address.
