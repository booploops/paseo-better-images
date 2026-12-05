# Better images

A Paseo plugin for chat images. On desktop, Paseo's viewer keeps pictures inside a 960×640 frame and does not offer scale controls. On a phone, pinch zoom is there, but Save Image is a desktop context-menu action, so the picture stays in the chat.

This plugin replaces those embeds:

- **Fit** shows the whole image at the width of the message, up to a maximum height. The default is 720 px, so a high-resolution screenshot on a large monitor stays in view. Small icons stay their real size. Change the height, or remove the limit, under Settings → Better images. The choice is saved on that device. Full screen ignores it.
- **100%** shows the pixels. A large image sits in a window you can drag.
- **Zoom** uses the plus and minus buttons on every device, a pinch on a phone, and the mouse wheel on desktop. In the full-screen view, arrow keys pan and Escape closes.
- **Save** downloads the file on desktop and in the browser. In the iOS and Android apps it opens the system share sheet (Save Image, Files, or Photos). On a phone browser it uses the same share sheet when the browser allows sharing a file.

Images the daemon has on disk are read there and sent to the app in chunks, so a phone paired to your computer can display and save them. Nothing is uploaded to another service.

## What it replaces

- A reply image that is alone on its line, including `![Image](file:///...)` from a tool result.
- An image attached to a prompt.
- An agent read or write of a PNG, JPEG, GIF, WebP, AVIF, BMP, ICO, SVG, HEIC, or HEIF file.

A picture inside a sentence stays with Paseo's inline renderer, so a status badge does not become a full-width card. Replies that contain a generative UI or Mermaid fence are left alone.

If another plugin replaces assistant messages first, its cards win and these controls do not appear on those replies. Beautiful Chat does that when its assistant markdown setting is on, and its id sorts first. Turn that setting off, or disable that plugin, to use this viewer for reply images.

## Install

From a machine where the Paseo CLI can see this directory:

```bash
paseo plugin install /absolute/path/to/paseo-better-images
paseo plugin enable better-images
```

Requires Paseo 0.16 or newer. Plugins run trusted code on the daemon host.

## Checks

```bash
npm install
npm test
npm run typecheck
```
