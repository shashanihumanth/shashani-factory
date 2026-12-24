# Shashani Factory

Shashani Factory is a plugin that turns [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (dsh) into a software factory. It is one bundle made of separate components, and you can switch each one on or off in **Plugins**.

This first release is the foundation. It installs cleanly and does not change how dsh behaves yet. Features will arrive as components.

## Requirements

- dsh 0.3.x, from 0.3.0-rc.5
- Node.js 24 or later
- pnpm

## Install

`pnpm install` also builds the plugin:

```sh
git clone https://github.com/shashanihumanth/shashani-factory.git
cd shashani-factory
pnpm install
dsh plugin --profile web add .
```

Restart `dsh web`, then open **Plugins → Shashani Factory**. The profile links to the checkout, so keep the folder.

To uninstall:

```sh
dsh plugin --profile web remove shashani-factory
```

## Develop

```sh
pnpm typecheck
pnpm build
pnpm test
```

Each feature is its own component. To add one named `example`:

1. Write the plugin in `src/example.ts`.
2. Add its texts in `locale/example/en.json` and its icon in `icons/example.svg`.
3. Export `./example`, `./example/locale/*.json` and `./example/icon` in `package.json`.
4. Add its row to `cordis.patch.yml`.

`pnpm test` checks that every row loads and has a title, a description and an icon.

The plugin never edits dsh's own files. It changes dsh only through its rows in `cordis.patch.yml`.

## License

[MIT](LICENSE)
