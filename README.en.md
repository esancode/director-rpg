<p align="center"><img src="public/brand/simbolo.svg" alt="" width="128" height="88"></p>

<h1 align="center">Director RPG</h1>

<p align="center"><strong>You tell the story. Director takes care of the experience.</strong></p>

Director RPG is a free, ad-free, open-source studio for running online tabletop RPG sessions. Game masters arrange cameras, create overlays, cue music and switch scenes in one browser tab. Hosts need an account for online sessions. Players and spectators can join by invite without creating an account.

[Website](https://director-rpg.vercel.app) · [Try the demo without an account](https://director-rpg.vercel.app/demo) · [Quick-start guide](https://director-rpg.vercel.app/guide) · [Leia em português](README.md)

![The Director RPG studio showing the stage, players, sound controls and scene strip in the sample campaign](public/capturas/estudio-director-rpg.png)

## What you can do

- Keep campaigns separate, with multiple editable overlays for each campaign. Position and resize camera slots, images and maps.
- Switch scenes with a dissolve, fade or cut. Associate a music track with a scene.
- Mix music and sound effects as separate tracks using local MP3, WAV and OGG files or direct audio URLs that allow CORS. A YouTube reference needs an authorized audio source to play in a session.
- Share a tabletop by capturing a browser tab or embedding a compatible site. Use a cover image while preparing the map.
- Give your players and spectators separate invite links. Approve player requests from the studio.

## Run locally

Requires Node.js 22.22 or later and npm.

```sh
npm ci
npm run dev
```

Open the [local demo](http://localhost:3000/demo). The demo stores edits in your browser and works without external services. For online sessions, copy `.env.example` to `.env.local`, configure Supabase and LiveKit, and apply the [base schema](supabase/schema.sql) followed by the [public beta migration](supabase/migrations/202612120001_public_beta.sql) on a fresh database. Use HTTPS outside localhost. See the [hosting and upgrade guide](docs/HOSPEDAGEM.md) for existing installations, Docker and server configuration.

The frontend uses Next.js and React. Supabase handles accounts and private campaign storage. LiveKit carries voice, video and the music mix created with the Web Audio API in the host's browser. Browser support for device permissions, screen sharing and media formats varies. Hosting and managed services can incur operator costs.

## Documentation and contributions

- [User guide (Portuguese)](docs/USO.md)
- [Hosting (Portuguese)](docs/HOSPEDAGEM.md) and [search and domain configuration (Portuguese)](docs/seo.md)
- [Privacy (Portuguese)](docs/PRIVACIDADE.md) and [test procedures (Portuguese)](docs/TESTES.md)
- [Contributing](CONTRIBUTING.md), [Code of Conduct](CODE_OF_CONDUCT.md) and [private security reports](SECURITY.md)

The original code is released under the [MIT License](LICENSE), copyright Erick Vicente Barreto. See [third-party credits and licenses](docs/LICENCAS.md).
