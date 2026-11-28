# littleCAD — 3D Studio

A local-first browser CAD studio for makers, students and 3D printing. Created by Aria (11 years old) using AI prompts with help from her dad.

**Try it:** [littleCAD](https://littlecad.markandey-gpt.chatgpt.site/) • [GitHub Pages](https://markandey.github.io/littleCAD/)

![littleCAD interface](public/og-image.png)

## Features

- Primitive and parametric shapes, editable text, sketch and extrude, rounding and chamfering.
- Boolean union, intersection, holes, alignment, patterns, snapping, measurement and split-and-join.
- STL import/export and Image to 3D (SVG, PNG, JPEG and WebP): extrusion, Hilbert art, lithophane, bas relief, halftone and pixel art.
- Responsive desktop and mobile layout, themes, local project storage and offline PWA support.

## Development

Use Node.js 22 or newer and npm. Install and build:

```sh
npm ci
npm run build
npx --yes http-server dist
```

Open the local address printed by the server. Production hosting needs HTTPS for the service worker; localhost also supports offline development. Projects are stored separately in each browser origin.

Run the geometry and regression suite with `npm test`.

## License

MIT. Third-party libraries retain their own licenses; the build embeds attribution and license notices.
